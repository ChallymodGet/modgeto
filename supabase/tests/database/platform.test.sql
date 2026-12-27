-- Phase 8d-2 files, notifications, email jobs, audit and analytics (D-009, D-018, D-025, D-043).
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(42);
-- These tests check the tables' own rules, so the domain events (Phase 11a)
-- are switched off, as for the local seed.
select set_config('modgeto.seeding', 'on', true);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'admin@example.com', '{"full_name":"Support"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000d1');
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello'),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde Bakare', 'Developer', 'Hi');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values
  ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
   'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms'),
  ('00000000-0000-0000-0000-000000005002', '00000000-0000-0000-0000-0000000000a1',
   'New idea', 'new-idea', 'NGN', 'FIXED', 100, 'DRAFT', null, '');

-- Files by owner, category and visibility. Public images are checked straight
-- after upload (D-060), so they start CLEAN here; private files await a scan.
create function pg_temp.asset(
  id text, owner text, category public.asset_category, visibility public.asset_visibility,
  mime text default 'image/png', size bigint default 1000
) returns void language sql as $$
  insert into public.assets (id, owner_id, bucket, object_key, original_filename, mime_type,
                             size_bytes, visibility, category, security_status)
  values (('00000000-0000-0000-0000-00000000' || id)::uuid,
          ('00000000-0000-0000-0000-0000000000' || owner)::uuid,
          'modgeto', 'k/' || id, 'file-' || id, mime, size, visibility, category,
          case when visibility = 'PUBLIC' then 'CLEAN' else 'PENDING_SCAN' end::public.asset_security_status);
$$;
select pg_temp.asset('a001', 'a1', 'SERVICE_COVER', 'PUBLIC');
select pg_temp.asset('a002', 'a1', 'PROFILE_IMAGE', 'PUBLIC');
select pg_temp.asset('c001', 'c1', 'SERVICE_COVER', 'PUBLIC');
select pg_temp.asset('c002', 'c1', 'CLIENT_BRIEF_UPLOAD', 'PRIVATE', 'application/pdf');
select pg_temp.asset('b001', 'b1', 'CLIENT_BRIEF_UPLOAD', 'PRIVATE', 'application/pdf');
select pg_temp.asset('b002', 'b1', 'CLARIFICATION_ATTACHMENT', 'PRIVATE', 'text/plain');
select pg_temp.asset('b003', 'b1', 'PAYMENT_EVIDENCE', 'PRIVATE', 'image/jpeg');
select pg_temp.asset('a003', 'a1', 'WORK_SAMPLE', 'PUBLIC');
select pg_temp.asset('a004', 'a1', 'SERVICE_COVER', 'PUBLIC');
select pg_temp.asset('b004', 'b1', 'PROFILE_IMAGE', 'PUBLIC');
update public.assets set security_status = 'BLOCKED' where id = '00000000-0000-0000-0000-00000000a003';

-- File rules (D-018) ------------------------------------------------------------------
select throws_ok($$select pg_temp.asset('f001', 'b1', 'PROFILE_IMAGE', 'PUBLIC', 'image/svg+xml')$$,
  '23514', null, 'SVG is only for a Creative''s Service images');
select throws_ok($$select pg_temp.asset('f002', 'a1', 'SERVICE_COVER', 'PUBLIC', 'application/pdf')$$,
  '23514', null, 'Public files are images');
select throws_ok($$select pg_temp.asset('f003', 'b1', 'CLIENT_BRIEF_UPLOAD', 'PRIVATE', 'application/x-msdownload')$$,
  '23514', null, 'Only allowlisted file types');
select throws_ok($$select pg_temp.asset('f004', 'b1', 'CLIENT_BRIEF_UPLOAD', 'PRIVATE', 'application/pdf', 26214401)$$,
  '23514', null, 'At most 25 MB per file');
select throws_ok($$select pg_temp.asset('f005', 'b1', 'PAYMENT_EVIDENCE', 'PUBLIC', 'image/png')$$,
  '23514', null, 'Payment evidence is always private');
select throws_ok(
  $$update public.assets set owner_id = '00000000-0000-0000-0000-0000000000c1'
    where id = '00000000-0000-0000-0000-00000000b001'$$,
  '42501', null, 'A file record changes only its scan result'
);
select lives_ok(
  $$update public.assets set security_status = 'CLEAN' where id = '00000000-0000-0000-0000-00000000b001'$$,
  'The server records the scan result'
);

-- Public file links ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$update public.services set cover_asset_id = '00000000-0000-0000-0000-00000000a001'
    where id = '00000000-0000-0000-0000-000000005002'$$,
  'A Creative uses their own cover image'
);
select throws_ok(
  $$update public.services set cover_asset_id = '00000000-0000-0000-0000-00000000c001'
    where id = '00000000-0000-0000-0000-000000005002'$$,
  'P0001', 'ASSET_NOT_USABLE', 'Nobody uses another person''s file'
);
select throws_ok(
  $$update public.creative_profiles set avatar_asset_id = '00000000-0000-0000-0000-00000000a001'
    where user_id = '00000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'ASSET_NOT_USABLE', 'A file is used only for the purpose it was uploaded for'
);
select lives_ok(
  $$update public.profiles set avatar_asset_id = '00000000-0000-0000-0000-00000000a002'
    where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'People set their own profile image'
);
select throws_ok(
  $$insert into public.service_work_samples (service_id, title, image_asset_id)
    values ('00000000-0000-0000-0000-000000005002', 'Sample', '00000000-0000-0000-0000-00000000a003')$$,
  'P0001', 'ASSET_NOT_USABLE', 'A blocked file cannot be used'
);

-- Private file links through Request functions ---------------------------------------------
reset role;
create function pg_temp.submit(k uuid, files uuid[]) returns uuid language sql as $$
  select public.submit_request('00000000-0000-0000-0000-0000000000b1',
    '00000000-0000-0000-0000-000000005001', k, 'Bloom & Co', 'CALCULATED', 'NGN', 20000000, null,
    '{}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}', '{}', '{}',
    '{"content":"Terms","version":1}', '{}', files);
$$;
select throws_ok(
  $$select pg_temp.submit(gen_random_uuid(), array['00000000-0000-0000-0000-00000000c002'::uuid])$$,
  'P0001', 'ASSET_NOT_USABLE', 'A Client links only their own Brief files'
);
select lives_ok(
  $$select pg_temp.submit('00000000-0000-0000-0000-00000000f001',
    array['00000000-0000-0000-0000-00000000b001'::uuid])$$,
  'Brief files are linked to the Request at submission'
);
select is((select count(*)::int from public.request_brief_assets), 1, 'One Brief file is linked');
select throws_ok(
  $$select public.ask_client('00000000-0000-0000-0000-0000000000a1',
    (select id from public.requests limit 1), 'Can you share more?',
    array['00000000-0000-0000-0000-00000000b002'::uuid])$$,
  'P0001', 'ASSET_NOT_USABLE', 'Attachments are the author''s own files'
);
select public.ask_client('00000000-0000-0000-0000-0000000000a1',
  (select id from public.requests limit 1), 'Can you share more?');
select lives_ok(
  $$select public.reply_to_clarification('00000000-0000-0000-0000-0000000000b1',
    (select id from public.requests limit 1), 'Here you go',
    array['00000000-0000-0000-0000-00000000b002'::uuid])$$,
  'The Client attaches a file to a clarification reply (D-009)'
);
select throws_ok(
  $$insert into public.project_payment_declarations (request_id, client_id, payment_method_id,
      payment_method_type, payment_method_label, declared_amount_minor, currency, paid_on, evidence_asset_id)
    values ((select id from public.requests limit 1), '00000000-0000-0000-0000-0000000000b1',
      gen_random_uuid(), 'BANK_TRANSFER', 'GTBank', 100, 'NGN', current_date,
      '00000000-0000-0000-0000-00000000b001')$$,
  'P0001', 'ASSET_NOT_USABLE', 'Proof of payment must be a payment evidence file'
);

-- Who sees which file ------------------------------------------------------------------------
-- Ada's live Service and public profile use a001 and a002; her Draft uses a004;
-- Kemi (a Client) has a profile image; Tunde's c001 isn't used anywhere.
update public.services set cover_asset_id = '00000000-0000-0000-0000-00000000a001'
  where id = '00000000-0000-0000-0000-000000005001';
update public.services set cover_asset_id = '00000000-0000-0000-0000-00000000a004'
  where id = '00000000-0000-0000-0000-000000005002';
update public.creative_profiles set avatar_asset_id = '00000000-0000-0000-0000-00000000a002'
  where user_id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set avatar_asset_id = '00000000-0000-0000-0000-00000000b004'
  where id = '00000000-0000-0000-0000-0000000000b1';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is(
  (select array_agg(category::text order by category::text) from public.assets),
  array['PROFILE_IMAGE', 'SERVICE_COVER'],
  'Visitors see only files in use on a public profile or Service: no Client photo, Draft cover, unused or blocked file'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select count(*)::int from public.assets where owner_id = '00000000-0000-0000-0000-0000000000b1'),
  2, 'The Creative sees the Client''s files on their Request, not their profile photo or other files'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is(
  (select count(*)::int from public.assets where visibility = 'PRIVATE'
     and owner_id <> '00000000-0000-0000-0000-0000000000c1'),
  0, 'Other people see none of the Client''s private files'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(
  (select count(*)::int from public.assets where owner_id = '00000000-0000-0000-0000-0000000000b1'),
  4, 'People see all their own files'
);
select throws_ok(
  $$insert into public.assets (owner_id, bucket, object_key, original_filename, mime_type, size_bytes, visibility, category)
    values ('00000000-0000-0000-0000-0000000000b1', 'b', 'x', 'x', 'text/plain', 1, 'PRIVATE', 'CLIENT_BRIEF_UPLOAD')$$,
  '42501', null, 'File records are created by the server'
);

-- Notifications (D-043) ------------------------------------------------------------------------
reset role;
insert into public.notifications (user_id, type, entity_type, entity_id, title, body, href)
values ('00000000-0000-0000-0000-0000000000b1', 'RequestAccepted', 'REQUEST', gen_random_uuid(),
        'Request accepted', 'Ada accepted your Request.', '/app/client/requests/1');
select throws_ok(
  $$insert into public.notifications (user_id, type, entity_type, entity_id, title, body, href)
    values ('00000000-0000-0000-0000-0000000000b1', 'RequestAccepted', 'REQUEST', gen_random_uuid(),
            'T', 'B', 'https://example.com')$$,
  '23514', null, 'Notification links stay inside Modgeto'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.notifications), 1, 'People read their own notifications');
select lives_ok($$update public.notifications set read_at = now()$$, 'And mark them read');
select throws_ok($$update public.notifications set title = 'Changed'$$, '42501', null,
  'But never change what they say');
select lives_ok(
  $$insert into public.notification_email_preferences (user_id, event_type, email_enabled)
    values ('00000000-0000-0000-0000-0000000000b1', 'RequestAccepted', false)$$,
  'People turn an email off'
);
select throws_ok(
  $$insert into public.notification_email_preferences (user_id, event_type, email_enabled)
    values ('00000000-0000-0000-0000-0000000000a1', 'RequestAccepted', false)$$,
  '42501', null, 'Only for themselves'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.notifications), 0, 'Nobody reads someone else''s notifications');
update public.notifications set read_at = null;
reset role;
select isnt((select read_at from public.notifications limit 1), null,
  'Nobody changes someone else''s read state (8e-2d)');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok(
  $$insert into public.notification_email_preferences (user_id, event_type, email_enabled)
    values ('00000000-0000-0000-0000-0000000000b1', 'RequestAccepted', true)
    on conflict (user_id, event_type) do update set email_enabled = excluded.email_enabled$$,
  'Turning an email back on updates the same switch (8e-2d)'
);
select is((select email_enabled from public.notification_email_preferences), true,
  'One switch per event');

-- Email jobs, audit and analytics are server-side ------------------------------------------------
reset role;
insert into public.email_delivery_jobs (user_id, to_email, template, idempotency_key)
values ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', 'request-accepted', 'evt-1:b1');
select throws_ok(
  $$insert into public.email_delivery_jobs (user_id, to_email, template, idempotency_key)
    values ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', 'request-accepted', 'evt-1:b1')$$,
  '23505', null, 'A retried action queues one email'
);
insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id, previous_state, new_state)
values ('00000000-0000-0000-0000-0000000000a1', 'CREATIVE', 'SERVICE_PUBLISHED', 'SERVICE',
        '00000000-0000-0000-0000-000000005001', 'DRAFT', 'PUBLISHED');
select throws_ok(
  $$insert into public.audit_events (actor_role, action, entity_type, entity_id)
    values ('ADMIN', 'USER_SUSPENDED', 'USER', gen_random_uuid())$$,
  '23514', null, 'Only system events have no actor'
);
select throws_ok($$update public.audit_events set reason = 'x'$$, '42501', null, 'The audit log is append-only');
select throws_ok(
  $$insert into public.analytics_events (event_name) values ('Brief Answer')$$,
  '23514', null, 'Analytics event names follow one format'
);
insert into public.analytics_events (event_name, user_id, properties)
values ('request_submitted', '00000000-0000-0000-0000-0000000000b1', '{"pricing_mode":"FIXED"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select count(*) from public.email_delivery_jobs$$, '42501', null,
  'People have no rights on email jobs (D-072)');
select throws_ok($$select count(*) from public.analytics_events$$, '42501', null,
  'or on analytics events');
select is((select count(*)::int from public.audit_events), 0, 'People read no audit events');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.audit_events), 1, 'Admins read the audit log');
select is((select count(*)::int from public.assets), 10, 'Admins read every file record');

select * from finish();
rollback;
