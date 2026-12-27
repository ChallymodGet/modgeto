-- Phase 14d-3 security review fixes (D-072).

-- ---------------------------------------------------------------------------
-- 1. Direct calls can't skip the server's checks
-- ---------------------------------------------------------------------------

-- The app checks usernames and renames only on the server (with a rate limit
-- and the account's status); direct calls from the browser skipped both.
revoke execute on function public.change_username(text) from public, anon, authenticated;
revoke execute on function public.username_problem(text, uuid) from public, anon, authenticated;
grant execute on function public.change_username(text) to service_role;
grant execute on function public.username_problem(text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Table rights: only what row level security is meant to decide
-- ---------------------------------------------------------------------------

-- TRUNCATE ignores row level security; TRIGGER and REFERENCES aren't used by
-- visitors. Supabase grants them by default.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
-- Server-only tables: no visitor rights at all, whatever their policies.
revoke all on public.admin_users, public.email_delivery_jobs, public.analytics_events
  from anon, authenticated;
revoke all on sequence public.request_reference_seq from anon, authenticated;

-- New tables start without those rights. (New functions can't be closed the
-- same way: Postgres gives them to PUBLIC by built-in default, which a schema
-- rule can't remove. Instead a test fails if any function with definer rights
-- other than the reviewed helpers is callable by visitors, D-048.)
alter default privileges for role postgres in schema public
  revoke truncate, trigger, references on tables from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Old links only for public Creatives and Services
-- ---------------------------------------------------------------------------

drop policy "Anyone reads live redirects" on public.username_redirects;
create policy "Anyone reads live redirects of public Creatives" on public.username_redirects
  for select to anon, authenticated
  using (expires_at > now() and (select public.is_public_creative(creative_id)));

drop policy "Anyone reads live Service redirects" on public.service_slug_redirects;
create policy "Anyone reads live redirects of public Services" on public.service_slug_redirects
  for select to anon, authenticated
  using (expires_at > now() and (select public.service_is_public(service_id)));

-- ---------------------------------------------------------------------------
-- 4. Phone codes: per-phone limits count only the account's own sends
-- ---------------------------------------------------------------------------

create or replace function public.issue_phone_code(
  p_user uuid, p_phone text, p_code_hash text, p_ip text
) returns table (outcome text, verification_id uuid, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare
  -- D-041 (must match src/features/auth/policy.ts; checked by a test).
  code_expiry_minutes constant int := 10;
  max_attempts constant int := 5;
  resend_cooldown_seconds constant int := 60;
  -- D-053 send limits (must match src/features/auth/policy.ts; checked by a test).
  per_phone_hour constant int := 5;
  per_phone_day constant int := 10;
  per_account_day constant int := 10;
  per_ip_hour constant int := 20;
  last_sent timestamptz;
  oldest timestamptz;
  new_id uuid;
begin
  -- One request at a time per person, so two quick taps can't both pass the checks.
  perform pg_advisory_xact_lock(hashtextextended('phone_code:' || p_user::text, 0));

  if not exists (select 1 from public.profiles where id = p_user) then
    return query select 'NO_ACCOUNT', null::uuid, null::int;
    return;
  end if;
  if exists (select 1 from public.profiles where id = p_user and phone_verified_at is not null) then
    return query select 'VERIFIED', null::uuid, null::int;
    return;
  end if;

  -- Cooldown counts only codes that were actually sent.
  select max(created_at) into last_sent
    from public.phone_verifications
   where user_id = p_user and state <> 'SEND_FAILED';
  if last_sent is not null and last_sent > now() - make_interval(secs => resend_cooldown_seconds) then
    return query select 'COOLDOWN', null::uuid,
      ceil(extract(epoch from (last_sent + make_interval(secs => resend_cooldown_seconds) - now())))::int;
    return;
  end if;

  -- Limits count every attempt to send, including failed ones. The per-phone
  -- limits count only this account's sends (D-072), so other accounts can't
  -- use up a person's limit and block their verification.
  select min(created_at) into oldest from (
    select created_at from public.phone_verifications
     where phone = p_phone and user_id = p_user and created_at > now() - interval '1 hour'
     order by created_at desc offset per_phone_hour - 1 limit 1) t;
  if oldest is not null then
    return query select 'LIMIT', null::uuid,
      ceil(extract(epoch from (oldest + interval '1 hour' - now())))::int;
    return;
  end if;
  select min(created_at) into oldest from (
    select created_at from public.phone_verifications
     where phone = p_phone and user_id = p_user and created_at > now() - interval '1 day'
     order by created_at desc offset per_phone_day - 1 limit 1) t;
  if oldest is not null then
    return query select 'LIMIT', null::uuid,
      ceil(extract(epoch from (oldest + interval '1 day' - now())))::int;
    return;
  end if;
  select min(created_at) into oldest from (
    select created_at from public.phone_verifications
     where user_id = p_user and created_at > now() - interval '1 day'
     order by created_at desc offset per_account_day - 1 limit 1) t;
  if oldest is not null then
    return query select 'LIMIT', null::uuid,
      ceil(extract(epoch from (oldest + interval '1 day' - now())))::int;
    return;
  end if;
  if p_ip is not null then
    select min(created_at) into oldest from (
      select created_at from public.phone_verifications
       where ip = p_ip and created_at > now() - interval '1 hour'
       order by created_at desc offset per_ip_hour - 1 limit 1) t;
    if oldest is not null then
      return query select 'LIMIT', null::uuid,
        ceil(extract(epoch from (oldest + interval '1 hour' - now())))::int;
      return;
    end if;
  end if;

  update public.phone_verifications set state = 'SUPERSEDED'
   where user_id = p_user and state = 'OPEN';
  insert into public.phone_verifications (user_id, phone, code_hash, ip, attempts_left, expires_at)
  values (p_user, p_phone, p_code_hash, left(p_ip, 64), max_attempts,
          now() + make_interval(mins => code_expiry_minutes))
  returning id into new_id;
  return query select 'ISSUED', new_id, null::int;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Private uploads only from accounts in use
-- ---------------------------------------------------------------------------

create or replace function public.create_upload(
  p_id uuid,
  p_owner uuid,
  p_bucket text,
  p_key text,
  p_filename text,
  p_mime text,
  p_size bigint,
  p_category public.asset_category
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  guest boolean;
  status public.account_status;
  public_kind constant boolean :=
    p_category in ('PROFILE_IMAGE', 'SERVICE_COVER', 'WORK_SAMPLE', 'BRIEF_VISUAL_EXAMPLE');
begin
  select is_anonymous into guest from auth.users where id = p_owner;
  if guest is null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'Sign in again to upload.';
  end if;
  if guest then
    if p_category <> 'CLIENT_BRIEF_UPLOAD' then
      raise exception using errcode = 'P0001', message = 'SIGN_IN_REQUIRED',
        detail = 'Sign in to upload this file.';
    end if;
  else
    -- Only accounts in use upload: not suspended ones, and not those being deleted (D-072).
    select account_status into status from public.profiles where id = p_owner;
    if status is null or status not in ('ACTIVE', 'PENDING_VERIFICATION') then
      raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
        detail = case when status = 'SUSPENDED'
                      then 'Your account is suspended, so you can''t upload files.'
                      else 'Your account can''t upload files right now.' end;
    end if;
  end if;
  -- Public images belong to a Creative's profile and Services.
  if public_kind and not exists (select 1 from public.creative_profiles where user_id = p_owner) then
    raise exception using errcode = 'P0001', message = 'NOT_CREATIVE',
      detail = 'Only Creatives add images to a profile or Service.';
  end if;
  insert into public.assets (id, owner_id, bucket, object_key, original_filename, mime_type,
                             size_bytes, visibility, category)
  values (p_id, p_owner, p_bucket, p_key, p_filename, p_mime, p_size,
          case when public_kind then 'PUBLIC'::public.asset_visibility else 'PRIVATE' end,
          p_category);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Admin downloads of private files are recorded
-- ---------------------------------------------------------------------------

-- Called by the download route when an Admin reads a private file that isn't
-- theirs or from a Request they're part of (D-072). Refuses anyone else.
create function public.record_admin_file_read(p_admin uuid, p_asset uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin(p_admin);
  insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id)
  values (p_admin, 'ADMIN', 'ADMIN_FILE_READ', 'ASSET', p_asset);
end;
$$;
revoke execute on function public.record_admin_file_read(uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_admin_file_read(uuid, uuid) to service_role;
