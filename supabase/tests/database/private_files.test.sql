-- Phase 10b private files (D-009, D-018, D-061): who may upload which file,
-- a Guest's files following them into their account, and files linked only
-- by their owner. Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(18);

-- a1: Creative. b1: Client. e1: a Guest. c1: signing up now. d1: suspended.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'bola@example.com', '{"full_name":"Bola"}', now(), false),
  ('00000000-0000-0000-0000-0000000000e1', null, '{}', null, true);
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous, created_at)
values ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}',
        null, false, now());
update public.profiles set account_status = 'ACTIVE' where id <> '00000000-0000-0000-0000-0000000000c1';
update public.profiles set account_status = 'SUSPENDED' where id = '00000000-0000-0000-0000-0000000000d1';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada', 'Designer', 'Hello');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms');

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.file(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000' || n)::uuid;
$$;
create function pg_temp.upload(n text, owner text, category public.asset_category,
                               mime text default 'application/pdf') returns void
language sql as $$
  select public.create_upload(pg_temp.file(n), pg_temp.uid(owner), 'modgeto-private',
    'files/' || pg_temp.file(n), 'brief.pdf', mime, 1000, category);
$$;

-- Who may upload what ----------------------------------------------------------------
select lives_ok($$select pg_temp.upload('f001', 'e1', 'CLIENT_BRIEF_UPLOAD')$$,
  'A Guest uploads a Brief file (D-024)');
select is((select visibility::text || '|' || security_status::text from public.assets
            where id = pg_temp.file('f001')),
  'PRIVATE|PENDING_SCAN', 'A Brief file is private and waits for its scan');
select throws_ok($$select pg_temp.upload('f002', 'e1', 'PAYMENT_EVIDENCE')$$,
  'P0001', 'SIGN_IN_REQUIRED', 'Guests upload Brief files only');
select throws_ok($$select pg_temp.upload('f003', 'e1', 'PROFILE_IMAGE', 'image/png')$$,
  'P0001', 'SIGN_IN_REQUIRED', 'Guests have no public images');
select lives_ok($$select pg_temp.upload('f004', 'c1', 'CLIENT_BRIEF_UPLOAD')$$,
  'Someone still verifying their account can upload Brief files');
select throws_ok($$select pg_temp.upload('f005', 'd1', 'CLIENT_BRIEF_UPLOAD')$$,
  'P0001', 'ACCOUNT_SUSPENDED', 'Suspended accounts cannot upload');
select throws_ok($$select pg_temp.upload('f006', 'b1', 'CLIENT_BRIEF_UPLOAD', 'text/html')$$,
  '23514', null, 'Only allowlisted file types');
select lives_ok($$select pg_temp.upload('f007', 'b1', 'CLARIFICATION_ATTACHMENT', 'text/plain')$$,
  'A Client uploads a clarification attachment');
select throws_ok($$select public.finish_upload(pg_temp.uid('b1'), pg_temp.file('f007'), true)$$,
  'P0001', 'NEEDS_SCAN', 'Private files are cleared only by the virus scan');
select is(public.finish_upload(pg_temp.uid('b1'), pg_temp.file('f007'), false)::text, 'BLOCKED',
  'A file that isn''t what it claims is blocked');

-- File records still change only their scan result -------------------------------------
select throws_ok(
  $$update public.assets set owner_id = pg_temp.uid('b1') where id = pg_temp.file('f001')$$,
  '42501', null, 'Nobody takes over someone else''s file');
select set_config('modgeto.moving_guest_files', 'on', true);
select throws_ok(
  $$update public.assets set original_filename = 'x.pdf', owner_id = pg_temp.uid('b1')
    where id = pg_temp.file('f001')$$,
  '42501', null, 'Moving a Guest''s files changes nothing else');
select set_config('modgeto.moving_guest_files', 'off', true);

-- A Guest's files follow them into their account ------------------------------------------
insert into public.draft_configurations (client_id, service_id, answers, validated_against_service_at)
values (pg_temp.uid('e1'), '00000000-0000-0000-0000-000000005001',
        jsonb_build_object('q-logo', jsonb_build_array(pg_temp.file('f001'))), now());
select is(public.move_guest_drafts(pg_temp.uid('e1'), pg_temp.uid('c1'), true), 1,
  'The Guest''s draft moves at sign-up');
select is((select owner_id from public.assets where id = pg_temp.file('f001')), pg_temp.uid('c1'),
  'Their Brief file moves with it');
select is((select count(*)::int from public.assets where owner_id = pg_temp.uid('e1')), 0,
  'The Guest owns nothing, so they can be removed');
select is(current_setting('modgeto.moving_guest_files', true), 'off',
  'The move is switched off again');

-- Linking files to a Request ---------------------------------------------------------------
update public.profiles set account_status = 'ACTIVE', phone = '+2348000000001', phone_verified_at = now(),
  email_verified_at = now() where id = pg_temp.uid('c1');
create function pg_temp.submit(k uuid, files uuid[]) returns uuid language sql as $$
  select public.submit_request(pg_temp.uid('c1'), '00000000-0000-0000-0000-000000005001', k,
    'Tunde', 'CALCULATED', 'NGN', 20000000, null,
    '{}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}', '{}', '{}',
    '{"content":"Terms","version":1}', '{}', files);
$$;
select lives_ok($$select pg_temp.submit(gen_random_uuid(), array[pg_temp.file('f001')])$$,
  'The moved Brief file links to the new account''s Request');
select throws_ok($$select pg_temp.submit(gen_random_uuid(), array[pg_temp.file('f007')])$$,
  'P0001', 'ASSET_NOT_USABLE', 'Someone else''s or a blocked file cannot be linked');

select * from finish();
rollback;
