-- Phase 8c-2 external payment records and Projects (D-028, D-030, D-048).
-- Run with `pnpm db:test` (local Supabase). Function calls run as the server would.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(44);

-- People, Services and agreed Requests ------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'admin@example.com', '{"full_name":"Support"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000d1');
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello'),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde Bakare', 'Developer', 'Hi');
insert into public.creative_payment_methods (id, creative_id, type, label, instructions)
values
  ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-0000000000a1', 'BANK_TRANSFER', 'GTBank', 'Account 0123456789'),
  ('00000000-0000-0000-0000-00000000cc01', '00000000-0000-0000-0000-0000000000c1', 'BANK_TRANSFER', 'Access', 'Account 9876543210');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms');
-- The Service offers GTBank; Ada's Kuda account is active but not offered (PAY-003).
insert into public.creative_payment_methods (id, creative_id, type, label, instructions)
values ('00000000-0000-0000-0000-00000000aa02', '00000000-0000-0000-0000-0000000000a1', 'BANK_TRANSFER', 'Kuda', 'Account 1111111111');
insert into public.service_payment_methods (service_id, creative_id, payment_method_id)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000aa01');

create function pg_temp.submit(k uuid, bps integer) returns uuid language sql as $$
  select public.submit_request('00000000-0000-0000-0000-0000000000b1',
    '00000000-0000-0000-0000-000000005001', k, 'Bloom & Co', 'CALCULATED', 'NGN', 20000000, bps,
    '{"name":"Logo Design"}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}',
    '{"answers":{}}', '{"total":null}', '{"content":"Terms","version":1}', '{"bps":null}');
$$;
create function pg_temp.req(k uuid) returns uuid language sql as $$
  select id from public.requests where idempotency_key = k;
$$;
create function pg_temp.status(k uuid) returns text language sql as $$
  select status::text || coalesce('/' || awaiting_client_reason::text, '')
  from public.requests where idempotency_key = k;
$$;
create function pg_temp.pending_declaration(k uuid) returns uuid language sql as $$
  select d.id from public.project_payment_declarations d
  join public.requests r on r.id = d.request_id
  where r.idempotency_key = k and d.resolution = 'PENDING' order by d.declared_at limit 1;
$$;
create function pg_temp.declare(k uuid, amount bigint) returns uuid language sql as $$
  select public.declare_payment('00000000-0000-0000-0000-0000000000b1', pg_temp.req(k),
    '00000000-0000-0000-0000-00000000aa01', amount, 'NGN', current_date, 'TRF-1', null);
$$;

-- R1: 50% commitment of 200,000 = 100,000. R2: no commitment. R3: for D-030.
select pg_temp.submit('00000000-0000-0000-0000-00000000f001', 5000);
select pg_temp.submit('00000000-0000-0000-0000-00000000f002', null);
select pg_temp.submit('00000000-0000-0000-0000-00000000f003', 5000);
select public.accept_request('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f001'));
select public.accept_request('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f002'));
select public.accept_request('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f003'));

-- Declarations ---------------------------------------------------------------------
select lives_ok(
  $$select pg_temp.declare('00000000-0000-0000-0000-00000000f001', 5000000)$$,
  'The Client declares a payment'
);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'), 'AWAITING_PAYMENT_CONFIRMATION',
  'A declaration waits for the Creative (D-028)');
select throws_ok(
  $$select public.declare_payment('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), '00000000-0000-0000-0000-00000000cc01',
    100, 'NGN', current_date, null, null)$$,
  'P0001', 'UNKNOWN_PAYMENT_METHOD', 'Only the Creative''s own payment methods can be declared'
);
select throws_ok(
  $$select public.declare_payment('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), '00000000-0000-0000-0000-00000000aa02',
    1000, 'NGN', current_date, null, null)$$,
  'P0001', 'UNKNOWN_PAYMENT_METHOD', 'Only methods the Service offers can be declared');
select throws_ok(
  $$select public.declare_payment('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), '00000000-0000-0000-0000-00000000aa01',
    100, 'USD', current_date, null, null)$$,
  'P0001', 'CURRENCY_MISMATCH', 'Declarations use the Request currency'
);
select throws_ok(
  $$select public.declare_payment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), '00000000-0000-0000-0000-00000000aa01',
    100, 'NGN', current_date, null, null)$$,
  'P0001', 'WRONG_ACTOR', 'Only the Client declares a payment'
);

-- Confirmations: only the Creative, only what was received --------------------------
select throws_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), null, 100)$$,
  'P0001', 'WRONG_ACTOR', 'A Client cannot confirm their own payment'
);
select throws_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), null, 0)$$,
  'P0001', 'INVALID_AMOUNT', 'A confirmation is above zero'
);
select lives_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'),
    pg_temp.pending_declaration('00000000-0000-0000-0000-00000000f001'), 4000000)$$,
  'The Creative confirms the amount actually received, which may differ'
);
select is(
  (select array[r.status::text, r.confirmed_minor::text, d.resolution::text]
   from public.requests r join public.project_payment_declarations d on d.request_id = r.id
   where r.idempotency_key = '00000000-0000-0000-0000-00000000f001'),
  array['PARTIALLY_CONFIRMED', '4000000', 'CONFIRMED'],
  'A partial confirmation counts and resolves the declaration'
);
select throws_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'),
    (select id from public.project_payment_declarations limit 1), 100)$$,
  'P0001', 'NO_PENDING_DECLARATION', 'A declaration is confirmed once'
);

-- Not received (D-028) ------------------------------------------------------------------
select pg_temp.declare('00000000-0000-0000-0000-00000000f001', 6000000);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'), 'AWAITING_PAYMENT_CONFIRMATION',
  'A new declaration after a partial confirmation waits for the Creative');
select throws_ok(
  $$select public.mark_payment_not_received('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'),
    pg_temp.pending_declaration('00000000-0000-0000-0000-00000000f001'), '  ')$$,
  '23514', null, 'Not received needs a note'
);
select lives_ok(
  $$select public.mark_payment_not_received('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'),
    pg_temp.pending_declaration('00000000-0000-0000-0000-00000000f001'), 'Not in my account yet')$$,
  'The Creative marks a payment as not received yet'
);
select is(
  (select array[r.status::text, r.confirmed_minor::text] from public.requests r
   where r.idempotency_key = '00000000-0000-0000-0000-00000000f001'),
  array['PARTIALLY_CONFIRMED', '4000000'], 'Nothing unreceived counts'
);
select throws_ok(
  $$select public.start_project('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'P0001', 'INVALID_TRANSITION', 'A Project cannot start before the commitment is met'
);

-- Undeclared payments and corrections (D-028, D-030) ----------------------------------
select lives_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), null, 6000000)$$,
  'The Creative records a payment that was never declared'
);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'), 'READY_TO_START',
  'Meeting the commitment makes it Ready to Start, never started');
select throws_ok(
  $$select public.record_payment_adjustment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 100, 'Typo')$$,
  'P0001', 'INVALID_AMOUNT', 'A correction reverses, so it is negative'
);
select throws_ok(
  $$select public.record_payment_adjustment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), -10000001, 'Too much')$$,
  'P0001', 'INVALID_AMOUNT', 'A correction cannot exceed the confirmed total'
);
select lives_ok(
  $$select public.record_payment_adjustment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), -1000000, 'Bank reversed part of a transfer')$$,
  'The Creative corrects a confirmed amount with a reason'
);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'), 'PARTIALLY_CONFIRMED',
  'Falling below the commitment leaves Ready to Start');
select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
  pg_temp.req('00000000-0000-0000-0000-00000000f001'), null, 1000000);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'), 'READY_TO_START',
  'And returns once it is met again');

-- An open proposal keeps the Request with the Client (D-030) --------------------------
select pg_temp.declare('00000000-0000-0000-0000-00000000f003', 1000000);
select public.send_proposal('00000000-0000-0000-0000-0000000000a1',
  pg_temp.req('00000000-0000-0000-0000-00000000f003'), 'CHANGES', '{}', 'NGN', 30000000, null,
  '[]', 30000000, 5000, 7, 'BUSINESS_DAYS', 'Adding a mascot', null);
select throws_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f003'),
    pg_temp.pending_declaration('00000000-0000-0000-0000-00000000f003'), 1000000)$$,
  'P0001', 'INVALID_TRANSITION', 'Payments are confirmed outside an open proposal'
);
select public.mark_payment_not_received('00000000-0000-0000-0000-0000000000a1',
  pg_temp.req('00000000-0000-0000-0000-00000000f003'),
  pg_temp.pending_declaration('00000000-0000-0000-0000-00000000f003'), 'Not in my account yet');
select is(pg_temp.status('00000000-0000-0000-0000-00000000f003'), 'AWAITING_CLIENT/CHANGES_PROPOSED',
  'Marking not received keeps an open proposal with the Client');

-- Start Project (docs/03 §50–51, D-030) ------------------------------------------------
update public.profiles set account_status = 'SUSPENDED' where id = '00000000-0000-0000-0000-0000000000b1';
select throws_ok(
  $$select public.start_project('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'P0001', 'ACCOUNT_SUSPENDED', 'A Project cannot start while the Client is suspended'
);
update public.profiles set account_status = 'ACTIVE' where id = '00000000-0000-0000-0000-0000000000b1';
update public.requests set confirmed_minor = confirmed_minor + 1
where idempotency_key = '00000000-0000-0000-0000-00000000f001';
select throws_ok(
  $$select public.start_project('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'P0001', 'NOT_READY', 'Start revalidates against the payment records themselves'
);
update public.requests set confirmed_minor = confirmed_minor - 1
where idempotency_key = '00000000-0000-0000-0000-00000000f001';
select throws_ok(
  $$select public.start_project('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'P0001', 'WRONG_ACTOR', 'Only the Creative starts a Project'
);
select lives_ok(
  $$select public.start_project('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'The Creative starts the Project'
);
select is(
  (select array[p.status::text, r.status::text, p.project_total_minor::text,
                p.total_confirmed_minor::text, p.outstanding_balance_minor::text]
   from public.projects p join public.requests r on r.id = p.request_id
   where r.idempotency_key = '00000000-0000-0000-0000-00000000f001'),
  array['ACTIVE', 'CONVERTED_TO_PROJECT', '20000000', '10000000', '10000000'],
  'The Project captures the payment summary at its start'
);
select is(
  public.start_project('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001')),
  (select id from public.projects limit 1),
  'Starting again returns the same Project'
);
select is((select count(*)::int from public.projects), 1, 'One Request creates one Project');
select throws_ok(
  $$select public.start_project('00000000-0000-0000-0000-0000000000c1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'P0001', 'WRONG_ACTOR', 'Nobody else gets the Project by repeating Start'
);
select throws_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), null, 100)$$,
  'P0001', 'REQUEST_CLOSED', 'No more payment stages after Project Start in V1'
);
select public.start_project('00000000-0000-0000-0000-0000000000a1',
  pg_temp.req('00000000-0000-0000-0000-00000000f002'));
select is(
  (select array[status::text, outstanding_balance_minor::text] from public.projects
   where request_id = pg_temp.req('00000000-0000-0000-0000-00000000f002')),
  array['ACTIVE', '20000000'], 'With no commitment, a Project starts with the full balance outstanding'
);

-- Close Project -------------------------------------------------------------------------
select throws_ok(
  $$select public.close_project('00000000-0000-0000-0000-0000000000b1',
    (select id from public.projects where request_id = pg_temp.req('00000000-0000-0000-0000-00000000f001')))$$,
  'P0001', 'WRONG_ACTOR', 'Only the Creative closes a Project'
);
select lives_ok(
  $$select public.close_project('00000000-0000-0000-0000-0000000000a1',
    (select id from public.projects where request_id = pg_temp.req('00000000-0000-0000-0000-00000000f001')))$$,
  'The Creative closes the Project'
);
select throws_ok(
  $$select public.close_project('00000000-0000-0000-0000-0000000000a1',
    (select id from public.projects where request_id = pg_temp.req('00000000-0000-0000-0000-00000000f001')))$$,
  'P0001', 'INVALID_TRANSITION', 'Only an Active Project can be closed'
);

-- History ----------------------------------------------------------------------------------
select throws_ok(
  $$update public.projects set project_total_minor = 1$$, '42501', null, 'A Project keeps what was agreed'
);
select throws_ok(
  $$delete from public.project_payment_confirmations$$, '42501', null, 'Confirmations are never removed'
);

-- Who reads what ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.projects), 2, 'The Client reads their Projects');
select throws_ok(
  $$insert into public.project_payment_confirmations (request_id, creative_id, confirmed_amount_minor, currency)
    values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000b1', 1, 'NGN')$$,
  '42501', null, 'Nobody records payments directly (D-048)'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is(
  (select count(*)::int from public.project_payment_declarations)
    + (select count(*)::int from public.projects),
  0, 'Other people read no payment records or Projects'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.project_payment_confirmations), 3,
  'Admins read every payment record');

select * from finish();
rollback;
