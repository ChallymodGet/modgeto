-- Phase 14b Guest clean-up (D-054, D-068).
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories, public.guest_starts cascade;
select plan(17);

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;

-- a1: Creative. b1: an account made long ago. Guests: e1 unused for 40 days,
-- f1 started long ago but saved a draft 5 days ago, c1 new, d1 started long
-- ago with a session refreshed yesterday.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous, created_at)
values
  (pg_temp.uid('a1'), 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false, now()),
  (pg_temp.uid('b1'), 'kemi@example.com', '{"full_name":"Kemi"}', now(), false, now() - interval '40 days'),
  (pg_temp.uid('e1'), null, '{}', null, true, now() - interval '40 days'),
  (pg_temp.uid('f1'), null, '{}', null, true, now() - interval '40 days'),
  (pg_temp.uid('c1'), null, '{}', null, true, now()),
  (pg_temp.uid('d1'), null, '{}', null, true, now() - interval '40 days');
update auth.users set updated_at = created_at, last_sign_in_at = created_at;
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at)
values (gen_random_uuid(), pg_temp.uid('d1'), now() - interval '40 days', now() - interval '1 day',
        now() - interval '1 day');

update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values (pg_temp.uid('a1'), 'ada', 'Ada Okafor', 'Designer', 'Hello');
update public.creative_subscriptions set status = 'ACTIVE', market = 'NG', published_service_limit = 2;
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', pg_temp.uid('a1'), 'Logo Design', 'logo', 'NGN',
        'FIXED', 20000000, 'PUBLISHED', now(), 'Terms');

insert into public.draft_configurations (client_id, service_id, selection, answers,
                                         validated_against_service_at, created_at, updated_at)
select g, '00000000-0000-0000-0000-000000005001', '{}', '{}', now(), at, at
  from (values (pg_temp.uid('e1'), now() - interval '40 days'),
               (pg_temp.uid('f1'), now() - interval '5 days')) v(g, at);
-- The stored timestamps, whatever the triggers set.
set local session_replication_role = replica;
update public.draft_configurations set updated_at = now() - interval '40 days'
 where client_id = pg_temp.uid('e1');
update public.draft_configurations set updated_at = now() - interval '5 days'
 where client_id = pg_temp.uid('f1');
set local session_replication_role = origin;

insert into public.assets (id, owner_id, bucket, object_key, original_filename, mime_type,
                           size_bytes, visibility, category, created_at)
values ('00000000-0000-0000-0000-000000007001', pg_temp.uid('e1'), 'modgeto-private',
        'files/00000000-0000-0000-0000-000000007001', 'brief.pdf', 'application/pdf', 1000,
        'PRIVATE', 'CLIENT_BRIEF_UPLOAD', now() - interval '40 days');

-- Finding expired Guests ----------------------------------------------------------------------
select is((select array_agg(guest_id) from public.expired_guests(100)), array[pg_temp.uid('e1')],
  'Only the Guest unused for 30 days is due');
select is((select files from public.expired_guests(100)),
  '[{"bucket":"modgeto-private","key":"files/00000000-0000-0000-0000-000000007001"}]'::jsonb,
  'with its stored files, so the schedule can delete them first');
select ok(public.guest_last_used(pg_temp.uid('f1')) > now() - interval '6 days',
  'A recent draft save counts as use');
select ok(public.guest_last_used(pg_temp.uid('d1')) > now() - interval '2 days',
  'A recent session refresh counts as use');

-- Deleting -------------------------------------------------------------------------------------
select is(public.delete_expired_guest(pg_temp.uid('f1')), false, 'A Guest used recently is kept');
select is(public.delete_expired_guest(pg_temp.uid('c1')), false, 'A new Guest is kept');
select is(public.delete_expired_guest(pg_temp.uid('b1')), false, 'An account is never deleted');
select is(public.delete_expired_guest(pg_temp.uid('a1')), false, 'nor a Creative');
select is(public.delete_expired_guest(pg_temp.uid('e1')), true, 'The expired Guest is deleted');
select is((select count(*)::int from auth.users where id = pg_temp.uid('e1')), 0,
  'its account is gone');
select is((select count(*)::int from public.draft_configurations where client_id = pg_temp.uid('e1')),
  0, 'with its drafts');
select is((select count(*)::int from public.assets where owner_id = pg_temp.uid('e1')), 0,
  'and its file records');
select is((select count(*)::int from public.draft_configurations), 1,
  'Other drafts are untouched');
select is(public.delete_expired_guest(pg_temp.uid('e1')), false, 'Deleting again does nothing');

-- Guest start records --------------------------------------------------------------------------
insert into public.guest_starts (ip, created_at)
values ('203.0.113.1', now() - interval '2 days'), ('203.0.113.2', now() - interval '10 minutes');
select is((public.delete_expired_records() ->> 'guestStarts')::int, 1,
  'Guest start records go after a day');
select is((select array_agg(ip) from public.guest_starts), array['203.0.113.2'],
  'recent ones stay for the hourly limit');

-- Only the server --------------------------------------------------------------------------------
set local role authenticated;
select throws_ok($$select public.delete_expired_guest('00000000-0000-0000-0000-0000000000f1')$$,
  '42501', null, 'Signed-in people can''t delete Guests');
reset role;

select * from finish();
rollback;
