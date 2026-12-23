-- Phase 8e-2e: Admin actions check the Admin, keep to their rules and always audit.
-- Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories, public.audit_events cascade;
select plan(34);

-- a1 Creative, b1 Client, d1 and e1 Admins.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'admin@example.com', '{"full_name":"Support"}', now(), false),
  ('00000000-0000-0000-0000-0000000000e1', 'admin2@example.com', '{"full_name":"Support Two"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.admin_users (user_id) values
  ('00000000-0000-0000-0000-0000000000d1'), ('00000000-0000-0000-0000-0000000000e1');
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Studio', 'Designer', 'Hello');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms');
insert into public.service_categories (id, name, display_order) values
  ('00000000-0000-0000-0000-00000000ca01', 'Branding', 1),
  ('00000000-0000-0000-0000-00000000ca02', 'Web', 2);

-- Who may call them ------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated',
  'public.admin_set_account_status(uuid, uuid, text, text)', 'execute'),
  'Signed-in people cannot call Admin actions directly');
select ok(not has_function_privilege('anon',
  'public.admin_category_command(uuid, text, uuid, text, boolean, text)', 'execute'),
  'Nor can visitors');
select ok(has_function_privilege('service_role',
  'public.admin_set_service_moderation(uuid, uuid, text, text)', 'execute'),
  'Only the server can');
select throws_ok(
  $$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000b1',
    '00000000-0000-0000-0000-0000000000a1', 'SUSPEND', 'Spam')$$,
  '42501', 'NOT_ADMIN', 'Someone who is not an Admin is refused'
);

-- Accounts (docs/05 §26) ----------------------------------------------------------------------------
select throws_ok(
  $$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-0000000000a1', 'SUSPEND', '   ')$$,
  'P0001', 'REASON_REQUIRED', 'A reason is required'
);
select is(public.admin_set_account_status('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-0000000000a1', 'SUSPEND', ' Fake reviews '),
  'SUSPENDED'::public.account_status, 'An Admin suspends an account');
select is((select account_status::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'SUSPENDED', 'The account is suspended');
select is((select action || '|' || previous_state || '|' || new_state || '|' || reason || '|' || actor_role
           from public.audit_events where entity_id = '00000000-0000-0000-0000-0000000000a1'),
  'USER_SUSPENDED|ACTIVE|SUSPENDED|Fake reviews|ADMIN', 'And the audit log records who, what and why');
select ok(not public.is_public_creative('00000000-0000-0000-0000-0000000000a1'),
  'A suspended Creative''s storefront is hidden');
select throws_ok(
  $$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-0000000000a1', 'SUSPEND', 'Again')$$,
  'P0001', 'INVALID_TRANSITION', 'An account is suspended once'
);
update public.services set lifecycle = 'UNAVAILABLE' where id = '00000000-0000-0000-0000-000000005001';
select throws_ok(
  $$update public.services set lifecycle = 'PUBLISHED' where id = '00000000-0000-0000-0000-000000005001'$$,
  'P0001', 'ACCOUNT_SUSPENDED', 'A suspended Creative cannot publish'
);
select is(public.admin_set_account_status('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-0000000000a1', 'RESTORE', 'Resolved'),
  'ACTIVE'::public.account_status, 'And restored');
select lives_ok(
  $$update public.services set lifecycle = 'PUBLISHED' where id = '00000000-0000-0000-0000-000000005001'$$,
  'Once restored, they can publish again'
);
select throws_ok(
  $$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-0000000000d1', 'SUSPEND', 'Test')$$,
  'P0001', 'ADMIN_PROTECTED', 'Admins cannot suspend themselves'
);
select throws_ok(
  $$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-0000000000e1', 'SUSPEND', 'Test')$$,
  'P0001', 'ADMIN_PROTECTED', 'Or another Admin (D-059)'
);
select throws_ok(
  $$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-0000000000b1', 'DELETE', 'Test')$$,
  'P0001', 'INVALID_TRANSITION', 'Only suspend and restore exist'
);

-- Services (docs/05 §27) ----------------------------------------------------------------------------
select is(public.admin_set_service_moderation('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-000000005001', 'DISABLE', 'Copyright claim'),
  'PLATFORM_DISABLED'::public.service_moderation, 'An Admin disables a Service');
select is((select lifecycle::text || '|' || moderation::text from public.services
           where id = '00000000-0000-0000-0000-000000005001'),
  'PUBLISHED|PLATFORM_DISABLED', 'Its lifecycle is unchanged');
select ok(not public.service_is_public('00000000-0000-0000-0000-000000005001'),
  'And it leaves the storefront');
select is(public.admin_set_service_moderation('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-000000005001', 'RESTORE', 'Claim withdrawn'),
  'NORMAL'::public.service_moderation, 'And restores it');
select is((select count(*)::int from public.audit_events
           where entity_id = '00000000-0000-0000-0000-000000005001' and action = 'SERVICE_MODERATED'),
  2, 'Both are audited');
select throws_ok(
  $$select public.admin_set_service_moderation('00000000-0000-0000-0000-0000000000d1',
    '00000000-0000-0000-0000-000000005001', 'RESTORE', 'Again')$$,
  'P0001', 'INVALID_TRANSITION', 'A Service that is not disabled cannot be restored'
);

-- Categories (docs/05 §28) --------------------------------------------------------------------------
select isnt(public.admin_category_command('00000000-0000-0000-0000-0000000000d1',
    'CREATE', null, ' Motion ', null, null), null, 'An Admin creates a category');
select is((select name || '|' || display_order from public.service_categories where name = 'Motion'),
  'Motion|3', 'At the end of the list, name trimmed');
select throws_ok(
  $$select public.admin_category_command('00000000-0000-0000-0000-0000000000d1',
    'CREATE', null, 'branding', null, null)$$,
  'P0001', 'DUPLICATE_NAME', 'Names are unique, ignoring case'
);
select lives_ok(
  $$select public.admin_category_command('00000000-0000-0000-0000-0000000000d1',
    'RENAME', '00000000-0000-0000-0000-00000000ca02', 'Web Design', null, null)$$,
  'Admins rename categories'
);
select lives_ok(
  $$select public.admin_category_command('00000000-0000-0000-0000-0000000000d1',
    'MOVE', '00000000-0000-0000-0000-00000000ca02', null, null, 'UP')$$,
  'And move them'
);
select is((select string_agg(name, ',' order by display_order) from public.service_categories),
  'Web Design,Branding,Motion', 'Order is kept in step');
select throws_ok(
  $$select public.admin_category_command('00000000-0000-0000-0000-0000000000d1',
    'MOVE', '00000000-0000-0000-0000-00000000ca02', null, null, 'UP')$$,
  'P0001', 'CANT_MOVE', 'The first cannot move up'
);
update public.service_categories set active = false
 where id <> '00000000-0000-0000-0000-00000000ca01';
select throws_ok(
  $$select public.admin_category_command('00000000-0000-0000-0000-0000000000d1',
    'SET_ACTIVE', '00000000-0000-0000-0000-00000000ca01', null, false, null)$$,
  'P0001', 'LAST_ACTIVE', 'One category always stays available'
);
select lives_ok(
  $$select public.admin_category_command('00000000-0000-0000-0000-0000000000d1',
    'SET_ACTIVE', '00000000-0000-0000-0000-00000000ca02', null, true, null)$$,
  'Admins enable a category'
);
select is((select string_agg(action, ',' order by occurred_at, action) from public.audit_events
           where entity_type = 'CATEGORY'),
  'CATEGORY_CREATED,CATEGORY_ENABLED,CATEGORY_RENAMED', 'Category changes are audited, moves are not');

-- Who is an Admin ------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.admin_user_ids()), 2, 'Admins see who the Admins are');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.admin_user_ids()), 0, 'Nobody else does');
reset role;

select * from finish();
rollback;
