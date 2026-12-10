-- Phase 8d-1: platform subscriptions and Service capacity (docs/03 §53–61, D-001,
-- D-014, D-015, D-016, D-046).
--
-- Paystack bills Creatives for published-Service capacity. This is platform
-- billing only and never touches Client Project payments (CLAUDE.md §4).
-- Subscription and billing writes come from the server (Paystack webhooks and
-- Server Actions, Phase 11) with the service role; people only read their own.

create type public.subscription_market as enum ('NG', 'INTL');
create type public.subscription_status as enum ('FREE', 'ACTIVE', 'PAST_DUE', 'EXPIRED', 'CANCELLED');
create type public.billing_event_type as enum (
  'SUBSCRIPTION_CREATED', 'PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'SUBSCRIPTION_UPGRADED',
  'DOWNGRADE_SCHEDULED', 'SUBSCRIPTION_EXPIRED', 'SUBSCRIPTION_CANCELLED'
);

-- NG bills in NGN and INTL in USD (D-014).
create function public.market_currency(market public.subscription_market) returns public.currency
language sql immutable set search_path = '' as $$
  select (case when market = 'NG' then 'NGN' else 'USD' end)::public.currency;
$$;

-- ---------------------------------------------------------------------------
-- Capacity prices (D-001, D-046): effective-dated records, never rewritten
-- ---------------------------------------------------------------------------

create table public.capacity_prices (
  id uuid primary key default gen_random_uuid(),
  published_service_limit integer not null check (published_service_limit between 1 and 10),
  market public.subscription_market not null,
  amount_minor public.amount_minor not null,
  effective_from timestamptz not null,
  effective_until timestamptz,
  unique (published_service_limit, market, effective_from),
  check (effective_until is null or effective_until > effective_from)
);

-- A price is closed by setting effective_until once; nothing else changes (D-046).
create function public.guard_capacity_price_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.effective_until is not null
    or (to_jsonb(new) - 'effective_until') is distinct from (to_jsonb(old) - 'effective_until') then
    raise exception 'Capacity prices are never rewritten; add a new effective-dated record.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger capacity_prices_guard_update before update on public.capacity_prices
  for each row execute function public.guard_capacity_price_update();
create trigger capacity_prices_no_delete before delete on public.capacity_prices
  for each row execute function public.forbid_history_change();

alter table public.capacity_prices enable row level security;
create policy "Anyone reads capacity prices" on public.capacity_prices
  for select to anon, authenticated using (true);
revoke insert, update, delete on public.capacity_prices from anon, authenticated;

-- The approved D-001 table, in minor units (kobo and cents). Do not "fix" this
-- curve: 5 Services cost less than 4, and 10 cost less than 9, on purpose.
insert into public.capacity_prices (published_service_limit, market, amount_minor, effective_from)
select v.capacity, v.market::public.subscription_market, v.amount_minor, '2026-11-10T00:00:00Z'
from (values
  (1, 'NG', 0), (2, 'NG', 200000), (3, 'NG', 400000), (4, 'NG', 600000), (5, 'NG', 500000),
  (6, 'NG', 700000), (7, 'NG', 900000), (8, 'NG', 1100000), (9, 'NG', 1300000), (10, 'NG', 1200000),
  (1, 'INTL', 0), (2, 'INTL', 200), (3, 'INTL', 400), (4, 'INTL', 600), (5, 'INTL', 500),
  (6, 'INTL', 700), (7, 'INTL', 900), (8, 'INTL', 1100), (9, 'INTL', 1300), (10, 'INTL', 1200)
) as v (capacity, market, amount_minor);

-- The price in effect at a moment, for billing and display.
create function public.capacity_price_at(
  p_capacity integer, p_market public.subscription_market, p_at timestamptz default now()
) returns bigint
language sql stable set search_path = '' as $$
  select amount_minor from public.capacity_prices
  where published_service_limit = p_capacity and market = p_market
    and effective_from <= p_at and (effective_until is null or effective_until > p_at)
  order by effective_from desc
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Subscriptions: one per Creative, free until they upgrade
-- ---------------------------------------------------------------------------

create table public.creative_subscriptions (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null unique
    references public.creative_profiles (user_id) on delete restrict,
  -- Chosen once at first upgrade from the billing country; changes need Admin support (D-014).
  market public.subscription_market,
  status public.subscription_status not null default 'FREE',
  published_service_limit integer not null default 1
    check (published_service_limit between 1 and 10),
  -- A downgrade waiting for period end (D-015).
  scheduled_service_limit integer check (scheduled_service_limit between 1 and 10),
  past_due_since timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  paystack_customer_code text unique check (char_length(paystack_customer_code) <= 100),
  paystack_subscription_code text unique check (char_length(paystack_subscription_code) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'FREE' or (published_service_limit = 1 and scheduled_service_limit is null)),
  check (status = 'FREE' or market is not null),
  check ((status = 'PAST_DUE') = (past_due_since is not null)),
  check (scheduled_service_limit is null or scheduled_service_limit < published_service_limit),
  check (current_period_end is null or current_period_end > current_period_start)
);
create trigger creative_subscriptions_updated_at before update on public.creative_subscriptions
  for each row execute function public.set_updated_at();

alter table public.creative_subscriptions enable row level security;
create policy "Creatives read their own subscription" on public.creative_subscriptions
  for select to authenticated using (creative_id = (select auth.uid()));
create policy "Admins read every subscription" on public.creative_subscriptions
  for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.creative_subscriptions from anon, authenticated;

-- Every Creative starts with the free single slot.
create function public.create_free_subscription() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.creative_subscriptions (creative_id) values (new.user_id)
  on conflict (creative_id) do nothing;
  return new;
end;
$$;
revoke execute on function public.create_free_subscription() from public, anon, authenticated;
create trigger creative_profiles_free_subscription after insert on public.creative_profiles
  for each row execute function public.create_free_subscription();

-- Paystack billing events. Append-only; a repeated webhook is recorded once.
create table public.subscription_billing_events (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.creative_subscriptions (id) on delete restrict,
  type public.billing_event_type not null,
  published_service_limit integer not null check (published_service_limit between 1 and 10),
  amount_minor public.amount_minor,
  currency public.currency check (currency in ('NGN', 'USD')),
  paystack_reference text check (char_length(paystack_reference) <= 200),
  -- Paystack's event id, so a retried webhook is recorded once.
  paystack_event_id text unique check (char_length(paystack_event_id) <= 200),
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  check ((amount_minor is null) = (currency is null))
);
create index subscription_billing_events_subscription_idx
  on public.subscription_billing_events (subscription_id, occurred_at);
create trigger subscription_billing_events_no_change
  before update or delete on public.subscription_billing_events
  for each row execute function public.forbid_history_change();

alter table public.subscription_billing_events enable row level security;
create policy "Creatives read their own billing events" on public.subscription_billing_events
  for select to authenticated using (
    exists (select 1 from public.creative_subscriptions s
            where s.id = subscription_id and s.creative_id = (select auth.uid()))
  );
create policy "Admins read every billing event" on public.subscription_billing_events
  for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.subscription_billing_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Capacity enforcement (docs/03 invariant 13)
-- ---------------------------------------------------------------------------

-- Mirrors capacity.ts effectiveCapacity: paid capacity holds while Active and
-- during the past-due grace period; otherwise the free single slot (D-015).
create function public.effective_capacity(
  status public.subscription_status, purchased integer
) returns integer
language sql immutable set search_path = '' as $$
  select case when status in ('ACTIVE', 'PAST_DUE') then purchased else 1 end;
$$;

-- No Service starts using a slot beyond the Creative's capacity. Lowering capacity
-- never deletes or unpublishes here: the server moves excess Services to
-- Subscription Inactive using the Creative's choice or D-016.
create function public.check_service_capacity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sub public.creative_subscriptions;
  allowed integer;
  used integer;
begin
  if new.lifecycle not in ('PUBLISHED', 'UNAVAILABLE')
    or (tg_op = 'UPDATE' and old.lifecycle in ('PUBLISHED', 'UNAVAILABLE')) then
    return new;
  end if;
  -- Serialise publishes for this Creative so two at once can't both take the last slot.
  select * into sub from public.creative_subscriptions where creative_id = new.creative_id for update;
  allowed := case when found then public.effective_capacity(sub.status, sub.published_service_limit)
    else 1 end;
  select count(*) into used from public.services
  where creative_id = new.creative_id and id <> new.id
    and lifecycle in ('PUBLISHED', 'UNAVAILABLE');
  if used >= allowed then
    raise exception using errcode = 'P0001', message = 'NO_CAPACITY',
      detail = 'All published-Service slots are in use. Increase capacity to publish.';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_service_capacity() from public, anon, authenticated;
create trigger services_check_capacity before insert or update of lifecycle on public.services
  for each row execute function public.check_service_capacity();

-- Existing Creatives (created before this migration) get their free subscription.
insert into public.creative_subscriptions (creative_id)
select user_id from public.creative_profiles
on conflict (creative_id) do nothing;
