-- Phase 9c: Guest drafts (D-024 as amended by D-054).
--
-- Guests are Supabase anonymous users. They own draft configurations from
-- their first choice (D-049), and nothing else: every other write needs a
-- profile, which Guests never have. When a Guest signs up or signs in, the
-- server moves their drafts to the account, and a Guest draft replaces the
-- account's draft for the same Service.
--
-- Guest sessions are started by the server, so Supabase's own per-address
-- limit would see the server's address for everyone. The per-network limit
-- (30 an hour, D-054) is therefore kept here, from the visitor's address.

-- ---------------------------------------------------------------------------
-- Guest starts, for the per-network limit
-- ---------------------------------------------------------------------------

create table public.guest_starts (
  id bigint generated always as identity primary key,
  ip text not null check (char_length(ip) between 1 and 64),
  created_at timestamptz not null default now()
);
create index guest_starts_ip_idx on public.guest_starts (ip, created_at);

alter table public.guest_starts enable row level security;
revoke all on public.guest_starts from anon, authenticated;

-- True, and counted, when this network may start another Guest session.
create function public.note_guest_start(p_ip text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  guest_starts_per_ip_hour constant int := 30;
  addr text := coalesce(nullif(left(trim(p_ip), 64), ''), 'unknown');
begin
  perform pg_advisory_xact_lock(hashtext('guest_start:' || addr));
  if (select count(*) from public.guest_starts
       where ip = addr and created_at > now() - interval '1 hour') >= guest_starts_per_ip_hour then
    return false;
  end if;
  insert into public.guest_starts (ip) values (addr);
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Moving a Guest's drafts to an account
-- ---------------------------------------------------------------------------

-- Both ids come from verified sessions on the server, never from the browser.
-- Returns how many drafts moved.
--
-- At sign-in (p_new_account false) the person proved the password, so a Guest
-- draft replaces the account's draft for the same Service (D-054).
-- At sign-up (p_new_account true) Supabase answers a repeated sign-up for an
-- unconfirmed email with that existing account, so drafts move only into an
-- account created moments ago whose email is unconfirmed, and never replace
-- anything there. Someone else's email can't be used to plant a draft.
create function public.move_guest_drafts(p_guest uuid, p_user uuid, p_new_account boolean default false)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  moved int;
begin
  if p_guest is null or p_user is null or p_guest = p_user then
    raise exception 'Two different people are needed.' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_guest and is_anonymous) then
    raise exception 'Only Guest drafts can be moved.' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u join public.profiles p on p.id = u.id
                  where u.id = p_user and not u.is_anonymous) then
    raise exception 'Drafts move only to an account.' using errcode = '42501';
  end if;

  if p_new_account then
    if not exists (select 1 from auth.users
                    where id = p_user and email_confirmed_at is null
                      and created_at > now() - interval '2 minutes') then
      raise exception 'Drafts move at sign-up only into the account just created.'
        using errcode = '42501';
    end if;
    update public.draft_configurations g set client_id = p_user
     where g.client_id = p_guest
       and not exists (select 1 from public.draft_configurations d
                        where d.client_id = p_user and d.service_id = g.service_id);
    get diagnostics moved = row_count;
    return moved;
  end if;

  -- The Guest's draft is the one they were just working on, so it wins (D-054).
  delete from public.draft_configurations d
   where d.client_id = p_user
     and d.service_id in (select g.service_id from public.draft_configurations g
                           where g.client_id = p_guest);
  update public.draft_configurations set client_id = p_user where client_id = p_guest;
  get diagnostics moved = row_count;
  return moved;
end;
$$;

revoke execute on function public.note_guest_start(text) from public, anon, authenticated;
revoke execute on function public.move_guest_drafts(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.note_guest_start(text) to service_role;
grant execute on function public.move_guest_drafts(uuid, uuid, boolean) to service_role;
