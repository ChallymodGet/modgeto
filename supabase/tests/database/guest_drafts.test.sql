-- Phase 9c Guest drafts (D-024, D-049, D-054).
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories, public.guest_starts cascade;
select plan(35);

-- a1: Creative. b1: Client account. e1 and f1: Guests. c1 and d1: unconfirmed sign-ups.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000e1', null, '{}', null, true),
  ('00000000-0000-0000-0000-0000000000f1', null, '{}', null, true);
-- c1: signing up now (email not confirmed). d1: unconfirmed, signed up earlier.
-- Supabase Auth sets created_at itself, so it is given here.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous, created_at)
values
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}', null, false, now()),
  ('00000000-0000-0000-0000-0000000000d1', 'bola@example.com', '{"full_name":"Bola"}', null, false,
   now() - interval '10 minutes');
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello');
update public.creative_subscriptions set status = 'ACTIVE', market = 'NG', published_service_limit = 2;
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values
  ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
   'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms'),
  ('00000000-0000-0000-0000-000000005002', '00000000-0000-0000-0000-0000000000a1',
   'Website', 'website', 'NGN', 'CUSTOM_QUOTE', null, 'PUBLISHED', now(), 'Terms'),
  ('00000000-0000-0000-0000-000000005003', '00000000-0000-0000-0000-0000000000a1',
   'Draft idea', 'draft-idea', 'NGN', 'FIXED', 100, 'DRAFT', null, '');

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.svc(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000' || n)::uuid;
$$;
create function pg_temp.draft_of(u text, n text) returns text language sql as $$
  select selection->>'mark' from public.draft_configurations
   where client_id = pg_temp.uid(u) and service_id = pg_temp.svc(n);
$$;

-- Access -------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'public.move_guest_drafts(uuid,uuid,boolean)', 'execute'),
  'People cannot move drafts themselves');
select ok(not has_function_privilege('anon', 'public.move_guest_drafts(uuid,uuid,boolean)', 'execute'),
  'Visitors cannot move drafts');
select ok(not has_function_privilege('authenticated', 'public.note_guest_start(text)', 'execute'),
  'People cannot count Guest starts');
select ok(has_function_privilege('service_role', 'public.move_guest_drafts(uuid,uuid,boolean)', 'execute'),
  'The server moves drafts');
select ok(not has_table_privilege('authenticated', 'public.guest_starts', 'select'),
  'Guest start records are private');
select ok(not has_table_privilege('anon', 'public.guest_starts', 'insert'),
  'Visitors cannot add Guest start records');

-- What a Guest can do --------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","is_anonymous":true}';
select lives_ok(
  $$insert into public.draft_configurations (client_id, service_id, selection, validated_against_service_at)
    values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000005001', '{"mark":"guest-logo"}', now())$$,
  'A Guest saves a draft for a public Service'
);
select lives_ok(
  $$update public.draft_configurations set answers = '{"q1":"Bloom"}'
     where client_id = '00000000-0000-0000-0000-0000000000e1'$$,
  'A Guest updates their own draft'
);
select throws_ok(
  $$insert into public.draft_configurations (client_id, service_id, validated_against_service_at)
    values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000005003', now())$$,
  '42501', null, 'A Guest cannot draft a Service that is not public'
);
select throws_ok(
  $$insert into public.draft_configurations (client_id, service_id, validated_against_service_at)
    values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000005002', now())$$,
  '42501', null, 'A Guest cannot save a draft as someone else'
);
select throws_ok(
  $$insert into public.services (creative_id, name, slug, currency, pricing_mode, base_amount_minor, terms_content)
    values ('00000000-0000-0000-0000-0000000000e1', 'Fake', 'fake', 'NGN', 'FIXED', 100, '')$$,
  null, null, 'A Guest cannot create a Service'
);
select throws_ok(
  $$insert into public.notification_email_preferences (user_id, event_type, email_enabled)
    values ('00000000-0000-0000-0000-0000000000e1', 'RequestSubmitted', false)$$,
  null, null, 'A Guest has no email preferences to save'
);
select is((select count(*)::int from public.profiles), 0, 'A Guest reads no profiles');
select throws_ok(
  $$select public.move_guest_drafts('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'A Guest cannot call the move'
);
reset role;

-- The account already has its own drafts ------------------------------------------------
insert into public.draft_configurations (client_id, service_id, selection, validated_against_service_at)
values
  (pg_temp.uid('b1'), pg_temp.svc('5001'), '{"mark":"account-logo"}', now()),
  (pg_temp.uid('b1'), pg_temp.svc('5002'), '{"mark":"account-website"}', now());

-- Refusals -------------------------------------------------------------------------------
select throws_ok(
  $$select public.move_guest_drafts('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'Only Guest drafts can be moved'
);
select throws_ok(
  $$select public.move_guest_drafts('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000f1')$$,
  '42501', null, 'Drafts move only to an account, not to another Guest'
);
select throws_ok(
  $$select public.move_guest_drafts('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1')$$,
  '22023', null, 'Moving to yourself is refused'
);
select throws_ok(
  $$select public.move_guest_drafts('00000000-0000-0000-0000-0000000000e1', gen_random_uuid())$$,
  '42501', null, 'Drafts move only to an existing account'
);

-- The move -------------------------------------------------------------------------------
select is(public.move_guest_drafts(pg_temp.uid('e1'), pg_temp.uid('b1')), 1, 'The Guest draft moves');
select is(pg_temp.draft_of('b1', '5001'), 'guest-logo', 'The Guest draft replaces the account draft for the same Service');
select is(
  (select answers->>'q1' from public.draft_configurations
    where client_id = pg_temp.uid('b1') and service_id = pg_temp.svc('5001')),
  'Bloom', 'Brief answers move with it'
);
select is(pg_temp.draft_of('b1', '5002'), 'account-website', 'The account keeps its drafts for other Services');
select is((select count(*)::int from public.draft_configurations where client_id = pg_temp.uid('e1')), 0,
  'The Guest has no drafts left');
select is(public.move_guest_drafts(pg_temp.uid('e1'), pg_temp.uid('b1')), 0, 'Moving again changes nothing');

-- The account then reads the moved draft as itself.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.draft_configurations), 2, 'The account sees both drafts');
reset role;

-- At sign-up: only into the account just created, never replacing ------------------------
reset role;
insert into public.draft_configurations (client_id, service_id, selection, validated_against_service_at)
values
  (pg_temp.uid('f1'), pg_temp.svc('5001'), '{"mark":"f-logo"}', now()),
  (pg_temp.uid('f1'), pg_temp.svc('5002'), '{"mark":"f-website"}', now()),
  (pg_temp.uid('c1'), pg_temp.svc('5001'), '{"mark":"c-logo"}', now());
select throws_ok(
  $$select public.move_guest_drafts('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', true)$$,
  '42501', null, 'Sign-up cannot move drafts into a confirmed account'
);
select throws_ok(
  $$select public.move_guest_drafts('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000d1', true)$$,
  '42501', null, 'Sign-up cannot move drafts into an earlier unconfirmed sign-up (a repeated email)'
);
select is(public.move_guest_drafts(pg_temp.uid('f1'), pg_temp.uid('c1'), true), 1,
  'Sign-up moves drafts into the account just created');
select is(pg_temp.draft_of('c1', '5001'), 'c-logo', 'Sign-up never replaces a draft');
select is(pg_temp.draft_of('c1', '5002'), 'f-website', 'Sign-up adds the Guest''s other drafts');

-- Per-network Guest limit (30 an hour) --------------------------------------------------
select ok((select bool_and(public.note_guest_start('10.0.0.1')) from generate_series(1, 30)),
  'One network starts 30 Guest sessions in an hour');
select ok(not public.note_guest_start('10.0.0.1'), 'The 31st within the hour is refused');
select ok(public.note_guest_start('10.0.0.2'), 'Another network is counted separately');
update public.guest_starts set created_at = created_at - interval '61 minutes' where ip = '10.0.0.1';
select ok(public.note_guest_start('10.0.0.1'), 'The limit resets after an hour');
select ok(public.note_guest_start(null) and public.note_guest_start('  '),
  'A missing address is counted under one shared bucket');

select * from finish();
rollback;
