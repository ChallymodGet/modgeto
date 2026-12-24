-- PRD §29 edge cases not covered elsewhere (Phase 14d-1). Uses the local seed
-- (supabase/seed.sql). Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.person(name text) returns uuid language sql as $$
  select id from public.profiles where email = name || '@example.com';
$$;
create function pg_temp.req(ref text) returns uuid language sql as $$
  select id from public.requests where reference = ref;
$$;
create function pg_temp.status(ref text) returns text language sql as $$
  select status::text from public.requests where reference = ref;
$$;
create function pg_temp.ada_service(life text) returns uuid language sql as $$
  select s.id from public.services s join public.creative_profiles c on c.user_id = s.creative_id
   where c.username = 'ada' and s.lifecycle::text = life limit 1;
$$;
-- Submits as the server would, with minimal snapshots.
create function pg_temp.submit(client uuid, service uuid) returns uuid language sql as $$
  select public.submit_request(client, service, gen_random_uuid(), 'Edge case', 'CALCULATED', 'NGN',
    100000, null, '{"name":"x"}', '{}', '{"answers":{}}', '{"total":null}',
    '{"content":"Terms","version":1}', '{"bps":null}');
$$;

-- A Service that stopped taking Requests before the Client submitted --------------------
select throws_ok($$select pg_temp.submit(pg_temp.person('kemi'), pg_temp.ada_service('UNAVAILABLE'))$$,
  'P0001', 'SERVICE_UNAVAILABLE', 'A Service paused before submission refuses the Request');
select throws_ok($$select pg_temp.submit(pg_temp.person('kemi'), pg_temp.ada_service('ARCHIVED'))$$,
  'P0001', 'SERVICE_UNAVAILABLE', 'An archived Service refuses the Request');
select throws_ok($$select pg_temp.submit(pg_temp.person('kemi'), pg_temp.ada_service('SUBSCRIPTION_INACTIVE'))$$,
  'P0001', 'SERVICE_UNAVAILABLE', 'A Service inactive after a subscription change refuses the Request');
select throws_ok($$select pg_temp.submit(pg_temp.person('kemi'), pg_temp.ada_service('DRAFT'))$$,
  'P0001', 'SERVICE_UNAVAILABLE', 'A Service back in Draft refuses the Request');

-- A suspended Client cannot submit ------------------------------------------------------
update public.profiles set account_status = 'SUSPENDED' where id = pg_temp.person('daniel');
select throws_ok($$select pg_temp.submit(pg_temp.person('daniel'),
    (select s.id from public.services s join public.creative_profiles c on c.user_id = s.creative_id
      where c.username = 'ada' and s.slug = 'brand-identity'))$$,
  'P0001', 'ACCOUNT_NOT_ACTIVE', 'A suspended Client cannot submit a Request');
update public.profiles set account_status = 'ACTIVE' where id = pg_temp.person('daniel');

-- The Creative becomes Unavailable: existing Requests carry on (CLAUDE.md §4) ------------
update public.creative_profiles set availability = 'UNAVAILABLE' where username = 'ada';
select throws_ok($$select pg_temp.submit(pg_temp.person('kemi'),
    (select s.id from public.services s join public.creative_profiles c on c.user_id = s.creative_id
      where c.username = 'ada' and s.slug = 'brand-identity'))$$,
  'P0001', 'SERVICE_UNAVAILABLE', 'An Unavailable Creative takes no new Requests');
select lives_ok($$select public.accept_request(pg_temp.person('ada'), pg_temp.req('MG-1041'))$$,
  'but still accepts a Request already submitted');
select isnt(pg_temp.status('MG-1041'), 'SUBMITTED', 'which moves on');
select lives_ok($$select public.start_project(pg_temp.person('ada'), pg_temp.req('MG-1050'))$$,
  'and still starts a Ready-to-Start Project');

-- The subscription lapses: Requests on a Service made inactive carry on ------------------
select public.end_paid_capacity(s, 'EXPIRED') from public.creative_subscriptions s
 where s.creative_id = pg_temp.person('ada');
set local session_replication_role = replica;
update public.services set lifecycle = 'SUBSCRIPTION_INACTIVE'
 where id = (select service_id from public.requests where reference = 'MG-1042');
set local session_replication_role = origin;
select lives_ok($$select public.accept_request(pg_temp.person('ada'), pg_temp.req('MG-1042'))$$,
  'A Request on a Service made inactive by an expired subscription can still be accepted');
select isnt(pg_temp.status('MG-1042'), 'SUBMITTED', 'and moves on');

select * from finish();
rollback;
