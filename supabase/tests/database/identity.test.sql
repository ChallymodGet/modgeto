-- Phase 8a identity rules and RLS. Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(27);

-- People -------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', null, false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'admin@example.com', '{"full_name":"Support"}', now(), false),
  ('00000000-0000-0000-0000-0000000000e1', null, '{}', null, true);

select is(
  (select count(*)::int from public.profiles), 4,
  'Every non-anonymous sign-up gets a profile; guests do not'
);
select is(
  (select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'Ada Okafor', 'The profile takes the sign-up name'
);
select ok(
  (select email_verified_at is null from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'),
  'Email verification follows auth.users'
);
select is(
  (select account_status::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'PENDING_VERIFICATION', 'New accounts start pending verification'
);

-- Sign-up metadata is untrusted: an oversized name is capped, not fatal.
insert into auth.users (id, email, raw_user_meta_data, is_anonymous)
values ('00000000-0000-0000-0000-0000000000f1', 'long@example.com',
        jsonb_build_object('full_name', repeat('x', 500)), false);
select is(
  (select char_length(full_name) from public.profiles where id = '00000000-0000-0000-0000-0000000000f1'),
  120, 'An oversized sign-up name is capped at 120 characters'
);
delete from auth.users where id = '00000000-0000-0000-0000-0000000000f1';

-- A guest converting with an email gets a profile (D-024).
update auth.users set email = 'guest@example.com', is_anonymous = false
where id = '00000000-0000-0000-0000-0000000000e1';
select ok(
  exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'),
  'A converted guest gets a profile'
);

update public.profiles set account_status = 'ACTIVE'
where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1');
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000d1');

insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello'),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde Bakare', 'Developer', 'Hi');
insert into public.creative_payment_methods (creative_id, type, label, instructions)
values ('00000000-0000-0000-0000-0000000000a1', 'BANK_TRANSFER', 'GTBank', 'Account 0123456789');

-- Usernames ------------------------------------------------------------------
select is(public.username_problem('ab'), 'LENGTH', 'Too short');
select is(public.username_problem('Ada_Studio'), 'CHARACTERS', 'Underscores are not allowed');
select is(public.username_problem('-ada'), 'HYPHEN_EDGE', 'No leading hyphen');
select is(public.username_problem('Admin'), 'RESERVED', 'Reserved names are case-insensitive');
select is(public.username_problem('ada'), 'TAKEN', 'Another Creative has it');
select is(
  public.username_problem('ada', '00000000-0000-0000-0000-0000000000a1'), null,
  'Your own username is not a problem for you'
);
select throws_ok(
  $$insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
    values ('00000000-0000-0000-0000-0000000000b1', 'dashboard', 'K', 'T', 'I')$$,
  '23514', null, 'Inserting a reserved username fails'
);

-- Act as Ada.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- Renames and username checks run on the server only (D-072).
select throws_ok($$select public.change_username('ada-studio')$$, '42501', null,
  'A signed-in person can''t rename directly, skipping the server''s checks');
select throws_ok($$select public.username_problem('ada-studio', null)$$, '42501', null,
  'or check usernames directly, skipping the rate limit');
set local role service_role;
select lives_ok($$select public.change_username('ada-studio')$$, 'Ada changes her username');
set local role authenticated;
select is(
  (select username from public.creative_profiles where user_id = '00000000-0000-0000-0000-0000000000a1'),
  'ada-studio', 'The new username is saved'
);
select ok(
  (select expires_at = created_at + interval '12 months' from public.username_redirects where old_username = 'ada'),
  'The old username redirects for 12 months (D-047)'
);
select throws_ok(
  $$update public.profiles set account_status = 'ACTIVE' where id = auth.uid()$$,
  '42501', null, 'People cannot change their own account status'
);
select is(
  (select count(*)::int from public.profiles), 1,
  'People read only their own profile'
);
select throws_ok($$select count(*) from public.admin_users$$, '42501', null,
  'Nobody reads admin_users through the API (no rights at all, D-072)');

-- Act as Tunde.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
set local role service_role;
select throws_ok(
  $$select public.change_username('ada')$$,
  '23514', null, 'A held old username cannot be claimed by someone else'
);
set local role authenticated;
select is(
  (select count(*)::int from public.creative_payment_methods), 0,
  'Payment methods are private to their Creative (PAY-003)'
);

-- Act as Ada again: taking back a held name ends its redirect.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
set local role service_role;
select lives_ok($$select public.change_username('ada')$$, 'Ada can take back her old username');
set local role authenticated;
select ok(
  not exists (select 1 from public.username_redirects where old_username = 'ada')
  and exists (select 1 from public.username_redirects where old_username = 'ada-studio'),
  'Her held name is released and the name she left is now held'
);

-- Anonymous visitors see active Creatives only.
reset role;
update public.profiles set account_status = 'SUSPENDED' where id = '00000000-0000-0000-0000-0000000000c1';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is(
  (select array_agg(username order by username) from public.creative_profiles), array['ada'],
  'Suspended Creatives are not public'
);

-- The Admin reads every profile.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 5, 'Admins read every profile');

select * from finish();
rollback;
