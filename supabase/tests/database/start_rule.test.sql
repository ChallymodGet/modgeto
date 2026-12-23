-- D-050: a waiting payment declaration is answered before Start Project.
-- Run with `pnpm db:test` (local Supabase). Function calls run as the server would.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(9);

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
-- The Service offers the GTBank account the Client pays into (PAY-003).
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

-- Two Requests, each with a 100,000 commitment and two declarations. Confirming
-- the first declaration covers the commitment while the second still waits.
select pg_temp.submit('00000000-0000-0000-0000-00000000f001', 5000);
select pg_temp.submit('00000000-0000-0000-0000-00000000f002', 5000);
select public.accept_request('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f001'));
select public.accept_request('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f002'));
select pg_temp.declare('00000000-0000-0000-0000-00000000f001', 10000000);
select pg_temp.declare('00000000-0000-0000-0000-00000000f001', 2000000);
select pg_temp.declare('00000000-0000-0000-0000-00000000f002', 10000000);
select pg_temp.declare('00000000-0000-0000-0000-00000000f002', 2000000);
select public.confirm_payment('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f001'),
  pg_temp.pending_declaration('00000000-0000-0000-0000-00000000f001'), 10000000);
select public.confirm_payment('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f002'),
  pg_temp.pending_declaration('00000000-0000-0000-0000-00000000f002'), 10000000);

select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'), 'READY_TO_START',
  'The commitment is covered while a second declaration still waits');
select throws_ok(
  $$select public.start_project('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'P0001', 'PAYMENT_AWAITING_ANSWER', 'Start Project waits until every declared payment is answered'
);
select throws_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), null, 100)$$,
  'P0001', 'INVALID_TRANSITION', 'Once Ready to Start, a confirmation must answer a declaration'
);
select lives_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'),
    pg_temp.pending_declaration('00000000-0000-0000-0000-00000000f001'), 2000000)$$,
  'The Creative confirms the waiting declaration at Ready to Start'
);
select is(
  (select confirmed_minor || '/' || pending_declarations || '/' || status::text from public.requests
   where idempotency_key = '00000000-0000-0000-0000-00000000f001'),
  '12000000/0/READY_TO_START', 'The extra amount is recorded and nothing waits'
);
select isnt(
  public.start_project('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f001')),
  null, 'Then the Project starts'
);

select lives_ok(
  $$select public.mark_payment_not_received('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f002'),
    pg_temp.pending_declaration('00000000-0000-0000-0000-00000000f002'), 'Not in the account yet')$$,
  'Or the Creative marks it not received'
);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f002'), 'READY_TO_START',
  'Marking it not received keeps the Request Ready to Start');
select isnt(
  public.start_project('00000000-0000-0000-0000-0000000000a1', pg_temp.req('00000000-0000-0000-0000-00000000f002')),
  null, 'And the Project starts'
);

select * from finish();
rollback;
