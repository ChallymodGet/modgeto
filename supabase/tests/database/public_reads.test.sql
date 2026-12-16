-- Phase 8e-1 public reads. Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(4);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
update public.profiles set account_status = 'SUSPENDED' where id = '00000000-0000-0000-0000-0000000000c1';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello'),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde Bakare', 'Developer', 'Hi');
insert into public.creative_commercial_defaults (creative_id, default_currency, default_commitment_bps)
values ('00000000-0000-0000-0000-0000000000a1', 'NGN', 5000),
       ('00000000-0000-0000-0000-0000000000c1', 'USD', 3000);

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select default_currency::text || '/' || default_commitment_bps
   from public.public_commercial_defaults('00000000-0000-0000-0000-0000000000a1')), 'NGN/5000',
  'Visitors see a public Creative''s default currency and commitment');
select is((select count(*)::int from public.public_commercial_defaults('00000000-0000-0000-0000-0000000000c1')), 0,
  'But not a suspended Creative''s');
select is((select count(*)::int from public.creative_commercial_defaults), 0,
  'The rest of the commercial defaults stay private');
select is((select count(*)::int from public.profiles), 0, 'Visitors read no account records');

select * from finish();
rollback;
