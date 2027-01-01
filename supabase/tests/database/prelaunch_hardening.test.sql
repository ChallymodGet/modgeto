-- Pre-launch hardening (D-082): proposal totals must add up, a reused
-- submission key never returns another Service's Request, and a waiting
-- declaration can be confirmed while the Request waits for final terms.
-- Run with `pnpm db:test` (local Supabase). Function calls run as the server would.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello');
insert into public.creative_payment_methods (id, creative_id, type, label, instructions)
values ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-0000000000a1',
        'BANK_TRANSFER', 'GTBank', 'Account 0123456789');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms'),
       ('00000000-0000-0000-0000-000000005002', '00000000-0000-0000-0000-0000000000a1',
        'Brand Guide', 'guide', 'NGN', 'FIXED', 20000000, 'DRAFT', null, 'Terms');
insert into public.service_payment_methods (service_id, creative_id, payment_method_id)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        '00000000-0000-0000-0000-00000000aa01');

create function pg_temp.submit(k uuid, service uuid) returns uuid language sql as $$
  select public.submit_request('00000000-0000-0000-0000-0000000000b1', service, k, 'Bloom & Co',
    'CALCULATED', 'NGN', 20000000, 5000,
    '{"name":"Logo Design"}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}',
    '{"answers":{}}', '{"total":null}', '{"content":"Terms","version":1}', '{"bps":null}');
$$;
create function pg_temp.req(k uuid) returns uuid language sql as $$
  select id from public.requests where idempotency_key = k;
$$;
create function pg_temp.propose(total bigint, discount jsonb, charges jsonb) returns uuid language sql as $$
  select public.send_proposal('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'CHANGES', '{}', 'NGN', 20000000, discount,
    charges, total, 5000, 7, 'BUSINESS_DAYS', 'Updated scope', null);
$$;

-- Price modifiers -----------------------------------------------------------------
select is(public.modifier_amount(20000000, '{"kind":"PERCENT","bps":750}'), 1500000::bigint,
  'A percentage is basis points of the base');
select is(public.modifier_amount(333, '{"kind":"PERCENT","bps":5000}'), 167::bigint,
  'Percentages round half up');
select is(public.modifier_amount(20000000, '{"kind":"FIXED","amountMinor":{"$minor":"250000"}}'),
  250000::bigint, 'A fixed amount is itself');
select is(public.modifier_amount(100, '{"kind":"PERCENT","bps":20000}'), null::bigint,
  'More than 100% is not a modifier');
select is(public.modifier_amount(100, '{"kind":"OTHER"}'), null::bigint, 'Unknown kinds are refused');

-- Proposal totals -----------------------------------------------------------------
select pg_temp.submit('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-000000005001');
select public.accept_request('00000000-0000-0000-0000-0000000000a1',
  pg_temp.req('00000000-0000-0000-0000-00000000f001'));
-- The Client declares a payment before any proposal is sent.
select public.declare_payment('00000000-0000-0000-0000-0000000000b1',
  pg_temp.req('00000000-0000-0000-0000-00000000f001'), '00000000-0000-0000-0000-00000000aa01',
  5000000, 'NGN', current_date, 'TRF-1', null);

select throws_ok($$ select pg_temp.propose(19000000, null, '[]') $$, 'P0001', 'BAD_TOTAL',
  'A total that isn''t the subtotal is refused');
select throws_ok(
  $$ select pg_temp.propose(0, '{"label":"Too much","modifier":{"kind":"FIXED","amountMinor":{"$minor":"30000000"}}}', '[]') $$,
  'P0001', 'BAD_TOTAL', 'A discount above the subtotal is refused');
-- 200,000 less 10% = 180,000; plus 7.5% VAT on 180,000 = 13,500; total 193,500.
select lives_ok(
  $$ select pg_temp.propose(19350000,
       '{"label":"Returning Client","modifier":{"kind":"PERCENT","bps":1000}}',
       '[{"id":"vat","label":"VAT","modifier":{"kind":"PERCENT","bps":750}}]') $$,
  'Charges on the discounted amount add up');
select throws_ok(
  $$ select pg_temp.propose(19500000,
       '{"label":"Returning Client","modifier":{"kind":"PERCENT","bps":1000}}',
       '[{"id":"vat","label":"VAT","modifier":{"kind":"PERCENT","bps":750}}]') $$,
  'P0001', 'BAD_TOTAL', 'Charges on the undiscounted amount don''t');

-- Reused submission keys ----------------------------------------------------------
select is(pg_temp.submit('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-000000005001'),
  pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'The same submission again returns its Request');
select throws_ok(
  $$ select pg_temp.submit('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-000000005002') $$,
  'P0001', 'KEY_REUSED', 'A key from another Service''s submission is refused');
select is((select count(*)::int from public.requests), 1, 'No second Request was made');

-- Confirming while waiting for terms ----------------------------------------------
-- The declaration made before the proposals still waits; the proposal is now
-- accepted, so final terms need accepting.
select public.accept_proposal('00000000-0000-0000-0000-0000000000b1',
  pg_temp.req('00000000-0000-0000-0000-00000000f001'),
  (select id from public.commercial_proposals where status = 'PROPOSED'));
select is((select status::text from public.requests), 'AWAITING_TERMS',
  'After the accepted proposal the Request waits for final terms');
select lives_ok(
  $$ select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
       pg_temp.req('00000000-0000-0000-0000-00000000f001'),
       (select id from public.project_payment_declarations where resolution = 'PENDING'), 5000000) $$,
  'The Creative confirms the waiting declaration meanwhile');
select is((select status::text || '/' || confirmed_minor || '/' || pending_declarations from public.requests),
  'AWAITING_TERMS/5000000/0', 'The amount is recorded and the Request still waits for terms');
select throws_ok(
  $$ select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
       pg_temp.req('00000000-0000-0000-0000-00000000f001'), null, 100) $$,
  'P0001', 'INVALID_TRANSITION', 'Without a waiting declaration, confirming waits for terms');

select * from finish();
rollback;
