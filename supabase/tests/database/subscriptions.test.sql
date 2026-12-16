-- Phase 8d-1 subscriptions, capacity prices and capacity enforcement (D-001, D-015, D-046).
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(31);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'admin@example.com', '{"full_name":"Support"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000d1');
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello'),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde Bakare', 'Developer', 'Hi');

create function pg_temp.service(n integer, lifecycle public.service_lifecycle) returns void
language sql as $$
  insert into public.services (id, creative_id, name, slug, currency, pricing_mode, lifecycle)
  values (('00000000-0000-0000-0000-00000000500' || n)::uuid, '00000000-0000-0000-0000-0000000000a1',
          'Service ' || n, 'service-' || n, 'NGN', 'FIXED', lifecycle);
$$;
create function pg_temp.set_lifecycle(n integer, lifecycle public.service_lifecycle) returns void
language sql as $$
  update public.services set lifecycle = set_lifecycle.lifecycle
  where id = ('00000000-0000-0000-0000-00000000500' || n)::uuid;
$$;

-- Subscriptions ----------------------------------------------------------------------
select is(
  (select array_agg(status::text || '/' || published_service_limit) from public.creative_subscriptions),
  array['FREE/1', 'FREE/1'], 'Every Creative starts with the free single slot'
);
select throws_ok(
  $$update public.creative_subscriptions set published_service_limit = 3
    where creative_id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'A free subscription has exactly one slot'
);
select throws_ok(
  $$update public.creative_subscriptions set status = 'PAST_DUE', market = 'NG'
    where creative_id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Past due records when it started'
);
select throws_ok(
  $$update public.creative_subscriptions set status = 'ACTIVE', published_service_limit = 3
    where creative_id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'A paid subscription has a market (D-014)'
);

-- Capacity prices (D-001, D-046) ----------------------------------------------------------
select is((select count(*)::int from public.capacity_prices), 20, 'Both markets, 1 to 10 Services');
select is(public.capacity_price_at(1, 'NG'), 0::bigint, 'One Service is free');
select ok(public.capacity_price_at(5, 'NG') < public.capacity_price_at(4, 'NG'),
  '5 Services cost less than 4, on purpose');
select ok(public.capacity_price_at(10, 'INTL') < public.capacity_price_at(9, 'INTL'),
  '10 Services cost less than 9, on purpose');
select is(public.capacity_price_at(10, 'NG'), 1200000::bigint, '10 Services in Nigeria cost NGN 12,000');
select is(public.capacity_price_at(2, 'NG', '2026-01-01'), null::bigint,
  'No price before the approved table took effect');
select throws_ok(
  $$update public.capacity_prices set amount_minor = 1$$, '42501', null, 'Prices are never rewritten'
);
select throws_ok(
  $$delete from public.capacity_prices$$, '42501', null, 'Prices are never deleted'
);

-- Capacity enforcement (docs/03 invariant 13) ------------------------------------------------
select lives_ok($$select pg_temp.service(1, 'PUBLISHED')$$, 'The free slot takes one published Service');
select lives_ok($$select pg_temp.service(2, 'DRAFT')$$, 'Drafts never need capacity');
select throws_ok(
  $$select pg_temp.set_lifecycle(2, 'PUBLISHED')$$,
  'P0001', 'NO_CAPACITY', 'Publishing beyond capacity is blocked'
);
select throws_ok(
  $$select pg_temp.service(3, 'UNAVAILABLE')$$,
  'P0001', 'NO_CAPACITY', 'Unavailable Services use a slot too'
);

update public.creative_subscriptions set status = 'ACTIVE', market = 'NG', published_service_limit = 3,
  current_period_start = now(), current_period_end = now() + interval '1 month'
where creative_id = '00000000-0000-0000-0000-0000000000a1';
select lives_ok($$select pg_temp.set_lifecycle(2, 'PUBLISHED')$$, 'An upgrade frees slots at once (D-015)');
select lives_ok($$select pg_temp.set_lifecycle(1, 'UNAVAILABLE')$$,
  'Moving between Published and Unavailable keeps the same slot');
select lives_ok($$select pg_temp.service(3, 'PUBLISHED')$$, 'The third slot is used');
select throws_ok(
  $$select pg_temp.service(4, 'PUBLISHED')$$, 'P0001', 'NO_CAPACITY', 'A fourth is blocked'
);

select is(
  array[public.effective_capacity('ACTIVE', 3), public.effective_capacity('PAST_DUE', 3),
        public.effective_capacity('EXPIRED', 3), public.effective_capacity('CANCELLED', 3)],
  array[3, 3, 1, 1], 'Paid capacity holds while Active or in the grace period, else one slot'
);
select pg_temp.set_lifecycle(3, 'SUBSCRIPTION_INACTIVE');
update public.creative_subscriptions set status = 'EXPIRED'
where creative_id = '00000000-0000-0000-0000-0000000000a1';
select throws_ok(
  $$select pg_temp.set_lifecycle(3, 'PUBLISHED')$$, 'P0001', 'NO_CAPACITY',
  'An inactive Service cannot come back while over capacity'
);
select is(
  (select count(*)::int from public.services where lifecycle in ('PUBLISHED', 'UNAVAILABLE')),
  2, 'Expiry never unpublishes or deletes by itself'
);

-- Billing events ----------------------------------------------------------------------------
insert into public.subscription_billing_events (subscription_id, type, published_service_limit,
  amount_minor, currency, paystack_reference, paystack_event_id, occurred_at)
select id, 'PAYMENT_SUCCEEDED', 3, 400000, 'NGN', 'ref-1', 'evt-1', now()
from public.creative_subscriptions where creative_id = '00000000-0000-0000-0000-0000000000a1';
select throws_ok(
  $$insert into public.subscription_billing_events (subscription_id, type, published_service_limit, paystack_event_id, occurred_at)
    select id, 'PAYMENT_SUCCEEDED', 3, 'evt-1', now() from public.creative_subscriptions
    where creative_id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23505', null, 'A repeated Paystack webhook is recorded once'
);
select throws_ok(
  $$update public.subscription_billing_events set amount_minor = 1$$, '42501', null,
  'Billing events are never edited'
);

-- Who reads what ------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.creative_subscriptions), 1, 'Creatives read only their subscription');
select is((select count(*)::int from public.subscription_billing_events), 1, 'And their billing events');
select throws_ok(
  $$update public.creative_subscriptions set status = 'ACTIVE'$$, '42501', null,
  'Nobody changes their own subscription directly'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is((select count(*)::int from public.subscription_billing_events), 0, 'Other Creatives read none');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.creative_subscriptions), 2, 'Admins read every subscription');
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.capacity_prices), 20, 'Anyone reads capacity prices');

select * from finish();
rollback;
