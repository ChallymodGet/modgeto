-- Phase 15g (D-079): daily view counts with nothing about the visitor, draft
-- steps raised by the draft, and reported steps recorded once each against
-- the person's own records. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
truncate public.analytics_events;
select plan(27);

-- a1: Creative. c1: Client. d1: another Creative.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'bisi@example.com', '{"full_name":"Bisi"}', now(), false);
update public.profiles set account_status = 'ACTIVE', email_verified_at = now(),
  phone = '+2348000000001', phone_verified_at = now() where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set account_status = 'ACTIVE'
 where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1');
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada', 'Designer', 'Hello'),
       ('00000000-0000-0000-0000-0000000000d1', 'bisi', 'Bisi', 'Developer', 'Hello');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms'),
       ('00000000-0000-0000-0000-000000005002', '00000000-0000-0000-0000-0000000000a1',
        'Draft', 'draft', 'NGN', 'FIXED', 20000000, 'DRAFT', null, 'Terms');

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.events(name text) returns int language sql as $$
  select count(*)::int from public.analytics_events where event_name = name;
$$;
create function pg_temp.views(service uuid) returns int language sql as $$
  select coalesce(sum(views), 0)::int from public.page_view_counts
   where creative_id = pg_temp.uid('a1') and service_id is not distinct from service;
$$;

-- Only the server counts --------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.record_page_view(text,uuid,uuid)', 'execute'),
  'Visitors can''t count views directly');
select ok(not has_function_privilege('authenticated', 'public.note_funnel_step(uuid,text,uuid)', 'execute'),
  'People can''t record funnel steps directly');
select ok(not has_table_privilege('anon', 'public.page_view_counts', 'select'),
  'Visitors can''t read view counts');
select ok(not has_table_privilege('authenticated', 'public.page_view_counts', 'insert'),
  'People can''t write view counts');

-- Views ---------------------------------------------------------------------------------
select is(public.record_page_view('profile', pg_temp.uid('a1'), null), true, 'A profile view counts');
select is(public.record_page_view('profile', pg_temp.uid('a1'), pg_temp.uid('c1')), true,
  'A signed-in visitor''s view counts');
select is(pg_temp.views(null), 2, 'Both are added to today''s count for the profile');
select is(public.record_page_view('profile', pg_temp.uid('a1'), pg_temp.uid('a1')), false,
  'The Creative''s own view doesn''t count');
select is(public.record_page_view('service', '00000000-0000-0000-0000-000000005001', null), true,
  'A Service view counts');
select is(pg_temp.views('00000000-0000-0000-0000-000000005001'), 1, 'on the Service''s own count');
select is(public.record_page_view('service', '00000000-0000-0000-0000-000000005002', null), false,
  'A Draft Service isn''t a public page');
select is(public.record_page_view('profile', pg_temp.uid('c1'), null), false,
  'Someone without a Creative profile has no profile page');
update public.profiles set account_status = 'SUSPENDED' where id = pg_temp.uid('d1');
select is(public.record_page_view('profile', pg_temp.uid('d1'), null), false,
  'A suspended Creative''s page counts nothing');
select is((select count(*)::int from public.page_view_counts), 2,
  'One row per page per day, with nothing about the visitor');

-- Draft steps ---------------------------------------------------------------------------
insert into public.draft_configurations (client_id, service_id, answers, validated_against_service_at)
values (pg_temp.uid('c1'), '00000000-0000-0000-0000-000000005001', '{}', now());
select is(pg_temp.events('configuration_started'), 1, 'A new draft is a configuration started');
select is(pg_temp.events('brief_started'), 0, 'with no Brief started yet');
update public.draft_configurations set answers = '{"q1":"Bold"}' where client_id = pg_temp.uid('c1');
update public.draft_configurations set answers = '{"q1":"Bolder"}' where client_id = pg_temp.uid('c1');
select is(pg_temp.events('brief_started'), 1, 'The first answer is the Brief started, once');
select ok(not exists (select 1 from public.analytics_events where properties::text like '%Bold%'),
  'No answer is written to analytics');

-- Reported steps ------------------------------------------------------------------------
select is(public.note_funnel_step(pg_temp.uid('c1'), 'brief_completed', '00000000-0000-0000-0000-000000005001'),
  true, 'Brief completed is recorded for the person''s draft');
select is(public.note_funnel_step(pg_temp.uid('c1'), 'brief_completed', '00000000-0000-0000-0000-000000005001'),
  false, 'once per draft');
select is(public.note_funnel_step(pg_temp.uid('d1'), 'brief_completed', '00000000-0000-0000-0000-000000005001'),
  false, 'and not without one');
select is(public.note_funnel_step(pg_temp.uid('a1'), 'first_link_shared', null), true,
  'A Creative''s first link shared is recorded');
select is(public.note_funnel_step(pg_temp.uid('a1'), 'first_link_shared', null), false, 'only the first');
select is(public.note_funnel_step(pg_temp.uid('c1'), 'first_link_shared', null), false,
  'and only for Creatives');

create temp table req as
select public.submit_request(pg_temp.uid('c1'), '00000000-0000-0000-0000-000000005001', gen_random_uuid(),
  'Tunde', 'CALCULATED', 'NGN', 20000000, null,
  '{}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}', '{}', '{}',
  '{"content":"Terms","version":1}', '{}', '{}') as result;
create function pg_temp.request() returns uuid language sql as $$
  select id from public.requests where client_id = pg_temp.uid('c1') limit 1;
$$;
select is(public.note_funnel_step(pg_temp.uid('d1'), 'creative_reviewed', pg_temp.request()), false,
  'Only the Request''s Creative reviews it');
select is(public.note_funnel_step(pg_temp.uid('a1'), 'creative_reviewed', pg_temp.request()), true,
  'Opening a Request is recorded');
select is(public.note_funnel_step(pg_temp.uid('a1'), 'creative_reviewed', pg_temp.request()), false,
  'once per Request');

select * from finish();
rollback;
