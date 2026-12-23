-- Phase 12b (D-066): monthly renewals with the saved card, past due with the
-- 7-day grace period and retries on days 1, 3 and 6, expiry, scheduled
-- downgrades and cancellation with the D-016 fallback, and the Creative's
-- "subscription needs attention" notifications (NOT-002).
--
-- Platform billing only: nothing here touches Client Project payments
-- (CLAUDE.md §4). Everything is called by the server (service role); the
-- Creative comes from the verified session (D-048).

alter table public.creative_subscriptions
  -- Which Services the Creative chose to keep for a scheduled lower capacity (docs/05 §52).
  add column scheduled_keep_service_ids uuid[]
    check (scheduled_keep_service_ids is null or cardinality(scheduled_keep_service_ids) between 1 and 10),
  -- Charges tried since the subscription went past due (the first failure counts as 1).
  add column renewal_attempts smallint not null default 0 check (renewal_attempts between 0 and 10),
  -- When the saved card is next tried while past due (days 1, 3 and 6; owner's choice).
  add column next_charge_at timestamptz,
  -- When the "2 days left" reminder went out for this past-due period.
  add column grace_reminded_at timestamptz;

alter table public.creative_subscriptions
  add constraint creative_subscriptions_keep_needs_schedule
    check (scheduled_keep_service_ids is null or scheduled_service_limit is not null);

-- One automatic charge in flight per subscription, so a month is never charged twice.
create unique index subscription_checkouts_one_renewal_in_flight
  on public.subscription_checkouts (subscription_id)
  where status = 'PENDING' and reason = 'RENEWAL';

-- ---------------------------------------------------------------------------
-- Helpers (server only)
-- ---------------------------------------------------------------------------

create function public.subscription_date(p_at timestamptz) returns text
language sql immutable set search_path = '' as $$
  select to_char(p_at at time zone 'UTC', 'FMDD Mon YYYY');
$$;

-- "Logo", "Logo and Web", "Logo, Brand and Web".
create function public.name_list(p_names text[]) returns text
language sql immutable set search_path = '' as $$
  select case
    when coalesce(cardinality(p_names), 0) = 0 then ''
    when cardinality(p_names) = 1 then p_names[1]
    else array_to_string(p_names[1:cardinality(p_names) - 1], ', ') || ' and ' || p_names[cardinality(p_names)]
  end;
$$;

-- Makes the Creative's Services fit a lower capacity (docs/03 §61, D-016). Their
-- own choice wins while it is still valid; otherwise the designated free Service
-- (if still active) and then the earliest published keep their slots, so the
-- most recently published become Subscription Inactive. Nothing is deleted.
-- Returns the names of the Services made inactive.
create function public.fit_services_to_capacity(
  p_creative uuid,
  p_limit integer,
  p_keep uuid[]
) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  free_id uuid;
  active_ids uuid[];
  keep uuid[];
  names text[];
begin
  select selected_free_service_id into free_id from public.creative_profiles where user_id = p_creative;
  select coalesce(array_agg(id order by published_at nulls last, created_at), '{}') into active_ids
    from public.services
   where creative_id = p_creative and lifecycle in ('PUBLISHED', 'UNAVAILABLE');
  if cardinality(active_ids) <= p_limit then
    return '{}'::text[];
  end if;

  if p_keep is not null
     and p_keep <@ active_ids
     and cardinality(p_keep) <= p_limit
     and (free_id is null or not (free_id = any (active_ids)) or free_id = any (p_keep)) then
    keep := p_keep;
  else
    keep := case when free_id = any (active_ids)
                 then array[free_id] || array_remove(active_ids, free_id)
                 else active_ids end;
    keep := keep[1:p_limit];
  end if;

  with changed as (
    update public.services set lifecycle = 'SUBSCRIPTION_INACTIVE'
     where creative_id = p_creative and lifecycle in ('PUBLISHED', 'UNAVAILABLE')
       and not (id = any (keep))
    returning name, published_at, created_at
  )
  select coalesce(array_agg(name order by published_at nulls last, created_at), '{}') into names from changed;
  return names;
end;
$$;

-- What a Creative is told about Services made inactive.
create function public.inactive_sentence(p_names text[]) returns text
language sql immutable set search_path = '' as $$
  select case
    when coalesce(cardinality(p_names), 0) = 0 then ''
    when cardinality(p_names) = 1 then ' ' || p_names[1] || ' is now inactive. It keeps its content, and you can bring it back by increasing your capacity.'
    else ' ' || public.name_list(p_names) || ' are now inactive. They keep their content, and you can bring them back by increasing your capacity.'
  end;
$$;

-- Paid capacity ends: cancelled at the period end, or expired after the grace
-- period (D-015, D-016). Capacity returns to 1 free Service and the saved card
-- is deleted (owner's choice).
create function public.end_paid_capacity(
  p_sub public.creative_subscriptions,
  p_status public.subscription_status
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  names text[];
begin
  update public.creative_subscriptions set
    status = p_status,
    published_service_limit = 1,
    scheduled_service_limit = null,
    scheduled_keep_service_ids = null,
    cancel_at_period_end = false,
    past_due_since = null,
    renewal_attempts = 0,
    next_charge_at = null,
    grace_reminded_at = null,
    card_brand = null,
    card_last4 = null,
    card_expires = null
  where id = p_sub.id;
  delete from public.subscription_payment_authorizations where subscription_id = p_sub.id;
  names := public.fit_services_to_capacity(p_sub.creative_id, 1,
    case when p_status = 'CANCELLED' then p_sub.scheduled_keep_service_ids end);

  insert into public.subscription_billing_events (subscription_id, type, published_service_limit, occurred_at)
  values (p_sub.id, 'SUBSCRIPTION_EXPIRED', 1, now());
  perform public.audit(null, 'SYSTEM', 'SUBSCRIPTION_CHANGED', 'SUBSCRIPTION', p_sub.id,
    p_sub.status::text || '/' || p_sub.published_service_limit, p_status::text || '/1',
    jsonb_build_object('inactive', cardinality(names)));
  perform public.track('subscription_ended', p_sub.creative_id,
    jsonb_build_object('status', p_status, 'from_limit', p_sub.published_service_limit));
  perform public.notify(p_sub.creative_id, 'SubscriptionAction',
    case when p_status = 'EXPIRED' then 'SubscriptionExpired' else 'SubscriptionEnded' end,
    'SUBSCRIPTION', p_sub.id,
    'Your paid capacity has ended',
    case when p_status = 'EXPIRED'
         then 'We didn''t receive your payment, so you''re back to 1 free Service.'
         else 'You''re back to 1 free Service.' end
      || public.inactive_sentence(names),
    '/app/creative/subscription');
end;
$$;

-- The saved card couldn't be charged (or there is none): past due for 7 days (D-015).
create function public.mark_past_due(
  p_sub public.creative_subscriptions,
  p_can_retry boolean,
  p_amount_minor bigint,
  p_currency public.currency
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  since timestamptz := now();
begin
  update public.creative_subscriptions set
    status = 'PAST_DUE',
    past_due_since = since,
    renewal_attempts = 1,
    next_charge_at = case when p_can_retry then since + interval '1 day' end,
    grace_reminded_at = null
  where id = p_sub.id;
  insert into public.subscription_billing_events (subscription_id, type, published_service_limit,
    amount_minor, currency, occurred_at)
  values (p_sub.id, 'PAYMENT_FAILED', p_sub.published_service_limit, p_amount_minor, p_currency, now());
  perform public.audit(null, 'SYSTEM', 'SUBSCRIPTION_CHANGED', 'SUBSCRIPTION', p_sub.id,
    'ACTIVE/' || p_sub.published_service_limit, 'PAST_DUE/' || p_sub.published_service_limit);
  perform public.track('subscription_past_due', p_sub.creative_id,
    jsonb_build_object('limit', p_sub.published_service_limit, 'saved_card', p_can_retry));
  perform public.notify(p_sub.creative_id, 'SubscriptionAction', 'SubscriptionPastDue', 'SUBSCRIPTION',
    p_sub.id, 'Your Modgeto payment didn''t go through',
    case when p_can_retry
         then format('We couldn''t charge your card %s for %s Services. Pay by %s to keep them published.',
                     public.format_amount(p_amount_minor, p_currency::text), p_sub.published_service_limit,
                     public.subscription_date(since + interval '7 days'))
         else format('There''s no saved card to renew your %s Services. Pay %s by %s to keep them published.',
                     p_sub.published_service_limit, public.format_amount(p_amount_minor, p_currency::text),
                     public.subscription_date(since + interval '7 days')) end,
    '/app/creative/subscription');
end;
$$;

-- Records an automatic charge about to be made and returns its reference.
create function public.new_renewal_checkout(
  p_sub public.creative_subscriptions,
  p_amount_minor bigint
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  ref text := 'mgs_' || replace(gen_random_uuid()::text, '-', '');
begin
  insert into public.subscription_checkouts (subscription_id, creative_id, reference, reason,
    published_service_limit, market, amount_minor, currency)
  values (p_sub.id, p_sub.creative_id, ref, 'RENEWAL'::text::public.checkout_reason,
          p_sub.published_service_limit, p_sub.market, p_amount_minor, public.market_currency(p_sub.market));
  return ref;
end;
$$;

-- ---------------------------------------------------------------------------
-- The Creative's scheduled changes (D-015)
-- ---------------------------------------------------------------------------

-- Lowers capacity from the end of the paid period; 1 ends paid capacity
-- (cancel). The Creative may choose which Services stay active.
create function public.schedule_capacity_change(
  p_creative uuid,
  p_target integer,
  p_keep uuid[] default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sub public.creative_subscriptions;
  free_id uuid;
  active_ids uuid[];
  keep uuid[];
begin
  if not exists (select 1 from public.profiles where id = p_creative and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
      detail = 'Your account is suspended, so you can''t change your capacity.';
  end if;
  select * into sub from public.creative_subscriptions where creative_id = p_creative for update;
  if not found or sub.status <> 'ACTIVE' then
    raise exception using errcode = 'P0001', message = 'NOT_ACTIVE',
      detail = 'Only an active paid subscription can be lowered.';
  end if;
  if p_target is null or p_target < 1 or p_target >= sub.published_service_limit then
    raise exception using errcode = 'P0001', message = 'INVALID_CAPACITY', detail = 'Choose a lower capacity.';
  end if;

  select selected_free_service_id into free_id from public.creative_profiles where user_id = p_creative;
  select coalesce(array_agg(id), '{}') into active_ids from public.services
   where creative_id = p_creative and lifecycle in ('PUBLISHED', 'UNAVAILABLE');
  if p_keep is not null and cardinality(active_ids) > p_target then
    select coalesce(array_agg(distinct k), '{}') into keep from unnest(p_keep) k;
    if cardinality(keep) = 0 or not keep <@ active_ids then
      raise exception using errcode = 'P0001', message = 'UNKNOWN_SERVICE',
        detail = 'Choose from your active Services.';
    end if;
    if cardinality(keep) > p_target then
      raise exception using errcode = 'P0001', message = 'TOO_MANY_KEPT',
        detail = format('Choose up to %s Services.', p_target);
    end if;
    if free_id = any (active_ids) and not free_id = any (keep) then
      raise exception using errcode = 'P0001', message = 'FREE_SERVICE_NOT_KEPT',
        detail = 'Keep your free Service, or choose a different free Service.';
    end if;
  end if;

  update public.creative_subscriptions set
    scheduled_service_limit = p_target,
    scheduled_keep_service_ids = keep,
    cancel_at_period_end = p_target = 1
  where id = sub.id;
  insert into public.subscription_billing_events (subscription_id, type, published_service_limit, occurred_at)
  values (sub.id, case when p_target = 1 then 'SUBSCRIPTION_CANCELLED' else 'DOWNGRADE_SCHEDULED' end
                    ::public.billing_event_type, p_target, now());
  perform public.audit(p_creative, 'CREATIVE', 'SUBSCRIPTION_CHANGE_SCHEDULED', 'SUBSCRIPTION', sub.id,
    sub.published_service_limit::text, p_target::text,
    jsonb_build_object('effective_at', sub.current_period_end, 'chosen', keep is not null));
end;
$$;

-- Undoes a scheduled lower capacity or cancellation.
create function public.keep_current_capacity(p_creative uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sub public.creative_subscriptions;
begin
  if not exists (select 1 from public.profiles where id = p_creative and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
      detail = 'Your account is suspended, so you can''t change your capacity.';
  end if;
  select * into sub from public.creative_subscriptions where creative_id = p_creative for update;
  if not found or sub.scheduled_service_limit is null then
    raise exception using errcode = 'P0001', message = 'NOTHING_SCHEDULED',
      detail = 'There''s no change to undo.';
  end if;
  update public.creative_subscriptions set
    scheduled_service_limit = null, scheduled_keep_service_ids = null, cancel_at_period_end = false
  where id = sub.id;
  perform public.audit(p_creative, 'CREATIVE', 'SUBSCRIPTION_CHANGE_UNDONE', 'SUBSCRIPTION', sub.id,
    sub.scheduled_service_limit::text, sub.published_service_limit::text);
end;
$$;

-- ---------------------------------------------------------------------------
-- The billing schedule
-- ---------------------------------------------------------------------------

-- Moves every subscription that is due along, and hands back the card charges
-- the server must make (CHARGE) and the charges whose outcome it must check
-- with Paystack (VERIFY). State changes that need no Paystack call happen here.
-- Each subscription row is locked, and skipped by a concurrent run.
create function public.claim_billing_work(p_limit integer default 25)
returns table (kind text, reference text, authorization_code text, email text,
               amount_minor bigint, currency text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  sub public.creative_subscriptions;
  auth public.subscription_payment_authorizations;
  price bigint;
  names text[];
  ref text;
  lim integer := least(greatest(coalesce(p_limit, 25), 1), 100);
begin
  -- 0. A charge Paystack never settled within a day counts as declined, so the
  -- subscription can't wait forever. If Paystack confirms it later, it still applies.
  for ref in
    select c.reference from public.subscription_checkouts c
     where c.status = 'PENDING' and c.reason::text = 'RENEWAL' and c.created_at <= now() - interval '24 hours'
     order by c.created_at
     limit lim
  loop
    perform public.renewal_failed(ref, 'No answer from Paystack within a day');
  end loop;

  -- 1. Paid periods that have ended.
  for sub in
    select s.* from public.creative_subscriptions s
     where s.status = 'ACTIVE' and s.current_period_end <= now()
       and not exists (select 1 from public.subscription_checkouts c
                        where c.subscription_id = s.id and c.status = 'PENDING' and c.reason::text = 'RENEWAL')
     order by s.current_period_end
     limit lim
     for update skip locked
  loop
    -- Cancelled, or the account is suspended: paid capacity ends, nothing is charged (D-066).
    if sub.cancel_at_period_end or sub.scheduled_service_limit = 1
       or not exists (select 1 from public.profiles where id = sub.creative_id and account_status = 'ACTIVE') then
      perform public.end_paid_capacity(sub, 'CANCELLED');
      continue;
    end if;

    -- A scheduled lower capacity takes effect now, before the new month is charged (D-015).
    if sub.scheduled_service_limit is not null then
      names := public.fit_services_to_capacity(sub.creative_id, sub.scheduled_service_limit,
                                               sub.scheduled_keep_service_ids);
      update public.creative_subscriptions set
        published_service_limit = sub.scheduled_service_limit,
        scheduled_service_limit = null,
        scheduled_keep_service_ids = null
      where id = sub.id
      returning * into sub;
      perform public.audit(null, 'SYSTEM', 'SUBSCRIPTION_CHANGED', 'SUBSCRIPTION', sub.id,
        'ACTIVE', 'ACTIVE/' || sub.published_service_limit, jsonb_build_object('inactive', cardinality(names)));
      if cardinality(names) > 0 then
        perform public.notify(sub.creative_id, 'SubscriptionAction', 'SubscriptionReduced', 'SUBSCRIPTION',
          sub.id, format('Your capacity is now %s Services', sub.published_service_limit),
          format('Your lower capacity started on %s.', public.subscription_date(sub.current_period_end))
            || public.inactive_sentence(names),
          '/app/creative/subscription');
      end if;
    end if;

    price := public.capacity_price_at(sub.published_service_limit, sub.market);
    select * into auth from public.subscription_payment_authorizations where subscription_id = sub.id;
    if not found then
      perform public.mark_past_due(sub, false, price, public.market_currency(sub.market));
      continue;
    end if;
    ref := public.new_renewal_checkout(sub, price);
    kind := 'CHARGE'; reference := ref; authorization_code := auth.authorization_code;
    email := auth.customer_email; amount_minor := price; currency := public.market_currency(sub.market)::text;
    return next;
  end loop;

  -- 2. Past due: expire after 7 days, retry the card on days 1, 3 and 6, remind 2 days before the end.
  for sub in
    select s.* from public.creative_subscriptions s
     where s.status = 'PAST_DUE'
       and (s.past_due_since <= now() - interval '7 days'
            or s.next_charge_at <= now()
            or (s.grace_reminded_at is null and s.past_due_since <= now() - interval '5 days'))
       and not exists (select 1 from public.subscription_checkouts c
                        where c.subscription_id = s.id and c.status = 'PENDING' and c.reason::text = 'RENEWAL')
     order by s.past_due_since
     limit lim
     for update skip locked
  loop
    if sub.past_due_since <= now() - interval '7 days' then
      perform public.end_paid_capacity(sub, 'EXPIRED');
      continue;
    end if;

    price := public.capacity_price_at(sub.published_service_limit, sub.market);
    if sub.grace_reminded_at is null and sub.past_due_since <= now() - interval '5 days' then
      update public.creative_subscriptions set grace_reminded_at = now() where id = sub.id;
      perform public.notify(sub.creative_id, 'SubscriptionAction', 'SubscriptionGraceEnding', 'SUBSCRIPTION',
        sub.id, '2 days left to keep your Services',
        format('Pay %s by %s to keep %s Services published. After that you''re back to 1 free Service.',
               public.format_amount(price, public.market_currency(sub.market)::text),
               public.subscription_date(sub.past_due_since + interval '7 days'),
               sub.published_service_limit),
        '/app/creative/subscription');
    end if;

    -- Not while the Creative may be paying on Paystack themselves.
    if sub.next_charge_at <= now() and not exists (
         select 1 from public.subscription_checkouts c
          where c.subscription_id = sub.id and c.status = 'PENDING' and c.created_at > now() - interval '1 hour') then
      update public.creative_subscriptions set next_charge_at = null where id = sub.id;
      select * into auth from public.subscription_payment_authorizations where subscription_id = sub.id;
      if found then
        ref := public.new_renewal_checkout(sub, price);
        kind := 'CHARGE'; reference := ref; authorization_code := auth.authorization_code;
        email := auth.customer_email; amount_minor := price; currency := public.market_currency(sub.market)::text;
        return next;
      end if;
    end if;
  end loop;

  -- 3. Charges with no answer after 10 minutes: ask Paystack what happened.
  return query
    select 'VERIFY'::text, c.reference, a.authorization_code, a.customer_email, c.amount_minor::bigint, c.currency::text
      from public.subscription_checkouts c
      left join public.subscription_payment_authorizations a on a.subscription_id = c.subscription_id
     where c.status = 'PENDING' and c.reason::text = 'RENEWAL' and c.created_at <= now() - interval '10 minutes'
     order by c.created_at
     limit lim;
end;
$$;

-- Paystack declined an automatic charge. The first failure starts the 7-day
-- grace period; later ones schedule the next try (days 1, 3 and 6) until none are left.
create function public.renewal_failed(p_reference text, p_problem text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  co public.subscription_checkouts;
  sub public.creative_subscriptions;
begin
  select * into co from public.subscription_checkouts where reference = p_reference for update;
  if not found or co.reason::text <> 'RENEWAL' or co.status <> 'PENDING' then
    return 'IGNORED';
  end if;
  update public.subscription_checkouts set status = 'FAILED', problem = left(p_problem, 300) where id = co.id;
  select * into sub from public.creative_subscriptions where id = co.subscription_id for update;

  if sub.status = 'ACTIVE' then
    perform public.mark_past_due(sub, true, co.amount_minor, co.currency);
  elsif sub.status = 'PAST_DUE' then
    update public.creative_subscriptions set
      renewal_attempts = least(renewal_attempts + 1, 10),
      next_charge_at = case renewal_attempts + 1
                         when 2 then past_due_since + interval '3 days'
                         when 3 then past_due_since + interval '6 days' end
    where id = sub.id;
    insert into public.subscription_billing_events (subscription_id, type, published_service_limit,
      amount_minor, currency, occurred_at)
    values (sub.id, 'PAYMENT_FAILED', sub.published_service_limit, co.amount_minor, co.currency, now());
  end if;
  return 'FAILED';
end;
$$;

-- ---------------------------------------------------------------------------
-- Checkout and payment, updated for renewals
-- ---------------------------------------------------------------------------

create or replace function public.start_checkout(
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
  if sub.market is not null and sub.market <> p_market then
    raise exception using errcode = 'P0001', message = 'MARKET_LOCKED',
      detail = 'Your billing market is set. Contact Modgeto support to change it.';
  end if;
  if p_target is null or p_target < 2 or p_target > 10 then
    raise exception using errcode = 'P0001', message = 'INVALID_CAPACITY', detail = 'Paid capacity is 2 to 10 Services.';
  end if;
  -- An automatic charge is already being made: paying now could charge the month twice.
  if exists (select 1 from public.subscription_checkouts c
              where c.subscription_id = sub.id and c.status = 'PENDING' and c.reason::text = 'RENEWAL'
                and c.created_at > now() - interval '1 hour') then
    raise exception using errcode = 'P0001', message = 'PAYMENT_IN_PROGRESS',
      detail = 'We''re charging your saved card right now. Check back in a few minutes.';
  end if;

  current_limit := public.effective_capacity(sub.status, sub.published_service_limit);
  reason := case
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

  if (select count(*) from public.subscription_checkouts c
       where c.creative_id = p_creative and c.created_at > now() - interval '1 hour'
         and c.reason::text <> 'RENEWAL') >= 10 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_CHECKOUTS',
      detail = 'You''ve started several payments in the last hour. Wait a little, then try again.';
  end if;

  price := public.capacity_price_at(p_target, p_market);
  if price is null or price <> p_amount_minor then
    raise exception using errcode = 'P0001', message = 'PRICE_CHANGED',
      detail = 'This price has changed. Refresh the page to see the current price.';
  end if;

  -- The Creative's own unpaid checkouts only; automatic charges are never replaced.
  update public.subscription_checkouts c set status = 'SUPERSEDED'
   where c.creative_id = p_creative and c.status = 'PENDING' and c.reason::text <> 'RENEWAL';
  insert into public.subscription_checkouts (subscription_id, creative_id, reference, reason,
    published_service_limit, market, amount_minor, currency)
  values (sub.id, p_creative, p_reference, reason, p_target, p_market, p_amount_minor,
          public.market_currency(p_market));
  return reason;
end;
$$;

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
    current_period_end = period_start + interval '1 month',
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

revoke execute on function
  public.subscription_date(timestamptz),
  public.name_list(text[]),
  public.fit_services_to_capacity(uuid, integer, uuid[]),
  public.inactive_sentence(text[]),
  public.end_paid_capacity(public.creative_subscriptions, public.subscription_status),
  public.mark_past_due(public.creative_subscriptions, boolean, bigint, public.currency),
  public.new_renewal_checkout(public.creative_subscriptions, bigint),
  public.schedule_capacity_change(uuid, integer, uuid[]),
  public.keep_current_capacity(uuid),
  public.claim_billing_work(integer),
  public.renewal_failed(text, text)
from public, anon, authenticated;
grant execute on function
  public.schedule_capacity_change(uuid, integer, uuid[]),
  public.keep_current_capacity(uuid),
  public.claim_billing_work(integer),
  public.renewal_failed(text, text)
to service_role;
