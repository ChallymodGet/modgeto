-- Phase 8e-2a Creative onboarding, profile and settings writes (PROF-001–006, D-055).
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories, public.action_rate_hits cascade;
select plan(37);

-- a1 and c1: active accounts. b1: email not confirmed. d1: already a Creative. e1: Guest.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi"}', null, false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'sola@example.com', '{"full_name":"Sola"}', now(), false),
  ('00000000-0000-0000-0000-0000000000e1', null, '{}', null, true);
update public.profiles set account_status = 'ACTIVE' where email <> 'kemi@example.com';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000d1', 'sola', 'Sola', 'Animator', 'Hello');
insert into public.creative_payment_methods (id, creative_id, type, label, instructions)
values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-0000000000d1',
        'BANK_TRANSFER', 'Sola bank', 'Account 1');

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.become(u text, username text) returns text language sql as $$
  select public.become_creative(pg_temp.uid(u), username, 'Ada Okafor', 'Brand Designer',
    'I design brands.', 'Lagos', array['DESIGN', 'DEVELOPMENT', 'DESIGN']::public.discipline[],
    '[{"type":"PORTFOLIO","url":"https://ada.example.com"},{"type":"BEHANCE","url":"https://behance.net/ada"}]',
    'LIMITED', 'Two slots this month', 'NGN', 5000,
    '[{"type":"BANK_TRANSFER","label":"GTBank","instructions":"0123456789"}]');
$$;

-- Access -------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated',
  'public.become_creative(uuid,text,text,text,text,text,public.discipline[],jsonb,public.availability,text,public.currency,integer,jsonb)',
  'execute'), 'People cannot make themselves Creatives directly');
select ok(not has_function_privilege('anon',
  'public.become_creative(uuid,text,text,text,text,text,public.discipline[],jsonb,public.availability,text,public.currency,integer,jsonb)',
  'execute'), 'Visitors cannot become Creatives');
select ok(not has_function_privilege('authenticated', 'public.note_action_rate(text,text,integer,integer)', 'execute'),
  'People cannot count rate limits themselves');
select ok(not has_table_privilege('authenticated', 'public.action_rate_hits', 'select'),
  'Rate limit records are private');
select ok(has_function_privilege('authenticated', 'public.set_creative_links(jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.set_creative_links(jsonb)', 'execute'),
  'Only signed-in people save their links');
select ok(not has_function_privilege('anon', 'public.set_creative_payment_methods(jsonb)', 'execute'),
  'Visitors cannot save payment methods');

-- Becoming a Creative ----------------------------------------------------------------------
select is(pg_temp.become('ff', 'nobody'), 'NO_ACCOUNT', 'An unknown person is refused');
select is(pg_temp.become('e1', 'guest-name'), 'NO_ACCOUNT', 'A Guest is refused');
select is(pg_temp.become('b1', 'kemi'), 'NOT_ACTIVE', 'An account still being verified is refused');
select is(pg_temp.become('a1', 'ab'), 'USERNAME:LENGTH', 'Too short a username is refused');
select is(pg_temp.become('a1', 'admin'), 'USERNAME:RESERVED', 'A reserved username is refused');
select is(pg_temp.become('a1', 'sola'), 'USERNAME:TAKEN', 'A taken username is refused');
select is((select count(*)::int from public.creative_profiles where user_id = pg_temp.uid('a1')), 0,
  'A refusal creates nothing');
select is(pg_temp.become('a1', '  Ada-Studio '), 'CREATED', 'An active account becomes a Creative');
select is((select username from public.creative_profiles where user_id = pg_temp.uid('a1')), 'ada-studio',
  'The username is stored trimmed and lowercase');
select is((select availability_note from public.creative_profiles where user_id = pg_temp.uid('a1')),
  'Two slots this month', 'A Limited availability keeps its note');
select is((select default_commitment_bps from public.creative_commercial_defaults where creative_id = pg_temp.uid('a1')),
  5000, 'Commercial defaults are saved privately');
select is((select count(*)::int from public.creative_disciplines where creative_id = pg_temp.uid('a1')), 2,
  'Disciplines are saved once each');
select is((select string_agg(type::text, ',' order by display_order) from public.creative_links
            where creative_id = pg_temp.uid('a1')), 'PORTFOLIO,BEHANCE', 'Links keep their order');
select is((select label from public.creative_payment_methods where creative_id = pg_temp.uid('a1')), 'GTBank',
  'Payment methods are saved');
select is((select count(*)::int from public.creative_subscriptions where creative_id = pg_temp.uid('a1')), 1,
  'The free subscription comes with the profile');
select is(pg_temp.become('a1', 'ada-again'), 'ALREADY_CREATIVE', 'Becoming a Creative happens once');
select is(pg_temp.become('c1', 'ADA-STUDIO'), 'USERNAME:TAKEN', 'Names are unique whatever the case');

-- Saving lists, as the person ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.set_creative_disciplines(array['WRITING']::public.discipline[])$$,
  'A Creative replaces their disciplines');
select is((select string_agg(discipline::text, ',') from public.creative_disciplines), 'WRITING',
  'Only the new disciplines remain');
select lives_ok($$select public.set_creative_links('[{"type":"DRIBBBLE","label":"Shots","url":"https://dribbble.com/ada"}]')$$,
  'A Creative replaces their links');
select is((select label || '@' || display_order from public.creative_links), 'Shots@0', 'The new link is first');

select lives_ok($$select public.set_creative_payment_methods(
  jsonb_build_array(
    jsonb_build_object('id', (select id from public.creative_payment_methods limit 1), 'type', 'BANK_TRANSFER',
                       'label', 'GTBank savings', 'instructions', '0123456789', 'active', false),
    jsonb_build_object('id', 'pm-new', 'type', 'CUSTOM', 'label', 'Cash', 'instructions', 'In person')))$$,
  'A Creative saves their payment methods');
select is((select string_agg(label || ':' || active, ',' order by label) from public.creative_payment_methods),
  'Cash:true,GTBank savings:false', 'Methods are updated and added');
select lives_ok($$select public.set_creative_payment_methods(
  '[{"id":"00000000-0000-0000-0000-00000000d001","type":"CUSTOM","label":"Taken over","instructions":"x"}]')$$,
  'Another Creative''s method id is treated as a new method');
select is((select count(*)::int from public.creative_payment_methods), 1,
  'Methods left out are removed, and only one remains');
reset role;
select is((select label from public.creative_payment_methods where id = '00000000-0000-0000-0000-00000000d001'),
  'Sola bank', 'Another Creative''s method is untouched');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select throws_ok($$select public.set_creative_links('[{"type":"PORTFOLIO","url":"https://x.example.com"}]')$$,
  null, null, 'Someone who is not a Creative cannot save links');
update public.creative_profiles set display_name = 'Hijack' where user_id = '00000000-0000-0000-0000-0000000000a1';
reset role;
select is((select display_name from public.creative_profiles where user_id = pg_temp.uid('a1')), 'Ada Okafor',
  'Nobody edits another Creative''s profile');

-- Rate limits ------------------------------------------------------------------------------
select ok((select bool_and(public.note_action_rate('username_check', '10.0.0.1', 3, 600)) from generate_series(1, 3)),
  'Calls under the limit are allowed');
select ok(not public.note_action_rate('username_check', '10.0.0.1', 3, 600), 'The next call is refused');
select ok(public.note_action_rate('username_check', '10.0.0.2', 3, 600)
  and public.note_action_rate('other_check', '10.0.0.1', 3, 600),
  'Other addresses and other actions are counted separately');

select * from finish();
rollback;
