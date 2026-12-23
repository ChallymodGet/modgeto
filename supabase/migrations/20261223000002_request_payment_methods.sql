-- Phase 8e-2c-1: payment instructions reach the Client only at the payment
-- stage (PAY-003, security gate from the 7.13 quality review).
--
-- A Creative's payment methods are private to them (row level security). The
-- Client of a Request gets the active methods its Service offers, and only
-- while the stored Request waits for a payment (in_payment_stage). Everyone
-- else, and the Client at any other stage, gets nothing.

create function public.request_payment_methods(p_request uuid)
returns table (
  id uuid,
  creative_id uuid,
  type public.payment_method_type,
  label text,
  instructions text
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.creative_id, m.type, m.label, m.instructions
    from public.requests r
    join public.service_payment_methods sp
      on sp.service_id = r.service_id and sp.creative_id = r.creative_id
    join public.creative_payment_methods m
      on m.id = sp.payment_method_id and m.creative_id = r.creative_id
   where r.id = p_request
     and r.client_id = (select auth.uid())
     and public.in_payment_stage(r.status)
     and m.active
   order by m.created_at, m.id;
$$;

revoke execute on function public.request_payment_methods(uuid) from public, anon;
grant execute on function public.request_payment_methods(uuid) to authenticated;
