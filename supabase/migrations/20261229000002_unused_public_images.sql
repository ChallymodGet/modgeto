-- Phase 15f: public images nobody uses are deleted (D-078). A profile photo,
-- Service cover, work sample or visual example that was replaced, removed or
-- never saved stays reachable at its address until its stored object goes.
-- The hourly cleanup (/api/jobs/cleanup) removes those more than 7 days old,
-- the same wait as unused private files (D-062).

-- Whether a public image is in use. Images are linked only by their owner
-- (check_asset_link), so the owner's records are the ones to look in:
-- profiles, live Services, unpublished Service changes and Drafts, and the
-- Request snapshots and proposals that keep a Brief's visual examples.
create function public.public_image_in_use(p_asset uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where avatar_asset_id = p_asset)
      or exists (select 1 from public.creative_profiles where avatar_asset_id = p_asset)
      or exists (select 1 from public.services where cover_asset_id = p_asset)
      or exists (select 1 from public.service_work_samples where image_asset_id = p_asset)
      or exists (select 1 from public.brief_visual_examples where image_asset_id = p_asset)
      or exists (select 1 from public.service_pending_changes c
                   join public.services s on s.id = c.service_id
                  where s.creative_id = p_owner
                    and position(p_asset::text in c.document::text) > 0)
      or exists (select 1 from public.requests r
                  where r.creative_id = p_owner
                    and position(p_asset::text in
                          concat_ws(' ', r.service_snapshot::text, r.brief_snapshot::text,
                                    r.scope_snapshot::text)) > 0)
      or exists (select 1 from public.commercial_proposals p
                   join public.requests r on r.id = p.request_id
                  where r.creative_id = p_owner
                    and position(p_asset::text in p.scope::text) > 0)
      or exists (select 1 from public.commercial_agreements g
                   join public.requests r on r.id = g.request_id
                  where r.creative_id = p_owner
                    and position(p_asset::text in g.scope::text) > 0);
$$;

-- Public images more than 7 days old that nothing uses, oldest first.
create function public.unused_public_images(p_limit integer)
returns table (id uuid, bucket text, object_key text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.bucket, a.object_key from public.assets a
   where a.visibility = 'PUBLIC' and a.created_at < now() - interval '7 days'
     and not public.public_image_in_use(a.id, a.owner_id)
   order by a.created_at
   limit least(greatest(p_limit, 1), 500);
$$;

-- First step: checks again, under a lock, that the image is unused, and blocks
-- it so it can't be added anywhere while its stored object is deleted. An
-- image already retired is returned again, so a failed deletion is retried.
create function public.retire_unused_image(p_asset uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  a public.assets;
begin
  select * into a from public.assets where id = p_asset for update;
  if not found or a.visibility <> 'PUBLIC' or a.created_at >= now() - interval '7 days'
     or public.public_image_in_use(a.id, a.owner_id) then
    return false;
  end if;
  update public.assets set security_status = 'BLOCKED' where id = p_asset;
  return true;
end;
$$;

-- Last step, once the stored object is gone: removes the record.
create function public.forget_retired_image(p_asset uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  a public.assets;
begin
  select * into a from public.assets where id = p_asset for update;
  if not found or a.visibility <> 'PUBLIC' or a.security_status <> 'BLOCKED'
     or a.created_at >= now() - interval '7 days'
     or public.public_image_in_use(a.id, a.owner_id) then
    return false;
  end if;
  delete from public.assets where id = p_asset;
  return true;
end;
$$;

revoke execute on function
  public.public_image_in_use(uuid, uuid),
  public.unused_public_images(integer),
  public.retire_unused_image(uuid),
  public.forget_retired_image(uuid)
from public, anon, authenticated;
grant execute on function
  public.public_image_in_use(uuid, uuid),
  public.unused_public_images(integer),
  public.retire_unused_image(uuid),
  public.forget_retired_image(uuid)
to service_role;
