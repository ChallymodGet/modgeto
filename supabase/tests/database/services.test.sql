-- Phase 8b Services and Briefs: ownership, Draft-only editing, public reads (D-042).
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(36);

-- People -------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'admin@example.com', '{"full_name":"Support"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000d1');
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello'),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde Bakare', 'Developer', 'Hi');
insert into public.creative_payment_methods (id, creative_id, type, label, instructions)
values
  ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-0000000000a1', 'BANK_TRANSFER', 'GTBank', 'Account 0123456789'),
  ('00000000-0000-0000-0000-00000000cc01', '00000000-0000-0000-0000-0000000000c1', 'BANK_TRANSFER', 'Access', 'Account 9876543210');

-- Ada builds a Draft ---------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$insert into public.services (id, creative_id, name, slug, currency, pricing_mode, terms_content)
    values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
            'Logo Design', 'logo', 'NGN', 'PACKAGE', 'Terms v1')$$,
  'A Creative creates a Service'
);
select is(
  (select lifecycle::text from public.services where id = '00000000-0000-0000-0000-000000005001'),
  'DRAFT', 'New Services start as Drafts'
);
select throws_ok(
  $$insert into public.services (creative_id, name, slug, currency, pricing_mode, lifecycle)
    values ('00000000-0000-0000-0000-0000000000a1', 'X', 'x', 'NGN', 'FIXED', 'PUBLISHED')$$,
  '42501', null, 'Nobody publishes by writing the lifecycle'
);
select throws_ok(
  $$insert into public.services (creative_id, name, slug, currency, pricing_mode)
    values ('00000000-0000-0000-0000-0000000000c1', 'X', 'x', 'NGN', 'FIXED')$$,
  '42501', null, 'Nobody creates a Service for someone else'
);
select throws_ok(
  $$insert into public.services (creative_id, name, slug, currency, pricing_mode)
    values ('00000000-0000-0000-0000-0000000000a1', 'Again', 'logo', 'NGN', 'FIXED')$$,
  '23505', null, 'Slugs are unique within a Creative''s profile'
);

select lives_ok(
  $$insert into public.service_packages (id, service_id, name, amount_minor, turnaround_value, turnaround_unit, revision_kind, revision_count)
    values ('00000000-0000-0000-0000-000000005101', '00000000-0000-0000-0000-000000005001',
            'Starter', 15000000, 5, 'BUSINESS_DAYS', 'FIXED', 2);
    insert into public.service_addons (id, service_id, name, amount_minor)
    values ('00000000-0000-0000-0000-000000005201', '00000000-0000-0000-0000-000000005001', 'Brand Guidelines', 5000000);
    insert into public.service_deliverables (service_id, package_id, name)
    values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-000000005101', 'Primary logo');
    insert into public.service_option_groups (id, service_id, label, selection_mode)
    values ('00000000-0000-0000-0000-000000005301', '00000000-0000-0000-0000-000000005001', 'File formats', 'MULTIPLE');
    insert into public.service_options (service_id, option_group_id, label, price_modifier_minor)
    values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-000000005301', 'SVG', 0);
    insert into public.service_delivery_options (service_id, label, is_standard, turnaround_value, turnaround_unit)
    values ('00000000-0000-0000-0000-000000005001', 'Standard', true, 5, 'BUSINESS_DAYS');
    insert into public.service_charges (service_id, label, modifier_kind, modifier_bps)
    values ('00000000-0000-0000-0000-000000005001', 'VAT', 'PERCENT', 750)$$,
  'A Creative builds scope and pricing in a Draft'
);
select throws_ok(
  $$insert into public.service_packages (service_id, name, amount_minor, turnaround_value, turnaround_unit, revision_kind)
    values ('00000000-0000-0000-0000-000000005001', 'Bad', -1, 5, 'BUSINESS_DAYS', 'NONE')$$,
  '23514', null, 'Amounts cannot be negative'
);
select throws_ok(
  $$insert into public.service_options (service_id, option_group_id, label, price_modifier_minor)
    values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-000000005301', 'Cheaper', -100)$$,
  '23514', null, 'Options never reduce the price'
);
select throws_ok(
  $$insert into public.service_delivery_options (service_id, label, is_standard, turnaround_value, turnaround_unit)
    values ('00000000-0000-0000-0000-000000005001', 'Also standard', true, 3, 'BUSINESS_DAYS')$$,
  '23505', null, 'A Service has one standard delivery option'
);
select lives_ok(
  $$insert into public.service_dependencies (service_id, prerequisite_type, prerequisite_id, dependent_type, dependent_id)
    values ('00000000-0000-0000-0000-000000005001', 'PACKAGE', '00000000-0000-0000-0000-000000005101',
            'ADDON', '00000000-0000-0000-0000-000000005201')$$,
  'An add-on can require a package'
);
select throws_ok(
  $$insert into public.service_dependencies (service_id, prerequisite_type, prerequisite_id, dependent_type, dependent_id)
    values ('00000000-0000-0000-0000-000000005001', 'PACKAGE', gen_random_uuid(),
            'ADDON', '00000000-0000-0000-0000-000000005201')$$,
  '23503', null, 'Dependencies must point at items of the same Service'
);

-- A second Draft, to prove children can't cross Services.
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, terms_content)
values ('00000000-0000-0000-0000-000000005002', '00000000-0000-0000-0000-0000000000a1',
        'Brand Copy', 'brand-copy', 'NGN', 'FIXED', 'Draft terms');
select throws_ok(
  $$insert into public.service_deliverables (service_id, package_id, name)
    values ('00000000-0000-0000-0000-000000005002', '00000000-0000-0000-0000-000000005101', 'Stolen')$$,
  '23503', null, 'A deliverable can only use a package of its own Service'
);

select lives_ok(
  $$insert into public.service_payment_methods (service_id, creative_id, payment_method_id)
    values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
            '00000000-0000-0000-0000-00000000aa01')$$,
  'A Creative offers one of their payment methods on a Service'
);
select throws_ok(
  $$insert into public.service_payment_methods (service_id, creative_id, payment_method_id)
    values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
            '00000000-0000-0000-0000-00000000cc01')$$,
  '23503', null, 'Nobody offers another Creative''s payment method'
);

-- Brief with one-level logic.
select lives_ok(
  $$insert into public.brief_sections (id, service_id, title)
    values ('00000000-0000-0000-0000-000000006001', '00000000-0000-0000-0000-000000005001', 'About your brand');
    insert into public.brief_questions (id, service_id, section_id, type, label, required)
    values ('00000000-0000-0000-0000-000000006101', '00000000-0000-0000-0000-000000005001',
            '00000000-0000-0000-0000-000000006001', 'SINGLE_CHOICE', 'Do you have a logo?', true);
    insert into public.brief_question_choices (service_id, question_id, label)
    values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-000000006101', 'Yes');
    insert into public.brief_questions (id, service_id, section_id, type, label,
                                        condition_source_question_id, condition_equals)
    values ('00000000-0000-0000-0000-000000006102', '00000000-0000-0000-0000-000000005001',
            '00000000-0000-0000-0000-000000006001', 'FILE', 'Upload it',
            '00000000-0000-0000-0000-000000006101', 'yes')$$,
  'A Creative builds a Brief with a conditional question'
);
select throws_ok(
  $$insert into public.brief_questions (service_id, section_id, type, label,
                                        condition_source_question_id, condition_equals)
    values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-000000006001',
            'SHORT_TEXT', 'Nested', '00000000-0000-0000-0000-000000006102', 'x')$$,
  '23514', null, 'Brief conditions are one level only'
);

-- Drafts are private --------------------------------------------------------
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.services), 0, 'Drafts are not public');

-- The server publishes it (8e runs this after the publish checks).
reset role;
update public.services set lifecycle = 'PUBLISHED', published_at = now()
where id = '00000000-0000-0000-0000-000000005001';

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.services), 1, 'Published Services are public');
select is((select count(*)::int from public.service_packages), 1, 'Their packages are public');
select is((select count(*)::int from public.brief_questions), 2, 'Their Brief is public');
select is((select count(*)::int from public.service_payment_methods), 0,
  'Payment methods on a Service stay private (PAY-003)');

-- Live Services change through Publish changes (D-042) ----------------------
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$update public.services set name = 'Logo Design Pro' where id = '00000000-0000-0000-0000-000000005001'$$,
  '42501', null, 'A live Service is not edited in place'
);
select lives_ok(
  $$update public.services set display_order = 3 where id = '00000000-0000-0000-0000-000000005001'$$,
  'A live Service can still be reordered'
);
select throws_ok(
  $$insert into public.service_packages (service_id, name, amount_minor, turnaround_value, turnaround_unit, revision_kind)
    values ('00000000-0000-0000-0000-000000005001', 'Premium', 30000000, 10, 'BUSINESS_DAYS', 'NONE')$$,
  '42501', null, 'A live Service''s packages are not edited in place'
);
select lives_ok(
  $$insert into public.service_pending_changes (service_id, document)
    values ('00000000-0000-0000-0000-000000005001', '{"name":"Logo Design Pro"}')$$,
  'Edits to a live Service are saved as unpublished changes'
);
delete from public.services where id = '00000000-0000-0000-0000-000000005001';
select ok(
  exists (select 1 from public.services where id = '00000000-0000-0000-0000-000000005001'),
  'A live Service cannot be deleted'
);

-- Another Creative -------------------------------------------------------------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is((select count(*)::int from public.service_pending_changes), 0,
  'Unpublished changes are private to their Creative');
select lives_ok(
  $$insert into public.services (id, creative_id, name, slug, currency, pricing_mode)
    values ('00000000-0000-0000-0000-000000007001', '00000000-0000-0000-0000-0000000000c1',
            'Logo Build', 'logo', 'USD', 'FIXED')$$,
  'Another Creative can use the same slug'
);
select throws_ok(
  $$update public.creative_profiles set selected_free_service_id = '00000000-0000-0000-0000-000000005001'
    where user_id = '00000000-0000-0000-0000-0000000000c1'$$,
  '23503', null, 'The free Service must be the Creative''s own'
);
select lives_ok(
  $$update public.creative_profiles set selected_free_service_id = '00000000-0000-0000-0000-000000007001'
    where user_id = '00000000-0000-0000-0000-0000000000c1'$$,
  'A Creative chooses one of their own Services as free'
);
select is(
  (select count(*)::int from public.services where creative_id = '00000000-0000-0000-0000-0000000000a1'),
  1, 'Other Creatives see only Ada''s public Service, not her Draft'
);

-- Server-side changes ------------------------------------------------------------
reset role;
update public.services set terms_content = 'Terms v2' where id = '00000000-0000-0000-0000-000000005001';
update public.services set terms_content = 'Still a draft' where id = '00000000-0000-0000-0000-000000005002';
select is(
  (select array_agg(terms_version order by slug) from public.services
   where creative_id = '00000000-0000-0000-0000-0000000000a1'),
  array[1, 2], 'Terms get a new version only once a Service has been public'
);

-- Unpublished and edited as a Draft: autosaves share one new version.
update public.services set lifecycle = 'DRAFT' where id = '00000000-0000-0000-0000-000000005001';
update public.services set terms_content = 'Terms v3 draft' where id = '00000000-0000-0000-0000-000000005001';
update public.services set terms_content = 'Terms v3' where id = '00000000-0000-0000-0000-000000005001';
update public.services set lifecycle = 'PUBLISHED' where id = '00000000-0000-0000-0000-000000005001';
select is(
  (select terms_version from public.services where id = '00000000-0000-0000-0000-000000005001'),
  3, 'Autosaves before republishing make one new terms version, not one each'
);

delete from public.service_packages where id = '00000000-0000-0000-0000-000000005101';
select is((select count(*)::int from public.service_dependencies), 0,
  'Removing an item removes its dependencies');

update public.services set moderation = 'PLATFORM_DISABLED'
where id = '00000000-0000-0000-0000-000000005001';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is(
  (select count(*)::int from public.services where creative_id = '00000000-0000-0000-0000-0000000000a1'),
  0, 'Platform-disabled Services are not public (D-003)'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.services), 3, 'Admins read every Service');

select * from finish();
rollback;
