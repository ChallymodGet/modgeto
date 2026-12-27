-- Changed links keep working (D-047 usernames, D-070 Service links).
-- Uses the local seed (supabase/seed.sql). Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create temp table ada_id as select user_id as id from public.creative_profiles where username = 'ada';
grant select on ada_id to anon, authenticated;
create function pg_temp.ada() returns uuid language sql as $$ select id from ada_id; $$;
create function pg_temp.svc(link text) returns uuid language sql as $$
  select id from public.services where creative_id = pg_temp.ada() and slug = link;
$$;
-- A complete fixed-price Service at the given link, as the Server Action sends it.
create function pg_temp.rows(sid uuid, link text) returns jsonb language sql as $$
  select jsonb_build_object(
    'service', jsonb_build_object(
      'category_id', null, 'name', 'Brand Identity', 'slug', link, 'short_description', 'A brand.',
      'detailed_description', null, 'currency', 'NGN', 'pricing_mode', 'FIXED',
      'base_amount_minor', '5000000', 'revision_kind', 'FIXED', 'revision_count', 2,
      'additional_revision_amount_minor', null, 'commitment_mode', 'NONE', 'commitment_bps', null,
      'terms_content', 'Terms', 'brief_intro', null),
    'service_delivery_options', jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'service_id', sid, 'label', 'Standard', 'is_standard', true,
      'modifier_kind', null, 'modifier_amount_minor', null, 'modifier_bps', null,
      'turnaround_value', 5, 'turnaround_unit', 'BUSINESS_DAYS', 'display_order', 0)));
$$;
create function pg_temp.moved(name text, link text default null) returns text language sql as $$
  select coalesce((select username || '/' || coalesce(slug, '') from public.moved_public_path(name, link)), 'none');
$$;

create temp table brand as select pg_temp.svc('brand-identity') as id;
grant select on brand to anon, authenticated;

-- Access ------------------------------------------------------------------------------
select ok(not has_table_privilege('anon', 'public.service_slug_redirects', 'insert'),
  'Visitors cannot add redirects');
select ok(not has_table_privilege('authenticated', 'public.service_slug_redirects', 'insert'),
  'Nor can signed-in people');

-- A live Service changes its link -------------------------------------------------------
select is(public.apply_service_changes(pg_temp.ada(), (select id from brand),
  pg_temp.rows((select id from brand), 'brand-studio')), 'APPLIED', 'Ada changes a live Service''s link');
select is((select service_id from public.service_slug_redirects
  where creative_id = pg_temp.ada() and old_slug = 'brand-identity'), (select id from brand),
  'The old link is held for that Service');
select ok((select expires_at = created_at + interval '12 months' from public.service_slug_redirects
  where old_slug = 'brand-identity'), 'for 12 months');

set local role anon;
select is(pg_temp.moved('ada', 'brand-identity'), 'ada/brand-studio', 'A visitor''s old link leads to the new one');
select is(pg_temp.moved('ada', 'brand-studio'), 'none', 'The current link needs no redirect');
select is(pg_temp.moved('ada', 'no-such-service'), 'none', 'An unknown link stays unknown');
reset role;

-- The held link stays with its Service ---------------------------------------------------
select is(public.apply_service_changes(pg_temp.ada(), pg_temp.svc('landing-page-design'),
  pg_temp.rows(pg_temp.svc('landing-page-design'), 'brand-identity')), 'SLUG_TAKEN',
  'Another of Ada''s Services cannot take the held link');
select is(public.apply_service_changes(pg_temp.ada(), (select id from brand),
  pg_temp.rows((select id from brand), 'brand-identity')), 'APPLIED',
  'The Service can take its old link back');
select is((select count(*)::int from public.service_slug_redirects where old_slug = 'brand-identity'), 0,
  'which ends that redirect');
select is((select count(*)::int from public.service_slug_redirects where old_slug = 'brand-studio'), 1,
  'and holds the link it left');

-- Drafts were never public ---------------------------------------------------------------
update public.services set slug = 'draft-renamed' where creative_id = pg_temp.ada() and lifecycle = 'DRAFT';
select is((select count(*)::int from public.service_slug_redirects s join public.services v on v.id = s.service_id
  where v.lifecycle = 'DRAFT'), 0, 'A Draft''s link change leaves no redirect');

-- Old usernames (D-047) ------------------------------------------------------------------
-- Renames run on the server only (D-072), as the signed-in Creative.
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.ada(), 'role', 'authenticated')::text, true);
set local role service_role;
select public.change_username('ada-studio');
reset role;
set local role anon;
select is(pg_temp.moved('ada', 'brand-identity'), 'ada-studio/brand-identity',
  'An old username leads to the new profile, keeping the Service link');
select is(pg_temp.moved('ada'), 'ada-studio/', 'and to the profile itself');
reset role;

-- Hidden profiles are not revealed -------------------------------------------------------
update public.profiles set account_status = 'SUSPENDED' where id = pg_temp.ada();
set local role anon;
select is(pg_temp.moved('ada'), 'none', 'A suspended Creative''s old links go nowhere');
reset role;

select * from finish();
rollback;
