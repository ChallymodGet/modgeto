-- Phase 8e-2c-2: the names of the people on the other side of a Request.
--
-- Profiles are private to their owner. A Creative needs their Clients' names,
-- and a Client the display names of their Creatives, even when the Creative's
-- profile is no longer public. This returns names only (never email or
-- phone), and only for the signed-in person and people who share a Request
-- with them. Admins (D-019) get any name.

create function public.counterpart_names(p_ids uuid[])
returns table (id uuid, full_name text, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, c.display_name
    from public.profiles p
    left join public.creative_profiles c on c.user_id = p.id
   where p.id = any(p_ids)
     and (
       p.id = (select auth.uid())
       or (select public.is_admin())
       or exists (
         select 1 from public.requests r
          where (r.creative_id = (select auth.uid()) and r.client_id = p.id)
             or (r.client_id = (select auth.uid()) and r.creative_id = p.id)
       )
     );
$$;

revoke execute on function public.counterpart_names(uuid[]) from public, anon;
grant execute on function public.counterpart_names(uuid[]) to authenticated;
