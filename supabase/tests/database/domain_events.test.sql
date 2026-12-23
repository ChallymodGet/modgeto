-- Phase 11a domain events (PRD NOT-002, NFR-007, D-025, D-043, D-063): each
-- change raises the other person's notification, an email job unless they
-- turned it off, an audit event and an analytics event.
-- Run with `pnpm db:test` (local Supabase). Function calls run as the server would.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(45);

-- a1: Ada (Creative). b1: Kemi (Client).
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello');
insert into public.creative_payment_methods (id, creative_id, type, label, instructions)
values ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-0000000000a1', 'BANK_TRANSFER', 'GTBank', 'Account 0123456789');
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
        'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms');
insert into public.service_payment_methods (service_id, creative_id, payment_method_id)
values ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000aa01');

create function pg_temp.uid(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u)::uuid;
$$;
create function pg_temp.key(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000' || n)::uuid;
$$;
create function pg_temp.submit(n text) returns uuid language sql as $$
  select public.submit_request(pg_temp.uid('b1'), '00000000-0000-0000-0000-000000005001', pg_temp.key(n),
    'Bloom & Co', 'CALCULATED', 'NGN', 20000000, 5000,
    '{"name":"Logo Design"}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}',
    '{"answers":{"q1":"Our secret plans"}}', '{"total":null}', '{"content":"Terms","version":1}', '{"bps":null}');
$$;
create function pg_temp.req(n text) returns uuid language sql as $$
  select id from public.requests where idempotency_key = pg_temp.key(n);
$$;
-- How many notifications of a type someone has, and how many were emailed.
create function pg_temp.got(u text, t text) returns text language sql as $$
  select count(n.*)::text || '/' || count(j.*)::text
    from public.notifications n left join public.email_delivery_jobs j on j.notification_id = n.id
   where n.user_id = pg_temp.uid(u) and n.type = t;
$$;
create function pg_temp.audited(a text) returns int language sql as $$
  select count(*)::int from public.audit_events where action = a;
$$;
create function pg_temp.tracked(e text) returns int language sql as $$
  select count(*)::int from public.analytics_events where event_name = e;
$$;
create function pg_temp.open_proposal(n text) returns uuid language sql as $$
  select id from public.commercial_proposals where request_id = pg_temp.req(n) and status = 'PROPOSED';
$$;

-- Submitted ---------------------------------------------------------------------------
select pg_temp.submit('f001');
select is(pg_temp.got('a1', 'RequestSubmitted'), '1/1', 'The Creative is notified and emailed');
select is((select count(*)::int from public.notifications where user_id = pg_temp.uid('b1')), 0,
  'The Client, who acted, is not notified (they see a confirmation)');
select is((select title from public.notifications where type = 'RequestSubmitted'),
  'New Project Request', 'Titled as in the fixtures');
select is((select href from public.notifications where type = 'RequestSubmitted'),
  '/app/creative/requests/' || pg_temp.req('f001'), 'Links to the Creative''s Request');
select is((select to_email || '|' || template from public.email_delivery_jobs limit 1),
  'ada@example.com|RequestSubmitted', 'The email job is queued for the Creative');
select is((select status::text from public.email_delivery_jobs limit 1), 'PENDING',
  'and waits to be sent (Phase 11b)');
select is(pg_temp.audited('REQUEST_SUBMITTED'), 1, 'Submitting is audited');
select is(pg_temp.tracked('request_submitted'), 1, 'and tracked');
select is((select count(*)::int from public.analytics_events
            where properties::text like '%secret%' or properties ? 'brief'), 0,
  'Analytics never hold Brief content (D-025)');

-- Clarification ---------------------------------------------------------------------------
select public.ask_client(pg_temp.uid('a1'), pg_temp.req('f001'), 'Do you have brand colours?');
select is(pg_temp.got('b1', 'RequestResponseCreated'), '1/1', 'The Client hears about the question (owner''s choice)');
select public.reply_to_clarification(pg_temp.uid('b1'), pg_temp.req('f001'), 'Green and gold');
select is(pg_temp.got('a1', 'RequestResponseCreated'), '1/1', 'The Creative hears the reply');
select is(pg_temp.audited('REQUEST_RESPONSE_CREATED'), 2, 'Both messages are audited');

-- Proposals -------------------------------------------------------------------------------
select public.send_proposal(pg_temp.uid('a1'), pg_temp.req('f001'), 'CHANGES', '{}', 'NGN', 25000000, null,
  '[]', 25000000, 5000, 7, 'BUSINESS_DAYS', 'Adding a mascot', null);
select is(pg_temp.got('b1', 'CommercialProposalCreated'), '1/1', 'The Client hears about proposed changes');
select is(pg_temp.got('b1', 'RequestResponseCreated'), '1/1', 'The note sent with it isn''t a second notification');
select is(pg_temp.audited('CHANGES_REQUESTED'), 1, 'Proposing changes is audited');
select public.discuss_proposal(pg_temp.uid('b1'), 'CLIENT', pg_temp.req('f001'), 'Which mascot style?');
select is(pg_temp.got('a1', 'RequestResponseCreated'), '2/2', 'A question about the proposal reaches the Creative');
select public.discuss_proposal(pg_temp.uid('a1'), 'CREATIVE', pg_temp.req('f001'), 'A friendly owl');
select is(pg_temp.got('b1', 'RequestResponseCreated'), '2/2', 'The Creative''s answer reaches the Client');
select public.reject_proposal(pg_temp.uid('b1'), pg_temp.req('f001'), pg_temp.open_proposal('f001'), 'Not this time');
select is(pg_temp.got('a1', 'CommercialProposalRejected'), '1/1', 'Turning down a proposal reaches the Creative');
select is(pg_temp.got('a1', 'RequestResponseCreated'), '2/2', 'with its note, not as a separate reply');

-- Accepted as submitted -----------------------------------------------------------------
select public.accept_request(pg_temp.uid('a1'), pg_temp.req('f001'));
select is(pg_temp.got('b1', 'RequestAccepted'), '1/1', 'The Client hears their Request was accepted');
select is(pg_temp.audited('REQUEST_ACCEPTED'), 1, 'Accepting is audited');
select is(pg_temp.tracked('scope_price_agreed'), 1, 'and agreement is tracked');

-- Payments, with one email switched off (D-043) -----------------------------------------
insert into public.notification_email_preferences (user_id, event_type, email_enabled)
values (pg_temp.uid('b1'), 'PaymentConfirmed', false);
select public.declare_payment(pg_temp.uid('b1'), pg_temp.req('f001'), '00000000-0000-0000-0000-00000000aa01',
  10000000, 'NGN', current_date, 'TRF-1', null);
select is(pg_temp.got('a1', 'PaymentDeclared'), '1/1', 'The Creative hears the Client says they''ve paid');
select is((select title || ' ' || body from public.notifications where type = 'PaymentDeclared'),
  'Payment declared Kemi Adeyemi says they sent ₦100,000. Check your account, then confirm what you received.',
  'Declared, never "payment successful", with the amount');
select public.confirm_payment(pg_temp.uid('a1'), pg_temp.req('f001'),
  (select id from public.project_payment_declarations where resolution = 'PENDING'), 4000000);
select is(pg_temp.got('b1', 'PaymentConfirmed'), '1/0',
  'Less than declared is a partial receipt, in-app only when that email is off');
select is((select title || ' ' || body from public.notifications where type = 'PaymentConfirmed'),
  'Part of your payment confirmed Ada confirmed receiving ₦40,000 of the ₦100,000 you declared. See what''s still due.',
  'Says how much of the declared amount was received');
select is(pg_temp.audited('PAYMENT_CONFIRMED'), 1, 'Confirming is audited');
select public.declare_payment(pg_temp.uid('b1'), pg_temp.req('f001'), '00000000-0000-0000-0000-00000000aa01',
  6000000, 'NGN', current_date, 'TRF-2', null);
select public.mark_payment_not_received(pg_temp.uid('a1'), pg_temp.req('f001'),
  (select id from public.project_payment_declarations where resolution = 'PENDING'), 'Not in my account yet');
select is(pg_temp.got('b1', 'PaymentNotReceived'), '1/0',
  'Not received reaches the Client under the payment switch (owner''s choice)');
update public.notification_email_preferences set email_enabled = true where user_id = pg_temp.uid('b1');
select public.confirm_payment(pg_temp.uid('a1'), pg_temp.req('f001'), null, 6000000);
select is(pg_temp.got('b1', 'PaymentConfirmed'), '2/1', 'A payment the Creative recorded reaches the Client');
select is(pg_temp.got('a1', 'RequestReadyToStart') || ' ' || pg_temp.got('b1', 'RequestReadyToStart'),
  '1/1 1/1', 'Ready to Start reaches both people');

-- The Project -----------------------------------------------------------------------------
select public.start_project(pg_temp.uid('a1'), pg_temp.req('f001'));
select is(pg_temp.got('b1', 'ProjectStarted'), '1/1', 'The Client hears their Project started');
select is((select href from public.notifications where type = 'ProjectStarted'),
  '/app/client/projects/' || (select id from public.projects limit 1), 'Linking to the Project');
select is(pg_temp.audited('PROJECT_STARTED'), 1, 'Starting is audited');
select public.close_project(pg_temp.uid('a1'), (select id from public.projects limit 1));
select is(pg_temp.got('b1', 'ProjectCompleted'), '1/1', 'The Client hears it was closed');
select is(pg_temp.audited('PROJECT_COMPLETED'), 1, 'Closing is audited');

-- Withdrawn, declined, and a quote accepted -------------------------------------------
select pg_temp.submit('f002');
select public.close_request(pg_temp.uid('b1'), 'CLIENT', pg_temp.req('f002'), null);
select is(pg_temp.got('a1', 'RequestWithdrawn'), '1/1', 'A withdrawal reaches the Creative');
select pg_temp.submit('f003');
select public.close_request(pg_temp.uid('a1'), 'CREATIVE', pg_temp.req('f003'), 'Fully booked');
select is(pg_temp.got('b1', 'RequestDeclined'), '1/1', 'A decline reaches the Client');
select pg_temp.submit('f004');
select public.send_proposal(pg_temp.uid('a1'), pg_temp.req('f004'), 'QUOTE', '{}', 'NGN', 30000000, null,
  '[]', 30000000, 5000, 7, 'BUSINESS_DAYS', null, null);
select public.accept_proposal(pg_temp.uid('b1'), pg_temp.req('f004'), pg_temp.open_proposal('f004'));
select is(pg_temp.got('a1', 'CommercialProposalAccepted'), '1/1', 'An accepted quote reaches the Creative');
select is(pg_temp.got('b1', 'RequestAccepted'), '1/1', 'and isn''t also reported as the Request accepted');
select is(pg_temp.audited('PRICE_ACCEPTED'), 1, 'Accepting a price is audited');

-- Safety --------------------------------------------------------------------------------
select set_config('modgeto.seeding', 'on', true);
select pg_temp.submit('f005');
select is(pg_temp.got('a1', 'RequestSubmitted'), '4/4', 'Sample data loads without raising events');
select is(public.format_amount(125050, 'USD'), '$1,250.50', 'Amounts read as in the app');
select set_config('modgeto.seeding', 'off', true);
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('notify', 'audit', 'track', 'raising_events')
              and (has_function_privilege('authenticated', p.oid, 'execute')
                   or has_function_privilege('anon', p.oid, 'execute'))), 0,
  'Signed-in people and visitors can call none of the event helpers');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.notify(pg_temp.uid('b1'), 'RequestSubmitted', 'RequestSubmitted',
  'REQUEST', pg_temp.uid('b1'), 'Hi', 'Hi', '/app')$$, '42501', null, 'People can''t raise notifications');
select throws_ok($$select public.audit(pg_temp.uid('b1'), 'ADMIN', 'USER_SUSPENDED', 'PROFILE', pg_temp.uid('b1'))$$,
  '42501', null, 'or write the audit log');
reset role;

select * from finish();
rollback;
