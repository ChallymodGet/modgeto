-- Phase 14d-3 security review fixes (D-072).
-- Run with `pnpm db:test` (local Supabase, seeded data).
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create temp table who as
  select (select id from auth.users where email = 'ada@example.com') as ada,
         (select id from auth.users where email = 'kemi@example.com') as kemi,
         (select id from auth.users where email = 'admin@example.com') as admin;
grant select on who to anon, authenticated, service_role;

-- Functions run with the definer's rights stay server-only (D-048), apart from
-- these read-only helpers, each scoped to the caller or to public data.
select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and (has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('authenticated', p.oid, 'execute'))),
  -- admin_insights checks the caller is an Admin itself and returns totals only (D-081).
  array['admin_insights', 'admin_user_ids', 'can_read_asset', 'counterpart_names', 'is_admin',
        'is_public_creative', 'is_request_participant', 'owns_draft_service', 'owns_service',
        'public_commercial_defaults', 'request_payment_methods', 'service_is_public'],
  'Only the reviewed helpers run with definer rights for visitors'
);

-- Table rights: TRUNCATE ignores row level security, so visitors never have it.
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and (has_table_privilege('anon', c.oid, 'truncate')
           or has_table_privilege('authenticated', c.oid, 'truncate')
           or has_table_privilege('authenticated', c.oid, 'trigger')
           or has_table_privilege('authenticated', c.oid, 'references'))),
  0, 'No visitor can truncate, add triggers to or reference any table'
);
select ok(
  not has_table_privilege('authenticated', 'public.admin_users', 'select')
  and not has_table_privilege('authenticated', 'public.email_delivery_jobs', 'select')
  and not has_table_privilege('authenticated', 'public.analytics_events', 'insert')
  and not has_sequence_privilege('authenticated', 'public.request_reference_seq', 'usage'),
  'Server-only tables and the reference sequence give visitors nothing'
);

-- New tables start without those rights (default privileges).
create table public.zz_new_table (id int);
select ok(
  not has_table_privilege('authenticated', 'public.zz_new_table', 'truncate'),
  'A new table gives visitors no TRUNCATE'
);

-- Old usernames only for public Creatives.
insert into public.username_redirects (old_username, creative_id, created_at, expires_at)
select 'ada-was-here', ada, now(), now() + interval '12 months' from who;
set local role anon;
select is((select count(*)::int from public.username_redirects where old_username = 'ada-was-here'), 1,
  'An active Creative''s old username is followed');
reset role;
update public.profiles set account_status = 'SUSPENDED' where id = (select ada from who);
set local role anon;
select is((select count(*)::int from public.username_redirects where old_username = 'ada-was-here'), 0,
  'A suspended Creative''s old usernames are hidden');
select is((select count(*)::int from public.service_slug_redirects s
             join public.services v on v.id = s.service_id where v.creative_id = (select ada from who)), 0,
  'and so are their old Service links');
reset role;
update public.profiles set account_status = 'ACTIVE' where id = (select ada from who);

-- Private uploads only from accounts in use.
update public.profiles set account_status = 'DELETION_PENDING' where id = (select kemi from who);
select throws_ok(
  format($$select public.create_upload(gen_random_uuid(), %L, 'private', 'incoming/' || gen_random_uuid(),
           'brief.pdf', 'application/pdf', 1000, 'CLIENT_BRIEF_UPLOAD')$$, (select kemi from who)),
  'P0001', 'ACCOUNT_SUSPENDED', 'An account being deleted can''t upload'
);
update public.profiles set account_status = 'ACTIVE' where id = (select kemi from who);
select lives_ok(
  format($$select public.create_upload(gen_random_uuid(), %L, 'private', 'incoming/' || gen_random_uuid(),
           'brief.pdf', 'application/pdf', 1000, 'CLIENT_BRIEF_UPLOAD')$$, (select kemi from who)),
  'An active account can'
);

-- Admin downloads of private files are recorded.
select lives_ok(
  format($$select public.record_admin_file_read(%L, %L)$$, (select admin from who),
         '00000000-0000-0000-0000-00000000f11e'),
  'An Admin''s file download is recorded'
);
select is(
  (select actor_role::text || '/' || action || '/' || entity_type from public.audit_events
    where entity_id = '00000000-0000-0000-0000-00000000f11e'),
  'ADMIN/ADMIN_FILE_READ/ASSET', 'as an Admin action on the file'
);
select throws_ok(
  format($$select public.record_admin_file_read(%L, %L)$$, (select kemi from who),
         '00000000-0000-0000-0000-00000000f11e'),
  '42501', 'NOT_ADMIN', 'Nobody else can write that record'
);
set local role authenticated;
select throws_ok(
  $$select public.record_admin_file_read(gen_random_uuid(), gen_random_uuid())$$,
  '42501', null, 'and visitors can''t call it at all'
);
reset role;

select * from finish();
rollback;
