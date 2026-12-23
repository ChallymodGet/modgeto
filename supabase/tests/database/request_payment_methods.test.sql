-- Phase 8e-2c-1: payment instructions reach only the Request's Client, and only
-- at the payment stage (PAY-003). Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(10);

-- a1 Creative, b1 Client, c1 another signed-in person.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada', 'Designer', 'Hello');
-- Offered (active), offered but switched off, and not offered by the Service.
insert into public.creative_payment_methods (id, creative_id, type, label, instructions, active)
values
  ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-0000000000a1', 'BANK_TRANSFER', 'GTBank', 'Account 0123456789', true),
  ('00000000-0000-0000-0000-00000000aa02', '00000000-0000-0000-0000-0000000000a1', 'PAYPAL', 'PayPal', 'ada@example.com', false),
  ('00000000-0000-0000-0000-00000000aa03', '00000000-0000-0000-0000-0000000000a1', 'BANK_TRANSFER', 'Kuda', 'Account 1111111111', true);
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms');
insert into public.service_payment_methods (service_id, creative_id, payment_method_id)
values
  ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000aa01'),
  ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000aa02');

select public.submit_request('00000000-0000-0000-0000-0000000000b1',
  '00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-00000000f001', 'Bloom & Co',
  'CALCULATED', 'NGN', 20000000, 5000, '{"name":"Logo Design"}',
  '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}', '{"answers":{}}', '{"total":null}',
  '{"content":"Terms","version":1}', '{"bps":5000}');
create function pg_temp.req() returns uuid language sql as $$
  select id from public.requests where idempotency_key = '00000000-0000-0000-0000-00000000f001';
$$;
create function pg_temp.methods() returns setof text language sql as $$
  select label from public.request_payment_methods(pg_temp.req());
$$;

-- Access --------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.request_payment_methods(uuid)', 'execute'),
  'Visitors cannot ask for payment instructions');
select ok(has_function_privilege('authenticated', 'public.request_payment_methods(uuid)', 'execute'),
  'Signed-in people can ask; the function decides');

-- Before the payment stage ---------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is_empty($$ select * from pg_temp.methods() $$, 'A submitted Request shows the Client nothing');
reset role;

select public.accept_request('00000000-0000-0000-0000-0000000000a1', pg_temp.req());
select is((select status::text from public.requests where id = pg_temp.req()), 'AWAITING_COMMITMENT',
  'Accepting with a commitment opens the payment stage');

-- At the payment stage -----------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select results_eq($$ select * from pg_temp.methods() $$, array['GTBank'],
  'The Client sees the active methods the Service offers, and only those');
select is((select instructions from public.request_payment_methods(pg_temp.req())), 'Account 0123456789',
  'With their instructions');
select is_empty($$ select * from public.creative_payment_methods $$,
  'The Creative''s payment methods stay private to the Client otherwise');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is_empty($$ select * from pg_temp.methods() $$, 'Someone else gets nothing');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is_empty($$ select * from pg_temp.methods() $$,
  'The Creative reads their methods from their own settings, not through the Request');
reset role;

-- After the payment stage --------------------------------------------------------------------
select public.close_request('00000000-0000-0000-0000-0000000000b1', 'CLIENT', pg_temp.req(), null);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is_empty($$ select * from pg_temp.methods() $$, 'A withdrawn Request shows nothing');
reset role;

select * from finish();
rollback;
