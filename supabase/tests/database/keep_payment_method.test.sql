-- A Creative keeps a payment method while Clients need one (PRD §29, D-070).
-- Uses the local seed (supabase/seed.sql). Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create temp table ada as select user_id as id from public.creative_profiles where username = 'ada';
grant select on ada to authenticated;
-- Ada's methods: the bank transfer every live Service offers, and PayPal.
create function pg_temp.method(name text, is_active boolean = true) returns jsonb language sql as $$
  select jsonb_build_object('id', m.id, 'type', m.type, 'label', m.label,
    'instructions', m.instructions, 'active', is_active)
    from public.creative_payment_methods m where m.creative_id = (select id from ada) and m.label = name;
$$;
create temp table methods as select pg_temp.method('Bank transfer (Naira)') as bank,
  pg_temp.method('PayPal') as paypal, pg_temp.method('Bank transfer (Naira)', false) as bank_paused;
grant select on methods to authenticated;

select ok(not has_function_privilege('anon', 'public.services_needing_payment_method(uuid)', 'execute'),
  'Visitors cannot ask which Services need a method');

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from ada), 'role', 'authenticated')::text, true);
select is((select count(*)::int from public.services_needing_payment_method((select id from ada))), 0,
  'Ada starts with every Service covered');
select is((select count(*)::int from public.services_needing_payment_method(
    (select user_id from public.creative_profiles where username = 'tunde'))), 0,
  'Nobody can ask about another Creative''s Services');

select throws_ok($$select public.set_creative_payment_methods('[]')$$,
  'P0001', 'PAYMENT_METHOD_NEEDED', 'Removing every method is refused while live Services ask for a commitment');
select throws_ok($$select public.set_creative_payment_methods(
    jsonb_build_array((select paypal from methods)))$$,
  'P0001', 'PAYMENT_METHOD_NEEDED', 'Removing the only method a commitment Service offers is refused');
select throws_ok($$select public.set_creative_payment_methods(
    jsonb_build_array((select bank_paused from methods), (select paypal from methods)))$$,
  'P0001', 'PAYMENT_METHOD_NEEDED', 'So is pausing it');
select is((select count(*)::int from public.creative_payment_methods where creative_id = (select id from ada) and active), 2,
  'and nothing changed');
select lives_ok($$select public.set_creative_payment_methods(
    jsonb_build_array((select bank from methods)))$$,
  'A method other Services don''t rely on can go');

-- An open Request at the payment stage still needs its Service's method.
reset role;
update public.services set commitment_mode = 'NONE', commitment_bps = null
 where creative_id = (select id from ada) and commitment_mode <> 'NONE';
set local role authenticated;
select throws_ok($$select public.set_creative_payment_methods('[]')$$,
  'P0001', 'PAYMENT_METHOD_NEEDED', 'A Client at the payment stage still needs a method, whatever the Service asks now');

-- An older gap never blocks other saves.
reset role;
update public.requests set status = 'READY_TO_START'
 where creative_id = (select id from ada)
   and status in ('AWAITING_COMMITMENT', 'AWAITING_PAYMENT_CONFIRMATION', 'PARTIALLY_CONFIRMED');
set local session_replication_role = replica;
update public.services set commitment_mode = 'CUSTOM', commitment_bps = 5000
 where creative_id = (select id from ada) and slug = 'brand-identity';
delete from public.service_payment_methods
 where service_id = (select id from public.services where creative_id = (select id from ada) and slug = 'brand-identity');
set local session_replication_role = origin;
set local role authenticated;
select lives_ok($$select public.set_creative_payment_methods(
    jsonb_build_array((select bank from methods)))$$,
  'A Service that already had no method doesn''t block fixing another one');

select * from finish();
rollback;
