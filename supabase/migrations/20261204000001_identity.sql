-- Phase 8a: Identity (docs/03 §5–11, §03Q Identity, §77; D-019, D-021, D-047).
--
-- Money is BIGINT minor units; percentages are basis points (0–10000).
-- RLS is on for every table. Business-critical authorization is still checked
-- on the server in every Server Action (docs/03 §77); RLS is the second line.

-- ---------------------------------------------------------------------------
-- Enums (mirror src/lib/domain; never shown to people as raw values)
-- ---------------------------------------------------------------------------

create type public.account_status as enum (
  'PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DELETION_PENDING'
);
create type public.availability as enum ('AVAILABLE', 'LIMITED', 'UNAVAILABLE');
create type public.currency as enum ('NGN', 'USD', 'GBP', 'EUR');
create type public.discipline as enum ('DESIGN', 'DEVELOPMENT', 'WRITING', 'MOTION_MEDIA');
create type public.creative_link_type as enum (
  'PORTFOLIO', 'LINKEDIN', 'BEHANCE', 'DRIBBBLE', 'GITHUB', 'OTHER'
);
create type public.payment_method_type as enum (
  'BANK_TRANSFER', 'PAYPAL', 'MOBILE_MONEY', 'CUSTOM'
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admins (D-019): server-managed, no UI or self-service path
-- ---------------------------------------------------------------------------

create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now(),
  note text
);
alter table public.admin_users enable row level security;
-- No policies: only the service role (server) reads or writes this table.

-- For RLS policies. SECURITY DEFINER so it can read admin_users without
-- granting anyone access to the table itself.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Profiles: one per non-anonymous auth user (docs/03 §5)
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text not null,
  -- E.164 (AUTH-004), private by default (NFR-006). Set by the server after OTP.
  phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  email_verified_at timestamptz,
  phone_verified_at timestamptz,
  account_status public.account_status not null default 'PENDING_VERIFICATION',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (phone_verified_at is null or phone is not null)
);
create unique index profiles_email_key on public.profiles (lower(email));
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
create policy "Read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "Admins read every profile" on public.profiles
  for select to authenticated using ((select public.is_admin()));
create policy "Update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
-- People may change only their name and avatar. Email, phone, verification
-- and account status change through the server.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- Create or sync the profile from auth.users. Guests (anonymous sign-in, D-024)
-- get a profile only once they convert with an email.
create function public.sync_profile_from_auth() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_anonymous or new.email is null then
    return new;
  end if;
  insert into public.profiles (id, full_name, email, email_verified_at)
  values (
    new.id,
    -- Sign-up metadata is untrusted: cap it so an oversized name can't block sign-up.
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)), 120),
    new.email,
    new.email_confirmed_at
  )
  on conflict (id) do update
    set email = excluded.email,
        email_verified_at = excluded.email_verified_at;
  return new;
end;
$$;
revoke execute on function public.sync_profile_from_auth() from public, anon, authenticated;

create trigger on_auth_user_saved
  after insert or update of email, email_confirmed_at, is_anonymous on auth.users
  for each row execute function public.sync_profile_from_auth();

-- ---------------------------------------------------------------------------
-- Usernames (PROF-003, D-021, D-047)
-- ---------------------------------------------------------------------------

create table public.reserved_usernames (
  username text primary key
);
alter table public.reserved_usernames enable row level security;
create policy "Anyone reads reserved usernames" on public.reserved_usernames
  for select to anon, authenticated using (true);
revoke insert, update, delete on public.reserved_usernames from anon, authenticated;

-- Must match RESERVED_USERNAMES in src/lib/domain/policies.ts (checked by a test).
-- Extend, never shrink.
insert into public.reserved_usernames (username) values
  ('app'),
  ('admin'),
  ('auth'),
  ('dev'),
  ('api'),
  ('modgeto'),
  ('www'),
  ('help'),
  ('support'),
  ('settings'),
  ('pricing'),
  ('about'),
  ('terms'),
  ('privacy'),
  ('blog'),
  ('login'),
  ('signup'),
  ('account'),
  ('accounts'),
  ('billing'),
  ('checkout'),
  ('contact'),
  ('dashboard'),
  ('docs'),
  ('download'),
  ('explore'),
  ('faq'),
  ('features'),
  ('home'),
  ('legal'),
  ('logout'),
  ('mail'),
  ('new'),
  ('notifications'),
  ('null'),
  ('onboarding'),
  ('refunds'),
  ('register'),
  ('reset'),
  ('root'),
  ('search'),
  ('security'),
  ('signin'),
  ('sign-in'),
  ('sign-up'),
  ('static'),
  ('status'),
  ('subscription'),
  ('subscriptions'),
  ('system'),
  ('undefined'),
  ('user'),
  ('users'),
  ('verify'),
  ('assets'),
  ('images'),
  ('favicon'),
  ('robots'),
  ('sitemap'),
  ('icon'),
  ('_next');

-- ---------------------------------------------------------------------------
-- Creative profile: public storefront identity (docs/03 §6, PUB-*)
-- ---------------------------------------------------------------------------

create table public.creative_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- Lowercase, 3–30, letters, numbers and hyphens, no hyphen at either end.
  username text not null unique
    check (username ~ '^[a-z0-9]([a-z0-9-]{1,28})[a-z0-9]$'),
  display_name text not null check (char_length(display_name) between 1 and 80),
  professional_title text not null check (char_length(professional_title) between 1 and 120),
  introduction text not null check (char_length(introduction) between 1 and 500),
  about text check (char_length(about) <= 3000),
  location text check (char_length(location) <= 120),
  avatar_url text,
  availability public.availability not null default 'AVAILABLE',
  availability_note text check (char_length(availability_note) <= 200),
  -- References services; the foreign key is added with the services table (8b).
  selected_free_service_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger creative_profiles_updated_at before update on public.creative_profiles
  for each row execute function public.set_updated_at();

-- Private commercial defaults (PROF-004), kept apart from the public profile.
create table public.creative_commercial_defaults (
  creative_id uuid primary key references public.creative_profiles (user_id) on delete cascade,
  default_currency public.currency not null default 'NGN',
  default_commitment_bps integer check (default_commitment_bps between 0 and 10000),
  updated_at timestamptz not null default now()
);
create trigger creative_commercial_defaults_updated_at
  before update on public.creative_commercial_defaults
  for each row execute function public.set_updated_at();

create table public.creative_disciplines (
  creative_id uuid not null references public.creative_profiles (user_id) on delete cascade,
  discipline public.discipline not null,
  primary key (creative_id, discipline)
);

create table public.creative_links (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creative_profiles (user_id) on delete cascade,
  type public.creative_link_type not null,
  label text check (char_length(label) <= 60),
  url text not null check (url ~ '^https?://' and char_length(url) <= 2048),
  display_order integer not null check (display_order >= 0),
  unique (creative_id, display_order) deferrable initially deferred
);
create index creative_links_creative_idx on public.creative_links (creative_id);

-- A Creative's storefront is public while their account is active.
create function public.is_public_creative(creative uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = creative and p.account_status = 'ACTIVE'
  );
$$;
grant execute on function public.is_public_creative(uuid) to anon, authenticated;

alter table public.creative_profiles enable row level security;
create policy "Anyone reads public Creative profiles" on public.creative_profiles
  for select to anon, authenticated using ((select public.is_public_creative(user_id)));
create policy "Creatives read their own profile" on public.creative_profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Admins read every Creative profile" on public.creative_profiles
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives update their own profile" on public.creative_profiles
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- Becoming a Creative and changing username go through the server (change_username).
revoke insert, delete on public.creative_profiles from anon, authenticated;
revoke update on public.creative_profiles from anon, authenticated;
grant update (
  display_name, professional_title, introduction, about, location, avatar_url,
  availability, availability_note, selected_free_service_id
) on public.creative_profiles to authenticated;

alter table public.creative_commercial_defaults enable row level security;
create policy "Creatives manage their own defaults" on public.creative_commercial_defaults
  for all to authenticated using (creative_id = (select auth.uid()))
  with check (creative_id = (select auth.uid()));

alter table public.creative_disciplines enable row level security;
create policy "Anyone reads public Creative disciplines" on public.creative_disciplines
  for select to anon, authenticated using ((select public.is_public_creative(creative_id)));
create policy "Creatives manage their own disciplines" on public.creative_disciplines
  for all to authenticated using (creative_id = (select auth.uid()))
  with check (creative_id = (select auth.uid()));

alter table public.creative_links enable row level security;
create policy "Anyone reads public Creative links" on public.creative_links
  for select to anon, authenticated using ((select public.is_public_creative(creative_id)));
create policy "Creatives manage their own links" on public.creative_links
  for all to authenticated using (creative_id = (select auth.uid()))
  with check (creative_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Username redirects (D-047): 12 months, the old name held meanwhile
-- ---------------------------------------------------------------------------

create table public.username_redirects (
  old_username text primary key,
  creative_id uuid not null references public.creative_profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at = created_at + interval '12 months')
);
create index username_redirects_creative_idx on public.username_redirects (creative_id);

alter table public.username_redirects enable row level security;
-- Old links are public by nature; routing reads live redirects.
create policy "Anyone reads live redirects" on public.username_redirects
  for select to anon, authenticated using (expires_at > now());
revoke insert, update, delete on public.username_redirects from anon, authenticated;

-- Why a username can't be used, or null when it's free for this Creative.
-- Mirrors validateUsername() in src/lib/domain/policies.ts, plus the database facts.
create function public.username_problem(candidate text, for_creative uuid default null)
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  name text := lower(trim(candidate));
begin
  if char_length(name) < 3 or char_length(name) > 30 then return 'LENGTH'; end if;
  if name !~ '^[a-z0-9-]+$' then return 'CHARACTERS'; end if;
  if left(name, 1) = '-' or right(name, 1) = '-' then return 'HYPHEN_EDGE'; end if;
  if exists (select 1 from public.reserved_usernames r where r.username = name) then
    return 'RESERVED';
  end if;
  if exists (
    select 1 from public.creative_profiles c
    where c.username = name and c.user_id is distinct from for_creative
  ) then
    return 'TAKEN';
  end if;
  if exists (
    select 1 from public.username_redirects r
    where r.old_username = name and r.expires_at > now()
      and r.creative_id is distinct from for_creative
  ) then
    return 'TAKEN';
  end if;
  return null;
end;
$$;
grant execute on function public.username_problem(text, uuid) to anon, authenticated;

-- Changes the caller's username and keeps the old one redirecting for 12
-- months (D-047). Taking back one of your own held names ends its redirect.
create function public.change_username(new_username text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  name text := lower(trim(new_username));
  old text;
  problem text;
begin
  select username into old from public.creative_profiles where user_id = me for update;
  if old is null then
    raise exception 'Only a Creative can change their username' using errcode = '42501';
  end if;
  if old = name then return; end if;
  problem := public.username_problem(name, me);
  if problem is not null then
    raise exception 'Username not available: %', problem using errcode = '23514';
  end if;
  delete from public.username_redirects where old_username = name and creative_id = me;
  -- A released name can be re-held; clear any expired row first.
  delete from public.username_redirects where old_username = old and expires_at <= now();
  insert into public.username_redirects (old_username, creative_id, created_at, expires_at)
  values (old, me, now(), now() + interval '12 months')
  on conflict (old_username) do update
    set creative_id = excluded.creative_id,
        created_at = excluded.created_at,
        expires_at = excluded.expires_at;
  update public.creative_profiles set username = name where user_id = me;
end;
$$;
revoke execute on function public.change_username(text) from public, anon;
grant execute on function public.change_username(text) to authenticated;

-- Guard direct inserts and updates too (e.g. server-side onboarding).
create function public.check_username() returns trigger
language plpgsql set search_path = '' as $$
declare
  problem text;
begin
  if tg_op = 'UPDATE' and new.username = old.username then
    return new;
  end if;
  problem := public.username_problem(new.username, new.user_id);
  if problem is not null then
    raise exception 'Username not available: %', problem using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger creative_profiles_check_username
  before insert or update of username on public.creative_profiles
  for each row execute function public.check_username();

-- ---------------------------------------------------------------------------
-- External payment methods (PAY-002). Client Project money never passes
-- through Modgeto; these are instructions only. Clients never read this table
-- directly: the server reveals methods at the payment stage only (PAY-003).
-- Fields per type are roadmap Q7; until then, free-form instructions.
-- ---------------------------------------------------------------------------

create table public.creative_payment_methods (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creative_profiles (user_id) on delete cascade,
  type public.payment_method_type not null,
  label text not null check (char_length(label) between 1 and 80),
  instructions text not null check (char_length(instructions) between 1 and 2000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index creative_payment_methods_creative_idx on public.creative_payment_methods (creative_id);
create trigger creative_payment_methods_updated_at before update on public.creative_payment_methods
  for each row execute function public.set_updated_at();

alter table public.creative_payment_methods enable row level security;
create policy "Creatives manage their own payment methods" on public.creative_payment_methods
  for all to authenticated using (creative_id = (select auth.uid()))
  with check (creative_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Service categories (docs/03 §67). Admin-managed; never deleted, only made inactive.
-- The launch list is roadmap Q6; local development seeds placeholders.
-- ---------------------------------------------------------------------------

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  display_order integer not null check (display_order >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index service_categories_name_key on public.service_categories (lower(name));
create trigger service_categories_updated_at before update on public.service_categories
  for each row execute function public.set_updated_at();

alter table public.service_categories enable row level security;
create policy "Anyone reads active categories" on public.service_categories
  for select to anon, authenticated using (active);
create policy "Admins read every category" on public.service_categories
  for select to authenticated using ((select public.is_admin()));
-- Writes happen in Admin Server Actions with the service role, after an
-- admin_users check and with an audit event (Phase 13).
revoke insert, update, delete on public.service_categories from anon, authenticated;
