-- Phase 8e-2c-2: names reach only the people who share a Request.
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(7);

-- a1 Creative, b1 Client of a1, c1 a stranger, d1 an Admin.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'admin@example.com', '{"full_name":"Support"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000d1');
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Studio', 'Designer', 'Hello');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms');
select public.submit_request('00000000-0000-0000-0000-0000000000b1',
  '00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-00000000f001', 'Bloom & Co',
  'CALCULATED', 'NGN', 20000000, null, '{"name":"Logo Design"}',
  '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}', '{"answers":{}}', '{"total":null}',
  '{"content":"Terms","version":1}', '{"bps":null}');
-- The Creative's profile stops being public: their Client still sees the name.
update public.profiles set account_status = 'SUSPENDED' where id = '00000000-0000-0000-0000-0000000000a1';

create function pg_temp.names() returns setof text language sql as $$
  select coalesce(display_name, full_name) from public.counterpart_names(array[
    '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1',
    '00000000-0000-0000-0000-0000000000c1']::uuid[]) order by 1;
$$;

select ok(not has_function_privilege('anon', 'public.counterpart_names(uuid[])', 'execute'),
  'Visitors cannot look up names');
select is((select array_to_string(proargnames, ',') from pg_proc where proname = 'counterpart_names'),
  'p_ids,id,full_name,display_name', 'Only names are returned');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select results_eq($$ select * from pg_temp.names() $$, array['Ada Studio', 'Kemi Adeyemi'],
  'A Creative sees their Client and themselves, not a stranger');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select results_eq($$ select * from pg_temp.names() $$, array['Ada Studio', 'Kemi Adeyemi'],
  'A Client sees their Creative, even when the profile is no longer public');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select results_eq($$ select * from pg_temp.names() $$, array['Tunde Bakare'],
  'A stranger sees only themselves');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from pg_temp.names()), 3, 'An Admin sees every name');
reset role;
set local request.jwt.claims = '{}';

select is((select count(*)::int from public.counterpart_names(array['00000000-0000-0000-0000-0000000000b1']::uuid[])), 0,
  'Without a session nobody is matched');

select * from finish();
rollback;
