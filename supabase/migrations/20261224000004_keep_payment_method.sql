-- Phase 14d-1 (D-070): a Creative keeps a payment method while Clients need one.
--
-- PRD §29 "Payment method removal": without this, a Creative could remove or
-- pause every method while a live Service asks for a commitment, and a Client
-- reaching the payment stage would find no instructions and no way to declare
-- a payment. A save is refused when it would leave no active method offered by
--   - a live Service that asks for a commitment, or
--   - a Service with a Request already at the payment stage.
-- The check reads only the Creative's own rows (row level security).

-- The Creative's Services that need an active payment method and have none.
-- Only for the signed-in Creative's own id (others get nothing).
create function public.services_needing_payment_method(p_creative uuid)
returns table (id uuid, name text)
language sql stable security invoker set search_path = '' as $$
  select s.id, s.name
    from public.services s
    left join public.creative_commercial_defaults d on d.creative_id = s.creative_id
   where s.creative_id = p_creative
     and p_creative = (select auth.uid())
     and (
       (s.lifecycle in ('PUBLISHED', 'UNAVAILABLE', 'SUBSCRIPTION_INACTIVE')
        and case s.commitment_mode
              when 'CUSTOM' then coalesce(s.commitment_bps, 0) > 0
              when 'CREATIVE_DEFAULT' then coalesce(d.default_commitment_bps, 0) > 0
              else false
            end)
       or exists (
         select 1 from public.requests r
          where r.service_id = s.id
            and r.status in ('AWAITING_COMMITMENT', 'AWAITING_PAYMENT_CONFIRMATION', 'PARTIALLY_CONFIRMED')
       )
     )
     and not exists (
       select 1 from public.service_payment_methods l
         join public.creative_payment_methods m on m.id = l.payment_method_id
        where l.service_id = s.id and m.active
     )
   order by s.display_order, s.name;
$$;
revoke execute on function public.services_needing_payment_method(uuid) from public, anon;
grant execute on function public.services_needing_payment_method(uuid) to authenticated;

-- As before (20261222000003), plus the check above once the list is saved.
-- Only a save that leaves a Service newly without a method is refused, so an
-- older gap never blocks fixing a label or adding a method.
create or replace function public.set_creative_payment_methods(p_methods jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m jsonb;
  kept uuid[] := '{}'::uuid[];
  mid uuid;
  needs text;
  before uuid[];
begin
  select coalesce(array_agg(n.id), '{}') into before from public.services_needing_payment_method(me) n;
  for m in select * from jsonb_array_elements(coalesce(p_methods, '[]')) loop
    mid := null;
    if (m->>'id') ~ '^[0-9a-fA-F-]{36}$' then
      update public.creative_payment_methods
         set type = (m->>'type')::public.payment_method_type,
             label = m->>'label',
             instructions = m->>'instructions',
             active = coalesce((m->>'active')::boolean, true)
       where id = (m->>'id')::uuid and creative_id = me
      returning id into mid;
    end if;
    if mid is null then
      insert into public.creative_payment_methods (creative_id, type, label, instructions, active)
      values (me, (m->>'type')::public.payment_method_type, m->>'label', m->>'instructions',
              coalesce((m->>'active')::boolean, true))
      returning id into mid;
    end if;
    kept := kept || mid;
  end loop;
  delete from public.creative_payment_methods where creative_id = me and id <> all (kept);
  select n.name into needs from public.services_needing_payment_method(me) n
   where n.id <> all (before) limit 1;
  if needs is not null then
    raise exception using errcode = 'P0001', message = 'PAYMENT_METHOD_NEEDED', detail = needs;
  end if;
end;
$$;
