-- Phase 10b: private files (D-009, D-018, D-061). Brief uploads, clarification
-- attachments and payment evidence go to the private bucket. They wait for
-- the virus scan (Phase 10c) before anyone can download them.

-- ---------------------------------------------------------------------------
-- Who may upload what
-- ---------------------------------------------------------------------------

-- Guests (anonymous sign-in, D-024) may upload Brief files only; they have no
-- profile yet. Accounts may upload while waiting for verification, so a
-- Client keeps going through sign-up; suspended accounts can't upload.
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
  elsif not exists (select 1 from public.profiles
                     where id = p_owner and account_status <> 'SUSPENDED') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
      detail = 'Your account is suspended, so you can''t upload files.';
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
-- A Guest's files follow their drafts into the account
-- ---------------------------------------------------------------------------

-- A file record changes only its scan result, except that moving a Guest's
-- drafts (below) also moves the Guest's files to the account.
create or replace function public.guard_asset_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('modgeto.moving_guest_files', true) = 'on'
     and (to_jsonb(new) - 'owner_id') = (to_jsonb(old) - 'owner_id') then
    return new;
  end if;
  if (to_jsonb(new) - 'security_status') is distinct from (to_jsonb(old) - 'security_status') then
    raise exception 'A file record changes only its scan result.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.move_guest_drafts(p_guest uuid, p_user uuid, p_new_account boolean default false)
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
  if p_new_account and not exists (select 1 from auth.users
                                    where id = p_user and email_confirmed_at is null
                                      and created_at > now() - interval '2 minutes') then
    raise exception 'Drafts move at sign-up only into the account just created.'
      using errcode = '42501';
  end if;

  -- The Guest's Brief files go with them, so answers keep working and the
  -- Guest can be removed afterwards.
  perform set_config('modgeto.moving_guest_files', 'on', true);
  update public.assets set owner_id = p_user where owner_id = p_guest;
  perform set_config('modgeto.moving_guest_files', 'off', true);

  if p_new_account then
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
