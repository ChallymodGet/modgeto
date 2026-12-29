-- D-077: a paid period renews on the day its billing cycle began, or on the
-- month's last day when the month is shorter (31 Jan, 28 Feb, 31 Mar). Before
-- this, a period that ran into a short month moved the renewal day earlier for
-- good (31 Jan, 28 Feb, 28 Mar).

alter table public.creative_subscriptions
  add column billing_anchor_day smallint check (billing_anchor_day between 1 and 31);

comment on column public.creative_subscriptions.billing_anchor_day is
  'Day of the month (UTC) the billing cycle began; each period ends on it, or on the month''s last day (D-077).';

-- Existing paid periods: their start day is the best record of the cycle's day.
update public.creative_subscriptions
   set billing_anchor_day = extract(day from current_period_start at time zone 'UTC')::integer
 where current_period_start is not null and billing_anchor_day is null;

-- One month after p_from (UTC), on p_anchor_day or the month's last day if
-- that is shorter, at the same time of day.
create function public.add_billing_month(p_from timestamptz, p_anchor_day integer)
returns timestamptz
language sql immutable strict set search_path = '' as $$
  select ((make_date(extract(year from next_month)::integer, extract(month from next_month)::integer,
                     least(p_anchor_day, extract(day from next_month + interval '1 month - 1 day')::integer))
           + (p_from at time zone 'UTC')::time) at time zone 'UTC')
    from (select date_trunc('month', p_from at time zone 'UTC') + interval '1 month' as next_month) m;
$$;

revoke execute on function public.add_billing_month(timestamptz, integer) from public, anon, authenticated;

create or replace function public.complete_checkout(
  p_reference text,
  p_amount_minor bigint,
  p_currency text,
  p_paid_at timestamptz,
  p_paystack_event_id text default null,
  p_customer_code text default null,
  p_authorization jsonb default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  co public.subscription_checkouts;
  sub public.creative_subscriptions;
  continuing boolean;
  first_paid boolean;
  period_start timestamptz;
  anchor integer;
  spare integer;
  event_type public.billing_event_type;
  auth_code text := p_authorization ->> 'authorization_code';
begin
  select * into co from public.subscription_checkouts where reference = p_reference for update;
  if not found then return 'UNKNOWN'; end if;
  if co.status = 'SUCCEEDED' then return 'ALREADY'; end if;
  if co.status = 'MISMATCH' then return 'MISMATCH'; end if;

  if p_amount_minor is distinct from co.amount_minor or p_currency is distinct from co.currency::text then
    update public.subscription_checkouts
       set status = 'MISMATCH', completed_at = now(),
           problem = format('Paystack reported %s %s; expected %s %s.', p_amount_minor, p_currency,
                            co.amount_minor, co.currency)
     where id = co.id;
    perform public.audit(null, 'SYSTEM', 'SUBSCRIPTION_PAYMENT_MISMATCH', 'SUBSCRIPTION', co.subscription_id,
      null, null, jsonb_build_object('reference', co.reference));
    return 'MISMATCH';
  end if;

  select * into sub from public.creative_subscriptions where id = co.subscription_id for update;
  -- Recovery (D-051) and the monthly charge pay for the period that started on
  -- the renewal date, while the subscription is still on that capacity.
  continuing := co.reason::text in ('RECOVER', 'RENEWAL')
                and sub.status in ('ACTIVE', 'PAST_DUE')
                and sub.published_service_limit = co.published_service_limit
                and sub.current_period_end is not null;
  first_paid := sub.market is null;
  period_start := case when continuing then sub.current_period_end else p_paid_at end;
  -- A continuing period keeps its renewal day; a new cycle (first payment,
  -- upgrade, capacity that had ended) starts on the payment day (D-077).
  anchor := case when continuing
                 then coalesce(sub.billing_anchor_day,
                               extract(day from sub.current_period_start at time zone 'UTC')::integer)
                 else extract(day from p_paid_at at time zone 'UTC')::integer end;

  update public.creative_subscriptions set
    market = coalesce(market, co.market),
    status = 'ACTIVE',
    published_service_limit = co.published_service_limit,
    scheduled_service_limit = case when co.reason::text = 'RENEWAL' and continuing then scheduled_service_limit end,
    scheduled_keep_service_ids = case when co.reason::text = 'RENEWAL' and continuing then scheduled_keep_service_ids end,
    cancel_at_period_end = case when co.reason::text = 'RENEWAL' and continuing then cancel_at_period_end else false end,
    past_due_since = null,
    renewal_attempts = 0,
    next_charge_at = null,
    grace_reminded_at = null,
    current_period_start = period_start,
    current_period_end = public.add_billing_month(period_start, anchor),
    billing_anchor_day = anchor,
    paystack_customer_code = coalesce(nullif(left(p_customer_code, 100), ''), paystack_customer_code),
    card_brand = case when auth_code is not null then left(nullif(p_authorization ->> 'brand', ''), 40) else card_brand end,
    card_last4 = case when coalesce(p_authorization ->> 'last4', '') ~ '^[0-9]{4}$'
                      then p_authorization ->> 'last4' else card_last4 end,
    card_expires = case when coalesce(p_authorization ->> 'exp_month', '') ~ '^[0-9]{1,2}$'
                         and coalesce(p_authorization ->> 'exp_year', '') ~ '^[0-9]{4}$'
                      then lpad(p_authorization ->> 'exp_month', 2, '0') || '/' || (p_authorization ->> 'exp_year')
                      else card_expires end
  where id = sub.id;

  if auth_code ~ '^AUTH_[A-Za-z0-9]{4,60}$' and coalesce((p_authorization ->> 'reusable')::boolean, false) then
    insert into public.subscription_payment_authorizations (subscription_id, authorization_code, customer_email)
    select sub.id, auth_code, pr.email from public.profiles pr where pr.id = co.creative_id
    on conflict (subscription_id) do update
      set authorization_code = excluded.authorization_code, customer_email = excluded.customer_email,
          saved_at = now();
  end if;

  update public.subscription_checkouts set status = 'SUCCEEDED', completed_at = now(), problem = null
   where id = co.id;

  event_type := case when first_paid then 'SUBSCRIPTION_CREATED'
                     when co.reason = 'UPGRADE' then 'SUBSCRIPTION_UPGRADED'
                     else 'PAYMENT_SUCCEEDED' end::public.billing_event_type;
  insert into public.subscription_billing_events (subscription_id, type, published_service_limit,
    amount_minor, currency, paystack_reference, paystack_event_id, occurred_at)
  values (sub.id, event_type, co.published_service_limit, co.amount_minor, co.currency,
          co.reference, left(p_paystack_event_id, 200), p_paid_at);

  spare := co.published_service_limit - (select count(*) from public.services
             where creative_id = co.creative_id and lifecycle in ('PUBLISHED', 'UNAVAILABLE'));
  if spare > 0 and exists (select 1 from public.profiles where id = co.creative_id and account_status = 'ACTIVE') then
    update public.services set lifecycle = 'PUBLISHED'
     where id in (select id from public.services
                   where creative_id = co.creative_id and lifecycle = 'SUBSCRIPTION_INACTIVE'
                     and moderation = 'NORMAL'
                   order by published_at nulls last, created_at
                   limit spare);
  end if;

  perform public.audit(null, 'SYSTEM', 'SUBSCRIPTION_CHANGED', 'SUBSCRIPTION', sub.id,
    sub.status::text || '/' || sub.published_service_limit, 'ACTIVE/' || co.published_service_limit,
    jsonb_build_object('reference', co.reference, 'reason', co.reason, 'amountMinor', co.amount_minor,
                       'currency', co.currency));
  perform public.track('subscription_paid', co.creative_id, jsonb_build_object(
    'reason', co.reason, 'limit', co.published_service_limit, 'market', co.market,
    'amount_minor', co.amount_minor, 'currency', co.currency));
  return 'APPLIED';
end;
$$;
