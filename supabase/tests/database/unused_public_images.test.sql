-- Phase 15f (D-078): public images nobody uses, more than 7 days old, are
-- listed for deletion; anything a profile, Service, unpublished change,
-- Request snapshot or proposal uses is kept. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(19);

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
-- A checked public image of Ada's, uploaded some time ago.
create function pg_temp.image(n text, age interval,
                              category public.asset_category default 'SERVICE_COVER') returns void
language sql as $$
  insert into public.assets (id, owner_id, bucket, object_key, original_filename, mime_type,
                             size_bytes, visibility, category, security_status, created_at)
  values (pg_temp.file(n), pg_temp.uid('a1'), 'modgeto-public', 'images/' || pg_temp.file(n),
          'cover.png', 'image/png', 1000, 'PUBLIC', category, 'CLEAN', now() - age);
$$;
create function pg_temp.listed() returns uuid[] language sql as $$
  select coalesce(array_agg(id order by id), '{}') from public.unused_public_images(500);
$$;

-- Only the server runs the clean-up ---------------------------------------------------
select ok(not has_function_privilege('authenticated', 'public.unused_public_images(integer)', 'execute'),
  'People can''t list unused images');
select ok(not has_function_privilege('authenticated', 'public.retire_unused_image(uuid)', 'execute'),
  'People can''t retire images');
select ok(not has_function_privilege('authenticated', 'public.forget_retired_image(uuid)', 'execute'),
  'People can''t remove image records');
select ok(not has_function_privilege('anon', 'public.public_image_in_use(uuid,uuid)', 'execute'),
  'Visitors can''t check images');

-- What counts as in use ---------------------------------------------------------------
-- a001 unused. a002 the live cover. a003 in unpublished changes. a004 a visual
-- example in a Request's Brief snapshot. a005 the profile photo. a006 unused
-- but uploaded 2 days ago.
select pg_temp.image('a001', interval '8 days');
select pg_temp.image('a002', interval '8 days');
select pg_temp.image('a003', interval '8 days');
select pg_temp.image('a004', interval '8 days', 'BRIEF_VISUAL_EXAMPLE');
select pg_temp.image('a005', interval '8 days', 'PROFILE_IMAGE');
select pg_temp.image('a006', interval '2 days');
update public.services set cover_asset_id = pg_temp.file('a002')
 where id = '00000000-0000-0000-0000-000000005001';
insert into public.service_pending_changes (service_id, document)
values ('00000000-0000-0000-0000-000000005001',
        jsonb_build_object('cover', jsonb_build_object('assetId', pg_temp.file('a003'))));
select public.submit_request(pg_temp.uid('c1'), '00000000-0000-0000-0000-000000005001', gen_random_uuid(),
  'Tunde', 'CALCULATED', 'NGN', 20000000, null,
  '{}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}',
  jsonb_build_object('choices', jsonb_build_array(jsonb_build_object('id', 'calm',
    'image', jsonb_build_object('assetId', pg_temp.file('a004'), 'url', 'https://img/x')))),
  '{}', '{"content":"Terms","version":1}', '{}', '{}');
update public.creative_profiles set avatar_asset_id = pg_temp.file('a005')
 where user_id = pg_temp.uid('a1');

select is(pg_temp.listed(), array[pg_temp.file('a001')],
  'Only old images nothing uses are listed');
select is(public.retire_unused_image(pg_temp.file('a002')), false, 'A live Service''s cover is kept');
select is(public.retire_unused_image(pg_temp.file('a003')), false, 'An unpublished change''s image is kept');
select is(public.retire_unused_image(pg_temp.file('a004')), false, 'A Request''s visual example is kept');
select is(public.retire_unused_image(pg_temp.file('a005')), false, 'The profile photo is kept');
select is(public.retire_unused_image(pg_temp.file('a006')), false, 'A recent upload is kept');

-- Removing an unused image ------------------------------------------------------------
select is(public.forget_retired_image(pg_temp.file('a001')), false,
  'A record goes only after the image was retired');
select is(public.retire_unused_image(pg_temp.file('a001')), true, 'An unused image is retired');
select is((select security_status::text from public.assets where id = pg_temp.file('a001')), 'BLOCKED',
  'and blocked');
select throws_ok($$update public.services set cover_asset_id = pg_temp.file('a001')
                    where id = '00000000-0000-0000-0000-000000005001'$$,
  'P0001', 'ASSET_NOT_USABLE', 'A retired image can''t be added again');
select is(pg_temp.listed(), array[pg_temp.file('a001')],
  'A retired image is listed again until its record goes');
select is(public.forget_retired_image(pg_temp.file('a001')), true, 'Its record is removed');
select is((select count(*)::int from public.assets where id = pg_temp.file('a001')), 0,
  'and is gone');

-- A replaced cover becomes unused; private files are left to their own clean-up -------
update public.services set cover_asset_id = null where id = '00000000-0000-0000-0000-000000005001';
select is(pg_temp.listed(), array[pg_temp.file('a002')], 'A removed cover is listed');
insert into public.assets (id, owner_id, bucket, object_key, original_filename, mime_type,
                           size_bytes, visibility, category, created_at)
values (pg_temp.file('f101'), pg_temp.uid('c1'), 'modgeto-private', 'files/f101', 'brief.pdf',
        'application/pdf', 1000, 'PRIVATE', 'CLIENT_BRIEF_UPLOAD', now() - interval '8 days');
select is(public.retire_unused_image(pg_temp.file('f101')), false, 'A private file is never retired here');

select * from finish();
rollback;
