-- Phase 8c-1 Requests, negotiation and terms (D-002, D-027, D-030, D-035, D-048, D-049).
-- Run with `pnpm db:test` (local Supabase). Function calls run as the server would.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(49);

-- People and Services --------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000b1', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'admin@example.com', '{"full_name":"Support"}', now(), false),
  ('00000000-0000-0000-0000-0000000000e1', null, '{}', null, true);
update public.profiles set account_status = 'ACTIVE';
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000d1');
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello');
-- Two published Services need paid capacity (8d-1).
update public.creative_subscriptions set status = 'ACTIVE', market = 'NG', published_service_limit = 2;
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values
  ('00000000-0000-0000-0000-000000005001', '00000000-0000-0000-0000-0000000000a1',
   'Logo Design', 'logo', 'NGN', 'FIXED', 20000000, 'PUBLISHED', now(), 'Terms'),
  ('00000000-0000-0000-0000-000000005002', '00000000-0000-0000-0000-0000000000a1',
   'Website', 'website', 'NGN', 'CUSTOM_QUOTE', null, 'PUBLISHED', now(), 'Terms'),
  ('00000000-0000-0000-0000-000000005003', '00000000-0000-0000-0000-0000000000a1',
   'Draft idea', 'draft-idea', 'NGN', 'FIXED', 100, 'DRAFT', null, '');

-- Submits as the server would, with minimal snapshots.
create function pg_temp.submit(
  client uuid, service uuid, k uuid, state public.price_state, total bigint, bps integer
) returns uuid language sql as $$
  select public.submit_request(client, service, k, 'Bloom & Co', state, 'NGN', total, bps,
    '{"name":"Logo Design"}', '{"turnaround":{"value":5,"unit":"BUSINESS_DAYS"}}',
    '{"answers":{}}', '{"total":null}', '{"content":"Terms","version":1}', '{"bps":null}');
$$;
create function pg_temp.req(k uuid) returns uuid language sql as $$
  select id from public.requests where idempotency_key = k;
$$;
create function pg_temp.status(k uuid) returns text language sql as $$
  select status::text || coalesce('/' || awaiting_client_reason::text, '')
  from public.requests where idempotency_key = k;
$$;
create function pg_temp.open_proposal(k uuid) returns uuid language sql as $$
  select p.id from public.commercial_proposals p join public.requests r on r.id = p.request_id
  where r.idempotency_key = k and p.status = 'PROPOSED';
$$;

-- Drafts belong to their Client (D-049) ---------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok(
  $$insert into public.draft_configurations (client_id, service_id, selection, validated_against_service_at)
    values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000005001', '{"addOns":{}}', now())$$,
  'A Client saves a draft for a public Service'
);
select throws_ok(
  $$insert into public.draft_configurations (client_id, service_id, validated_against_service_at)
    values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000005003', now())$$,
  '42501', null, 'No drafts for Services that are not public'
);
select throws_ok(
  $$select public.submit_request('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000005001',
    gen_random_uuid(), 'T', 'CALCULATED', 'NGN', 1, null, '{}', '{}', '{}', '{}', '{}', '{}')$$,
  '42501', null, 'People cannot call Request functions directly (D-048)'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select lives_ok(
  $$insert into public.draft_configurations (client_id, service_id, validated_against_service_at)
    values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000005001', now())$$,
  'A Guest saves a draft too (D-024)'
);
select is((select count(*)::int from public.draft_configurations), 1, 'Drafts are private to their Client');

-- Submission ------------------------------------------------------------------
reset role;
select isnt(
  pg_temp.submit('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000005001',
    '00000000-0000-0000-0000-00000000f001', 'CALCULATED', 20000000, 5000),
  null, 'The server submits a Request'
);
select is(
  pg_temp.submit('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000005001',
    '00000000-0000-0000-0000-00000000f001', 'CALCULATED', 20000000, 5000),
  pg_temp.req('00000000-0000-0000-0000-00000000f001'),
  'Submitting twice with the same key returns the same Request (CFG-006)'
);
select is((select count(*)::int from public.requests), 1, 'No duplicate Request was created');
select ok(
  (select reference ~ '^MG-[0-9]+$' from public.requests limit 1), 'Requests get a reference'
);
select is(
  (select count(*)::int from public.draft_configurations
   where client_id = '00000000-0000-0000-0000-0000000000b1'), 0,
  'Submitting clears the Client''s draft'
);
select is(
  (select kind::text from public.terms_acceptances
   where request_id = pg_temp.req('00000000-0000-0000-0000-00000000f001')),
  'SUBMISSION', 'Terms are acknowledged at submission (D-002)'
);
select throws_ok(
  $$update public.requests set title = 'Changed'$$,
  '42501', null, 'Submitted Requests keep their original details'
);
select throws_ok(
  $$select pg_temp.submit('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000005001',
    gen_random_uuid(), 'CALCULATED', 1, null)$$,
  'P0001', 'OWN_SERVICE', 'Creatives cannot request their own Service'
);
update public.creative_profiles set availability = 'UNAVAILABLE';
select throws_ok(
  $$select pg_temp.submit('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000005001',
    gen_random_uuid(), 'CALCULATED', 1, null)$$,
  'P0001', 'SERVICE_UNAVAILABLE', 'An Unavailable Creative takes no new Requests'
);
update public.creative_profiles set availability = 'LIMITED';
select lives_ok(
  $$select pg_temp.submit('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000005002',
    '00000000-0000-0000-0000-00000000f002', 'QUOTE_REQUIRED', null, null)$$,
  'Limited availability still accepts Requests'
);

-- Who reads Requests ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.requests), 2, 'The Client reads their Requests');
select throws_ok(
  $$update public.requests set status = 'READY_TO_START'$$,
  '42501', null, 'Nobody writes Requests directly (D-048)'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.terms_acceptances), 2, 'The Creative reads them too');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is((select count(*)::int from public.requests), 0, 'Other people read none');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.requests), 2, 'Admins read every Request');

-- Clarification (D-027) -------------------------------------------------------------
reset role;
select lives_ok(
  $$select public.ask_client('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'Do you have brand colours?')$$,
  'The Creative asks a question'
);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'),
  'AWAITING_CLIENT/CLARIFICATION_REQUESTED', 'It is the Client''s turn');
select throws_ok(
  $$select public.accept_request('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'P0001', 'INVALID_TRANSITION', 'The Creative cannot accept while waiting on the Client'
);
select lives_ok(
  $$select public.reply_to_clarification('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'Green and gold')$$,
  'The Client replies'
);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'), 'SUBMITTED',
  'It is the Creative''s turn again');

-- Agreement at the submitted price ---------------------------------------------------
select throws_ok(
  $$select public.accept_request('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'P0001', 'WRONG_ACTOR', 'Only the Creative accepts a Request'
);
select lives_ok(
  $$select public.accept_request('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'The Creative accepts at the submitted price'
);
select is(
  (select array[status::text, required_commitment_minor::text] from public.requests
   where idempotency_key = '00000000-0000-0000-0000-00000000f001'),
  array['AWAITING_COMMITMENT', '10000000'],
  'Unchanged terms count as accepted, so a 50% commitment is next (D-002)'
);

-- Proposals after agreement (D-030, D-035) ----------------------------------------------
select throws_ok(
  $$select public.send_proposal('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'CHANGES', '{}', 'NGN', 25000000, null,
    '[]', 25000000, 5000, 7, 'BUSINESS_DAYS', '  ', null)$$,
  '23514', null, 'Request Changes needs a note (D-008)'
);
select lives_ok(
  $$select public.send_proposal('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'CHANGES', '{}', 'NGN', 25000000, null,
    '[]', 25000000, 5000, 7, 'BUSINESS_DAYS', 'Adding a mascot', null)$$,
  'The Creative proposes changes after agreement'
);
select lives_ok(
  $$select public.send_proposal('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'CHANGES', '{}', 'NGN', 24000000, null,
    '[]', 24000000, 5000, 7, 'BUSINESS_DAYS', 'Mascot, lighter', null)$$,
  'A new proposal replaces the open one'
);
select is(
  (select array_agg(p.status::text order by p.version) from public.commercial_proposals p
   where p.request_id = pg_temp.req('00000000-0000-0000-0000-00000000f001')),
  array['SUPERSEDED', 'PROPOSED'], 'The replaced proposal is superseded'
);
select lives_ok(
  $$select public.discuss_proposal('00000000-0000-0000-0000-0000000000b1', 'CLIENT',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'Which mascot style?')$$,
  'The Client asks about the proposal'
);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'),
  'AWAITING_CLIENT/CHANGES_PROPOSED', 'Asking does not change the status (D-027)');
select lives_ok(
  $$select public.reject_proposal('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'),
    pg_temp.open_proposal('00000000-0000-0000-0000-00000000f001'), 'Not this time')$$,
  'The Client rejects it'
);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'), 'AWAITING_COMMITMENT',
  'The earlier agreement still stands (D-035)');

select lives_ok(
  $$select public.send_proposal('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'CHANGES', '{}', 'NGN', 10001, null,
    '[]', 10001, 5000, 3, 'BUSINESS_DAYS', 'Smaller scope', current_date - 1)$$,
  'The Creative sends a proposal with a validity date'
);
select throws_ok(
  $$select public.accept_proposal('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'),
    pg_temp.open_proposal('00000000-0000-0000-0000-00000000f001'))$$,
  'P0001', 'PROPOSAL_EXPIRED', 'An expired proposal cannot be accepted (D-017)'
);
select public.send_proposal('00000000-0000-0000-0000-0000000000a1',
  pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'CHANGES', '{}', 'NGN', 10001, null,
  '[]', 10001, 5000, 3, 'BUSINESS_DAYS', 'Renewed', current_date);
select public.accept_proposal('00000000-0000-0000-0000-0000000000b1',
  pg_temp.req('00000000-0000-0000-0000-00000000f001'),
  pg_temp.open_proposal('00000000-0000-0000-0000-00000000f001'));
select is(
  (select array[r.status::text, r.required_commitment_minor::text, a.agreed_price_minor::text]
   from public.requests r join public.commercial_agreements a
     on a.request_id = r.id and a.superseded_at is null
   where r.idempotency_key = '00000000-0000-0000-0000-00000000f001'),
  array['AWAITING_TERMS', '5001', '10001'],
  'Accepting makes it the agreement, needs final terms, and rounds the commitment half-up'
);
select is(
  (select count(*)::int from public.commercial_agreements
   where request_id = pg_temp.req('00000000-0000-0000-0000-00000000f001')),
  2, 'The earlier agreement is kept as history'
);
select lives_ok(
  $$select public.accept_final_terms('00000000-0000-0000-0000-0000000000b1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'))$$,
  'The Client accepts the final terms'
);
select is(pg_temp.status('00000000-0000-0000-0000-00000000f001'), 'AWAITING_COMMITMENT',
  'Next is the commitment');

select throws_ok(
  $$delete from public.commercial_proposals$$, '42501', null, 'Proposal history is kept'
);
select throws_ok(
  $$update public.terms_acceptances set terms = '{}'$$, '42501', null, 'Terms acceptances are kept as recorded'
);

-- Quote path and closing -----------------------------------------------------------------
select throws_ok(
  $$select public.accept_request('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f002'))$$,
  'P0001', 'PROPOSAL_REQUIRED', 'A Custom Quote needs a proposal before agreement'
);
update public.profiles set account_status = 'SUSPENDED' where id = '00000000-0000-0000-0000-0000000000a1';
select throws_ok(
  $$select public.ask_client('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f002'), 'Hi')$$,
  'P0001', 'ACCOUNT_SUSPENDED', 'Suspended Creatives cannot act'
);
update public.profiles set account_status = 'ACTIVE' where id = '00000000-0000-0000-0000-0000000000a1';
select public.send_proposal('00000000-0000-0000-0000-0000000000a1',
  pg_temp.req('00000000-0000-0000-0000-00000000f002'), 'QUOTE', '{}', 'NGN', 50000000, null,
  '[]', 50000000, null, 14, 'BUSINESS_DAYS', null, null);
select public.accept_proposal('00000000-0000-0000-0000-0000000000b1',
  pg_temp.req('00000000-0000-0000-0000-00000000f002'),
  pg_temp.open_proposal('00000000-0000-0000-0000-00000000f002'));
select public.accept_final_terms('00000000-0000-0000-0000-0000000000b1',
  pg_temp.req('00000000-0000-0000-0000-00000000f002'));
select is(pg_temp.status('00000000-0000-0000-0000-00000000f002'), 'READY_TO_START',
  'With no commitment, accepted terms make it Ready to Start');

select lives_ok(
  $$select public.close_request('00000000-0000-0000-0000-0000000000b1', 'CLIENT',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'Budget changed')$$,
  'The Client withdraws before Project Start'
);
select throws_ok(
  $$select public.ask_client('00000000-0000-0000-0000-0000000000a1',
    pg_temp.req('00000000-0000-0000-0000-00000000f001'), 'Still there?')$$,
  'P0001', 'REQUEST_CLOSED', 'A closed Request takes no more actions'
);

select * from finish();
rollback;
