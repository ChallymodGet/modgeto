-- RC-009 historical integrity (Phase 14d-1): changing a live Service, its
-- price, Brief and terms, the Creative's subscription and availability leaves
-- every submitted Request, agreement, terms acceptance and Project as it was.
-- Uses the local seed (supabase/seed.sql). Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- What Ada's Requests, and what was agreed on them, look like now.
create temp table before_requests as
  select id, to_jsonb(r) - 'updated_at' as row from public.requests r
   where creative_id = (select user_id from public.creative_profiles where username = 'ada');
create temp table before_agreements as
  select a.id, to_jsonb(a) as row from public.commercial_agreements a
    join before_requests r on r.id = a.request_id;
create temp table before_proposals as
  select p.id, to_jsonb(p) as row from public.commercial_proposals p
    join before_requests r on r.id = p.request_id;
create temp table before_acceptances as
  select t.id, to_jsonb(t) as row from public.terms_acceptances t
    join before_requests r on r.id = t.request_id;
create temp table before_projects as
  select p.id, to_jsonb(p) - 'updated_at' as row from public.projects p
    join before_requests r on r.id = p.request_id;

select ok((select count(*) from before_requests) >= 10
  and (select count(*) from before_projects) >= 2
  and (select count(*) from before_acceptances) >= 1,
  'Ada has submitted Requests, agreements, terms acceptances and Projects to protect');

-- Brand Identity becomes a different Service: new name and price, no packages,
-- no add-ons, no Brief, new terms. Through the same function the app uses.
select is(public.apply_service_changes(
  (select user_id from public.creative_profiles where username = 'ada'),
  (select s.id from public.services s join public.creative_profiles c on c.user_id = s.creative_id
    where c.username = 'ada' and s.slug = 'brand-identity'),
  jsonb_build_object(
    'service', jsonb_build_object(
      'category_id', null, 'name', 'Logo Refresh', 'slug', 'brand-identity',
      'short_description', 'A quick logo refresh.', 'detailed_description', null,
      'currency', 'NGN', 'pricing_mode', 'FIXED', 'base_amount_minor', '9900000',
      'revision_kind', 'FIXED', 'revision_count', 1, 'additional_revision_amount_minor', null,
      'commitment_mode', 'NONE', 'commitment_bps', null,
      'terms_content', 'Entirely new terms.', 'brief_intro', null),
    'service_delivery_options', jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(),
      'service_id', (select s.id from public.services s join public.creative_profiles c
        on c.user_id = s.creative_id where c.username = 'ada' and s.slug = 'brand-identity'),
      'label', 'Standard', 'is_standard', true, 'modifier_kind', null,
      'modifier_amount_minor', null, 'modifier_bps', null,
      'turnaround_value', 3, 'turnaround_unit', 'BUSINESS_DAYS', 'display_order', 0)))),
  'APPLIED', 'A live Service with Requests can change its price, scope, Brief and terms');
select is((select name || '|' || base_amount_minor || '|' || terms_version from public.services s
    join public.creative_profiles c on c.user_id = s.creative_id
   where c.username = 'ada' and s.slug = 'brand-identity'),
  'Logo Refresh|9900000|2', 'The live Service now shows the change');
select is((select count(*)::int from public.service_packages p join public.services s on s.id = p.service_id
    join public.creative_profiles c on c.user_id = s.creative_id
   where c.username = 'ada' and s.slug = 'brand-identity'), 0, 'and its packages are gone');

-- Ada becomes Unavailable and loses her paid capacity.
update public.creative_profiles set availability = 'UNAVAILABLE' where username = 'ada';
select public.end_paid_capacity(s, 'CANCELLED') from public.creative_subscriptions s
 where s.creative_id = (select user_id from public.creative_profiles where username = 'ada');
select is((select published_service_limit from public.creative_subscriptions
  where creative_id = (select user_id from public.creative_profiles where username = 'ada')), 1,
  'Ada is back to one free Service');

-- Nothing that was submitted or agreed moved.
select is((select count(*)::int from public.requests r join before_requests b using (id)),
  (select count(*)::int from before_requests), 'Every Request is still there');
select is((select count(*)::int from before_requests b join public.requests r using (id)
   where (to_jsonb(r) - 'updated_at') <> b.row), 0,
  'Every Request keeps its status, snapshots, price and commitment');
select is((select count(*)::int from before_requests b join public.requests r using (id)
   where r.service_snapshot <> b.row->'service_snapshot'
      or r.price_snapshot <> b.row->'price_snapshot'
      or r.brief_snapshot <> b.row->'brief_snapshot'
      or r.terms_snapshot <> b.row->'terms_snapshot'
      or r.scope_snapshot <> b.row->'scope_snapshot'
      or r.commitment_snapshot <> b.row->'commitment_snapshot'), 0,
  'including each snapshot of the Service, price, Brief, terms, scope and commitment');
select is((select count(*)::int from before_agreements b left join public.commercial_agreements a using (id)
   where a.id is null or to_jsonb(a) <> b.row), 0, 'Agreements are unchanged');
select is((select count(*)::int from before_proposals b left join public.commercial_proposals p using (id)
   where p.id is null or to_jsonb(p) <> b.row), 0, 'Proposals are unchanged');
select is((select count(*)::int from before_acceptances b left join public.terms_acceptances t using (id)
   where t.id is null or to_jsonb(t) <> b.row), 0, 'Terms acceptances keep the terms that were accepted');
select is((select count(*)::int from before_projects b left join public.projects p using (id)
   where p.id is null or (to_jsonb(p) - 'updated_at') <> b.row), 0,
  'Projects keep what was agreed');

select * from finish();
rollback;
