-- D-050: every payment the Client declared is answered before Start Project. The
-- Creative can still confirm a waiting declaration once the Request is Ready to
-- Start (marking it not received already works in any open status).

create or replace function public.confirm_payment(
  p_creative uuid, p_request uuid, p_declaration uuid, p_amount_minor bigint
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  resolves integer := 0;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  if not public.in_payment_stage(r.status)
    and not (r.status = 'READY_TO_START' and p_declaration is not null and r.pending_declarations > 0) then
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

create or replace function public.start_project(p_creative uuid, p_request uuid) returns uuid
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
  if r.pending_declarations > 0
    or exists (select 1 from public.project_payment_declarations
               where request_id = r.id and resolution = 'PENDING') then
    raise exception using errcode = 'P0001', message = 'PAYMENT_AWAITING_ANSWER',
      detail = 'Confirm the amount received, or mark it not received, before starting the Project.';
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

