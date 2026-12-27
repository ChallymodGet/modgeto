-- Phase 9b phone verification codes (AUTH-004, D-041, D-053).
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
truncate auth.users cascade;
select plan(55);

-- a1: email confirmed. b1: email not yet confirmed. c1 and d1: limits.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi"}', null, false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'bola@example.com', '{"full_name":"Bola"}', now(), false),
  ('00000000-0000-0000-0000-0000000000e1', 'femi@example.com', '{"full_name":"Femi"}', now(), false);

create function pg_temp.h(code text) returns text language sql as $$
  select repeat(code, 10) || substr(md5(code), 1, 4);
$$;
create function pg_temp.issue(u text, phone text, code text, ip text default '10.0.0.1')
returns text language sql as $$
  select outcome from public.issue_phone_code(
    ('00000000-0000-0000-0000-0000000000' || u)::uuid, phone, pg_temp.h(code), ip);
$$;
-- Opens the latest code and answers it with a server-made code, as the server does.
create function pg_temp.check_code(u text, code text) returns text language plpgsql as $$
declare
  uid uuid := ('00000000-0000-0000-0000-0000000000' || u)::uuid;
  o record;
  a record;
begin
  select * into o from public.open_phone_code(uid);
  if o.outcome <> 'OPEN' then
    return o.outcome || case when o.outcome = 'TOO_MANY_ATTEMPTS' then ':0' else '' end;
  end if;
  select * into a from public.answer_phone_code(uid, o.verification_id, pg_temp.h(code), null);
  return a.outcome || coalesce(':' || a.attempts_left, '');
end;
$$;
-- Moves a person's codes back in time, to step past the cooldown or windows.
create function pg_temp.age(u text, secs int) returns void language sql as $$
  update public.phone_verifications
     set created_at = created_at - make_interval(secs => secs),
         expires_at = expires_at - make_interval(secs => secs)
   where user_id = ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.status(u text) returns text language sql as $$
  select account_status::text from public.profiles
   where id = ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;

-- Access -------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'public.issue_phone_code(uuid,text,text,text)', 'execute'),
  'People cannot issue their own codes');
select ok(not has_function_privilege('authenticated', 'public.answer_phone_code(uuid,uuid,text,boolean)', 'execute'),
  'People cannot answer codes directly');
select ok(not has_function_privilege('anon', 'public.answer_phone_code(uuid,uuid,text,boolean)', 'execute'),
  'Visitors cannot answer codes');
select ok(not has_function_privilege('authenticated', 'public.open_phone_code(uuid)', 'execute'),
  'People cannot open codes directly');
select ok(not has_function_privilege('authenticated', 'public.attach_phone_code(uuid,text)', 'execute'),
  'People cannot attach provider codes');
select ok(not has_function_privilege('authenticated', 'public.fail_phone_code(uuid)', 'execute'),
  'People cannot mark codes failed');
select ok(not has_function_privilege('authenticated', 'public.activate_if_verified(uuid)', 'execute'),
  'People cannot activate accounts');
select ok(has_function_privilege('service_role', 'public.issue_phone_code(uuid,text,text,text)', 'execute'),
  'The server can issue codes');
select ok(has_function_privilege('service_role', 'public.answer_phone_code(uuid,uuid,text,boolean)', 'execute'),
  'The server can answer codes');
select ok(not has_table_privilege('authenticated', 'public.phone_verifications', 'select'),
  'People cannot read codes');
select ok(not has_table_privilege('anon', 'public.phone_verifications', 'select'),
  'Visitors cannot read codes');

-- Issue and cooldown -------------------------------------------------------------------
select is(pg_temp.check_code('a1', '111111'), 'NO_CODE', 'Nothing to check before a code is sent');
select is(pg_temp.issue('a1', '+2348030000001', '111111'), 'ISSUED', 'First code is issued');
select is(pg_temp.issue('a1', '+2348030000001', '222222'), 'COOLDOWN', 'A second code within a minute waits');
select ok(
  (select retry_after_seconds between 1 and 60 from public.issue_phone_code(
     '00000000-0000-0000-0000-0000000000a1', '+2348030000001', pg_temp.h('222222'), '10.0.0.1')),
  'The cooldown says how long to wait');

-- Checking ------------------------------------------------------------------------------
select is(pg_temp.check_code('a1', '999999'), 'WRONG_CODE:4', 'A wrong code uses up a try');
select is(pg_temp.check_code('a1', '999999'), 'WRONG_CODE:3', 'Tries count down');
select is(
  (select phone_verified_at from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  null, 'Wrong codes never verify the phone');

-- A new code replaces the old one.
select pg_temp.age('a1', 61);
select is(pg_temp.issue('a1', '+2348030000002', '333333'), 'ISSUED', 'A new code after the cooldown');
select is(pg_temp.check_code('a1', '111111'), 'WRONG_CODE:4', 'The replaced code no longer works');
select is(pg_temp.check_code('a1', '333333'), 'VERIFIED', 'The latest code verifies');
select is(
  (select phone from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  '+2348030000002', 'The profile gets the number the code was sent to');
select isnt(
  (select phone_verified_at from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  null, 'The phone is marked verified');
select is(pg_temp.status('a1'), 'ACTIVE', 'Email and phone verified: the account is active');
select is(pg_temp.check_code('a1', '000000'), 'VERIFIED', 'Checking again after verifying changes nothing');
select is(pg_temp.issue('a1', '+2348030000002', '444444'), 'VERIFIED', 'No new codes once verified');

-- Too many wrong codes and expiry -----------------------------------------------------
select is(pg_temp.issue('b1', '+2348030000003', '555555'), 'ISSUED', 'Code for an unconfirmed email');
select pg_temp.check_code('b1', '000001');
select pg_temp.check_code('b1', '000002');
select pg_temp.check_code('b1', '000003');
select is(pg_temp.check_code('b1', '000004'), 'WRONG_CODE:1', 'One try left');
select is(pg_temp.check_code('b1', '000005'), 'TOO_MANY_ATTEMPTS:0', 'The fifth wrong code locks it');
select is(pg_temp.check_code('b1', '555555'), 'TOO_MANY_ATTEMPTS:0', 'Even the right code is refused once locked');
select pg_temp.age('b1', 61);
select is(pg_temp.issue('b1', '+2348030000003', '666666'), 'ISSUED', 'A new code after a lock');
select pg_temp.age('b1', 601);
select is(pg_temp.check_code('b1', '666666'), 'EXPIRED', 'Codes expire after ten minutes');
select pg_temp.age('b1', 61);
select is(pg_temp.issue('b1', '+2348030000003', '777777'), 'ISSUED', 'Another code');
select is(pg_temp.check_code('b1', '777777'), 'VERIFIED', 'Verified with an unconfirmed email');
select is(pg_temp.status('b1'), 'PENDING_VERIFICATION', 'Not active until the email is confirmed too');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000b1';
select is(pg_temp.status('b1'), 'ACTIVE', 'Confirming the email then activates the account');

-- Failed sends and limits ---------------------------------------------------------------
select is(pg_temp.issue('c1', '+2348030000004', '100000'), 'ISSUED', 'Code issued');
select public.fail_phone_code(
  (select id from public.phone_verifications
    where user_id = '00000000-0000-0000-0000-0000000000c1' order by created_at desc limit 1));
select is(pg_temp.check_code('c1', '100000'), 'NO_CODE', 'A code that failed to send cannot be used');
select is(pg_temp.issue('c1', '+2348030000004', '100001'), 'ISSUED', 'A failed send does not start the cooldown');
-- Four sends on this number so far... make it five within the hour, then the sixth is refused.
select pg_temp.age('c1', 61);
select pg_temp.issue('c1', '+2348030000004', '100002');
select pg_temp.age('c1', 61);
select pg_temp.issue('c1', '+2348030000004', '100003');
select pg_temp.age('c1', 61);
select is(pg_temp.issue('c1', '+2348030000004', '100004'), 'ISSUED', 'Fifth code this hour');
select pg_temp.age('c1', 61);
select is(pg_temp.issue('c1', '+2348030000004', '100005'), 'LIMIT', 'Sixth code for one number in an hour is refused');
select is(pg_temp.issue('c1', '+2348030000005', '100006', '10.0.0.2'), 'ISSUED',
  'A different number is still allowed');
-- The per-phone limits count only the account's own sends (D-072): sends from
-- other accounts can't block a person's verification.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values ('00000000-0000-0000-0000-0000000000f1', 'yemi@example.com', '{"full_name":"Yemi"}', now(), false);
select is(pg_temp.issue('f1', '+2348030000004', '300000', '10.0.0.3'), 'ISSUED',
  'Another account can still get a code for a number Tunde used up');
select pg_temp.age('c1', 61);
select is(pg_temp.issue('c1', '+2348030000004', '100007', '10.0.0.4'), 'LIMIT',
  'while Tunde''s own limit for it still holds');

-- 20 codes from one network in the last hour (any accounts): the next is refused.
insert into public.phone_verifications (user_id, phone, code_hash, ip, attempts_left, state, created_at, expires_at)
select '00000000-0000-0000-0000-0000000000a1', '+23481' || lpad(g::text, 8, '0'), pg_temp.h('000000'),
       '10.9.9.9', 5, 'SUPERSEDED', now() - interval '30 minutes', now()
  from generate_series(1, 20) g;
select is(pg_temp.issue('d1', '+2348030000006', '200000', '10.9.9.9'), 'LIMIT',
  'Too many codes from one network in an hour');
-- 10 codes for one account in the last day: the next is refused, whatever the number.
insert into public.phone_verifications (user_id, phone, code_hash, ip, attempts_left, state, created_at, expires_at)
select '00000000-0000-0000-0000-0000000000d1', '+23482' || lpad(g::text, 8, '0'), pg_temp.h('000000'),
       '10.8.' || g, 5, 'SUPERSEDED', now() - interval '3 hours', now()
  from generate_series(1, 10) g;
select is(pg_temp.issue('d1', '+2348030000007', '200001', '10.7.7.7'), 'LIMIT',
  'Too many codes for one account in a day');
select ok(
  (select retry_after_seconds between 75000 and 86400 from public.issue_phone_code(
     '00000000-0000-0000-0000-0000000000d1', '+2348030000007', pg_temp.h('200001'), '10.7.7.7')),
  'The limit says when codes can be sent again');

-- Codes Termii makes (Voice Token): Termii's verdict decides, our tries still apply.
select is(
  (select outcome from public.issue_phone_code('00000000-0000-0000-0000-0000000000e1',
     '+2348030000008', null, '10.6.6.6')),
  'ISSUED', 'A provider code is issued without a hash');
select is(pg_temp.check_code('e1', '123456'), 'NO_CODE', 'Not usable until Termii confirms the call');
select public.attach_phone_code(
  (select id from public.phone_verifications
    where user_id = '00000000-0000-0000-0000-0000000000e1' order by created_at desc limit 1),
  'pin-1');
select is(
  (select outcome || ':' || provider_ref from public.open_phone_code('00000000-0000-0000-0000-0000000000e1')),
  'OPEN:pin-1', 'The server gets the pin id to check with Termii');
select is(
  (select outcome || ':' || attempts_left from public.answer_phone_code(
     '00000000-0000-0000-0000-0000000000e1',
     (select verification_id from public.open_phone_code('00000000-0000-0000-0000-0000000000e1')),
     null, false)),
  'WRONG_CODE:4', 'Termii says wrong: a try is used');
select is(
  (select outcome from public.answer_phone_code(
     '00000000-0000-0000-0000-0000000000e1', gen_random_uuid(), null, true)),
  'NO_CODE', 'An answer for another code is refused');
select is(
  (select outcome from public.answer_phone_code(
     '00000000-0000-0000-0000-0000000000e1',
     (select verification_id from public.open_phone_code('00000000-0000-0000-0000-0000000000e1')),
     pg_temp.h('000000'), null)),
  'WRONG_CODE', 'A provider code is never accepted by hash');
select is(
  (select outcome from public.answer_phone_code(
     '00000000-0000-0000-0000-0000000000e1',
     (select verification_id from public.open_phone_code('00000000-0000-0000-0000-0000000000e1')),
     null, true)),
  'VERIFIED', 'Termii says right: the phone is verified');
select is(pg_temp.status('e1'), 'ACTIVE', 'And the account is active');

select * from finish();
rollback;
