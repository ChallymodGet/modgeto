-- Phase 11b sending queued emails (D-064): one sender per job, retries after
-- 1 min, 5 min, 30 min, 2 h and 6 h, then given up; unwanted jobs skipped.
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(21);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false);

create function pg_temp.job(k text, u text, sw text default 'RequestSubmitted') returns uuid language sql as $$
  insert into public.email_delivery_jobs (user_id, to_email, template, payload, idempotency_key)
  values (('00000000-0000-0000-0000-0000000000' || u)::uuid, 'old@example.com', 'RequestSubmitted',
          jsonb_build_object('title', 'New Project Request', 'switch', sw), k)
  returning id;
$$;
create function pg_temp.st(k text) returns text language sql as $$
  select status::text || '/' || attempts from public.email_delivery_jobs where idempotency_key = k;
$$;
-- Moves a job's next try into the past, as if time had passed.
create function pg_temp.due(k text) returns void language sql as $$
  update public.email_delivery_jobs set next_attempt_at = now() - interval '1 second' where idempotency_key = k;
$$;
create function pg_temp.wait(k text) returns interval language sql as $$
  select date_trunc('second', next_attempt_at - now() + interval '500 milliseconds')
  from public.email_delivery_jobs where idempotency_key = k;
$$;
create function pg_temp.id(k text) returns uuid language sql as $$
  select id from public.email_delivery_jobs where idempotency_key = k;
$$;

select pg_temp.job('one', 'a1');
select pg_temp.job('two', 'b1');

-- Claiming -------------------------------------------------------------------------
select is((select string_agg(to_email || ':' || coalesce(first_name, '-') || ':' || attempts, ',' order by to_email)
           from public.claim_email_jobs(10)),
  'ada@example.com:Ada:1,kemi@example.com:Kemi:1',
  'Due jobs go to the account''s current address, with a first name for the greeting');
select is(pg_temp.st('one'), 'SENDING/1', 'A claimed job is held');
select is((select count(*)::int from public.claim_email_jobs(10)), 0, 'and no other sender gets it');
select is(pg_temp.wait('one'), interval '5 minutes', 'for five minutes, longer than a batch can take');
select throws_ok($$select * from public.claim_email_jobs(0)$$, 'P0001', 'INVALID_LIMIT', 'Batches are bounded');

-- A job the sender didn't reach goes back without using a try.
select pg_temp.job('later', 'a1');
select count(*) from public.claim_email_jobs(10);
select public.release_email_job(pg_temp.id('later'));
select is(pg_temp.st('later') || '/' || (select next_attempt_at <= now() from public.email_delivery_jobs where idempotency_key = 'later'),
  'PENDING/0/true', 'An untried job is handed back at once, without using a try');
delete from public.email_delivery_jobs where idempotency_key = 'later';

-- Sent ----------------------------------------------------------------------------------
select is(public.finish_email_job(pg_temp.id('one'), true), 'SENT', 'A sent email is recorded');
select isnt((select sent_at from public.email_delivery_jobs where idempotency_key = 'one'), null, 'with when');
select is(public.finish_email_job(pg_temp.id('one'), false, 'late'), null,
  'A late answer can''t change a finished job');

-- Retries ---------------------------------------------------------------------------------
select is(public.finish_email_job(pg_temp.id('two'), false, 'Brevo 503'), 'PENDING', 'A failure that may pass is retried');
select is(pg_temp.wait('two'), interval '1 minute', 'first after a minute');
select is((select count(*)::int from public.claim_email_jobs(10)), 0, 'and not before');
select pg_temp.due('two'); select count(*) from public.claim_email_jobs(10);
select public.finish_email_job(pg_temp.id('two'), false, 'Brevo 503');
select is(pg_temp.wait('two'), interval '5 minutes', 'then 5 minutes');
select pg_temp.due('two'); select count(*) from public.claim_email_jobs(10);
select public.finish_email_job(pg_temp.id('two'), false, 'Brevo 503');
select is(pg_temp.wait('two'), interval '30 minutes', 'then 30 minutes');
select pg_temp.due('two'); select count(*) from public.claim_email_jobs(10);
select public.finish_email_job(pg_temp.id('two'), false, 'Brevo 503');
select is(pg_temp.wait('two'), interval '2 hours', 'then 2 hours');
select pg_temp.due('two'); select count(*) from public.claim_email_jobs(10);
select public.finish_email_job(pg_temp.id('two'), false, 'Brevo 503');
select is(pg_temp.wait('two'), interval '6 hours', 'then 6 hours');
select pg_temp.due('two'); select count(*) from public.claim_email_jobs(10);
select is(public.finish_email_job(pg_temp.id('two'), false, 'Brevo 503'), 'FAILED',
  'and the sixth failure gives up');

-- Errors that won't pass, and a sender that stopped --------------------------------------
select pg_temp.job('bad', 'a1');
select count(*) from public.claim_email_jobs(10);
select is(public.finish_email_job(pg_temp.id('bad'), false, 'Brevo 400: invalid email', true), 'FAILED',
  'A message Brevo will never take fails at once');
select pg_temp.job('crash', 'a1');
select count(*) from public.claim_email_jobs(10);
update public.email_delivery_jobs set attempts = 6, next_attempt_at = now() - interval '1 second'
 where idempotency_key = 'crash';
select count(*) from public.claim_email_jobs(10);
select is(pg_temp.st('crash'), 'FAILED/6', 'A last try whose sender stopped is given up');

-- No longer wanted ------------------------------------------------------------------------
select pg_temp.job('off', 'b1', 'PaymentConfirmed');
insert into public.notification_email_preferences (user_id, event_type, email_enabled)
values ('00000000-0000-0000-0000-0000000000b1', 'PaymentConfirmed', false);
select count(*) from public.claim_email_jobs(10);
select is(pg_temp.st('off'), 'SKIPPED/0', 'An email turned off after it was queued isn''t sent');

-- Only the server ------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select * from public.claim_email_jobs(10)$$, '42501', null, 'People can''t claim email jobs');
reset role;

select * from finish();
rollback;
