-- Phase 10a public images (D-018, D-060): file records written only by the
-- server, only checked images used, the cover written on publish, and each
-- refusal reported for what it is. Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(27);

-- a1: a Creative. b1: a Client. c1: another Creative.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada', 'Designer', 'Hello'),
       ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde', 'Developer', 'Hello');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 5000000, 'DRAFT', 'Terms');

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.file(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000' || n)::uuid;
$$;
create function pg_temp.upload(n text, owner text, category public.asset_category,
                               mime text default 'image/png') returns void
language sql as $$
  select public.create_upload(pg_temp.file(n), pg_temp.uid(owner), 'modgeto-public',
    'images/' || pg_temp.file(n), 'logo.png', mime, 1000, category);
$$;
-- A complete fixed-price Service as the Server Action sends it, with a cover.
create function pg_temp.rows(cover uuid) returns jsonb language sql as $$
  select jsonb_build_object(
    'service', jsonb_build_object(
      'category_id', null, 'name', 'Logo Design', 'slug', 'logo', 'short_description', 'A logo.',
      'detailed_description', null, 'currency', 'NGN', 'pricing_mode', 'FIXED',
      'base_amount_minor', '5000000', 'revision_kind', 'FIXED', 'revision_count', 2,
      'additional_revision_amount_minor', null, 'commitment_mode', 'NONE', 'commitment_bps', null,
      'terms_content', 'Terms', 'brief_intro', null, 'cover_asset_id', cover),
    'service_delivery_options', jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'service_id', '00000000-0000-0000-0000-000000005001',
      'label', 'Standard', 'is_standard', true, 'modifier_kind', null,
      'modifier_amount_minor', null, 'modifier_bps', null,
      'turnaround_value', 5, 'turnaround_unit', 'BUSINESS_DAYS', 'display_order', 0)));
$$;

-- Access -------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated',
  'public.create_upload(uuid,uuid,text,text,text,text,bigint,public.asset_category)', 'execute'),
  'People cannot record files directly');
select ok(not has_function_privilege('anon',
  'public.create_upload(uuid,uuid,text,text,text,text,bigint,public.asset_category)', 'execute'),
  'Visitors cannot record files');
select ok(not has_function_privilege('authenticated', 'public.finish_upload(uuid,uuid,boolean)', 'execute'),
  'People cannot mark their own files as checked');
select ok(not has_function_privilege('authenticated', 'public.service_write_outcome(text,text,text)', 'execute'),
  'The outcome helper is internal');

-- Recording uploads --------------------------------------------------------------------
select lives_ok($$select pg_temp.upload('f001', 'a1', 'SERVICE_COVER')$$,
  'A Creative records a cover image');
select is((select security_status::text from public.assets where id = pg_temp.file('f001')),
  'PENDING_SCAN', 'A new upload waits for its check');
select is((select visibility::text from public.assets where id = pg_temp.file('f001')),
  'PUBLIC', 'Storefront images are public');
select throws_ok($$select pg_temp.upload('f002', 'b1', 'PROFILE_IMAGE')$$,
  'P0001', 'NOT_CREATIVE', 'Clients have no public images');
select throws_ok($$select pg_temp.upload('f003', 'a1', 'SERVICE_COVER', 'application/pdf')$$,
  '23514', null, 'Storefront images are images');
update public.profiles set account_status = 'SUSPENDED' where id = pg_temp.uid('c1');
select throws_ok($$select pg_temp.upload('f004', 'c1', 'SERVICE_COVER')$$,
  'P0001', 'ACCOUNT_SUSPENDED', 'Suspended accounts cannot upload');
update public.profiles set account_status = 'ACTIVE' where id = pg_temp.uid('c1');

-- A public image is used only once it has been checked -----------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$update public.services set cover_asset_id = pg_temp.file('f001')
    where id = '00000000-0000-0000-0000-000000005001'$$,
  'P0001', 'ASSET_NOT_USABLE', 'An unchecked image cannot be used');
reset role;

-- The server's verdict -------------------------------------------------------------------
select throws_ok($$select public.finish_upload(pg_temp.uid('c1'), pg_temp.file('f001'), true)$$,
  'P0001', 'NOT_FOUND', 'Only the owner''s upload is finished');
select is(public.finish_upload(pg_temp.uid('a1'), pg_temp.file('f001'), true)::text, 'CLEAN',
  'A good image is marked checked');
select is(public.finish_upload(pg_temp.uid('a1'), pg_temp.file('f001'), false)::text, 'CLEAN',
  'A verdict is given once');
select pg_temp.upload('f005', 'a1', 'WORK_SAMPLE');
select is(public.finish_upload(pg_temp.uid('a1'), pg_temp.file('f005'), false)::text, 'BLOCKED',
  'A file that isn''t what it claims is blocked');
select pg_temp.upload('f006', 'c1', 'SERVICE_COVER');
select public.finish_upload(pg_temp.uid('c1'), pg_temp.file('f006'), true);
insert into public.assets (id, owner_id, bucket, object_key, original_filename, mime_type,
                           size_bytes, visibility, category)
values (pg_temp.file('f007'), pg_temp.uid('b1'), 'modgeto-private', 'k/f007', 'brief.pdf',
        'application/pdf', 1000, 'PRIVATE', 'CLIENT_BRIEF_UPLOAD');
select throws_ok($$select public.finish_upload(pg_temp.uid('b1'), pg_temp.file('f007'), true)$$,
  'P0001', 'NEEDS_SCAN', 'Private files wait for the virus scan');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$update public.services set cover_asset_id = pg_temp.file('f001')
    where id = '00000000-0000-0000-0000-000000005001'$$,
  'A checked image can be used');
select throws_ok(
  $$update public.services set cover_asset_id = pg_temp.file('f006')
    where id = '00000000-0000-0000-0000-000000005001'$$,
  'P0001', 'ASSET_NOT_USABLE', 'Nobody uses another Creative''s image');
reset role;
update public.services set cover_asset_id = null where id = '00000000-0000-0000-0000-000000005001';

-- Publishing writes the cover, and names each refusal --------------------------------------
select is(public.publish_service(pg_temp.uid('a1'), '00000000-0000-0000-0000-000000005001',
    pg_temp.rows(pg_temp.file('f006'))),
  'FILE_NOT_USABLE', 'Publishing with another Creative''s image says so');
select is(public.publish_service(pg_temp.uid('a1'), '00000000-0000-0000-0000-000000005001',
    pg_temp.rows(pg_temp.file('f005'))),
  'FILE_NOT_USABLE', 'Publishing with a blocked image says so');
select is((select lifecycle::text from public.services where id = '00000000-0000-0000-0000-000000005001'),
  'DRAFT', 'A refused publish changes nothing');
select is(public.publish_service(pg_temp.uid('a1'), '00000000-0000-0000-0000-000000005001',
    pg_temp.rows(pg_temp.file('f001'))),
  'PUBLISHED', 'A checked cover publishes');
select is((select cover_asset_id from public.services where id = '00000000-0000-0000-0000-000000005001'),
  pg_temp.file('f001'), 'Publishing writes the cover');
select is(public.apply_service_changes(pg_temp.uid('a1'), '00000000-0000-0000-0000-000000005001',
    pg_temp.rows(null)),
  'APPLIED', 'Changes can remove the cover');
select is((select cover_asset_id from public.services where id = '00000000-0000-0000-0000-000000005001'),
  null, 'The cover is removed');

select is(public.service_write_outcome('P0001', null, 'NO_CAPACITY'), 'NO_CAPACITY',
  'No capacity is still reported as such');
select is(public.service_write_outcome('P0001', null, 'ACCOUNT_SUSPENDED'), 'SUSPENDED',
  'A suspended account is no longer reported as no capacity');

select * from finish();
rollback;
