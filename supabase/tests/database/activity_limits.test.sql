-- Phase 14a (D-067): Request, message and Draft limits; scheduled deletion of
-- phone-code and rate-limit records; notification links stay on the site.
-- Run with `pnpm db:test` (local Supabase). Function calls run as the server would.
begin;
create extension if not exists pgtap with schema extensions;
truncate auth.users, public.service_categories cascade;
select plan(16);

-- a1: Ada (Creative). b1: Kemi (Client).
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms');

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.key(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000' || n)::uuid;
$$;
create function pg_temp.submit(n text) returns uuid language sql as $$
  select public.submit_request(pg_temp.uid('b1'), '00000000-0000-0000-0000-000000005001', pg_temp.key(n),
    'Bloom & Co', 'CALCULATED', 'NGN', 20000000, 5000,
    '{"name":"Logo Design"}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}',
    '{"answers":{"q1":"Plans"}}', '{"total":null}', '{"content":"Terms","version":1}', '{"bps":null}');
$$;
create function pg_temp.req(n text) returns uuid language sql as $$
  select id from public.requests where idempotency_key = pg_temp.key(n);
$$;

-- Requests: 10 an hour per Client -----------------------------------------------------------
select pg_temp.submit(lpad(g::text, 4, 'f')) from generate_series(1, 10) g;
select is((select count(*)::int from public.requests), 10, 'Kemi submits 10 Requests');
select throws_ok($$select pg_temp.submit('ff11')$$, 'P0001', 'TOO_MANY_REQUESTS',
  'An 11th in the same hour waits');
select is(pg_temp.submit('fff1'), pg_temp.req('fff1'), 'Submitting the same one again returns it, not a refusal');

-- Messages: 20 an hour per person per Request ------------------------------------------------
do $$
begin
  for i in 1..20 loop
    perform public.ask_client(pg_temp.uid('a1'), pg_temp.req('fff1'), 'Question ' || i);
    perform public.reply_to_clarification(pg_temp.uid('b1'), pg_temp.req('fff1'), 'Answer ' || i);
  end loop;
end $$;
select is(public.recent_request_messages(pg_temp.req('fff1'), pg_temp.uid('a1')), 20, 'Ada asks 20 questions');
select throws_ok($$select public.ask_client(pg_temp.uid('a1'), pg_temp.req('fff1'), 'One more')$$, 'P0001',
  'TOO_MANY_MESSAGES', 'A 21st message on that Request waits');
select throws_ok($$select public.send_proposal(pg_temp.uid('a1'), pg_temp.req('fff1'), 'CHANGES', '{}', 'NGN',
  25000000, null, '[]', 25000000, 5000, 7, 'BUSINESS_DAYS', null, null)$$, 'P0001', 'TOO_MANY_MESSAGES',
  'and so does a proposal');
select lives_ok($$select public.ask_client(pg_temp.uid('a1'), pg_temp.req('fff2'), 'Hello')$$,
  'Other Requests are counted separately');

-- Drafts: 20 a day per Creative ------------------------------------------------------------
insert into public.services (creative_id, name, slug, currency, pricing_mode)
select pg_temp.uid('a1'), 'Draft ' || g, 'draft-' || g, 'NGN', 'FIXED' from generate_series(1, 19) g;
select is((select count(*)::int from public.services), 20, 'Ada has made 20 Services today');
select throws_ok($$insert into public.services (creative_id, name, slug, currency, pricing_mode)
  values (pg_temp.uid('a1'), 'Draft 20', 'draft-20', 'NGN', 'FIXED')$$, 'P0001', 'TOO_MANY_DRAFTS',
  'A 21st waits until tomorrow');
update public.services set created_at = now() - interval '25 hours' where slug like 'draft-%';
select lives_ok($$insert into public.services (creative_id, name, slug, currency, pricing_mode)
  values (pg_temp.uid('a1'), 'Draft 20', 'draft-20', 'NGN', 'FIXED')$$, 'and is fine a day later');
select set_config('modgeto.seeding', 'on', true);
select lives_ok($$insert into public.services (creative_id, name, slug, currency, pricing_mode)
  select pg_temp.uid('a1'), 'Seed ' || g, 'seed-' || g, 'NGN', 'FIXED' from generate_series(1, 25) g$$,
  'The local seed isn''t limited');
select set_config('modgeto.seeding', '', true);

-- Scheduled deletion -------------------------------------------------------------------------
insert into public.phone_verifications (user_id, phone, attempts_left, expires_at, created_at)
values (pg_temp.uid('b1'), '+2348012345678', 3, now() - interval '31 days', now() - interval '31 days'),
       (pg_temp.uid('b1'), '+2348012345678', 3, now() + interval '10 minutes', now());
insert into public.action_rate_hits (bucket, key, created_at)
values ('username_check', '203.0.113.9', now() - interval '2 days'), ('username_check', '203.0.113.9', now());
select is(public.delete_expired_records(), '{"phoneCodes": 1, "rateHits": 1, "guestStarts": 0}'::jsonb,
  'Phone codes over 30 days old and rate hits over a day old are deleted');
select is((select count(*)::int from public.phone_verifications) + (select count(*)::int from public.action_rate_hits), 2,
  'Recent ones stay');

-- Notification links -------------------------------------------------------------------------
select throws_ok($$insert into public.notifications (user_id, type, entity_type, entity_id, title, body, href)
  values (pg_temp.uid('b1'), 'RequestSubmitted', 'REQUEST', pg_temp.req('fff1'), 'T', 'B', '/\evil.example')$$, '23514',
  'new row for relation "notifications" violates check constraint "notifications_href_check"',
  'A link starting /\ (another site to browsers) is refused');
select lives_ok($$insert into public.notifications (user_id, type, entity_type, entity_id, title, body, href)
  values (pg_temp.uid('b1'), 'RequestSubmitted', 'REQUEST', pg_temp.req('fff1'), 'T', 'B', '/app/client/requests')$$,
  'Links on the site are fine');

-- Who may call ------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.delete_expired_records()$$, '42501', null, 'People can''t run deletion');
reset role;

select * from finish();
rollback;
