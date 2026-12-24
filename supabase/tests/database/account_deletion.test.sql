-- Phase 14c account deletion (AUTH-008, D-069).
-- Run with `pnpm db:test` (local Supabase). Uses the local seed for open work.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

create function pg_temp.id(mail text) returns uuid language sql as $$
  select id from auth.users where email = mail;
$$;
create function pg_temp.admin() returns uuid language sql as $$
  select pg_temp.id('admin@example.com');
$$;

-- e1: a Creative with paid capacity, a saved card, a link, a payment method,
-- a profile photo, a draft, a queued email and a session; no open work.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values ('00000000-0000-0000-0000-0000000000e1', 'gone@example.com', '{"full_name":"Gone Soon"}',
        now(), false);
create function pg_temp.e1() returns uuid language sql as $$
  select '00000000-0000-0000-0000-0000000000e1'::uuid;
$$;
update public.profiles set account_status = 'ACTIVE', phone = '+2348000000099',
       phone_verified_at = now(), email_verified_at = now()
 where id = pg_temp.e1();
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction, about)
values (pg_temp.e1(), 'gonesoon', 'Gone Soon', 'Illustrator', 'Hello', 'About me');
update public.creative_subscriptions set status = 'ACTIVE', market = 'NG', published_service_limit = 3,
       current_period_start = now(), current_period_end = now() + interval '1 month',
       card_brand = 'visa', card_last4 = '4081'
 where creative_id = pg_temp.e1();
insert into public.subscription_payment_authorizations (subscription_id, authorization_code, customer_email)
select id, 'AUTH_test', 'gone@example.com' from public.creative_subscriptions where creative_id = pg_temp.e1();
insert into public.creative_links (creative_id, type, url, display_order)
values (pg_temp.e1(), 'BEHANCE', 'https://www.behance.net/gone', 1);
insert into public.creative_payment_methods (creative_id, type, label, instructions)
values (pg_temp.e1(), 'BANK_TRANSFER', 'Bank transfer', 'Account 0123456789');
insert into public.assets (id, owner_id, bucket, object_key, original_filename, mime_type, size_bytes,
                           visibility, category, security_status)
values ('00000000-0000-0000-0000-00000000a0e1', pg_temp.e1(), 'modgeto-public', 'avatars/gone.png',
        'gone.png', 'image/png', 100, 'PUBLIC', 'PROFILE_IMAGE', 'CLEAN');
update public.creative_profiles set avatar_asset_id = '00000000-0000-0000-0000-00000000a0e1'
 where user_id = pg_temp.e1();
insert into public.draft_configurations (client_id, service_id, selection, answers, validated_against_service_at)
select pg_temp.e1(), id, '{}', '{}', now() from public.services where lifecycle = 'PUBLISHED' limit 1;
insert into public.email_delivery_jobs (user_id, to_email, template, payload, idempotency_key)
values (pg_temp.e1(), 'gone@example.com', 'RequestSubmitted', '{}', 'test-e1');
insert into auth.sessions (id, user_id) values (gen_random_uuid(), pg_temp.e1());
insert into public.subscription_checkouts (subscription_id, creative_id, reference, reason,
  published_service_limit, market, amount_minor, currency, status)
select id, pg_temp.e1(), 'mgs_' || md5('e1'), 'UPGRADE', 4, 'NG', 1000, 'NGN', 'PENDING'
  from public.creative_subscriptions where creative_id = pg_temp.e1();

-- Refusals ------------------------------------------------------------------------------------
select ok((select bool_or(w ->> 'role' = 'CLIENT')
             from jsonb_array_elements(public.open_work(pg_temp.id('kemi@example.com'))) w),
  'A Client''s open Requests are open work');
select throws_ok($$select public.request_account_deletion(pg_temp.id('kemi@example.com'))$$,
  'P0001', 'OPEN_WORK', 'A Client with open Requests can''t delete yet');
select ok((select bool_or(w ->> 'kind' = 'PROJECT' and w ->> 'role' = 'CREATIVE')
             from jsonb_array_elements(public.open_work(pg_temp.id('ada@example.com'))) w),
  'A Creative''s Active Project is open work');
select throws_ok($$select public.request_account_deletion(pg_temp.id('ada@example.com'))$$,
  'P0001', 'OPEN_WORK', 'nor a Creative with an Active Project');
select throws_ok($$select public.request_account_deletion(pg_temp.admin())$$,
  'P0001', 'ADMIN_PROTECTED', 'Admins can''t delete their account here');
select is(public.open_work(pg_temp.e1()), '[]'::jsonb, 'The new Creative has no open work');
select throws_ok($$select public.request_account_deletion(pg_temp.e1())$$,
  'P0001', 'PAYMENT_IN_PROGRESS', 'A checkout started in the last hour holds deletion');
update public.subscription_checkouts set created_at = now() - interval '2 hours'
 where creative_id = pg_temp.e1();

-- Requesting deletion -------------------------------------------------------------------------
select ok(public.request_account_deletion(pg_temp.e1()) > now() + interval '29 days',
  'An abandoned checkout doesn''t; anonymised in 30 days');
select is((select account_status::text from public.profiles where id = pg_temp.e1()),
  'DELETION_PENDING', 'The account shows Deletion requested');
select ok((select banned_until > now() + interval '50 years' from auth.users where id = pg_temp.e1()),
  'Signing in is blocked');
select is((select count(*)::int from auth.sessions where user_id = pg_temp.e1()), 0,
  'and every session ends');
select is((select status::text || '/' || published_service_limit from public.creative_subscriptions
            where creative_id = pg_temp.e1()), 'CANCELLED/1', 'Paid capacity ends at once');
select is((select count(*)::int from public.subscription_payment_authorizations a
             join public.creative_subscriptions s on s.id = a.subscription_id
            where s.creative_id = pg_temp.e1()), 0, 'The saved card is deleted');
select is((select count(*)::int from public.draft_configurations where client_id = pg_temp.e1()), 0,
  'Drafts are deleted');
select is((select count(*)::int from public.email_delivery_jobs
            where user_id = pg_temp.e1() and status::text = 'PENDING'), 0,
  'No email goes out to them any more');
select is(public.is_public_creative(pg_temp.e1()), false, 'The public profile goes offline');
select public.notify(pg_temp.e1(), 'RequestUpdates', 'RequestSubmitted', 'REQUEST',
  gen_random_uuid(), 'New Request', 'Body', '/app/creative/requests');
select is((select count(*)::int from public.notifications
            where user_id = pg_temp.e1() and title = 'New Request'), 0,
  'Nobody being deleted is notified');
select throws_ok($$select public.request_account_deletion(pg_temp.e1())$$,
  'P0001', 'ALREADY_DELETING', 'Asking again does nothing');
select is((select count(*)::int from public.accounts_due_for_anonymising(100)), 0,
  'Nothing is anonymised before 30 days');
select is(public.anonymise_account(pg_temp.e1()), false, 'even when asked directly');

-- An Admin cancels it -------------------------------------------------------------------------
select is(public.admin_set_account_status(pg_temp.admin(), pg_temp.e1(), 'RESTORE', 'Asked by mistake'),
  'ACTIVE'::public.account_status, 'An Admin can cancel a deletion within 30 days');
select ok((select banned_until is null from auth.users where id = pg_temp.e1()),
  'and the person can sign in again');
select ok(exists (select 1 from public.audit_events where entity_id = pg_temp.e1()
                    and action = 'USER_DELETION_CANCELLED' and reason = 'Asked by mistake'),
  'It is audited with the reason');

-- Anonymising ---------------------------------------------------------------------------------
select lives_ok($$select public.request_account_deletion(pg_temp.e1())$$, 'They ask again');
update public.profiles set deletion_requested_at = now() - interval '31 days' where id = pg_temp.e1();
select is((select files from public.accounts_due_for_anonymising(100) where user_id = pg_temp.e1()),
  '[{"bucket":"modgeto-public","key":"avatars/gone.png"}]'::jsonb,
  'After 30 days it is due, with the profile photo to delete');
select is(public.anonymise_account(pg_temp.e1()), true, 'It is anonymised');
select is((select full_name || '|' || email || '|' || coalesce(phone, '-') from public.profiles
            where id = pg_temp.e1()),
  'Deleted account|deleted-00000000-0000-0000-0000-0000000000e1@deleted.invalid|-',
  'Name, email and phone are gone');
select is((select display_name || '|' || username || '|' || coalesce(about, '-') || '|'
                  || coalesce(avatar_asset_id::text, '-')
             from public.creative_profiles where user_id = pg_temp.e1()),
  'Deleted account|gonesoon|-|-', 'The Creative profile is emptied; the username stays reserved');
select is((select count(*)::int from public.creative_links where creative_id = pg_temp.e1())
        + (select count(*)::int from public.creative_payment_methods where creative_id = pg_temp.e1())
        + (select count(*)::int from public.assets where owner_id = pg_temp.e1())
        + (select count(*)::int from public.email_delivery_jobs where user_id = pg_temp.e1()),
  0, 'Links, payment methods, the photo record and email records are deleted');
select is((select coalesce(email, '-') || '|' || encrypted_password from auth.users where id = pg_temp.e1()),
  '-|', 'The sign-in email and password are deleted');
select is((select count(*)::int from auth.identities where user_id = pg_temp.e1()), 0,
  'and the sign-in identities');
select is(public.anonymise_account(pg_temp.e1()), false, 'Anonymising again does nothing');
select throws_ok($$select public.admin_set_account_status(pg_temp.admin(), pg_temp.e1(), 'RESTORE', 'Too late')$$,
  'P0001', 'INVALID_TRANSITION', 'An anonymised account can''t be restored');

-- Only the server --------------------------------------------------------------------------------
set local role authenticated;
select throws_ok($$select public.request_account_deletion('00000000-0000-0000-0000-0000000000e1')$$,
  '42501', null, 'Signed-in people can''t call it directly');
reset role;

select * from finish();
rollback;
