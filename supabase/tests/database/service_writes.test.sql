-- Phase 8e-2b Service writes: working copies, publish, publish changes and
-- lifecycle actions (SRV-002, SRV-009, SRV-014, D-005, D-042, D-056).
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(40);

-- a1 and c1: Creatives on the free single slot. e1: a Guest.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}', now(), false),
  ('00000000-0000-0000-0000-0000000000e1', null, '{}', null, true);
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada', 'Designer', 'Hello'),
       ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde', 'Developer', 'Hello');
insert into public.creative_payment_methods (id, creative_id, type, label, instructions)
values ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000c1',
        'BANK_TRANSFER', 'Tunde bank', 'Account 1');

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.svc(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000' || n)::uuid;
$$;
-- A complete fixed-price Service as the Server Action sends it.
create function pg_temp.rows(sid uuid, name text, slug text, terms text) returns jsonb
language sql as $$
  select jsonb_build_object(
    'service', jsonb_build_object(
      'category_id', null, 'name', name, 'slug', slug, 'short_description', 'A logo.',
      'detailed_description', null, 'currency', 'NGN', 'pricing_mode', 'FIXED',
      'base_amount_minor', '5000000', 'revision_kind', 'FIXED', 'revision_count', 2,
      'additional_revision_amount_minor', null, 'commitment_mode', 'NONE', 'commitment_bps', null,
      'terms_content', terms, 'brief_intro', null),
    'service_delivery_options', jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'service_id', sid, 'label', 'Standard', 'is_standard', true,
      'modifier_kind', null, 'modifier_amount_minor', null, 'modifier_bps', null,
      'turnaround_value', 5, 'turnaround_unit', 'BUSINESS_DAYS', 'display_order', 0)));
$$;

-- Access -------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'public.publish_service(uuid,uuid,jsonb)', 'execute'),
  'People cannot publish directly');
select ok(not has_function_privilege('authenticated', 'public.apply_service_changes(uuid,uuid,jsonb)', 'execute'),
  'People cannot apply changes directly');
select ok(not has_function_privilege('authenticated', 'public.set_service_lifecycle(uuid,uuid,text)', 'execute'),
  'People cannot change a Service''s status directly');
select ok(not has_function_privilege('authenticated', 'public.write_service_content(uuid,jsonb)', 'execute'),
  'People cannot write Service content directly');
select ok(not has_function_privilege('anon', 'public.create_service_draft(uuid,public.currency,integer,jsonb)', 'execute'),
  'Visitors cannot create Services');

-- Working copies, as the Creative -------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$ select public.create_service_draft(pg_temp.svc('0001'), 'NGN', 0, '{"name":""}') $$,
  'A Creative creates a Draft');
select lives_ok($$ select public.create_service_draft(pg_temp.svc('0002'), 'NGN', 1, '{"name":""}') $$,
  'and a second one');
select is((select name || '|' || slug || '|' || lifecycle from public.services where id = pg_temp.svc('0001')),
  'Untitled Service|draft-00000000000000000000000000000001|DRAFT', 'A new Draft has a placeholder name and link address');
select is((select count(*)::int from public.service_pending_changes), 2, 'Each Draft has a working copy');
select lives_ok($$ select public.save_service_working_copy(pg_temp.svc('0001'),
  '{"name":"Brand Identity","packages":[]}', 'Brand Identity', 'brand-identity') $$, 'The Builder saves the working copy');
select is((select document->>'name' from public.service_pending_changes where service_id = pg_temp.svc('0001')),
  'Brand Identity', 'The working copy holds what was typed');
select is((select name || '|' || slug from public.services where id = pg_temp.svc('0001')),
  'Brand Identity|brand-identity', 'A Draft takes its valid name and link address');
select lives_ok($$ select public.save_service_working_copy(pg_temp.svc('0002'), '{"name":""}', '', 'brand-identity') $$,
  'Saving a half-filled Draft works');
select is((select name || '|' || slug from public.services where id = pg_temp.svc('0002')),
  'Untitled Service|draft-00000000000000000000000000000002', 'An empty name or a link address in use is not taken over');
select lives_ok($$ select public.set_service_order(array[pg_temp.svc('0002'), pg_temp.svc('0001')]) $$,
  'The Creative reorders their Services');
select is((select display_order from public.services where id = pg_temp.svc('0001')), 1,
  'Order follows the list given');

-- Someone else's Services ----------------------------------------------------------------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is((select count(*)::int from public.service_pending_changes), 0,
  'Another Creative cannot read the working copies');
select throws_ok($$ select public.save_service_working_copy(pg_temp.svc('0001'), '{"name":"x"}', 'x', 'x') $$,
  '42501', null, 'Another Creative cannot save over them');
select lives_ok($$ select public.set_service_order(array[pg_temp.svc('0001')]) $$, 'Reordering someone else''s Service');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select throws_ok($$ select public.create_service_draft(pg_temp.svc('0009'), 'NGN', 0, '{}') $$,
  null, null, 'A Guest cannot create a Service');
reset role;
select is((select display_order from public.services where id = pg_temp.svc('0001')), 1,
  'changes nothing');

-- Publish (server only) ------------------------------------------------------------------
select is(public.publish_service(pg_temp.uid('c1'), pg_temp.svc('0001'),
  pg_temp.rows(pg_temp.svc('0001'), 'Brand Identity', 'brand-identity', 'Terms v1')),
  'NOT_FOUND', 'Only the owner can publish');
select is(public.publish_service(pg_temp.uid('a1'), pg_temp.svc('0001'),
  pg_temp.rows(pg_temp.svc('0001'), '', 'brand-identity', 'Terms v1')),
  'INVALID', 'An incomplete Service is refused');
select is((select lifecycle::text || '|' || name from public.services where id = pg_temp.svc('0001')),
  'DRAFT|Brand Identity', 'and nothing changes');
select is(public.publish_service(pg_temp.uid('a1'), pg_temp.svc('0001'),
  pg_temp.rows(pg_temp.svc('0002'), 'Brand Identity', 'brand-identity', 'Terms v1')),
  'INVALID', 'Rows for another Service are refused');
select is(public.publish_service(pg_temp.uid('a1'), pg_temp.svc('0001'),
  pg_temp.rows(pg_temp.svc('0001'), 'Brand Identity', 'brand-identity', 'Terms v1')),
  'PUBLISHED', 'A complete Draft is published');
select is((select lifecycle::text || '|' || (published_at is not null)::text from public.services
  where id = pg_temp.svc('0001')), 'PUBLISHED|true', 'It is live, with its publish time');
select is((select count(*)::int from public.service_delivery_options where service_id = pg_temp.svc('0001')), 1,
  'Its content is in the Service tables');
select is((select count(*)::int from public.service_pending_changes where service_id = pg_temp.svc('0001')), 0,
  'and its working copy is cleared');
select is(public.publish_service(pg_temp.uid('a1'), pg_temp.svc('0002'),
  pg_temp.rows(pg_temp.svc('0002'), 'Website', 'website', 'Terms')),
  'NO_CAPACITY', 'A second Service needs another slot');
select is(public.publish_service(pg_temp.uid('a1'), pg_temp.svc('0002'),
  pg_temp.rows(pg_temp.svc('0002'), 'Website', 'brand-identity', 'Terms')),
  'SLUG_TAKEN', 'Link addresses stay unique within the profile');

-- Publish changes ------------------------------------------------------------------------
select is(public.apply_service_changes(pg_temp.uid('a1'), pg_temp.svc('0001'),
  pg_temp.rows(pg_temp.svc('0001'), 'Brand Identity Plus', 'brand-identity', 'Terms v2')),
  'APPLIED', 'Changes to a live Service go live');
select is((select name || '|' || terms_version from public.services where id = pg_temp.svc('0001')),
  'Brand Identity Plus|2', 'with a new terms version once the old terms were public');
select is(public.apply_service_changes(pg_temp.uid('a1'), pg_temp.svc('0002'),
  pg_temp.rows(pg_temp.svc('0002'), 'Website', 'website', 'Terms')),
  'NOT_LIVE', 'Drafts are published, not changed');
select is((select count(*)::int from public.service_delivery_options d
  join public.creative_payment_methods m on true where d.service_id = pg_temp.svc('0001')), 1,
  'Content is replaced, not added to');

-- Lifecycle ------------------------------------------------------------------------------
select is(public.set_service_lifecycle(pg_temp.uid('a1'), pg_temp.svc('0001'), 'MAKE_UNAVAILABLE'), 'DONE',
  'A Creative pauses new Requests');
select is(public.set_service_lifecycle(pg_temp.uid('a1'), pg_temp.svc('0001'), 'RESTORE_TO_DRAFT'), 'NOT_ALLOWED',
  'Only allowed moves are made');
select is(public.set_service_lifecycle(pg_temp.uid('a1'), pg_temp.svc('0001'), 'UNPUBLISH'), 'DONE',
  'Unpublishing returns the Service to Draft (D-005)');
update public.services set moderation = 'PLATFORM_DISABLED' where id = pg_temp.svc('0001');
select is(public.publish_service(pg_temp.uid('a1'), pg_temp.svc('0001'),
  pg_temp.rows(pg_temp.svc('0001'), 'Brand Identity', 'brand-identity', 'Terms v2')),
  'MODERATED', 'A Service Modgeto disabled cannot be published');
select is(public.set_service_lifecycle(pg_temp.uid('c1'), pg_temp.svc('0001'), 'ARCHIVE'), 'NOT_FOUND',
  'Only the owner changes a Service''s status');

select * from finish();
rollback;
