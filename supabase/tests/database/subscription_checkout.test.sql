-- Phase 12a paying for capacity (D-065, D-001, D-014, D-015, D-051).
-- Run with `pnpm db:test` (local Supabase). Function calls run as the server would.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(35);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello'),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde Bakare', 'Developer', 'Hi');
-- Ada: one live Service (the free slot) and two inactive for lack of capacity.
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values
  ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1', 'Logo', 'logo', 'NGN', 'FIXED', 100, 'PUBLISHED', now() - interval '30 days', 'T'),
  ('00000000-0000-0000-0000-000000005002', '00000000-0000-0000-0000-0000000000a1', 'Brand', 'brand', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '20 days', 'T'),
  ('00000000-0000-0000-0000-000000005003', '00000000-0000-0000-0000-0000000000a1', 'Web', 'web', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '10 days', 'T');
update public.services set lifecycle = 'SUBSCRIPTION_INACTIVE'
 where id in ('00000000-0000-0000-0000-000000005002', '00000000-0000-0000-0000-000000005003');

create function pg_temp.ref(n text) returns text language sql as $$
  select 'mgs_' || lpad(n, 32, '0');
$$;
create function pg_temp.sub(u text) returns text language sql as $$
  select status || '/' || published_service_limit || '/' || coalesce(market::text, '-')
  from public.creative_subscriptions where creative_id = ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.start(u text, target int, market text, amount bigint, n text) returns text language sql as $$
  select public.start_checkout(('00000000-0000-0000-0000-0000000000' || u)::uuid, target,
    market::public.subscription_market, amount, pg_temp.ref(n))::text;
$$;
create function pg_temp.pay(n text, amount bigint, currency text default 'NGN', ev text default null) returns text language sql as $$
  select public.complete_checkout(pg_temp.ref(n), amount, currency, now(), ev, 'CUS_ada',
    '{"authorization_code":"AUTH_abc123","brand":"visa","last4":"4081","exp_month":"12","exp_year":"2030","reusable":true}');
$$;
create function pg_temp.co(n text) returns text language sql as $$
  select status::text from public.subscription_checkouts where reference = pg_temp.ref(n);
$$;

-- Starting ------------------------------------------------------------------------------
select is(pg_temp.sub('a1'), 'FREE/1/-', 'Ada starts on the free capacity');
select throws_ok($$select pg_temp.start('a1', 3, 'NG', 300000, '1')$$, 'P0001', 'PRICE_CHANGED',
  'The amount must be the D-001 price');
select throws_ok($$select pg_temp.start('a1', 1, 'NG', 0, '1')$$, 'P0001', 'INVALID_CAPACITY',
  'Only 2 to 10 Services are paid for');
select throws_ok($$select pg_temp.start('a1', 3, 'NG', 400000, 'zz')$$, '23514', null,
  'References are ours and well formed');
select is(pg_temp.start('a1', 3, 'NG', 400000, '1'), 'UPGRADE', 'Ada starts paying ₦4,000 for 3 Services');
select is(pg_temp.co('1'), 'PENDING', 'and the checkout waits for Paystack');
select is(pg_temp.sub('a1'), 'FREE/1/-', 'Starting changes nothing yet');
select is(pg_temp.start('a1', 5, 'NG', 500000, '2'), 'UPGRADE', 'Starting again');
select is(pg_temp.co('1'), 'SUPERSEDED', 'replaces the unpaid checkout');

-- Paid -----------------------------------------------------------------------------------
select is(pg_temp.pay('2', 400000), 'MISMATCH', 'A different amount changes nothing');
select is(pg_temp.sub('a1'), 'FREE/1/-', 'so capacity stays the same');
select is(pg_temp.pay('2', 500000), 'MISMATCH', 'and that checkout stays held for support');
select is(pg_temp.start('a1', 5, 'NG', 500000, '3'), 'UPGRADE', 'A new checkout');
select is(pg_temp.pay('3', 500000, 'USD'), 'MISMATCH', 'Another currency changes nothing');
select is(pg_temp.start('a1', 5, 'NG', 500000, '4'), 'UPGRADE', 'Another checkout');
select is(pg_temp.pay('4', 500000, 'NGN', 'evt_4'), 'APPLIED', 'Paystack confirms ₦5,000');
select is(pg_temp.sub('a1'), 'ACTIVE/5/NG', 'Ada now has 5 Services, billed in Nigeria');
select is(pg_temp.pay('4', 500000, 'NGN', 'evt_4'), 'ALREADY', 'The same payment again changes nothing');
select is((select count(*)::int from public.subscription_billing_events), 1, 'and is recorded once');
select is((select type::text || '/' || amount_minor || '/' || currency from public.subscription_billing_events),
  'SUBSCRIPTION_CREATED/500000/NGN', 'The first payment creates the subscription');
select ok((select current_period_end = current_period_start + interval '1 month'
             from public.creative_subscriptions where creative_id = '00000000-0000-0000-0000-0000000000a1'),
  'A monthly period starts today');
select is((select string_agg(lifecycle::text, ',' order by name) from public.services
            where creative_id = '00000000-0000-0000-0000-0000000000a1'),
  'PUBLISHED,PUBLISHED,PUBLISHED', 'Inactive Services come back into the new capacity');
select is((select card_brand || ' ' || card_last4 || ' ' || card_expires from public.creative_subscriptions
            where creative_id = '00000000-0000-0000-0000-0000000000a1'),
  'visa 4081 12/2030', 'The card is shown as brand and last four digits');
select is((select authorization_code from public.subscription_payment_authorizations), 'AUTH_abc123',
  'and kept for renewals');
select is(pg_temp.pay('1', 400000), 'APPLIED', 'An older checkout paid after all still counts');
select is(pg_temp.sub('a1'), 'ACTIVE/3/NG', 'at what it paid for');

-- Later changes -----------------------------------------------------------------------------
select throws_ok($$select pg_temp.start('a1', 3, 'NG', 400000, '5')$$, 'P0001', 'NOT_A_PAYMENT',
  'Paying for the same or a smaller capacity isn''t a payment');
select throws_ok($$select pg_temp.start('a1', 4, 'INTL', 600, '5')$$, 'P0001', 'MARKET_LOCKED',
  'The billing market is chosen once (D-014)');
update public.creative_subscriptions set status = 'PAST_DUE', past_due_since = now()
 where creative_id = '00000000-0000-0000-0000-0000000000a1';
select throws_ok($$select pg_temp.start('a1', 4, 'NG', 600000, '6')$$, 'P0001', 'NOT_A_PAYMENT',
  'Past due must be recovered first (D-051)');
select is(pg_temp.start('a1', 3, 'NG', 400000, '7'), 'RECOVER', 'Recovering pays the same capacity');
select pg_temp.pay('7', 400000);
-- Counted forwards, as the period is set: "end minus a month" isn't the start
-- when the month is short (29 Jan + 1 month = 28 Feb).
select ok((select status = 'ACTIVE' and current_period_end = current_period_start + interval '1 month'
           from public.creative_subscriptions where creative_id = '00000000-0000-0000-0000-0000000000a1'),
  'and is active again');

-- Too many starts in an hour ---------------------------------------------------------------
insert into public.subscription_checkouts (subscription_id, creative_id, reference, reason,
  published_service_limit, market, amount_minor, currency, status)
select s.id, s.creative_id, pg_temp.ref('9' || g), 'UPGRADE', 2, 'NG', 200000, 'NGN', 'FAILED'
  from public.creative_subscriptions s, generate_series(1, 10) g
 where s.creative_id = '00000000-0000-0000-0000-0000000000c1';
select throws_ok($$select pg_temp.start('c1', 2, 'NG', 200000, '99')$$, 'P0001', 'TOO_MANY_CHECKOUTS',
  'Starting payments is capped per hour');

-- Suspended, and who may call ---------------------------------------------------------------
update public.profiles set account_status = 'SUSPENDED' where id = '00000000-0000-0000-0000-0000000000c1';
select throws_ok($$select pg_temp.start('c1', 2, 'NG', 200000, '8')$$, 'P0001', 'ACCOUNT_SUSPENDED',
  'A suspended account can''t pay for capacity');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.complete_checkout('mgs_x', 1, 'NGN', now())$$, '42501', null,
  'People can''t apply payments');
select throws_ok($$select count(*) from public.subscription_payment_authorizations$$, '42501', null,
  'or read saved card authorizations');
reset role;

select * from finish();
rollback;
