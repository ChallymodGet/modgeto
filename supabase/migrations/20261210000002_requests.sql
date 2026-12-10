-- Phase 8c-1: Drafts, Requests and snapshots, negotiation and terms (docs/03 §36–43,
-- §70, §74, §77; D-002, D-006–D-009, D-017, D-024, D-027, D-030, D-035, D-048, D-049).
--
-- Every Request write is a function that runs as one transaction and that only
-- the server may call (D-048). The server checks the person and builds prices
-- and snapshots with src/lib/domain; each function re-checks the essentials.
-- People read their own Requests through RLS and never write these tables.
--
-- Errors raise SQLSTATE P0001 with a stable code as the message (for example
-- INVALID_TRANSITION) and a plain description as the detail.

-- ---------------------------------------------------------------------------
-- Types (mirror src/lib/domain/request.ts, src/types/request.ts)
-- ---------------------------------------------------------------------------

create type public.request_status as enum (
  'SUBMITTED', 'AWAITING_CLIENT', 'ACCEPTED', 'AWAITING_TERMS', 'AWAITING_COMMITMENT',
  'AWAITING_PAYMENT_CONFIRMATION', 'PARTIALLY_CONFIRMED', 'READY_TO_START',
  'CONVERTED_TO_PROJECT', 'DECLINED', 'WITHDRAWN', 'EXPIRED'
);
create type public.awaiting_client_reason as enum (
  'CHANGES_PROPOSED', 'QUOTE_PROPOSED', 'CLARIFICATION_REQUESTED'
);
create type public.price_state as enum ('CALCULATED', 'ESTIMATED', 'QUOTE_REQUIRED');
create type public.proposal_kind as enum ('CHANGES', 'QUOTE');
create type public.proposal_status as enum (
  'PROPOSED', 'ACCEPTED', 'REJECTED', 'SUPERSEDED', 'EXPIRED'
);
create type public.terms_acceptance_kind as enum ('SUBMISSION', 'FINAL');
create type public.participant_role as enum ('CREATIVE', 'CLIENT');
create type public.request_response_type as enum (
  'CHANGE_REQUEST_NOTE', 'CLIENT_CLARIFICATION', 'CREATIVE_CLARIFICATION',
  'PROPOSAL_NOTE', 'PROPOSAL_RESPONSE'
);

-- ---------------------------------------------------------------------------
-- Pure helpers (mirror money.ts percentOf and request.ts deriveAgreedStatus)
-- ---------------------------------------------------------------------------

-- Percentage of a non-negative amount, rounded half-up to the minor unit (D-012).
create function public.percent_of(amount bigint, bps integer) returns bigint
language sql immutable set search_path = '' as $$
  select round(amount::numeric * bps / 10000)::bigint;
$$;

-- Where an agreed Request stands (D-002, D-028).
create function public.derive_agreed_status(
  final_terms_accepted boolean, required bigint, confirmed bigint, pending integer
) returns public.request_status
language sql immutable set search_path = '' as $$
  select (case
    when not final_terms_accepted then 'AWAITING_TERMS'
    when required is null or required = 0 or confirmed >= required then 'READY_TO_START'
    when pending > 0 then 'AWAITING_PAYMENT_CONFIRMATION'
    when confirmed > 0 then 'PARTIALLY_CONFIRMED'
    else 'AWAITING_COMMITMENT'
  end)::public.request_status;
$$;

create function public.is_closed_request_status(status public.request_status) returns boolean
language sql immutable set search_path = '' as $$
  select status in ('CONVERTED_TO_PROJECT', 'DECLINED', 'WITHDRAWN', 'EXPIRED');
$$;

-- History is kept, never deleted (docs/03 invariant 30).
create function public.forbid_history_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Request history is kept as it was recorded.' using errcode = '42501';
end;
$$;

-- ---------------------------------------------------------------------------
-- Draft configurations (D-049): one per Client and Service, Guest-owned too (D-024)
-- ---------------------------------------------------------------------------

create table public.draft_configurations (
  id uuid primary key default gen_random_uuid(),
  -- auth.users, not profiles: Guests (anonymous sign-in) have no profile yet.
  client_id uuid not null references auth.users (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  selection jsonb not null default '{}'
    check (jsonb_typeof(selection) = 'object' and octet_length(selection::text) <= 100000),
  answers jsonb not null default '{}'
    check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 500000),
  -- One key per draft, so a repeated Submit creates one Request (CFG-006).
  idempotency_key uuid not null default gen_random_uuid(),
  -- Service.updatedAt the Client last reviewed, to detect changes (CFG-007).
  validated_against_service_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, service_id)
);
create index draft_configurations_service_idx on public.draft_configurations (service_id);
create trigger draft_configurations_updated_at before update on public.draft_configurations
  for each row execute function public.set_updated_at();

alter table public.draft_configurations enable row level security;
create policy "Clients read their own drafts" on public.draft_configurations
  for select to authenticated using (client_id = (select auth.uid()));
create policy "Clients start drafts for public Services" on public.draft_configurations
  for insert to authenticated with check (
    client_id = (select auth.uid()) and (select public.service_is_public(service_id))
  );
create policy "Clients update their own drafts" on public.draft_configurations
  for update to authenticated using (client_id = (select auth.uid()))
  with check (client_id = (select auth.uid()));
create policy "Clients delete their own drafts" on public.draft_configurations
  for delete to authenticated using (client_id = (select auth.uid()));
revoke insert, update on public.draft_configurations from anon, authenticated;
grant insert (id, client_id, service_id, selection, answers, validated_against_service_at)
  on public.draft_configurations to authenticated;
grant update (selection, answers, validated_against_service_at)
  on public.draft_configurations to authenticated;

-- ---------------------------------------------------------------------------
-- Requests and their submission snapshots (docs/03 §37, §70)
-- ---------------------------------------------------------------------------

create sequence public.request_reference_seq start 1001;

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  -- Human reference shown in the UI and emails.
  reference text not null unique
    default ('MG-' || nextval('public.request_reference_seq')::text),
  service_id uuid not null,
  creative_id uuid not null references public.profiles (id) on delete restrict,
  client_id uuid not null references public.profiles (id) on delete restrict,
  title text not null check (char_length(title) between 1 and 120),
  -- Commercial position (request.ts RequestState).
  status public.request_status not null default 'SUBMITTED',
  awaiting_client_reason public.awaiting_client_reason,
  submitted_price_state public.price_state not null,
  currency public.currency not null,
  -- The submitted Final Project Total; null when a quote is required.
  submitted_total_minor public.amount_minor,
  submitted_commitment_bps public.basis_points,
  agreed boolean not null default false,
  -- D-002: the submission acknowledgement counts until a proposal is accepted.
  final_terms_accepted boolean not null default true,
  required_commitment_minor public.amount_minor,
  -- Creative-confirmed total net of corrections, and unresolved declarations (8c-2).
  confirmed_minor public.amount_minor not null default 0,
  pending_declarations integer not null default 0 check (pending_declarations >= 0),
  -- Snapshots: captured at submission, never edited (SRV-008, D-009).
  service_snapshot jsonb not null check (jsonb_typeof(service_snapshot) = 'object'),
  scope_snapshot jsonb not null check (jsonb_typeof(scope_snapshot) = 'object'),
  brief_snapshot jsonb not null check (jsonb_typeof(brief_snapshot) = 'object'),
  price_snapshot jsonb not null check (jsonb_typeof(price_snapshot) = 'object'),
  terms_snapshot jsonb not null check (jsonb_typeof(terms_snapshot) = 'object'),
  commitment_snapshot jsonb not null check (jsonb_typeof(commitment_snapshot) = 'object'),
  idempotency_key uuid not null,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  closure_reason text check (char_length(closure_reason) <= 500),
  unique (client_id, idempotency_key),
  -- Also keeps a Service with Requests from being deleted (SRV-012).
  foreign key (creative_id, service_id) references public.services (creative_id, id)
    on delete restrict,
  check (client_id <> creative_id),
  check ((status = 'AWAITING_CLIENT') = (awaiting_client_reason is not null)),
  check (public.is_closed_request_status(status) = (closed_at is not null)),
  check (submitted_price_state = 'QUOTE_REQUIRED' or submitted_total_minor is not null)
);
create index requests_creative_idx on public.requests (creative_id, status);
create index requests_client_idx on public.requests (client_id, status);
create index requests_service_idx on public.requests (creative_id, service_id);
create trigger requests_updated_at before update on public.requests
  for each row execute function public.set_updated_at();

-- Only the commercial position changes after submission; a closed Request is final.
create function public.guard_request_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  mutable constant text[] := array[
    'status', 'awaiting_client_reason', 'agreed', 'final_terms_accepted',
    'required_commitment_minor', 'confirmed_minor', 'pending_declarations',
    'updated_at', 'closed_at', 'closure_reason'
  ];
begin
  if public.is_closed_request_status(old.status) then
    raise exception 'This Request is closed.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - mutable) is distinct from (to_jsonb(old) - mutable) then
    raise exception 'Submitted Requests keep their original details (SRV-008, D-009).'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger requests_guard_update before update on public.requests
  for each row execute function public.guard_request_update();
create trigger requests_no_delete before delete on public.requests
  for each row execute function public.forbid_history_change();

-- ---------------------------------------------------------------------------
-- Negotiation (docs/03 §40–43, D-008, D-027)
-- ---------------------------------------------------------------------------

create table public.commercial_proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  version integer not null check (version >= 1),
  kind public.proposal_kind not null,
  proposed_by uuid not null references public.profiles (id) on delete restrict,
  scope jsonb not null check (jsonb_typeof(scope) = 'object'),
  currency public.currency not null,
  subtotal_minor public.amount_minor not null,
  discount jsonb check (discount is null or jsonb_typeof(discount) = 'object'),
  charges jsonb not null default '[]' check (jsonb_typeof(charges) = 'array'),
  total_minor public.amount_minor not null,
  commitment_bps public.basis_points,
  commitment_amount_minor public.amount_minor,
  turnaround_value integer not null check (turnaround_value between 1 and 365),
  turnaround_unit public.turnaround_unit not null,
  -- Required for Request Changes (D-008).
  note text check (char_length(note) <= 2000),
  -- Quote validity (D-017): an expired quote can't be accepted until renewed.
  valid_until date,
  status public.proposal_status not null default 'PROPOSED',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (request_id, version),
  unique (request_id, id),
  check (kind <> 'CHANGES' or char_length(trim(coalesce(note, ''))) > 0),
  check ((commitment_bps is null) = (commitment_amount_minor is null)),
  check ((status in ('ACCEPTED', 'REJECTED')) = (responded_at is not null))
);
-- One open proposal at a time; a new one supersedes it (D-008).
create unique index commercial_proposals_one_open
  on public.commercial_proposals (request_id) where status = 'PROPOSED';

create function public.guard_proposal_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  mutable constant text[] := array['status', 'responded_at'];
begin
  if old.status <> 'PROPOSED'
    or (to_jsonb(new) - mutable) is distinct from (to_jsonb(old) - mutable) then
    raise exception 'Request history is kept as it was recorded.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger commercial_proposals_guard_update before update on public.commercial_proposals
  for each row execute function public.guard_proposal_update();
create trigger commercial_proposals_no_delete before delete on public.commercial_proposals
  for each row execute function public.forbid_history_change();

-- The agreed scope and price. A later accepted proposal supersedes it (D-030).
create table public.commercial_agreements (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  -- Null when the Creative accepted the submitted price.
  proposal_id uuid,
  scope jsonb not null check (jsonb_typeof(scope) = 'object'),
  currency public.currency not null,
  agreed_price_minor public.amount_minor not null,
  turnaround_value integer not null check (turnaround_value between 1 and 365),
  turnaround_unit public.turnaround_unit not null,
  commitment_bps public.basis_points,
  commitment_amount_minor public.amount_minor,
  agreed_at timestamptz not null default now(),
  superseded_at timestamptz,
  foreign key (request_id, proposal_id) references public.commercial_proposals (request_id, id),
  check ((commitment_bps is null) = (commitment_amount_minor is null))
);
create unique index commercial_agreements_one_current
  on public.commercial_agreements (request_id) where superseded_at is null;

create function public.guard_agreement_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.superseded_at is not null
    or (to_jsonb(new) - 'superseded_at') is distinct from (to_jsonb(old) - 'superseded_at') then
    raise exception 'Request history is kept as it was recorded.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger commercial_agreements_guard_update before update on public.commercial_agreements
  for each row execute function public.guard_agreement_update();
create trigger commercial_agreements_no_delete before delete on public.commercial_agreements
  for each row execute function public.forbid_history_change();

-- SUBMISSION is the acknowledgement at submit; FINAL is the explicit acceptance (D-002).
create table public.terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  client_id uuid not null references public.profiles (id) on delete restrict,
  kind public.terms_acceptance_kind not null,
  terms jsonb not null check (jsonb_typeof(terms) = 'object'),
  accepted_at timestamptz not null default now()
);
create index terms_acceptances_request_idx on public.terms_acceptances (request_id);
create unique index terms_acceptances_one_submission
  on public.terms_acceptances (request_id) where kind = 'SUBMISSION';
create trigger terms_acceptances_no_change before update or delete on public.terms_acceptances
  for each row execute function public.forbid_history_change();

-- Structured clarification during negotiation only, never Project chat (docs/03 §43).
create table public.request_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  proposal_id uuid,
  author_id uuid not null references public.profiles (id) on delete restrict,
  author_role public.participant_role not null,
  type public.request_response_type not null,
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (request_id, proposal_id) references public.commercial_proposals (request_id, id),
  check ((author_role = 'CLIENT') = (type in ('CLIENT_CLARIFICATION', 'PROPOSAL_RESPONSE')))
);
create index request_responses_request_idx on public.request_responses (request_id, created_at);
create trigger request_responses_no_change before update or delete on public.request_responses
  for each row execute function public.forbid_history_change();

-- ---------------------------------------------------------------------------
-- Reads: the Request's Client and Creative, and Admins (docs/03 §77)
-- ---------------------------------------------------------------------------

create function public.is_request_participant(request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.requests r
    where r.id = request and (select auth.uid()) in (r.client_id, r.creative_id)
  );
$$;
revoke execute on function public.is_request_participant(uuid) from public, anon;
grant execute on function public.is_request_participant(uuid) to authenticated;

alter table public.requests enable row level security;
create policy "Participants read their Requests" on public.requests
  for select to authenticated using ((select auth.uid()) in (client_id, creative_id));
create policy "Admins read every Request" on public.requests
  for select to authenticated using ((select public.is_admin()));

alter table public.commercial_proposals enable row level security;
create policy "Participants read proposals" on public.commercial_proposals
  for select to authenticated using ((select public.is_request_participant(request_id)));
create policy "Admins read every proposal" on public.commercial_proposals
  for select to authenticated using ((select public.is_admin()));

alter table public.commercial_agreements enable row level security;
create policy "Participants read agreements" on public.commercial_agreements
  for select to authenticated using ((select public.is_request_participant(request_id)));
create policy "Admins read every agreement" on public.commercial_agreements
  for select to authenticated using ((select public.is_admin()));

alter table public.terms_acceptances enable row level security;
create policy "Participants read terms acceptances" on public.terms_acceptances
  for select to authenticated using ((select public.is_request_participant(request_id)));
create policy "Admins read every terms acceptance" on public.terms_acceptances
  for select to authenticated using ((select public.is_admin()));

alter table public.request_responses enable row level security;
create policy "Participants read responses" on public.request_responses
  for select to authenticated using ((select public.is_request_participant(request_id)));
create policy "Admins read every response" on public.request_responses
  for select to authenticated using ((select public.is_admin()));

-- Writes go through the functions below only (D-048).
revoke insert, update, delete on public.requests, public.commercial_proposals,
  public.commercial_agreements, public.terms_acceptances, public.request_responses
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Transactional functions (server only, D-048)
-- ---------------------------------------------------------------------------

-- Locks the Request and checks the actor may act on it now.
create function public.lock_request_for(
  p_request uuid, p_actor uuid, p_role public.participant_role
) returns public.requests
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = p_request for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'REQUEST_NOT_FOUND',
      detail = 'This Request does not exist.';
  end if;
  if (p_role = 'CLIENT' and r.client_id <> p_actor)
    or (p_role = 'CREATIVE' and r.creative_id <> p_actor) then
    raise exception using errcode = 'P0001', message = 'WRONG_ACTOR',
      detail = 'Only the Request''s ' || lower(p_role::text) || ' can do this.';
  end if;
  if public.is_closed_request_status(r.status) then
    raise exception using errcode = 'P0001', message = 'REQUEST_CLOSED',
      detail = 'This Request is closed.';
  end if;
  if not exists (select 1 from public.profiles where id = p_actor and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
      detail = 'Suspended accounts cannot act on Requests.';
  end if;
  return r;
end;
$$;

create function public.invalid_transition(action text, status public.request_status)
returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION',
    detail = action || ' is not allowed while ' || status::text || '.';
end;
$$;

-- Submit Request (docs/03 §37–39, §70). Idempotent per Client and key (CFG-006).
create function public.submit_request(
  p_client uuid,
  p_service uuid,
  p_idempotency_key uuid,
  p_title text,
  p_price_state public.price_state,
  p_currency public.currency,
  p_total_minor bigint,
  p_commitment_bps integer,
  p_service_snapshot jsonb,
  p_scope_snapshot jsonb,
  p_brief_snapshot jsonb,
  p_price_snapshot jsonb,
  p_terms_snapshot jsonb,
  p_commitment_snapshot jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  existing uuid;
  s public.services;
  new_id uuid;
begin
  select id into existing from public.requests
  where client_id = p_client and idempotency_key = p_idempotency_key;
  if found then
    return existing;
  end if;

  if not exists (select 1 from public.profiles where id = p_client and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_NOT_ACTIVE',
      detail = 'Finish verifying your account before submitting a Request.';
  end if;

  -- Effective Request availability (docs/03 §15). Limited still accepts.
  select * into s from public.services where id = p_service for share;
  if not found or s.lifecycle <> 'PUBLISHED' or s.moderation <> 'NORMAL'
    or not public.is_public_creative(s.creative_id)
    or exists (select 1 from public.creative_profiles
               where user_id = s.creative_id and availability = 'UNAVAILABLE') then
    raise exception using errcode = 'P0001', message = 'SERVICE_UNAVAILABLE',
      detail = 'This Service is not taking new Requests right now.';
  end if;
  if s.creative_id = p_client then
    raise exception using errcode = 'P0001', message = 'OWN_SERVICE',
      detail = 'You cannot request your own Service.';
  end if;
  if p_currency <> s.currency then
    raise exception using errcode = 'P0001', message = 'CURRENCY_MISMATCH',
      detail = 'The Request currency must match the Service currency.';
  end if;

  begin
    insert into public.requests (
      service_id, creative_id, client_id, title, submitted_price_state, currency,
      submitted_total_minor, submitted_commitment_bps, service_snapshot, scope_snapshot,
      brief_snapshot, price_snapshot, terms_snapshot, commitment_snapshot, idempotency_key
    ) values (
      p_service, s.creative_id, p_client, p_title, p_price_state, p_currency,
      p_total_minor, p_commitment_bps, p_service_snapshot, p_scope_snapshot,
      p_brief_snapshot, p_price_snapshot, p_terms_snapshot, p_commitment_snapshot, p_idempotency_key
    ) returning id into new_id;
  exception when unique_violation then
    -- A simultaneous identical submit got there first: return its Request.
    select id into existing from public.requests
    where client_id = p_client and idempotency_key = p_idempotency_key;
    if existing is null then
      raise;
    end if;
    return existing;
  end;

  -- The terms acknowledgement at submission (D-002).
  insert into public.terms_acceptances (request_id, client_id, kind, terms)
  values (new_id, p_client, 'SUBMISSION', p_terms_snapshot);

  delete from public.draft_configurations where client_id = p_client and service_id = p_service;
  return new_id;
end;
$$;

-- Accept at the submitted price (Fixed, Package, Quantity). Starting From and
-- Custom Quote need an accepted proposal (docs/01 §13.6–13.7).
create function public.accept_request(p_creative uuid, p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  required bigint;
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  if r.status <> 'SUBMITTED' then
    perform public.invalid_transition('ACCEPT_REQUEST', r.status);
  end if;
  if r.submitted_price_state <> 'CALCULATED' then
    raise exception using errcode = 'P0001', message = 'PROPOSAL_REQUIRED',
      detail = 'Send a proposal to set the final price.';
  end if;
  required := case when r.submitted_commitment_bps is null then null
    else public.percent_of(r.submitted_total_minor, r.submitted_commitment_bps) end;

  insert into public.commercial_agreements (
    request_id, scope, currency, agreed_price_minor, turnaround_value, turnaround_unit,
    commitment_bps, commitment_amount_minor
  ) values (
    r.id, r.scope_snapshot, r.currency, r.submitted_total_minor,
    (r.scope_snapshot -> 'turnaround' ->> 'value')::integer,
    (r.scope_snapshot -> 'turnaround' ->> 'unit')::public.turnaround_unit,
    r.submitted_commitment_bps, required
  );
  update public.requests set
    agreed = true,
    required_commitment_minor = required,
    awaiting_client_reason = null,
    status = public.derive_agreed_status(final_terms_accepted, required, confirmed_minor, pending_declarations)
  where id = r.id;
end;
$$;

-- Request Changes or a Quote. Allowed until Project Start; replaces an open
-- proposal (D-008, D-030). Commitment is calculated here from the total.
create function public.send_proposal(
  p_creative uuid,
  p_request uuid,
  p_kind public.proposal_kind,
  p_scope jsonb,
  p_currency public.currency,
  p_subtotal_minor bigint,
  p_discount jsonb,
  p_charges jsonb,
  p_total_minor bigint,
  p_commitment_bps integer,
  p_turnaround_value integer,
  p_turnaround_unit public.turnaround_unit,
  p_note text,
  p_valid_until date
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  new_id uuid;
  note text := nullif(trim(coalesce(p_note, '')), '');
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  if p_currency <> r.currency then
    raise exception using errcode = 'P0001', message = 'CURRENCY_MISMATCH',
      detail = 'A proposal uses the Request currency.';
  end if;

  update public.commercial_proposals set status = 'SUPERSEDED'
  where request_id = r.id and status = 'PROPOSED';

  insert into public.commercial_proposals (
    request_id, version, kind, proposed_by, scope, currency, subtotal_minor, discount,
    charges, total_minor, commitment_bps, commitment_amount_minor, turnaround_value,
    turnaround_unit, note, valid_until
  ) values (
    r.id,
    coalesce((select max(version) from public.commercial_proposals where request_id = r.id), 0) + 1,
    p_kind, p_creative, p_scope, p_currency, p_subtotal_minor, p_discount,
    coalesce(p_charges, '[]'::jsonb), p_total_minor, p_commitment_bps,
    case when p_commitment_bps is null then null
      else public.percent_of(p_total_minor, p_commitment_bps) end,
    p_turnaround_value, p_turnaround_unit, note, p_valid_until
  ) returning id into new_id;

  if note is not null then
    insert into public.request_responses (request_id, proposal_id, author_id, author_role, type, message)
    values (r.id, new_id, p_creative, 'CREATIVE',
      case when p_kind = 'CHANGES' then 'CHANGE_REQUEST_NOTE'::public.request_response_type
        else 'PROPOSAL_NOTE'::public.request_response_type end,
      note);
  end if;

  update public.requests set
    status = 'AWAITING_CLIENT',
    awaiting_client_reason = case when p_kind = 'QUOTE'
      then 'QUOTE_PROPOSED'::public.awaiting_client_reason
      else 'CHANGES_PROPOSED'::public.awaiting_client_reason end
  where id = r.id;
  return new_id;
end;
$$;

-- The Creative asks a question before deciding (D-027).
create function public.ask_client(p_creative uuid, p_request uuid, p_message text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  if r.status <> 'SUBMITTED' then
    perform public.invalid_transition('REQUEST_CLARIFICATION', r.status);
  end if;
  insert into public.request_responses (request_id, author_id, author_role, type, message)
  values (r.id, p_creative, 'CREATIVE', 'CREATIVE_CLARIFICATION', trim(p_message))
  returning id into new_id;
  update public.requests set status = 'AWAITING_CLIENT',
    awaiting_client_reason = 'CLARIFICATION_REQUESTED'
  where id = r.id;
  return new_id;
end;
$$;

-- The Client answers; it's the Creative's turn again (D-027).
create function public.reply_to_clarification(p_client uuid, p_request uuid, p_message text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_client, 'CLIENT');
  if r.status <> 'AWAITING_CLIENT' or r.awaiting_client_reason <> 'CLARIFICATION_REQUESTED' then
    perform public.invalid_transition('RESPOND_TO_CLARIFICATION', r.status);
  end if;
  insert into public.request_responses (request_id, author_id, author_role, type, message)
  values (r.id, p_client, 'CLIENT', 'CLIENT_CLARIFICATION', trim(p_message))
  returning id into new_id;
  update public.requests set status = 'SUBMITTED', awaiting_client_reason = null
  where id = r.id;
  return new_id;
end;
$$;

-- A question or note about the open proposal. No status change (D-027).
create function public.discuss_proposal(
  p_actor uuid, p_role public.participant_role, p_request uuid, p_message text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  open_id uuid;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_actor, p_role);
  select id into open_id from public.commercial_proposals
  where request_id = r.id and status = 'PROPOSED';
  if open_id is null or r.status <> 'AWAITING_CLIENT'
    or r.awaiting_client_reason = 'CLARIFICATION_REQUESTED' then
    raise exception using errcode = 'P0001', message = 'NO_OPEN_PROPOSAL',
      detail = 'There''s no open proposal to discuss.';
  end if;
  insert into public.request_responses (request_id, proposal_id, author_id, author_role, type, message)
  values (r.id, open_id, p_actor, p_role,
    case when p_role = 'CLIENT' then 'CLIENT_CLARIFICATION'::public.request_response_type
      else 'PROPOSAL_NOTE'::public.request_response_type end,
    trim(p_message))
  returning id into new_id;
  update public.requests set updated_at = now() where id = r.id;
  return new_id;
end;
$$;

-- The Client accepts the open proposal. It becomes the agreement and final
-- terms need explicit acceptance (D-002, D-030).
create function public.accept_proposal(p_client uuid, p_request uuid, p_proposal uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  p public.commercial_proposals;
begin
  r := public.lock_request_for(p_request, p_client, 'CLIENT');
  select * into p from public.commercial_proposals
  where id = p_proposal and request_id = r.id and status = 'PROPOSED';
  if not found or r.status <> 'AWAITING_CLIENT'
    or r.awaiting_client_reason = 'CLARIFICATION_REQUESTED' then
    raise exception using errcode = 'P0001', message = 'NO_OPEN_PROPOSAL',
      detail = 'There''s no proposal to accept.';
  end if;
  if p.valid_until is not null and p.valid_until < current_date then
    raise exception using errcode = 'P0001', message = 'PROPOSAL_EXPIRED',
      detail = 'This quote has expired. Ask the Creative to renew it.';
  end if;

  update public.commercial_proposals set status = 'ACCEPTED', responded_at = now()
  where id = p.id;
  update public.commercial_agreements set superseded_at = now()
  where request_id = r.id and superseded_at is null;
  insert into public.commercial_agreements (
    request_id, proposal_id, scope, currency, agreed_price_minor, turnaround_value,
    turnaround_unit, commitment_bps, commitment_amount_minor
  ) values (
    r.id, p.id, p.scope, p.currency, p.total_minor, p.turnaround_value,
    p.turnaround_unit, p.commitment_bps, p.commitment_amount_minor
  );
  update public.requests set
    agreed = true,
    final_terms_accepted = false,
    required_commitment_minor = p.commitment_amount_minor,
    awaiting_client_reason = null,
    status = public.derive_agreed_status(false, p.commitment_amount_minor, confirmed_minor, pending_declarations)
  where id = r.id;
end;
$$;

-- The Client rejects the open proposal (D-035).
create function public.reject_proposal(
  p_client uuid, p_request uuid, p_proposal uuid, p_note text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  note text := nullif(trim(coalesce(p_note, '')), '');
begin
  r := public.lock_request_for(p_request, p_client, 'CLIENT');
  if r.status <> 'AWAITING_CLIENT' or r.awaiting_client_reason = 'CLARIFICATION_REQUESTED'
    or not exists (select 1 from public.commercial_proposals
                   where id = p_proposal and request_id = r.id and status = 'PROPOSED') then
    raise exception using errcode = 'P0001', message = 'NO_OPEN_PROPOSAL',
      detail = 'There''s no proposal to respond to.';
  end if;
  update public.commercial_proposals set status = 'REJECTED', responded_at = now()
  where id = p_proposal;
  if note is not null then
    insert into public.request_responses (request_id, proposal_id, author_id, author_role, type, message)
    values (r.id, p_proposal, p_client, 'CLIENT', 'PROPOSAL_RESPONSE', note);
  end if;
  -- No earlier agreement: the Creative's turn. Otherwise the agreement stands.
  update public.requests set
    awaiting_client_reason = null,
    status = case when agreed
      then public.derive_agreed_status(final_terms_accepted, required_commitment_minor,
        confirmed_minor, pending_declarations)
      else 'SUBMITTED'::public.request_status end
  where id = r.id;
end;
$$;

-- Explicit final terms acceptance (D-002).
create function public.accept_final_terms(p_client uuid, p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  r := public.lock_request_for(p_request, p_client, 'CLIENT');
  if r.status <> 'AWAITING_TERMS' then
    perform public.invalid_transition('ACCEPT_TERMS', r.status);
  end if;
  insert into public.terms_acceptances (request_id, client_id, kind, terms)
  values (r.id, p_client, 'FINAL', r.terms_snapshot);
  update public.requests set
    final_terms_accepted = true,
    status = public.derive_agreed_status(true, required_commitment_minor, confirmed_minor,
      pending_declarations)
  where id = r.id;
end;
$$;

-- Closing before Project Start: the Creative declines or the Client withdraws.
create function public.close_request(
  p_actor uuid, p_role public.participant_role, p_request uuid, p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  r := public.lock_request_for(p_request, p_actor, p_role);
  update public.requests set
    status = case when p_role = 'CREATIVE' then 'DECLINED'::public.request_status
      else 'WITHDRAWN'::public.request_status end,
    awaiting_client_reason = null,
    closed_at = now(),
    closure_reason = nullif(trim(coalesce(p_reason, '')), '')
  where id = r.id;
end;
$$;

-- Only the server calls these (D-048).
revoke execute on function
  public.lock_request_for(uuid, uuid, public.participant_role),
  public.invalid_transition(text, public.request_status),
  public.submit_request(uuid, uuid, uuid, text, public.price_state, public.currency, bigint,
    integer, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb),
  public.accept_request(uuid, uuid),
  public.send_proposal(uuid, uuid, public.proposal_kind, jsonb, public.currency, bigint, jsonb,
    jsonb, bigint, integer, integer, public.turnaround_unit, text, date),
  public.ask_client(uuid, uuid, text),
  public.reply_to_clarification(uuid, uuid, text),
  public.discuss_proposal(uuid, public.participant_role, uuid, text),
  public.accept_proposal(uuid, uuid, uuid),
  public.reject_proposal(uuid, uuid, uuid, text),
  public.accept_final_terms(uuid, uuid),
  public.close_request(uuid, public.participant_role, uuid, text)
from public, anon, authenticated;
grant execute on function
  public.submit_request(uuid, uuid, uuid, text, public.price_state, public.currency, bigint,
    integer, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb),
  public.accept_request(uuid, uuid),
  public.send_proposal(uuid, uuid, public.proposal_kind, jsonb, public.currency, bigint, jsonb,
    jsonb, bigint, integer, integer, public.turnaround_unit, text, date),
  public.ask_client(uuid, uuid, text),
  public.reply_to_clarification(uuid, uuid, text),
  public.discuss_proposal(uuid, public.participant_role, uuid, text),
  public.accept_proposal(uuid, uuid, uuid),
  public.reject_proposal(uuid, uuid, uuid, text),
  public.accept_final_terms(uuid, uuid),
  public.close_request(uuid, public.participant_role, uuid, text)
to service_role;
