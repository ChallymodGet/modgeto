-- Admin Insights (D-081): Admins only, totals only, the period respected,
-- and schedule runs noted by the server alone. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
truncate public.analytics_events, public.page_view_counts, public.email_delivery_jobs,
  public.action_rate_hits, public.job_runs;
select plan(29);

-- b1: Admin. a1, d1: Creatives. c1: Client.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000b1', 'admin@example.com', '{"full_name":"Admin"}', now(), false),
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'bisi@example.com', '{"full_name":"Bisi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}', now(), false);
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000b1');
update public.profiles set email_verified_at = now(), phone = '+2348000000001', phone_verified_at = now()
 where id = '00000000-0000-0000-0000-0000000000a1';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada', 'Designer', 'Hello'),
       ('00000000-0000-0000-0000-0000000000d1', 'bisi', 'Bisi', 'Developer', 'Hello');

-- Creating the accounts above recorded their own sign-ups; start the events from nothing.
truncate public.analytics_events;

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.ev(name text, who text, at timestamptz, props jsonb default '{}')
returns void language sql as $$
  insert into public.analytics_events (event_name, user_id, properties, occurred_at)
  values (name, case when who is null then null else pg_temp.uid(who) end, props, at);
$$;

-- In the last 30 days: Ada signs up, verifies and publishes 2 days later; Bisi
-- signs up only. Forty days ago: an old sign-up, outside 30 but inside 90.
select pg_temp.ev('signup', 'a1', now() - interval '5 days');
select pg_temp.ev('email_verified', 'a1', now() - interval '5 days');
select pg_temp.ev('service_published', 'a1', now() - interval '3 days');
select pg_temp.ev('service_published', 'a1', now() - interval '2 days');
select pg_temp.ev('signup', 'd1', now() - interval '1 hour');
select pg_temp.ev('signup', 'c1', now() - interval '40 days');
-- One Request goes from submission to a started Project in 2 days; another is only submitted.
select pg_temp.ev('request_submitted', 'c1', now() - interval '4 days',
  '{"request_id":"r1","creative_id":"00000000-0000-0000-0000-0000000000a1"}');
select pg_temp.ev('creative_reviewed', 'a1', now() - interval '4 days', '{"request_id":"r1"}');
select pg_temp.ev('creative_reviewed', 'a1', now() - interval '4 days', '{"request_id":"r1"}');
select pg_temp.ev('project_started', 'a1', now() - interval '2 days', '{"request_id":"r1"}');
select pg_temp.ev('request_submitted', 'c1', now() - interval '1 day',
  '{"request_id":"r2","creative_id":"00000000-0000-0000-0000-0000000000a1"}');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', pg_temp.uid('a1'), 'Logo Design', 'logo', 'NGN', 'FIXED',
        20000000, 'PUBLISHED', now(), 'Terms');
insert into public.page_view_counts (day, creative_id, service_id, views)
values ((now() at time zone 'utc')::date, pg_temp.uid('a1'), null, 30),
       ((now() at time zone 'utc')::date, pg_temp.uid('a1'), '00000000-0000-0000-0000-000000005001', 20),
       ((now() at time zone 'utc')::date - 60, pg_temp.uid('a1'), '00000000-0000-0000-0000-000000005001', 500);
insert into public.email_delivery_jobs (to_email, template, idempotency_key, status)
values ('ada@example.com', 'request_submitted', 'k1', 'FAILED'),
       ('ada@example.com', 'request_submitted', 'k2', 'PENDING');
insert into public.action_rate_hits (bucket, key) values ('auth_sign_in_ip', 'x'), ('auth_sign_in_ip', 'y');

-- Who may call what -------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.admin_insights(integer)', 'execute'),
  'Visitors can''t ask for insights');
select ok(not has_function_privilege('authenticated', 'public.note_job_run(text,boolean)', 'execute'),
  'People can''t note schedule runs');
select ok(has_function_privilege('service_role', 'public.note_job_run(text,boolean)', 'execute'),
  'The server notes schedule runs');
select ok(not has_table_privilege('authenticated', 'public.job_runs', 'select'),
  'People can''t read schedule runs directly');

-- Schedule runs -----------------------------------------------------------------------
select public.note_job_run('billing', true);
select public.note_job_run('billing', false);
select is((select last_ok from public.job_runs where job = 'billing'), false, 'The latest run is kept');
select isnt((select last_ok_at from public.job_runs where job = 'billing'), null,
  'The last success is remembered after a failure');
select throws_ok($$ select public.note_job_run('unknown', true) $$, '23514', null,
  'Only known schedules are noted');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$ select public.admin_insights(30) $$, '42501', 'NOT_ADMIN',
  'A Creative can''t see insights');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$ select public.admin_insights(14) $$, '22023', 'BAD_PERIOD',
  'Only 7, 30 or 90 days');

create temp table r30 as select public.admin_insights(30) as j;
create temp table r90 as select public.admin_insights(90) as j;

-- Growth ------------------------------------------------------------------------------
select is((select jsonb_array_length(j->'series') from r30), 30, 'One point per day for 30 days');
select is((select (j->'series'->-1->>'day')::date from r30), (now() at time zone 'utc')::date,
  'The last point is today');
select is((select sum((p->>'signups')::int) from r30, jsonb_array_elements(j->'series') p)::int, 2,
  'Two sign-ups in the last 30 days');
select is((select sum((p->>'signups')::int) from r90, jsonb_array_elements(j->'series') p)::int, 3,
  'Three in the last 90');
select is((select (j->'series'->-1->>'views')::int from r30), 50, 'Today''s views are summed');

-- Funnels -----------------------------------------------------------------------------
select is((select j->'funnels'->'creative'->>0 from r30), '2', 'Signed up: 2 people');
select is((select j->'funnels'->'creative'->>5 from r30), '1',
  'Published: 1 person, though they published twice');
select is((select j->'funnels'->'client'->>0 from r30), '30', 'Profile views');
select is((select j->'funnels'->'client'->>1 from r30), '20', 'Service views in the period only');
select is((select j->'funnels'->'commercial'->>1 from r30), '1',
  'Creative reviewed: each Request once');
select is((select j->'funnels'->'commercial'->>6 from r30), '1', 'One Project started');

-- Metrics -----------------------------------------------------------------------------
select is((select j->'metrics'->'activation' from r30), '{"numerator": 1, "denominator": 2}'::jsonb,
  'Activation: 1 of the 2 who signed up has published');
select is((select j->'metrics'->'projectStart' from r30), '{"numerator": 1, "denominator": 2}'::jsonb,
  'Project start: 1 of 2 Requests');
select is((select (j->'metrics'->>'timeToFirstServiceSeconds')::bigint from r30), 172800::bigint,
  'Time to first Service: from sign-up to the first publish');
select is((select (j->'metrics'->>'submissionToStartSeconds')::bigint from r30), 172800::bigint,
  'Submission to start: 2 days');
select is((select j->'metrics'->'paid' from r30), '{"numerator": 0, "denominator": 2}'::jsonb,
  'Free-to-paid: no paid Creatives');

-- Totals and health -------------------------------------------------------------------
select is((select (j->'totals'->>'verified')::int from r30), 1, 'One fully verified account');
select is((select (j->'health'->'email'->>'failed')::int from r30), 1, 'The failed email is counted');
select is((select j->'health'->'limits' from r30),
  '[{"hits": 2, "bucket": "auth_sign_in_ip"}]'::jsonb, 'Rate-limit records by kind only');
select ok((select j::text not like '%@%' and j::text not like '%Ada%' from r30),
  'No email addresses or names leave the function');

select * from finish();
rollback;
