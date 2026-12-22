-- Phase 8e-2a: Creative onboarding, profile and settings on Supabase (D-055).
--
-- Becoming a Creative creates several rows at once, so it is one server-only
-- function (D-048 pattern). Saving lists (disciplines, links, payment methods)
-- replaces the whole list in one transaction; those functions run as the
-- person (security invoker), so row level security still decides what they
-- may touch. A small rate limiter serves Server Actions that answer anyone,
-- starting with the username check (roadmap security gate).

-- ---------------------------------------------------------------------------
-- Becoming a Creative (PROF-001–006, docs/05 §4)
-- ---------------------------------------------------------------------------

-- Returns CREATED, ALREADY_CREATIVE, NOT_ACTIVE, NO_ACCOUNT, or USERNAME:<problem>
-- with the same problems as username_problem().
create function public.become_creative(
  p_user uuid,
  p_username text,
  p_display_name text,
  p_professional_title text,
  p_introduction text,
  p_location text,
  p_disciplines public.discipline[],
  p_links jsonb,
  p_availability public.availability,
  p_availability_note text,
  p_default_currency public.currency,
  p_default_commitment_bps integer,
  p_payment_methods jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  name text := lower(trim(p_username));
  problem text;
  status public.account_status;
begin
  select account_status into status from public.profiles where id = p_user;
  if not found then return 'NO_ACCOUNT'; end if;
  if status <> 'ACTIVE' then return 'NOT_ACTIVE'; end if;
  if exists (select 1 from public.creative_profiles where user_id = p_user) then
    return 'ALREADY_CREATIVE';
  end if;
  problem := public.username_problem(name, null);
  if problem is not null then return 'USERNAME:' || problem; end if;

  begin
    insert into public.creative_profiles (
      user_id, username, display_name, professional_title, introduction, location,
      availability, availability_note
    ) values (
      p_user, name, trim(p_display_name), trim(p_professional_title), trim(p_introduction),
      nullif(trim(p_location), ''), p_availability,
      case when p_availability = 'LIMITED' then nullif(trim(p_availability_note), '') end
    );
  exception when unique_violation then
    -- Someone took the name a moment ago.
    return 'USERNAME:TAKEN';
  end;

  insert into public.creative_commercial_defaults (creative_id, default_currency, default_commitment_bps)
  values (p_user, p_default_currency, p_default_commitment_bps);

  insert into public.creative_disciplines (creative_id, discipline)
  select p_user, d from unnest(coalesce(p_disciplines, '{}')) as d group by d;

  insert into public.creative_links (creative_id, type, url, display_order)
  select p_user, (l->>'type')::public.creative_link_type, l->>'url', (o - 1)::int
    from jsonb_array_elements(coalesce(p_links, '[]')) with ordinality as x(l, o);

  insert into public.creative_payment_methods (creative_id, type, label, instructions)
  select p_user, (m->>'type')::public.payment_method_type, m->>'label', m->>'instructions'
    from jsonb_array_elements(coalesce(p_payment_methods, '[]')) as m;

  return 'CREATED';
end;
$$;

-- ---------------------------------------------------------------------------
-- Whole-list saves, as the person
-- ---------------------------------------------------------------------------

create function public.set_creative_disciplines(p_disciplines public.discipline[])
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.creative_disciplines where creative_id = (select auth.uid());
  insert into public.creative_disciplines (creative_id, discipline)
  select (select auth.uid()), d from unnest(coalesce(p_disciplines, '{}')) as d group by d;
end;
$$;

-- Links in the order given: [{type, label, url}].
create function public.set_creative_links(p_links jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.creative_links where creative_id = (select auth.uid());
  insert into public.creative_links (creative_id, type, label, url, display_order)
  select (select auth.uid()), (l->>'type')::public.creative_link_type,
         nullif(trim(l->>'label'), ''), l->>'url', (o - 1)::int
    from jsonb_array_elements(coalesce(p_links, '[]')) with ordinality as x(l, o);
end;
$$;

-- The full list of payment methods: [{id?, type, label, instructions, active}].
-- Listed ids are updated, new entries added, and the rest removed.
create function public.set_creative_payment_methods(p_methods jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m jsonb;
  kept uuid[] := '{}'::uuid[];
  mid uuid;
begin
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
end;
$$;

revoke execute on function public.set_creative_disciplines(public.discipline[]) from public, anon;
revoke execute on function public.set_creative_links(jsonb) from public, anon;
revoke execute on function public.set_creative_payment_methods(jsonb) from public, anon;
grant execute on function public.set_creative_disciplines(public.discipline[]) to authenticated;
grant execute on function public.set_creative_links(jsonb) to authenticated;
grant execute on function public.set_creative_payment_methods(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Rate limits for Server Actions that answer anyone
-- ---------------------------------------------------------------------------

create table public.action_rate_hits (
  id bigint generated always as identity primary key,
  bucket text not null check (bucket ~ '^[a-z][a-z0-9_]{1,40}$'),
  key text not null check (char_length(key) between 1 and 100),
  created_at timestamptz not null default now()
);
create index action_rate_hits_lookup_idx on public.action_rate_hits (bucket, key, created_at);

alter table public.action_rate_hits enable row level security;
revoke all on public.action_rate_hits from anon, authenticated;

-- True, and counted, while `key` has made fewer than `p_limit` calls to `bucket`
-- in the last `p_window_seconds`. The limits come from the server's policy.
create function public.note_action_rate(p_bucket text, p_key text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  k text := coalesce(nullif(left(trim(p_key), 100), ''), 'unknown');
begin
  perform pg_advisory_xact_lock(hashtext(p_bucket || ':' || k));
  if (select count(*) from public.action_rate_hits
       where bucket = p_bucket and key = k
         and created_at > now() - make_interval(secs => p_window_seconds)) >= p_limit then
    return false;
  end if;
  insert into public.action_rate_hits (bucket, key) values (p_bucket, k);
  return true;
end;
$$;

revoke execute on function public.become_creative(
  uuid, text, text, text, text, text, public.discipline[], jsonb, public.availability, text,
  public.currency, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.note_action_rate(text, text, int, int) from public, anon, authenticated;
grant execute on function public.become_creative(
  uuid, text, text, text, text, text, public.discipline[], jsonb, public.availability, text,
  public.currency, integer, jsonb) to service_role;
grant execute on function public.note_action_rate(text, text, int, int) to service_role;
