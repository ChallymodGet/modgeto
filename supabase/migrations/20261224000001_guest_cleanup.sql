-- Phase 14b (D-068): Guest clean-up (D-054).
--
-- A Guest (Supabase anonymous user) not used for 30 days is deleted with its
-- drafts and its uploaded Brief files. "Used" means a draft saved, a file
-- uploaded, the session refreshed, or the Guest started. The cleanup schedule
-- asks for a batch, deletes each Guest's stored files, then deletes the Guest;
-- a Guest whose files couldn't be deleted waits for the next run.
-- Guest start records (network addresses) go after a day, like rate-limit
-- records: the Guest-start limit looks back an hour.

-- When this Guest was last used.
create function public.guest_last_used(p_guest uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select greatest(
    u.created_at,
    u.last_sign_in_at,
    (select max(coalesce(s.refreshed_at, s.updated_at, s.created_at))
       from auth.sessions s where s.user_id = u.id),
    (select max(d.updated_at) from public.draft_configurations d where d.client_id = u.id),
    (select max(a.created_at) from public.assets a where a.owner_id = u.id))
  from auth.users u
  where u.id = p_guest;
$$;

-- Guests unused for 30 days, oldest first, with their stored files.
create function public.expired_guests(p_limit integer)
returns table (guest_id uuid, files jsonb)
language sql stable security definer set search_path = '' as $$
  select u.id,
         coalesce((select jsonb_agg(jsonb_build_object('bucket', a.bucket, 'key', a.object_key))
                     from public.assets a where a.owner_id = u.id), '[]'::jsonb)
    from auth.users u
   where u.is_anonymous
     and not exists (select 1 from public.profiles p where p.id = u.id)
     and public.guest_last_used(u.id) < now() - interval '30 days'
   order by u.created_at
   limit least(greatest(p_limit, 1), 500);
$$;

-- Deletes one expired Guest, its file records and (by cascade) its drafts and
-- sessions, checking again that it is a Guest and still unused. Its stored
-- files must already be deleted. True when the Guest was deleted.
create function public.delete_expired_guest(p_guest uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from auth.users where id = p_guest and is_anonymous for update;
  if not found
     or exists (select 1 from public.profiles where id = p_guest)
     or public.guest_last_used(p_guest) >= now() - interval '30 days' then
    return false;
  end if;
  delete from public.assets where owner_id = p_guest;
  delete from auth.users where id = p_guest;
  return true;
end;
$$;

-- Phase 14a's daily deletion, now with Guest start records.
create or replace function public.delete_expired_records() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  phone_codes integer;
  rate_hits integer;
  guest_starts integer;
begin
  delete from public.phone_verifications where created_at < now() - interval '30 days';
  get diagnostics phone_codes = row_count;
  delete from public.action_rate_hits where created_at < now() - interval '1 day';
  get diagnostics rate_hits = row_count;
  delete from public.guest_starts where created_at < now() - interval '1 day';
  get diagnostics guest_starts = row_count;
  return jsonb_build_object('phoneCodes', phone_codes, 'rateHits', rate_hits,
                            'guestStarts', guest_starts);
end;
$$;

revoke execute on function
  public.guest_last_used(uuid),
  public.expired_guests(integer),
  public.delete_expired_guest(uuid)
from public, anon, authenticated;
grant execute on function
  public.expired_guests(integer),
  public.delete_expired_guest(uuid)
to service_role;
