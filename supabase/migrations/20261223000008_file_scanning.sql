-- Phase 10c: virus scanning (D-018, D-061, D-062). Our own ClamAV scanner
-- (a Vercel Daemon) claims private files waiting for their scan, checks them
-- again, scans them, and records the result. It also removes private files
-- that were never used. Every function here is for the server only (D-048).

-- ---------------------------------------------------------------------------
-- What the scanner records
-- ---------------------------------------------------------------------------

-- Why a file was blocked. The uploader is told; everyone else sees only that
-- it isn't available.
create type public.asset_block_reason as enum (
  'NOT_AS_NAMED',  -- its bytes aren't the type its name says
  'VIRUS',         -- ClamAV found a virus or other threat
  'UNSCANNABLE',   -- password-protected, or too large or deep to check fully (owner's choice)
  'MISSING'        -- the upload never arrived
);

alter table public.assets
  -- The server checked what arrived (size, type, first bytes); ready to scan.
  add column received_at timestamptz,
  add column scanned_at timestamptz,
  add column block_reason public.asset_block_reason,
  -- One scanner at a time: a claim lasts a few minutes, then lapses.
  add column scan_claimed_until timestamptz,
  add column scan_attempts integer not null default 0 check (scan_attempts >= 0),
  add constraint assets_block_reason_matches
    check ((block_reason is null) or (security_status = 'BLOCKED'));

create index assets_scan_queue_idx on public.assets (coalesce(received_at, created_at))
  where security_status = 'PENDING_SCAN' and visibility = 'PRIVATE';
create index assets_private_age_idx on public.assets (created_at) where visibility = 'PRIVATE';
create index if not exists project_payment_declarations_evidence_idx
  on public.project_payment_declarations (evidence_asset_id);

-- A file record changes only its check and scan details. A blocked file stays
-- blocked and a decided file never goes back to waiting (a cleared file may
-- still be blocked later). Moving a Guest's drafts also moves their files.
create or replace function public.guard_asset_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('modgeto.moving_guest_files', true) = 'on'
     and (to_jsonb(new) - 'owner_id') = (to_jsonb(old) - 'owner_id') then
    return new;
  end if;
  if (to_jsonb(new) - array['security_status', 'received_at', 'scanned_at', 'block_reason',
                            'scan_claimed_until', 'scan_attempts'])
     is distinct from
     (to_jsonb(old) - array['security_status', 'received_at', 'scanned_at', 'block_reason',
                            'scan_claimed_until', 'scan_attempts']) then
    raise exception 'A file record changes only its scan result.' using errcode = '42501';
  end if;
  if new.security_status is distinct from old.security_status
     and (old.security_status = 'BLOCKED' or new.security_status = 'PENDING_SCAN') then
    raise exception 'A blocked file stays blocked.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Finishing an upload
-- ---------------------------------------------------------------------------

-- Public images are cleared straight after the server's check (D-060). A good
-- private file is marked received and waits for the scanner; a bad one is
-- blocked as not what its name says.
create or replace function public.finish_upload(p_owner uuid, p_asset uuid, p_clean boolean)
returns public.asset_security_status
language plpgsql security definer set search_path = '' as $$
declare
  a public.assets;
begin
  select * into a from public.assets where id = p_asset for update;
  if not found or a.owner_id <> p_owner then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'That file no longer exists. Upload it again.';
  end if;
  if a.security_status <> 'PENDING_SCAN' then
    return a.security_status;
  end if;
  if not p_clean then
    update public.assets
       set security_status = 'BLOCKED', block_reason = 'NOT_AS_NAMED', scanned_at = now()
     where id = p_asset;
    return 'BLOCKED';
  end if;
  if a.visibility = 'PRIVATE' then
    update public.assets set received_at = coalesce(received_at, now()) where id = p_asset;
    return 'PENDING_SCAN';
  end if;
  update public.assets set security_status = 'CLEAN', scanned_at = now() where id = p_asset;
  return 'CLEAN';
end;
$$;

-- A private upload lands in incoming/<id>, where its upload link could still
-- write to it. After its checks the server copies it to files/<id>, which only
-- the server writes, so what is scanned is what is served. Only the first
-- finish copies: it marks the file received and holds it from the scanner for
-- two minutes while it copies. True for the finish that won.
create function public.receive_private_upload(p_owner uuid, p_asset uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.assets
     set received_at = now(), scan_claimed_until = now() + interval '2 minutes'
   where id = p_asset and owner_id = p_owner and visibility = 'PRIVATE'
     and security_status = 'PENDING_SCAN' and received_at is null;
  return found;
end;
$$;

-- The copy is done: the scanner may take the file now.
create function public.release_private_upload(p_owner uuid, p_asset uuid) returns void
language sql security definer set search_path = '' as $$
  update public.assets set scan_claimed_until = null
   where id = p_asset and owner_id = p_owner and visibility = 'PRIVATE'
     and security_status = 'PENDING_SCAN' and scan_attempts = 0;
$$;

-- ---------------------------------------------------------------------------
-- The scanner's queue
-- ---------------------------------------------------------------------------

-- Claims up to p_limit private files waiting for their scan. Files the server
-- checked come first; a file whose upload was never finished is claimed after
-- an hour, so the scanner can check it from scratch or mark it missing.
create function public.claim_scan_batch(p_limit integer, p_lease_seconds integer default 300)
returns table (
  id uuid, bucket text, object_key text, mime_type text, size_bytes bigint,
  received boolean, attempts integer
)
language plpgsql security definer set search_path = '' as $$
begin
  if p_limit not between 1 and 100 or p_lease_seconds not between 30 and 3600 then
    raise exception 'Claim between 1 and 100 files for 30 to 3600 seconds.' using errcode = '22023';
  end if;
  return query
  with next_files as (
    select a.id from public.assets a
     where a.security_status = 'PENDING_SCAN' and a.visibility = 'PRIVATE'
       and (a.scan_claimed_until is null or a.scan_claimed_until < now())
       and (a.received_at is not null or a.created_at < now() - interval '1 hour')
     order by coalesce(a.received_at, a.created_at)
     limit p_limit
     for update skip locked
  )
  update public.assets a
     set scan_claimed_until = now() + make_interval(secs => p_lease_seconds),
         scan_attempts = a.scan_attempts + 1
    from next_files n
   where a.id = n.id
  returning a.id, a.bucket, a.object_key, a.mime_type, a.size_bytes,
            a.received_at is not null, a.scan_attempts;
end;
$$;

-- Records the scanner's verdict on a file it claimed: CLEAN, or why it is
-- blocked. A file already decided keeps its result.
create function public.record_scan(p_asset uuid, p_result text)
returns public.asset_security_status
language plpgsql security definer set search_path = '' as $$
declare
  a public.assets;
begin
  if p_result not in ('CLEAN', 'NOT_AS_NAMED', 'VIRUS', 'UNSCANNABLE', 'MISSING') then
    raise exception 'Unknown scan result.' using errcode = '22023';
  end if;
  select * into a from public.assets where id = p_asset for update;
  if not found or a.visibility <> 'PRIVATE' then
    raise exception 'No private file with that id.' using errcode = 'P0002';
  end if;
  if a.security_status <> 'PENDING_SCAN' then
    return a.security_status;
  end if;
  update public.assets
     set security_status = case when p_result = 'CLEAN' then 'CLEAN'::public.asset_security_status
                                else 'BLOCKED' end,
         block_reason = case when p_result = 'CLEAN' then null
                             else p_result::public.asset_block_reason end,
         scanned_at = now(),
         scan_claimed_until = null
   where id = p_asset;
  return case when p_result = 'CLEAN' then 'CLEAN'::public.asset_security_status else 'BLOCKED' end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Files nobody used (owner's choice: 7 days)
-- ---------------------------------------------------------------------------

-- Whether a private file is in use: attached to a Request, reply or payment,
-- or in one of its owner's saved Drafts.
create function public.private_file_in_use(p_asset uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.request_brief_assets where asset_id = p_asset)
      or exists (select 1 from public.request_response_attachments where asset_id = p_asset)
      or exists (select 1 from public.project_payment_declarations where evidence_asset_id = p_asset)
      or exists (select 1 from public.draft_configurations d
                  where d.client_id = p_owner
                    and position(p_asset::text in d.answers::text) > 0);
$$;

-- Private files more than 7 days old that nothing uses.
create function public.unused_private_files(p_limit integer)
returns table (id uuid, bucket text, object_key text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.bucket, a.object_key from public.assets a
   where a.visibility = 'PRIVATE' and a.created_at < now() - interval '7 days'
     and not public.private_file_in_use(a.id, a.owner_id)
   order by a.created_at
   limit least(greatest(p_limit, 1), 500);
$$;

-- Removes an unused file's record, checking again that nothing uses it. The
-- scanner then deletes the stored object. True when the record was removed.
create function public.forget_unused_file(p_asset uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  a public.assets;
begin
  select * into a from public.assets where id = p_asset for update;
  if not found or a.visibility <> 'PRIVATE' or a.created_at >= now() - interval '7 days'
     or public.private_file_in_use(a.id, a.owner_id) then
    return false;
  end if;
  delete from public.assets where id = p_asset;
  return true;
end;
$$;

revoke execute on function
  public.receive_private_upload(uuid, uuid),
  public.release_private_upload(uuid, uuid),
  public.claim_scan_batch(integer, integer),
  public.record_scan(uuid, text),
  public.private_file_in_use(uuid, uuid),
  public.unused_private_files(integer),
  public.forget_unused_file(uuid)
from public, anon, authenticated;
grant execute on function
  public.receive_private_upload(uuid, uuid),
  public.release_private_upload(uuid, uuid),
  public.claim_scan_batch(integer, integer),
  public.record_scan(uuid, text),
  public.private_file_in_use(uuid, uuid),
  public.unused_private_files(integer),
  public.forget_unused_file(uuid)
to service_role;

-- ---------------------------------------------------------------------------
-- A file blocked by the scanner can't be attached, and says so
-- ---------------------------------------------------------------------------

-- As in D-060, plus a clearer message when the person's own file was blocked
-- by its check after they added it.
create or replace function public.check_asset_link() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  linked uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
  owner uuid;
begin
  if linked is null then
    return new;
  end if;
  if tg_argv[2] = 'service' then
    select creative_id into owner from public.services
    where id = (to_jsonb(new) ->> 'service_id')::uuid;
  elsif tg_argv[2] = 'response' then
    select author_id into owner from public.request_responses
    where id = (to_jsonb(new) ->> 'response_id')::uuid;
  else
    owner := (to_jsonb(new) ->> tg_argv[2])::uuid;
  end if;
  if exists (
    select 1 from public.assets a
    where a.id = linked and a.owner_id = owner
      and a.category = tg_argv[1]::public.asset_category and a.security_status = 'BLOCKED'
  ) then
    raise exception using errcode = 'P0001', message = 'ASSET_NOT_USABLE',
      detail = 'One of your files didn''t pass its check. Remove it, then try again.';
  end if;
  if not exists (
    select 1 from public.assets a
    where a.id = linked and a.owner_id = owner
      and a.category = tg_argv[1]::public.asset_category and a.security_status <> 'BLOCKED'
      -- Public images are checked straight after upload; private files may
      -- still be waiting for their scan (D-018).
      and (a.visibility = 'PRIVATE' or a.security_status = 'CLEAN')
  ) then
    raise exception using errcode = 'P0001', message = 'ASSET_NOT_USABLE',
      detail = 'Use a file you uploaded for this purpose.';
  end if;
  return new;
end;
$$;
