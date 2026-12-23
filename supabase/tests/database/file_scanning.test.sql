-- Phase 10c virus scanning (D-018, D-061, D-062): the scanner's queue, its
-- verdicts, results that can't be undone, and removing files nobody used.
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(33);

-- a1: Creative. c1: Client.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}', now(), false);
update public.profiles set account_status = 'ACTIVE', email_verified_at = now(),
  phone = '+2348000000001', phone_verified_at = now() where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set account_status = 'ACTIVE' where id = '00000000-0000-0000-0000-0000000000a1';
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
-- A Client's private file, created some time ago.
create function pg_temp.file_at(n text, age interval, received boolean default true) returns void
language sql as $$
  insert into public.assets (id, owner_id, bucket, object_key, original_filename, mime_type,
                             size_bytes, visibility, category, created_at, received_at)
  values (pg_temp.file(n), pg_temp.uid('c1'), 'modgeto-private', 'files/' || pg_temp.file(n),
          'brief.pdf', 'application/pdf', 1000, 'PRIVATE', 'CLIENT_BRIEF_UPLOAD',
          now() - age, case when received then now() - age end);
$$;
create function pg_temp.status(n text) returns text language sql as $$
  select security_status::text || '|' || coalesce(block_reason::text, '-')
    from public.assets where id = pg_temp.file(n);
$$;

-- Finishing an upload ------------------------------------------------------------------
select public.create_upload(pg_temp.file('f001'), pg_temp.uid('c1'), 'modgeto-private',
  'files/' || pg_temp.file('f001'), 'brief.pdf', 'application/pdf', 1000, 'CLIENT_BRIEF_UPLOAD');
select is((select received_at from public.assets where id = pg_temp.file('f001')), null,
  'A new upload has not arrived yet');
select is(public.finish_upload(pg_temp.uid('c1'), pg_temp.file('f001'), true)::text, 'PENDING_SCAN',
  'A good private file waits for the scanner');
select isnt((select received_at from public.assets where id = pg_temp.file('f001')), null,
  'and is marked received');
select public.create_upload(pg_temp.file('f002'), pg_temp.uid('c1'), 'modgeto-private',
  'files/' || pg_temp.file('f002'), 'fake.pdf', 'application/pdf', 1000, 'CLIENT_BRIEF_UPLOAD');
select public.finish_upload(pg_temp.uid('c1'), pg_temp.file('f002'), false);
select is(pg_temp.status('f002'), 'BLOCKED|NOT_AS_NAMED', 'A fake file is blocked, with the reason');

-- The queue ------------------------------------------------------------------------------
-- f003: never finished, 2 hours old. f004: never finished, just now.
select pg_temp.file_at('f003', interval '2 hours', false);
select pg_temp.file_at('f004', interval '1 minute', false);
select is((select array_agg(id order by id) from public.claim_scan_batch(10)),
  array[pg_temp.file('f001'), pg_temp.file('f003')],
  'The scanner claims received files and old unfinished ones, not fresh unfinished ones');
select is((select count(*)::int from public.claim_scan_batch(10)), 0,
  'A claimed file isn''t claimed again while the claim lasts');
select is((select scan_attempts from public.assets where id = pg_temp.file('f001')), 1,
  'Each claim counts as an attempt');
update public.assets set scan_claimed_until = now() - interval '1 second' where id = pg_temp.file('f001');
select is((select received from public.claim_scan_batch(10) where id = pg_temp.file('f001')), true,
  'A lapsed claim can be taken again, and says the file arrived');
select throws_ok($$select * from public.claim_scan_batch(0)$$, '22023', null,
  'Batches are between 1 and 100 files');
select is((select count(*)::int from public.claim_scan_batch(10)
            where id in (pg_temp.file('f002'))), 0, 'Blocked files are never claimed');

-- Verdicts ------------------------------------------------------------------------------
select is(public.record_scan(pg_temp.file('f001'), 'CLEAN')::text, 'CLEAN', 'A clean file is cleared');
select is((select scanned_at is not null and scan_claimed_until is null from public.assets
            where id = pg_temp.file('f001')), true, 'with the time it was scanned');
select is(public.record_scan(pg_temp.file('f001'), 'VIRUS')::text, 'CLEAN',
  'A later verdict doesn''t change a decided file');
select is(public.record_scan(pg_temp.file('f003'), 'MISSING')::text, 'BLOCKED',
  'An upload that never arrived is blocked');
select is(pg_temp.status('f003'), 'BLOCKED|MISSING', 'as missing');
select pg_temp.file_at('f005', interval '1 minute');
select public.record_scan(pg_temp.file('f005'), 'VIRUS');
select is(pg_temp.status('f005'), 'BLOCKED|VIRUS', 'A virus blocks the file');
select pg_temp.file_at('f006', interval '1 minute');
select public.record_scan(pg_temp.file('f006'), 'UNSCANNABLE');
select is(pg_temp.status('f006'), 'BLOCKED|UNSCANNABLE',
  'A file that can''t be fully checked is blocked (owner''s choice)');
select throws_ok($$select public.record_scan(pg_temp.file('f004'), 'OK')$$, '22023', null,
  'Only known verdicts');

-- Only the first finish copies the file, and holds it from the scanner meanwhile.
select public.create_upload(pg_temp.file('f008'), pg_temp.uid('c1'), 'modgeto-private',
  'files/' || pg_temp.file('f008'), 'brief.pdf', 'application/pdf', 1000, 'CLIENT_BRIEF_UPLOAD');
select is(public.receive_private_upload(pg_temp.uid('c1'), pg_temp.file('f008')), true,
  'The first finish wins');
select is(public.receive_private_upload(pg_temp.uid('c1'), pg_temp.file('f008')), false,
  'A second finish doesn''t copy again');
select is(public.receive_private_upload(pg_temp.uid('a1'), pg_temp.file('f001')), false,
  'Only the uploader finishes their file');
select is((select count(*)::int from public.claim_scan_batch(10) where id = pg_temp.file('f008')), 0,
  'The scanner waits while the file is copied');
select public.release_private_upload(pg_temp.uid('c1'), pg_temp.file('f008'));
select is((select scan_claimed_until from public.assets where id = pg_temp.file('f008')), null,
  'Once copied, the scanner may take it');
delete from public.assets where id = pg_temp.file('f008');

-- Results stay put ------------------------------------------------------------------------
select throws_ok($$update public.assets set security_status = 'CLEAN' where id = pg_temp.file('f005')$$,
  '42501', null, 'A blocked file stays blocked');
select throws_ok($$update public.assets set security_status = 'PENDING_SCAN' where id = pg_temp.file('f001')$$,
  '42501', null, 'A cleared file never goes back to waiting');
select throws_ok($$update public.assets set original_filename = 'x.pdf' where id = pg_temp.file('f004')$$,
  '42501', null, 'Nothing else about a file changes');

-- Nobody can call the scanner's functions but the server ------------------------------
set local role authenticated;
select throws_ok($$select * from public.claim_scan_batch(10)$$, '42501', null,
  'People can''t claim files');
select throws_ok($$select public.record_scan(pg_temp.file('f004'), 'CLEAN')$$, '42501', null,
  'People can''t clear files');
reset role;

-- Unused files (owner's choice: 7 days) ------------------------------------------------
-- f010: old, unused. f011: old, in a saved Draft. f012: old, attached to a Request.
-- f013: recent, unused.
select pg_temp.file_at('f010', interval '8 days');
select pg_temp.file_at('f011', interval '8 days');
select pg_temp.file_at('f012', interval '8 days');
select pg_temp.file_at('f013', interval '2 days');
select public.submit_request(pg_temp.uid('c1'), '00000000-0000-0000-0000-000000005001', gen_random_uuid(),
  'Tunde', 'CALCULATED', 'NGN', 20000000, null,
  '{}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}', '{}', '{}',
  '{"content":"Terms","version":1}', '{}', array[pg_temp.file('f012')]);
-- Submitting clears the Draft, so the next one is saved afterwards.
insert into public.draft_configurations (client_id, service_id, answers, validated_against_service_at)
values (pg_temp.uid('c1'), '00000000-0000-0000-0000-000000005001',
        jsonb_build_object('q-logo', jsonb_build_array(pg_temp.file('f011'))), now());
select is((select array_agg(id order by id) from public.unused_private_files(100)
            where id in (pg_temp.file('f010'), pg_temp.file('f011'), pg_temp.file('f012'), pg_temp.file('f013'))),
  array[pg_temp.file('f010')], 'Only old files nothing uses are listed');
select is(public.forget_unused_file(pg_temp.file('f011')), false, 'A Draft''s file is kept');
select is(public.forget_unused_file(pg_temp.file('f012')), false, 'A Request''s file is kept');
select is(public.forget_unused_file(pg_temp.file('f010')), true, 'An unused file is removed');
select is((select count(*)::int from public.assets where id = pg_temp.file('f010')), 0,
  'and its record is gone');

select * from finish();
rollback;
