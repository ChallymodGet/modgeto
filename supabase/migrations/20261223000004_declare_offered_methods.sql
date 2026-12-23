-- Phase 8e-2c-2 quality review: a Client declares a payment only through a
-- method the Request's Service offers (PAY-003), the same methods the Client
-- is shown. Before, any active method of the Creative was accepted.

create or replace function public.declare_payment(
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
  select m0.* into m from public.creative_payment_methods m0
    join public.service_payment_methods sp
      on sp.payment_method_id = m0.id and sp.service_id = r.service_id
   where m0.id = p_payment_method and m0.creative_id = r.creative_id and m0.active;
  if not found then
    raise exception using errcode = 'P0001', message = 'UNKNOWN_PAYMENT_METHOD',
      detail = 'Choose one of the payment methods shown.';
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
