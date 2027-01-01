-- Pre-launch hardening (D-082), from the pre-launch review:
-- - send_proposal re-checks that the total adds up (the server computes it,
--   but the database is the last line, D-048);
-- - submit_request never returns another Service's Request for a reused key
--   (an account is ACTIVE only once email and phone are verified, so the
--   status check already covers verification);
-- - confirm_payment answers a waiting declaration while the Request waits for
--   final terms, as D-050 already allows at Ready to Start.

-- A price modifier's amount on a base, as the pricing engine computes it:
-- FIXED is its amount; PERCENT is basis points rounded half up. Null if the
-- modifier isn't one of these.
create function public.modifier_amount(p_base bigint, p_modifier jsonb)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case p_modifier->>'kind'
    when 'PERCENT' then case when (p_modifier->>'bps') ~ '^[0-9]+$' and (p_modifier->>'bps')::int <= 10000
                        then public.percent_of(p_base, (p_modifier->>'bps')::int) end
    when 'FIXED' then case when (p_modifier->'amountMinor'->>'$minor') ~ '^[0-9]+$'
                      then (p_modifier->'amountMinor'->>'$minor')::bigint end
  end;
$$;

revoke execute on function public.modifier_amount(bigint, jsonb) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.send_proposal(p_creative uuid, p_request uuid, p_kind proposal_kind, p_scope jsonb, p_currency currency, p_subtotal_minor bigint, p_discount jsonb, p_charges jsonb, p_total_minor bigint, p_commitment_bps integer, p_turnaround_value integer, p_turnaround_unit turnaround_unit, p_note text, p_valid_until date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.requests;
  new_id uuid;
  note text := nullif(trim(coalesce(p_note, '')), '');
  v_discount bigint := 0;
  v_charges bigint := 0;
  v_charge bigint;
  c jsonb;
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  -- The total must be the subtotal less the discount plus the charges, worked
  -- out the way the pricing engine does: charges on the discounted amount,
  -- percentages rounded half up (D-029, D-082).
  if p_subtotal_minor is null or p_subtotal_minor < 0 then
    raise exception using errcode = 'P0001', message = 'BAD_TOTAL', detail = 'The subtotal is invalid.';
  end if;
  if p_discount is not null then
    v_discount := public.modifier_amount(p_subtotal_minor, p_discount->'modifier');
    if v_discount is null or v_discount < 0 or v_discount > p_subtotal_minor then
      raise exception using errcode = 'P0001', message = 'BAD_TOTAL', detail = 'The discount is invalid.';
    end if;
  end if;
  for c in select value from jsonb_array_elements(coalesce(p_charges, '[]'::jsonb)) loop
    v_charge := public.modifier_amount(p_subtotal_minor - v_discount, c->'modifier');
    if v_charge is null or v_charge < 0 then
      raise exception using errcode = 'P0001', message = 'BAD_TOTAL', detail = 'A charge is invalid.';
    end if;
    v_charges := v_charges + v_charge;
  end loop;
  if p_total_minor is distinct from p_subtotal_minor - v_discount + v_charges then
    raise exception using errcode = 'P0001', message = 'BAD_TOTAL',
      detail = 'The total doesn''t match the subtotal, discount and charges.';
  end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.submit_request(p_client uuid, p_service uuid, p_idempotency_key uuid, p_title text, p_price_state price_state, p_currency currency, p_total_minor bigint, p_commitment_bps integer, p_service_snapshot jsonb, p_scope_snapshot jsonb, p_brief_snapshot jsonb, p_price_snapshot jsonb, p_terms_snapshot jsonb, p_commitment_snapshot jsonb, p_brief_assets uuid[] DEFAULT '{}'::uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  existing uuid;
  existing_service uuid;
  s public.services;
  new_id uuid;
begin
  select id, service_id into existing, existing_service from public.requests
  where client_id = p_client and idempotency_key = p_idempotency_key;
  if found then
    -- The same submission again returns its Request; a key from another
    -- Service's submission never stands in for this one (D-082).
    if existing_service is distinct from p_service then
      raise exception using errcode = 'P0001', message = 'KEY_REUSED',
        detail = 'This submission key belongs to another Request.';
    end if;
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

  insert into public.request_brief_assets (request_id, asset_id, client_id)
  select distinct new_id, a, p_client from unnest(coalesce(p_brief_assets, '{}')) as a;

  delete from public.draft_configurations where client_id = p_client and service_id = p_service;
  return new_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_payment(p_creative uuid, p_request uuid, p_declaration uuid, p_amount_minor bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.requests;
  resolves integer := 0;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  if not public.in_payment_stage(r.status)
    and not (r.status in ('READY_TO_START', 'AWAITING_TERMS')
             and p_declaration is not null and r.pending_declarations > 0) then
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
$function$;
