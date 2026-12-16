-- Phase 8e-1: what public pages need from private tables.
--
-- A Service whose commitment is "use my default" (SRV-025) shows that default on
-- its public page, but commercial defaults are private to the Creative. This
-- returns only the default currency and commitment, and only for a public
-- Creative. Both are already visible on that Creative's public Services.
create function public.public_commercial_defaults(creative uuid)
returns table (default_currency public.currency, default_commitment_bps integer)
language sql stable security definer set search_path = '' as $$
  select d.default_currency, d.default_commitment_bps from public.creative_commercial_defaults d
  where d.creative_id = creative and public.is_public_creative(creative);
$$;
revoke execute on function public.public_commercial_defaults(uuid) from public;
grant execute on function public.public_commercial_defaults(uuid) to anon, authenticated;
