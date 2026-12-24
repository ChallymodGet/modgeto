-- Phase 14d-1 (D-070): changed Service links keep working.
--
-- PRD §29 and PRD line 524: previous published Service links redirect for a
-- set period after a change. Like usernames (D-047), the old link redirects to
-- the Service for 12 months and stays reserved for it: the Creative's other
-- Services can't take it, and the same Service can take it back. Also adds the
-- lookup the public pages use to follow both kinds of moved link; D-047 kept
-- old usernames but nothing followed them.

create table public.service_slug_redirects (
  creative_id uuid not null references public.creative_profiles (user_id) on delete cascade,
  old_slug text not null,
  service_id uuid not null references public.services (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (creative_id, old_slug),
  check (expires_at = created_at + interval '12 months')
);
create index service_slug_redirects_service_idx on public.service_slug_redirects (service_id);
comment on table public.service_slug_redirects is
  'Old links of live Services, redirecting to the Service for 12 months (D-070, like D-047).';

alter table public.service_slug_redirects enable row level security;
-- Old links are public by nature; routing reads live redirects.
create policy "Anyone reads live Service redirects" on public.service_slug_redirects
  for select to anon, authenticated using (expires_at > now());
revoke insert, update, delete on public.service_slug_redirects from anon, authenticated;

-- Holds the old link of a live Service and keeps held links for their Service.
create function public.hold_service_slug() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.service_slug_redirects r
     where r.creative_id = new.creative_id and r.old_slug = new.slug
       and r.expires_at > now() and r.service_id <> new.id
  ) then
    -- Reported like any other link already in use (SLUG_TAKEN).
    raise exception using errcode = 'unique_violation',
      constraint = 'services_creative_id_slug_key',
      message = 'This link still redirects to another of your Services.';
  end if;
  if tg_op = 'UPDATE' then
    -- Taking back its own old link ends that redirect.
    delete from public.service_slug_redirects
     where creative_id = new.creative_id and old_slug = new.slug;
    if old.lifecycle in ('PUBLISHED', 'UNAVAILABLE', 'SUBSCRIPTION_INACTIVE') then
      insert into public.service_slug_redirects (creative_id, old_slug, service_id, created_at, expires_at)
      values (new.creative_id, old.slug, new.id, now(), now() + interval '12 months')
      on conflict (creative_id, old_slug) do update
        set service_id = excluded.service_id,
            created_at = excluded.created_at,
            expires_at = excluded.expires_at;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.hold_service_slug() from public, anon, authenticated;

-- New Services start with a unique placeholder link, so the update path is
-- the usual one; the insert check covers a copy given a held link.
create trigger services_hold_slug_insert
  before insert on public.services
  for each row execute function public.hold_service_slug();
create trigger services_hold_slug_update
  before update of slug on public.services
  for each row when (old.slug is distinct from new.slug)
  execute function public.hold_service_slug();

-- Where an old public link now lives: the current username and Service link,
-- or no row when nothing moved (or the profile isn't public). Reads only what
-- row level security already lets the caller read.
create function public.moved_public_path(p_username text, p_slug text default null)
returns table (username text, slug text)
language plpgsql stable security invoker set search_path = '' as $$
declare
  name text := lower(trim(p_username));
  creative uuid;
  current_name text;
  current_slug text := p_slug;
begin
  select c.user_id, c.username into creative, current_name
    from public.creative_profiles c where c.username = name;
  if creative is null then
    select c.user_id, c.username into creative, current_name
      from public.username_redirects r
      join public.creative_profiles c on c.user_id = r.creative_id
     where r.old_username = name and r.expires_at > now();
  end if;
  if creative is null then return; end if;
  if p_slug is not null and not exists (
    select 1 from public.services s where s.creative_id = creative and s.slug = p_slug
  ) then
    select s.slug into current_slug
      from public.service_slug_redirects r
      join public.services s on s.id = r.service_id
     where r.creative_id = creative and r.old_slug = p_slug and r.expires_at > now();
    if current_slug is null then current_slug := p_slug; end if;
  end if;
  if current_name = name and current_slug is not distinct from p_slug then return; end if;
  return query select current_name, current_slug;
end;
$$;
revoke execute on function public.moved_public_path(text, text) from public;
grant execute on function public.moved_public_path(text, text) to anon, authenticated;
