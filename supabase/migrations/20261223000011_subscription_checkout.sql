-- Phase 12a: paying for capacity with Paystack (D-065, follows D-001, D-014,
-- D-015, D-051). Platform billing only: nothing here touches Client Project
-- payments (CLAUDE.md §4).
--
-- A Creative starts a checkout for a capacity; Paystack takes the payment by
-- card; capacity changes only once the server has Paystack's word for it,
-- from the signed webhook or the server asking Paystack's API, whichever
-- comes first. Both paths call complete_checkout, which applies a payment once.
-- The card is saved so Modgeto can renew each month (Phase 12b).

create type public.checkout_reason as enum ('UPGRADE', 'RENEW', 'RECOVER');
create type public.checkout_status as enum ('PENDING', 'SUCCEEDED', 'FAILED', 'MISMATCH', 'SUPERSEDED');

create table public.subscription_checkouts (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.creative_subscriptions (id) on delete restrict,
  creative_id uuid not null references public.creative_profiles (user_id) on delete restrict,
  -- Ours, sent to Paystack; one payment per reference.
  reference text not null unique check (reference ~ '^mgs_[0-9a-f]{32}$'),
  reason public.checkout_reason not null,
  published_service_limit integer not null check (published_service_limit between 2 and 10),
  market public.subscription_market not null,
  amount_minor public.amount_minor not null check (amount_minor > 0),
  currency public.currency not null check (currency in ('NGN', 'USD')),
  status public.checkout_status not null default 'PENDING',
  problem text check (char_length(problem) <= 500),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((status in ('SUCCEEDED', 'MISMATCH')) = (completed_at is not null))
);
create index subscription_checkouts_creative_idx on public.subscription_checkouts (creative_id, created_at desc);

alter table public.subscription_checkouts enable row level security;
create policy "Creatives read their own checkouts" on public.subscription_checkouts
  for select to authenticated using (creative_id = (select auth.uid()));
create policy "Admins read every checkout" on public.subscription_checkouts
  for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.subscription_checkouts from anon, authenticated;

-- The saved card, shown to its Creative as brand and last four digits only.
alter table public.creative_subscriptions
  add column card_brand text check (char_length(card_brand) <= 40),
  add column card_last4 text check (card_last4 ~ '^[0-9]{4}$'),
  add column card_expires text check (card_expires ~ '^(0[1-9]|1[0-2])/[0-9]{4}$');

-- Paystack's reusable authorization for that card. Only the server reads it:
-- no policies, and it works only with Modgeto's secret key.
create table public.subscription_payment_authorizations (
  subscription_id uuid primary key references public.creative_subscriptions (id) on delete cascade,
  authorization_code text not null check (authorization_code ~ '^AUTH_[A-Za-z0-9]{4,60}$'),
  customer_email text not null check (char_length(customer_email) between 3 and 320),
  saved_at timestamptz not null default now()
);
alter table public.subscription_payment_authorizations enable row level security;
revoke all on public.subscription_payment_authorizations from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Starting a checkout
-- ---------------------------------------------------------------------------

-- Records what the Creative is about to pay for, after checking it against
-- the stored subscription and the D-001 price, as the domain rules do
-- (features/subscriptions/plan.ts planChange). An older unpaid checkout is
-- superseded; if it is paid after all, it still counts (complete_checkout).
create function public.start_checkout(
  p_creative uuid,
  p_target integer,
  p_market public.subscription_market,
  p_amount_minor bigint,
  p_reference text
) returns public.checkout_reason
language plpgsql security definer set search_path = '' as $$
declare
  sub public.creative_subscriptions;
  current_limit integer;
  reason public.checkout_reason;
  price bigint;
begin
  if not exists (select 1 from public.profiles where id = p_creative and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
      detail = 'Your account is suspended, so you can''t change your capacity.';
  end if;
  select * into sub from public.creative_subscriptions where creative_id = p_creative for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND', detail = 'We can''t find your subscription.';
  end if;
  -- Chosen once at the first upgrade; changing it needs Admin support (D-014).
  if sub.market is not null and sub.market <> p_market then
    raise exception using errcode = 'P0001', message = 'MARKET_LOCKED',
      detail = 'Your billing market is set. Contact Modgeto support to change it.';
  end if;
  if p_target is null or p_target < 2 or p_target > 10 then
    raise exception using errcode = 'P0001', message = 'INVALID_CAPACITY', detail = 'Paid capacity is 2 to 10 Services.';
  end if;

  current_limit := public.effective_capacity(sub.status, sub.published_service_limit);
  reason := case
    -- Past due recovers at the same capacity first (D-051).
    when sub.status = 'PAST_DUE' and p_target = sub.published_service_limit then 'RECOVER'
    when sub.status = 'PAST_DUE' then null
    when sub.status in ('EXPIRED', 'CANCELLED') then 'RENEW'
    when p_target > current_limit then 'UPGRADE'
  end::public.checkout_reason;
  if reason is null then
    raise exception using errcode = 'P0001', message = 'NOT_A_PAYMENT',
      detail = case when sub.status = 'PAST_DUE'
        then 'Pay the overdue amount first. You can change your capacity after that.'
        else 'Choose a larger capacity to pay for.' end;
  end if;

  -- Each start opens a Paystack transaction under Modgeto's key: cap them per Creative.
  if (select count(*) from public.subscription_checkouts
       where creative_id = p_creative and created_at > now() - interval '1 hour') >= 10 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_CHECKOUTS',
      detail = 'You''ve started several payments in the last hour. Wait a little, then try again.';
  end if;

  price := public.capacity_price_at(p_target, p_market);
  if price is null or price <> p_amount_minor then
    raise exception using errcode = 'P0001', message = 'PRICE_CHANGED',
      detail = 'This price has changed. Refresh the page to see the current price.';
  end if;

  update public.subscription_checkouts set status = 'SUPERSEDED'
   where creative_id = p_creative and status = 'PENDING';
  insert into public.subscription_checkouts (subscription_id, creative_id, reference, reason,
    published_service_limit, market, amount_minor, currency)
  values (sub.id, p_creative, p_reference, reason, p_target, p_market, p_amount_minor,
          public.market_currency(p_market));
  return reason;
end;
$$;

-- Paystack couldn't start the payment page: nothing was charged.
create function public.fail_checkout(p_reference text, p_problem text) returns void
language sql security definer set search_path = '' as $$
  update public.subscription_checkouts set status = 'FAILED', problem = left(p_problem, 500)
   where reference = p_reference and status = 'PENDING';
$$;

-- ---------------------------------------------------------------------------
-- Applying a payment Paystack confirmed
-- ---------------------------------------------------------------------------

-- Applies a successful payment once, however often it is reported. The
-- amount and currency must match the checkout exactly; otherwise nothing
-- changes and the checkout is kept for support. A paid checkout always gives
-- what was paid for: a recovery while still past due pays the missed month
-- at the same capacity (D-051); anything else starts a new monthly cycle at
-- the full price from today (D-015). Inactive Services come back into the
-- new capacity, earliest published first (SUB-007).
-- Returns APPLIED, ALREADY, MISMATCH or UNKNOWN.
create function public.complete_checkout(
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
  recovering boolean;
  first_paid boolean;
  period_start timestamptz;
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
  recovering := co.reason = 'RECOVER' and sub.status = 'PAST_DUE'
                and sub.published_service_limit = co.published_service_limit;
  first_paid := sub.market is null;
  period_start := case when recovering then coalesce(sub.current_period_end, p_paid_at) else p_paid_at end;

  update public.creative_subscriptions set
    market = coalesce(market, co.market),
    status = 'ACTIVE',
    published_service_limit = co.published_service_limit,
    scheduled_service_limit = null,
    past_due_since = null,
    current_period_start = period_start,
    current_period_end = period_start + interval '1 month',
    cancel_at_period_end = false,
    paystack_customer_code = coalesce(nullif(left(p_customer_code, 100), ''), paystack_customer_code),
    card_brand = case when auth_code is not null then left(nullif(p_authorization ->> 'brand', ''), 40) else card_brand end,
    card_last4 = case when coalesce(p_authorization ->> 'last4', '') ~ '^[0-9]{4}$'
                      then p_authorization ->> 'last4' else card_last4 end,
    card_expires = case when coalesce(p_authorization ->> 'exp_month', '') ~ '^[0-9]{1,2}$'
                         and coalesce(p_authorization ->> 'exp_year', '') ~ '^[0-9]{4}$'
                      then lpad(p_authorization ->> 'exp_month', 2, '0') || '/' || (p_authorization ->> 'exp_year')
                      else card_expires end
  where id = sub.id;

  -- Kept for monthly renewals only when Paystack says the card can be charged again.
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

  -- Services inactive for lack of capacity come back (SUB-007). A suspended
  -- account can't publish (D-059): the payment still stands.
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

revoke execute on function
  public.start_checkout(uuid, integer, public.subscription_market, bigint, text),
  public.fail_checkout(text, text),
  public.complete_checkout(text, bigint, text, timestamptz, text, text, jsonb)
from public, anon, authenticated;
grant execute on function
  public.start_checkout(uuid, integer, public.subscription_market, bigint, text),
  public.fail_checkout(text, text),
  public.complete_checkout(text, bigint, text, timestamptz, text, text, jsonb)
to service_role;
