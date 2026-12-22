-- Phase 9b: phone verification codes (AUTH-004, docs/05 §34, D-041, D-053).
--
-- Codes come from one of two places. With Termii voice (Voice Token), Termii
-- makes the code, reads it out and checks it; we keep its pin id. Otherwise
-- (SMS, or the server log on local runs) the server makes the code and we keep
-- only its hash. Either way this table applies the expiry, tries, cooldown and
-- send limits. Everything runs through functions that only the server's service
-- role may call: a signed-in person calling them directly could otherwise mark
-- their own phone verified without receiving a code.

create table public.phone_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- The number the code was sent to; saved to the profile only once its code is checked.
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  -- sha256 hex of "<user id>:<code>" for codes the server made. The code itself is never stored.
  code_hash text check (code_hash ~ '^[0-9a-f]{64}$'),
  -- Termii's pin id for codes Termii made (Voice Token); set once the call is placed.
  provider_ref text check (char_length(provider_ref) between 1 and 100),
  ip text check (char_length(ip) <= 64),
  attempts_left smallint not null check (attempts_left >= 0),
  state text not null default 'OPEN'
    check (state in ('OPEN', 'VERIFIED', 'SUPERSEDED', 'SEND_FAILED', 'LOCKED')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index phone_verifications_user_idx on public.phone_verifications (user_id, created_at desc);
create index phone_verifications_phone_idx on public.phone_verifications (phone, created_at desc);
create index phone_verifications_ip_idx on public.phone_verifications (ip, created_at desc);

-- No policies: nobody reads or writes this table except through the functions below.
alter table public.phone_verifications enable row level security;
revoke all on public.phone_verifications from anon, authenticated;

-- An account becomes active once both its email and phone are verified (docs/05 §32).
create function public.activate_if_verified(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.profiles
     set account_status = 'ACTIVE'
   where id = p_user
     and account_status = 'PENDING_VERIFICATION'
     and email_verified_at is not null
     and phone_verified_at is not null;
$$;
revoke execute on function public.activate_if_verified(uuid) from public, anon, authenticated;

-- Email confirmation can now finish activation too (when the phone was verified first).
create or replace function public.sync_profile_from_auth() returns trigger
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
  perform public.activate_if_verified(new.id);
  return new;
end;
$$;

-- Starts a new code for the person, or says why not. Outcomes:
--   ISSUED     a new code is open; earlier open codes stop working
--   COOLDOWN   a code was sent less than a minute ago (retry_after_seconds)
--   LIMIT      too many codes for this number, account or network (retry_after_seconds)
--   VERIFIED   the phone is already verified
--   NO_ACCOUNT no profile for this person
-- p_code_hash is null when the provider makes the code (attach_phone_code follows).
create function public.issue_phone_code(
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

  -- Limits count every attempt to send, including failed ones.
  select min(created_at) into oldest from (
    select created_at from public.phone_verifications
     where phone = p_phone and created_at > now() - interval '1 hour'
     order by created_at desc offset per_phone_hour - 1 limit 1) t;
  if oldest is not null then
    return query select 'LIMIT', null::uuid,
      ceil(extract(epoch from (oldest + interval '1 hour' - now())))::int;
    return;
  end if;
  select min(created_at) into oldest from (
    select created_at from public.phone_verifications
     where phone = p_phone and created_at > now() - interval '1 day'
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

-- Records Termii's pin id once the call is placed.
create function public.attach_phone_code(p_id uuid, p_provider_ref text) returns void
language sql security definer set search_path = '' as $$
  update public.phone_verifications set provider_ref = p_provider_ref
   where id = p_id and state = 'OPEN' and code_hash is null and provider_ref is null;
$$;

-- The code didn't go out (Termii refused or was unreachable). It can't be used
-- and doesn't start the cooldown, but still counts toward the limits.
create function public.fail_phone_code(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.phone_verifications set state = 'SEND_FAILED' where id = p_id and state = 'OPEN';
$$;

-- The person's latest code, before checking an answer. Outcomes:
--   OPEN               a code can be checked (verification_id, phone, and provider_ref when Termii made it)
--   VERIFIED           the phone is already verified
--   TOO_MANY_ATTEMPTS  the code is used up; a new one is needed
--   EXPIRED            the code is older than ten minutes
--   NO_CODE            no usable code (none sent, or the last one failed to send)
create function public.open_phone_code(p_user uuid)
returns table (outcome text, verification_id uuid, provider_ref text, phone text)
language plpgsql security definer set search_path = '' as $$
declare
  v public.phone_verifications%rowtype;
begin
  if exists (select 1 from public.profiles where id = p_user and phone_verified_at is not null) then
    return query select 'VERIFIED', null::uuid, null::text, null::text;
    return;
  end if;
  select * into v from public.phone_verifications
   where user_id = p_user and state in ('OPEN', 'LOCKED')
   order by created_at desc limit 1;
  if not found or (v.code_hash is null and v.provider_ref is null) then
    return query select 'NO_CODE', null::uuid, null::text, null::text;
  elsif v.state = 'LOCKED' then
    return query select 'TOO_MANY_ATTEMPTS', null::uuid, null::text, null::text;
  elsif v.expires_at <= now() then
    return query select 'EXPIRED', null::uuid, null::text, null::text;
  else
    return query select 'OPEN', v.id, v.provider_ref, v.phone;
  end if;
end;
$$;

-- Records the answer to the code opened above. For server-made codes the hash
-- decides; for Termii-made codes p_provider_ok is Termii's verdict. Outcomes:
--   VERIFIED           correct: the number is saved to the profile as verified
--   WRONG_CODE         attempts_left tries remain
--   TOO_MANY_ATTEMPTS  the code is used up; a new one is needed
--   EXPIRED, NO_CODE   the code stopped being usable in the meantime
create function public.answer_phone_code(
  p_user uuid, p_id uuid, p_code_hash text, p_provider_ok boolean
) returns table (outcome text, attempts_left integer)
language plpgsql security definer set search_path = '' as $$
declare
  v public.phone_verifications%rowtype;
  correct boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('phone_code:' || p_user::text, 0));

  if exists (select 1 from public.profiles where id = p_user and phone_verified_at is not null) then
    return query select 'VERIFIED', null::int;
    return;
  end if;
  -- Only the person's latest code counts, so a replaced code can't be answered.
  select * into v from public.phone_verifications
   where user_id = p_user and state in ('OPEN', 'LOCKED')
   order by created_at desc limit 1
   for update;
  if not found or v.id <> p_id or (v.code_hash is null and v.provider_ref is null) then
    return query select 'NO_CODE', null::int;
    return;
  end if;
  if v.state = 'LOCKED' then
    return query select 'TOO_MANY_ATTEMPTS', 0;
    return;
  end if;
  if v.expires_at <= now() then
    return query select 'EXPIRED', null::int;
    return;
  end if;

  correct := case
    when v.code_hash is not null then v.code_hash = p_code_hash
    else coalesce(p_provider_ok, false)
  end;
  if correct then
    update public.phone_verifications set state = 'VERIFIED' where id = v.id;
    update public.profiles set phone = v.phone, phone_verified_at = now() where id = p_user;
    perform public.activate_if_verified(p_user);
    return query select 'VERIFIED', null::int;
    return;
  end if;

  if v.attempts_left <= 1 then
    update public.phone_verifications set attempts_left = 0, state = 'LOCKED' where id = v.id;
    return query select 'TOO_MANY_ATTEMPTS', 0;
  else
    update public.phone_verifications set attempts_left = v.attempts_left - 1 where id = v.id;
    return query select 'WRONG_CODE', v.attempts_left - 1;
  end if;
end;
$$;

revoke execute on function public.issue_phone_code(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.attach_phone_code(uuid, text) from public, anon, authenticated;
revoke execute on function public.fail_phone_code(uuid) from public, anon, authenticated;
revoke execute on function public.open_phone_code(uuid) from public, anon, authenticated;
revoke execute on function public.answer_phone_code(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.issue_phone_code(uuid, text, text, text) to service_role;
grant execute on function public.attach_phone_code(uuid, text) to service_role;
grant execute on function public.fail_phone_code(uuid) to service_role;
grant execute on function public.open_phone_code(uuid) to service_role;
grant execute on function public.answer_phone_code(uuid, uuid, text, boolean) to service_role;
