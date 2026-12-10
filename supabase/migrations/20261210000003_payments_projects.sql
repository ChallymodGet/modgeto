-- Phase 8c-2: external Project payment records and Projects (docs/03 §44–52, §70,
-- §77; D-002, D-028, D-030, D-048).
--
-- Client Project payments happen outside Modgeto. These are records only: the
-- Client's declaration, the Creative's confirmation of the amount actually
-- received, and reversing corrections. Never Paystack, which bills Creatives for
-- platform subscriptions only. Only Creative-confirmed amounts count.

create type public.declaration_resolution as enum ('PENDING', 'CONFIRMED', 'NOT_RECEIVED');
create type public.project_status as enum ('ACTIVE', 'COMPLETED');

-- ---------------------------------------------------------------------------
-- Payment records
-- ---------------------------------------------------------------------------

-- The Client says they paid. This is not confirmed receipt.
create table public.project_payment_declarations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  client_id uuid not null references public.profiles (id) on delete restrict,
  -- What the Client saw when they paid, kept even if the method later changes.
  payment_method_id uuid not null,
  payment_method_type public.payment_method_type not null,
  payment_method_label text not null check (char_length(payment_method_label) between 1 and 80),
  declared_amount_minor public.amount_minor not null check (declared_amount_minor > 0),
  currency public.currency not null,
  paid_on date not null,
  reference text check (char_length(reference) <= 100),
  -- Private proof of payment; the asset link arrives with storage (8d).
  evidence_asset_id uuid,
  resolution public.declaration_resolution not null default 'PENDING',
  -- Required when the Creative marks Not received (D-028).
  resolution_note text check (char_length(resolution_note) <= 500),
  declared_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (request_id, id),
  check ((resolution = 'PENDING') = (resolved_at is null)),
  check (resolution <> 'NOT_RECEIVED' or char_length(trim(coalesce(resolution_note, ''))) > 0)
);
create index project_payment_declarations_request_idx
  on public.project_payment_declarations (request_id);

create function public.guard_declaration_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  mutable constant text[] := array['resolution', 'resolution_note', 'resolved_at'];
begin
  if old.resolution <> 'PENDING'
    or (to_jsonb(new) - mutable) is distinct from (to_jsonb(old) - mutable) then
    raise exception 'Request history is kept as it was recorded.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger project_payment_declarations_guard_update
  before update on public.project_payment_declarations
  for each row execute function public.guard_declaration_update();
create trigger project_payment_declarations_no_delete
  before delete on public.project_payment_declarations
  for each row execute function public.forbid_history_change();

-- The amount actually received, entered by the Creative (PAY-005). Never edited.
create table public.project_payment_confirmations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  -- Optional: the Creative may record a payment that was never declared (D-028).
  declaration_id uuid,
  creative_id uuid not null references public.profiles (id) on delete restrict,
  confirmed_amount_minor public.amount_minor not null check (confirmed_amount_minor > 0),
  currency public.currency not null,
  confirmed_at timestamptz not null default now(),
  foreign key (request_id, declaration_id)
    references public.project_payment_declarations (request_id, id)
);
create index project_payment_confirmations_request_idx
  on public.project_payment_confirmations (request_id);
create unique index project_payment_confirmations_one_per_declaration
  on public.project_payment_confirmations (declaration_id) where declaration_id is not null;
create trigger project_payment_confirmations_no_change
  before update or delete on public.project_payment_confirmations
  for each row execute function public.forbid_history_change();

-- Reversing correction with a reason, before Project Start only (D-030).
create table public.project_payment_adjustments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  creative_id uuid not null references public.profiles (id) on delete restrict,
  amount_minor bigint not null check (amount_minor < 0 and amount_minor >= -1000000000000000),
  currency public.currency not null,
  reason text not null check (char_length(trim(reason)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index project_payment_adjustments_request_idx
  on public.project_payment_adjustments (request_id);
create trigger project_payment_adjustments_no_change
  before update or delete on public.project_payment_adjustments
  for each row execute function public.forbid_history_change();

-- ---------------------------------------------------------------------------
-- Projects (V1: no tasks, milestones, chat, deliverables or approvals)
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  -- One Request creates at most one Project (docs/03 §51).
  request_id uuid not null unique references public.requests (id) on delete restrict,
  agreement_id uuid not null references public.commercial_agreements (id) on delete restrict,
  creative_id uuid not null references public.profiles (id) on delete restrict,
  client_id uuid not null references public.profiles (id) on delete restrict,
  title text not null check (char_length(title) between 1 and 120),
  -- Payment summary captured at Project Start (docs/03 §70). The Service and
  -- Brief snapshots are the Request's, which never change.
  currency public.currency not null,
  project_total_minor public.amount_minor not null,
  required_commitment_minor public.amount_minor,
  total_confirmed_minor public.amount_minor not null,
  outstanding_balance_minor public.amount_minor not null,
  agreed_turnaround_value integer not null check (agreed_turnaround_value between 1 and 365),
  agreed_turnaround_unit public.turnaround_unit not null,
  status public.project_status not null default 'ACTIVE',
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((status = 'COMPLETED') = (completed_at is not null))
);
create index projects_creative_idx on public.projects (creative_id, status);
create index projects_client_idx on public.projects (client_id, status);

create function public.guard_project_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  mutable constant text[] := array['status', 'completed_at'];
begin
  if old.status <> 'ACTIVE'
    or (to_jsonb(new) - mutable) is distinct from (to_jsonb(old) - mutable) then
    raise exception 'A Project keeps what was agreed at its start.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger projects_guard_update before update on public.projects
  for each row execute function public.guard_project_update();
create trigger projects_no_delete before delete on public.projects
  for each row execute function public.forbid_history_change();

-- ---------------------------------------------------------------------------
-- Reads: participants and Admins. Writes through the functions below (D-048).
-- ---------------------------------------------------------------------------

alter table public.project_payment_declarations enable row level security;
create policy "Participants read declarations" on public.project_payment_declarations
  for select to authenticated using ((select public.is_request_participant(request_id)));
create policy "Admins read every declaration" on public.project_payment_declarations
  for select to authenticated using ((select public.is_admin()));

alter table public.project_payment_confirmations enable row level security;
create policy "Participants read confirmations" on public.project_payment_confirmations
  for select to authenticated using ((select public.is_request_participant(request_id)));
create policy "Admins read every confirmation" on public.project_payment_confirmations
  for select to authenticated using ((select public.is_admin()));

alter table public.project_payment_adjustments enable row level security;
create policy "Participants read adjustments" on public.project_payment_adjustments
  for select to authenticated using ((select public.is_request_participant(request_id)));
create policy "Admins read every adjustment" on public.project_payment_adjustments
  for select to authenticated using ((select public.is_admin()));

alter table public.projects enable row level security;
create policy "Participants read their Projects" on public.projects
  for select to authenticated using ((select auth.uid()) in (client_id, creative_id));
create policy "Admins read every Project" on public.projects
  for select to authenticated using ((select public.is_admin()));

revoke insert, update, delete on public.project_payment_declarations,
  public.project_payment_confirmations, public.project_payment_adjustments, public.projects
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Transactional functions (server only, D-048)
-- ---------------------------------------------------------------------------

create function public.in_payment_stage(status public.request_status) returns boolean
language sql immutable set search_path = '' as $$
  select status in ('AWAITING_COMMITMENT', 'AWAITING_PAYMENT_CONFIRMATION', 'PARTIALLY_CONFIRMED');
$$;

-- The Client declares a payment made outside Modgeto (PAY-004).
create function public.declare_payment(
  p_client uuid,
  p_request uuid,
  p_payment_method uuid,
  p_amount_minor bigint,
  p_currency public.currency,
  p_paid_on date,
  p_reference text,
  p_evidence_asset uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  m public.creative_payment_methods;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_client, 'CLIENT');
  if not public.in_payment_stage(r.status) then
    perform public.invalid_transition('DECLARE_PAYMENT', r.status);
  end if;
  if p_currency <> r.currency then
    raise exception using errcode = 'P0001', message = 'CURRENCY_MISMATCH',
      detail = 'Declare the payment in the Request currency.';
  end if;
  select * into m from public.creative_payment_methods
  where id = p_payment_method and creative_id = r.creative_id and active;
  if not found then
    raise exception using errcode = 'P0001', message = 'UNKNOWN_PAYMENT_METHOD',
      detail = 'Choose one of the Creative''s payment methods.';
  end if;

  insert into public.project_payment_declarations (
    request_id, client_id, payment_method_id, payment_method_type, payment_method_label,
    declared_amount_minor, currency, paid_on, reference, evidence_asset_id
  ) values (
    r.id, p_client, m.id, m.type, m.label, p_amount_minor, p_currency, p_paid_on,
    nullif(trim(coalesce(p_reference, '')), ''), p_evidence_asset
  ) returning id into new_id;

  update public.requests set
    pending_declarations = pending_declarations + 1,
    status = public.derive_agreed_status(final_terms_accepted, required_commitment_minor,
      confirmed_minor, pending_declarations + 1)
  where id = r.id;
  return new_id;
end;
$$;

-- The Creative confirms the amount actually received (PAY-005, D-028).
create function public.confirm_payment(
  p_creative uuid, p_request uuid, p_declaration uuid, p_amount_minor bigint
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  resolves integer := 0;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  if not public.in_payment_stage(r.status) then
    perform public.invalid_transition('CONFIRM_PAYMENT', r.status);
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception using errcode = 'P0001', message = 'INVALID_AMOUNT',
      detail = 'Confirm the amount actually received, above zero.';
  end if;
  if p_declaration is not null then
    update public.project_payment_declarations
    set resolution = 'CONFIRMED', resolved_at = now()
    where id = p_declaration and request_id = r.id and resolution = 'PENDING';
    if not found then
      raise exception using errcode = 'P0001', message = 'NO_PENDING_DECLARATION',
        detail = 'There is no declaration waiting for confirmation.';
    end if;
    resolves := 1;
  end if;

  insert into public.project_payment_confirmations (
    request_id, declaration_id, creative_id, confirmed_amount_minor, currency
  ) values (r.id, p_declaration, p_creative, p_amount_minor, r.currency)
  returning id into new_id;

  update public.requests set
    confirmed_minor = confirmed_minor + p_amount_minor,
    pending_declarations = pending_declarations - resolves,
    status = public.derive_agreed_status(final_terms_accepted, required_commitment_minor,
      confirmed_minor + p_amount_minor, pending_declarations - resolves)
  where id = r.id;
  return new_id;
end;
$$;

-- The Creative hasn't received a declared payment yet. A note is required (D-028).
create function public.mark_payment_not_received(
  p_creative uuid, p_request uuid, p_declaration uuid, p_note text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  update public.project_payment_declarations
  set resolution = 'NOT_RECEIVED', resolution_note = trim(coalesce(p_note, '')), resolved_at = now()
  where id = p_declaration and request_id = r.id and resolution = 'PENDING';
  if not found then
    raise exception using errcode = 'P0001', message = 'NO_PENDING_DECLARATION',
      detail = 'There is no declaration waiting for confirmation.';
  end if;
  -- An open proposal keeps the Request with the Client (D-027, D-030).
  update public.requests set
    pending_declarations = pending_declarations - 1,
    status = case when status = 'AWAITING_CLIENT' then status
      else public.derive_agreed_status(final_terms_accepted, required_commitment_minor,
        confirmed_minor, pending_declarations - 1) end
  where id = r.id;
end;
$$;

-- A reversing correction, never an edit (D-030). Before Project Start only.
create function public.record_payment_adjustment(
  p_creative uuid, p_request uuid, p_amount_minor bigint, p_reason text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  if not r.agreed or r.status = 'AWAITING_CLIENT' then
    perform public.invalid_transition('RECORD_ADJUSTMENT', r.status);
  end if;
  if p_amount_minor is null or p_amount_minor >= 0 then
    raise exception using errcode = 'P0001', message = 'INVALID_AMOUNT',
      detail = 'An adjustment reverses a confirmed amount, so it must be negative.';
  end if;
  if r.confirmed_minor + p_amount_minor < 0 then
    raise exception using errcode = 'P0001', message = 'INVALID_AMOUNT',
      detail = 'An adjustment cannot exceed the confirmed total.';
  end if;

  insert into public.project_payment_adjustments (request_id, creative_id, amount_minor, currency, reason)
  values (r.id, p_creative, p_amount_minor, r.currency, trim(coalesce(p_reason, '')))
  returning id into new_id;

  update public.requests set
    confirmed_minor = confirmed_minor + p_amount_minor,
    status = public.derive_agreed_status(final_terms_accepted, required_commitment_minor,
      confirmed_minor + p_amount_minor, pending_declarations)
  where id = r.id;
  return new_id;
end;
$$;

-- Start Project: explicit, never automatic, idempotent, and revalidated here (D-030).
create function public.start_project(p_creative uuid, p_request uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  a public.commercial_agreements;
  existing uuid;
  recorded bigint;
  new_id uuid;
begin
  -- A repeated Start returns the Project it already created (docs/03 §51).
  perform 1 from public.requests where id = p_request for update;
  select id into existing from public.projects where request_id = p_request;
  if existing is not null then
    if not exists (select 1 from public.requests where id = p_request and creative_id = p_creative) then
      raise exception using errcode = 'P0001', message = 'WRONG_ACTOR',
        detail = 'Only the Request''s creative can do this.';
    end if;
    return existing;
  end if;

  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  if r.status <> 'READY_TO_START' then
    perform public.invalid_transition('START_PROJECT', r.status);
  end if;
  if not exists (select 1 from public.profiles where id = r.client_id and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
      detail = 'A Project cannot start while a participant is suspended.';
  end if;

  -- Revalidate from the records themselves, not only the stored status.
  recorded := coalesce((select sum(confirmed_amount_minor) from public.project_payment_confirmations
                        where request_id = r.id), 0)
            + coalesce((select sum(amount_minor) from public.project_payment_adjustments
                        where request_id = r.id), 0);
  if recorded <> r.confirmed_minor
    or public.derive_agreed_status(r.final_terms_accepted, r.required_commitment_minor,
         recorded, r.pending_declarations) <> 'READY_TO_START' then
    raise exception using errcode = 'P0001', message = 'NOT_READY',
      detail = 'This Request is not Ready to Start.';
  end if;
  select * into a from public.commercial_agreements
  where request_id = r.id and superseded_at is null;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_AGREED',
      detail = 'There is no agreement to start from.';
  end if;

  insert into public.projects (
    request_id, agreement_id, creative_id, client_id, title, currency, project_total_minor,
    required_commitment_minor, total_confirmed_minor, outstanding_balance_minor,
    agreed_turnaround_value, agreed_turnaround_unit
  ) values (
    r.id, a.id, r.creative_id, r.client_id, r.title, a.currency, a.agreed_price_minor,
    r.required_commitment_minor, recorded, greatest(a.agreed_price_minor - recorded, 0),
    a.turnaround_value, a.turnaround_unit
  ) returning id into new_id;

  update public.requests set status = 'CONVERTED_TO_PROJECT', closed_at = now()
  where id = r.id;
  return new_id;
end;
$$;

-- Only the Creative closes an Active Project (PRJ-005). No V2 conditions apply.
create function public.close_project(p_creative uuid, p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.projects;
begin
  select * into p from public.projects where id = p_project for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'PROJECT_NOT_FOUND',
      detail = 'This Project does not exist.';
  end if;
  if p.creative_id <> p_creative then
    raise exception using errcode = 'P0001', message = 'WRONG_ACTOR',
      detail = 'Only the Creative can close a Project.';
  end if;
  if not exists (select 1 from public.profiles where id = p_creative and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
      detail = 'Suspended accounts cannot close Projects.';
  end if;
  if p.status <> 'ACTIVE' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION',
      detail = 'Only an Active Project can be closed.';
  end if;
  update public.projects set status = 'COMPLETED', completed_at = now() where id = p.id;
end;
$$;

revoke execute on function
  public.declare_payment(uuid, uuid, uuid, bigint, public.currency, date, text, uuid),
  public.confirm_payment(uuid, uuid, uuid, bigint),
  public.mark_payment_not_received(uuid, uuid, uuid, text),
  public.record_payment_adjustment(uuid, uuid, bigint, text),
  public.start_project(uuid, uuid),
  public.close_project(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.declare_payment(uuid, uuid, uuid, bigint, public.currency, date, text, uuid),
  public.confirm_payment(uuid, uuid, uuid, bigint),
  public.mark_payment_not_received(uuid, uuid, uuid, text),
  public.record_payment_adjustment(uuid, uuid, bigint, text),
  public.start_project(uuid, uuid),
  public.close_project(uuid, uuid)
to service_role;
