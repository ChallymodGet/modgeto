-- Phase 8d-2: files, notifications, email jobs, audit and analytics (docs/03 §62–69,
-- §77; D-009, D-018, D-024, D-025, D-043, D-048).
--
-- Files link directly to what uses them (owner's choice, 10 Dec 2026): one column
-- where a row holds one file, a link table where it holds several. Cloudflare R2
-- stores the bytes; this stores ownership and metadata. The server creates file
-- records after upload and serves private files through short-lived signed URLs,
-- only once they are scanned clean (D-018).

-- ---------------------------------------------------------------------------
-- Assets
-- ---------------------------------------------------------------------------

create type public.asset_visibility as enum ('PUBLIC', 'PRIVATE');
create type public.asset_category as enum (
  'PROFILE_IMAGE', 'SERVICE_COVER', 'WORK_SAMPLE', 'BRIEF_VISUAL_EXAMPLE',
  'CLIENT_BRIEF_UPLOAD', 'PAYMENT_EVIDENCE', 'CLARIFICATION_ATTACHMENT'
);
create type public.asset_security_status as enum ('PENDING_SCAN', 'CLEAN', 'BLOCKED');

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  -- auth.users: Guests upload Brief files before they have a profile (D-024).
  owner_id uuid not null references auth.users (id) on delete restrict,
  storage_provider text not null default 'R2' check (storage_provider = 'R2'),
  bucket text not null check (char_length(bucket) between 1 and 63),
  object_key text not null unique check (char_length(object_key) between 1 and 1024),
  original_filename text not null check (char_length(original_filename) between 1 and 255),
  mime_type text not null,
  -- 25 MB per file (D-018).
  size_bytes bigint not null check (size_bytes between 1 and 26214400),
  visibility public.asset_visibility not null,
  category public.asset_category not null,
  security_status public.asset_security_status not null default 'PENDING_SCAN',
  created_at timestamptz not null default now(),
  unique (owner_id, id),
  -- Profile images, covers, samples and visual examples are public; Client files
  -- and payment evidence are private (docs/03 §68).
  check ((visibility = 'PUBLIC') = (category in
    ('PROFILE_IMAGE', 'SERVICE_COVER', 'WORK_SAMPLE', 'BRIEF_VISUAL_EXAMPLE'))),
  -- Allowlist (D-018). Public files are images. SVG only for a Creative's Service
  -- images, never for files other people upload.
  check (mime_type in (
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain', 'application/zip', 'application/x-zip-compressed'
  )),
  check (visibility = 'PRIVATE' or mime_type like 'image/%'),
  check (mime_type <> 'image/svg+xml'
    or category in ('SERVICE_COVER', 'WORK_SAMPLE', 'BRIEF_VISUAL_EXAMPLE'))
);
create index assets_owner_idx on public.assets (owner_id, created_at);

-- Only the scan result changes after upload.
create function public.guard_asset_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'security_status') is distinct from (to_jsonb(old) - 'security_status') then
    raise exception 'A file record changes only its scan result.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger assets_guard_update before update on public.assets
  for each row execute function public.guard_asset_update();

-- A linked file must be the right owner's, uploaded for this purpose.
-- Arguments: the file column, the category, and where the owner comes from
-- (a column name, or 'service' / 'response' to look it up).
create function public.check_asset_link() returns trigger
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
  if not exists (
    select 1 from public.assets a
    where a.id = linked and a.owner_id = owner
      and a.category = tg_argv[1]::public.asset_category and a.security_status <> 'BLOCKED'
  ) then
    raise exception using errcode = 'P0001', message = 'ASSET_NOT_USABLE',
      detail = 'Use a file you uploaded for this purpose.';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_asset_link() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public file links replace the placeholder URL columns from 8a and 8b
-- ---------------------------------------------------------------------------

alter table public.profiles drop column avatar_url;
alter table public.profiles
  add column avatar_asset_id uuid references public.assets (id) on delete set null;
grant update (avatar_asset_id) on public.profiles to authenticated;
create trigger profiles_check_avatar before insert or update of avatar_asset_id on public.profiles
  for each row execute function public.check_asset_link('avatar_asset_id', 'PROFILE_IMAGE', 'id');

alter table public.creative_profiles drop column avatar_url;
alter table public.creative_profiles
  add column avatar_asset_id uuid references public.assets (id) on delete set null;
grant update (avatar_asset_id) on public.creative_profiles to authenticated;
create trigger creative_profiles_check_avatar
  before insert or update of avatar_asset_id on public.creative_profiles
  for each row execute function public.check_asset_link('avatar_asset_id', 'PROFILE_IMAGE', 'user_id');

alter table public.services drop column cover_image_url;
alter table public.services
  add column cover_asset_id uuid references public.assets (id) on delete set null;
grant insert (cover_asset_id), update (cover_asset_id) on public.services to authenticated;
create trigger services_check_cover before insert or update of cover_asset_id on public.services
  for each row execute function public.check_asset_link('cover_asset_id', 'SERVICE_COVER', 'creative_id');

alter table public.service_work_samples drop column image_url;
alter table public.service_work_samples
  add column image_asset_id uuid references public.assets (id) on delete set null;
create trigger service_work_samples_check_image
  before insert or update of image_asset_id on public.service_work_samples
  for each row execute function public.check_asset_link('image_asset_id', 'WORK_SAMPLE', 'service');

alter table public.brief_visual_examples drop column image_url;
alter table public.brief_visual_examples
  add column image_asset_id uuid references public.assets (id) on delete set null;
create trigger brief_visual_examples_check_image
  before insert or update of image_asset_id on public.brief_visual_examples
  for each row execute function public.check_asset_link('image_asset_id', 'BRIEF_VISUAL_EXAMPLE', 'service');

-- ---------------------------------------------------------------------------
-- Private file links, written only by the server functions (D-048)
-- ---------------------------------------------------------------------------

-- Proof of payment: the Client's own private file. Never confirmation (PAY-005).
alter table public.project_payment_declarations
  add constraint project_payment_declarations_evidence_fkey
  foreign key (evidence_asset_id) references public.assets (id) on delete restrict;
create trigger project_payment_declarations_check_evidence
  before insert on public.project_payment_declarations
  for each row execute function public.check_asset_link('evidence_asset_id', 'PAYMENT_EVIDENCE', 'client_id');

-- Files the Client uploaded in their Brief, linked to the Request at submission.
create table public.request_brief_assets (
  request_id uuid not null references public.requests (id) on delete restrict,
  asset_id uuid not null references public.assets (id) on delete restrict,
  client_id uuid not null,
  primary key (request_id, asset_id)
);
create index request_brief_assets_asset_idx on public.request_brief_assets (asset_id);
create trigger request_brief_assets_check before insert on public.request_brief_assets
  for each row execute function public.check_asset_link('asset_id', 'CLIENT_BRIEF_UPLOAD', 'client_id');
create trigger request_brief_assets_no_change before update or delete on public.request_brief_assets
  for each row execute function public.forbid_history_change();

-- Attachments on clarification notes (D-009).
alter table public.request_responses
  add constraint request_responses_request_id_id_key unique (request_id, id);
create table public.request_response_attachments (
  response_id uuid not null,
  request_id uuid not null,
  asset_id uuid not null references public.assets (id) on delete restrict,
  primary key (response_id, asset_id),
  foreign key (request_id, response_id) references public.request_responses (request_id, id)
    on delete restrict
);
create index request_response_attachments_asset_idx on public.request_response_attachments (asset_id);
create index request_response_attachments_request_idx
  on public.request_response_attachments (request_id);
create trigger request_response_attachments_check before insert on public.request_response_attachments
  for each row execute function public.check_asset_link('asset_id', 'CLARIFICATION_ATTACHMENT', 'response');
create trigger request_response_attachments_no_change
  before update or delete on public.request_response_attachments
  for each row execute function public.forbid_history_change();

create index profiles_avatar_asset_idx on public.profiles (avatar_asset_id);
create index creative_profiles_avatar_asset_idx on public.creative_profiles (avatar_asset_id);
create index services_cover_asset_idx on public.services (cover_asset_id);
create index service_work_samples_image_asset_idx on public.service_work_samples (image_asset_id);
create index brief_visual_examples_image_asset_idx on public.brief_visual_examples (image_asset_id);

-- Who may see a file's record: its owner, Admins, the two people on a Request
-- it's attached to, and anyone once it's in use somewhere public (a public
-- Creative's profile image or a public Service's images). A Client's profile
-- image and a Draft's cover stay private, like the rows that use them.
create function public.can_read_asset(asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where a.id = asset and (
      a.owner_id = (select auth.uid())
      or (a.security_status <> 'BLOCKED' and (
        exists (select 1 from public.creative_profiles p
                where p.avatar_asset_id = a.id and public.is_public_creative(p.user_id))
        or exists (select 1 from public.services s
                   where s.cover_asset_id = a.id and public.service_is_public(s.id))
        or exists (select 1 from public.service_work_samples w
                   where w.image_asset_id = a.id and public.service_is_public(w.service_id))
        or exists (select 1 from public.brief_visual_examples v
                   where v.image_asset_id = a.id and public.service_is_public(v.service_id))
      ))
      or exists (select 1 from public.request_brief_assets x
                 where x.asset_id = a.id and public.is_request_participant(x.request_id))
      or exists (select 1 from public.request_response_attachments x
                 where x.asset_id = a.id and public.is_request_participant(x.request_id))
      or exists (select 1 from public.project_payment_declarations x
                 where x.evidence_asset_id = a.id and public.is_request_participant(x.request_id))
    )
  );
$$;
grant execute on function public.can_read_asset(uuid) to anon, authenticated;

alter table public.assets enable row level security;
create policy "People read files they may see" on public.assets
  for select to anon, authenticated using ((select public.can_read_asset(id)));
create policy "Admins read every file" on public.assets
  for select to authenticated using ((select public.is_admin()));
-- File records are created by the server after upload.
revoke insert, update, delete on public.assets from anon, authenticated;

alter table public.request_brief_assets enable row level security;
create policy "Participants read Brief files" on public.request_brief_assets
  for select to authenticated using ((select public.is_request_participant(request_id)));
create policy "Admins read every Brief file link" on public.request_brief_assets
  for select to authenticated using ((select public.is_admin()));

alter table public.request_response_attachments enable row level security;
create policy "Participants read attachments" on public.request_response_attachments
  for select to authenticated using ((select public.is_request_participant(request_id)));
create policy "Admins read every attachment link" on public.request_response_attachments
  for select to authenticated using ((select public.is_admin()));

revoke insert, update, delete on public.request_brief_assets, public.request_response_attachments
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Request functions that now carry files (replace the 8c-1 versions)
-- ---------------------------------------------------------------------------

create function public.attach_response_files(p_request uuid, p_response uuid, p_assets uuid[])
returns void
language sql security definer set search_path = '' as $$
  insert into public.request_response_attachments (response_id, request_id, asset_id)
  select distinct p_response, p_request, a from unnest(coalesce(p_assets, '{}')) as a;
$$;
revoke execute on function public.attach_response_files(uuid, uuid, uuid[])
  from public, anon, authenticated;

drop function public.submit_request(uuid, uuid, uuid, text, public.price_state, public.currency,
  bigint, integer, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb);
create function public.submit_request(
  p_client uuid,
  p_service uuid,
  p_idempotency_key uuid,
  p_title text,
  p_price_state public.price_state,
  p_currency public.currency,
  p_total_minor bigint,
  p_commitment_bps integer,
  p_service_snapshot jsonb,
  p_scope_snapshot jsonb,
  p_brief_snapshot jsonb,
  p_price_snapshot jsonb,
  p_terms_snapshot jsonb,
  p_commitment_snapshot jsonb,
  -- Files the Client uploaded in the Brief (D-018: at most 10 per question).
  p_brief_assets uuid[] default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  existing uuid;
  s public.services;
  new_id uuid;
begin
  select id into existing from public.requests
  where client_id = p_client and idempotency_key = p_idempotency_key;
  if found then
    return existing;
  end if;

  if not exists (select 1 from public.profiles where id = p_client and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_NOT_ACTIVE',
      detail = 'Finish verifying your account before submitting a Request.';
  end if;

  -- Effective Request availability (docs/03 §15). Limited still accepts.
  select * into s from public.services where id = p_service for share;
  if not found or s.lifecycle <> 'PUBLISHED' or s.moderation <> 'NORMAL'
    or not public.is_public_creative(s.creative_id)
    or exists (select 1 from public.creative_profiles
               where user_id = s.creative_id and availability = 'UNAVAILABLE') then
    raise exception using errcode = 'P0001', message = 'SERVICE_UNAVAILABLE',
      detail = 'This Service is not taking new Requests right now.';
  end if;
  if s.creative_id = p_client then
    raise exception using errcode = 'P0001', message = 'OWN_SERVICE',
      detail = 'You cannot request your own Service.';
  end if;
  if p_currency <> s.currency then
    raise exception using errcode = 'P0001', message = 'CURRENCY_MISMATCH',
      detail = 'The Request currency must match the Service currency.';
  end if;

  begin
    insert into public.requests (
      service_id, creative_id, client_id, title, submitted_price_state, currency,
      submitted_total_minor, submitted_commitment_bps, service_snapshot, scope_snapshot,
      brief_snapshot, price_snapshot, terms_snapshot, commitment_snapshot, idempotency_key
    ) values (
      p_service, s.creative_id, p_client, p_title, p_price_state, p_currency,
      p_total_minor, p_commitment_bps, p_service_snapshot, p_scope_snapshot,
      p_brief_snapshot, p_price_snapshot, p_terms_snapshot, p_commitment_snapshot, p_idempotency_key
    ) returning id into new_id;
  exception when unique_violation then
    -- A simultaneous identical submit got there first: return its Request.
    select id into existing from public.requests
    where client_id = p_client and idempotency_key = p_idempotency_key;
    if existing is null then
      raise;
    end if;
    return existing;
  end;

  -- The terms acknowledgement at submission (D-002).
  insert into public.terms_acceptances (request_id, client_id, kind, terms)
  values (new_id, p_client, 'SUBMISSION', p_terms_snapshot);

  insert into public.request_brief_assets (request_id, asset_id, client_id)
  select distinct new_id, a, p_client from unnest(coalesce(p_brief_assets, '{}')) as a;

  delete from public.draft_configurations where client_id = p_client and service_id = p_service;
  return new_id;
end;
$$;

drop function public.ask_client(uuid, uuid, text);
create function public.ask_client(
  p_creative uuid, p_request uuid, p_message text, p_attachments uuid[] default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_creative, 'CREATIVE');
  if r.status <> 'SUBMITTED' then
    perform public.invalid_transition('REQUEST_CLARIFICATION', r.status);
  end if;
  insert into public.request_responses (request_id, author_id, author_role, type, message)
  values (r.id, p_creative, 'CREATIVE', 'CREATIVE_CLARIFICATION', trim(p_message))
  returning id into new_id;
  perform public.attach_response_files(r.id, new_id, p_attachments);
  update public.requests set status = 'AWAITING_CLIENT',
    awaiting_client_reason = 'CLARIFICATION_REQUESTED'
  where id = r.id;
  return new_id;
end;
$$;

drop function public.reply_to_clarification(uuid, uuid, text);
create function public.reply_to_clarification(
  p_client uuid, p_request uuid, p_message text, p_attachments uuid[] default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_client, 'CLIENT');
  if r.status <> 'AWAITING_CLIENT' or r.awaiting_client_reason <> 'CLARIFICATION_REQUESTED' then
    perform public.invalid_transition('RESPOND_TO_CLARIFICATION', r.status);
  end if;
  insert into public.request_responses (request_id, author_id, author_role, type, message)
  values (r.id, p_client, 'CLIENT', 'CLIENT_CLARIFICATION', trim(p_message))
  returning id into new_id;
  perform public.attach_response_files(r.id, new_id, p_attachments);
  update public.requests set status = 'SUBMITTED', awaiting_client_reason = null
  where id = r.id;
  return new_id;
end;
$$;

drop function public.discuss_proposal(uuid, public.participant_role, uuid, text);
create function public.discuss_proposal(
  p_actor uuid, p_role public.participant_role, p_request uuid, p_message text,
  p_attachments uuid[] default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  open_id uuid;
  new_id uuid;
begin
  r := public.lock_request_for(p_request, p_actor, p_role);
  select id into open_id from public.commercial_proposals
  where request_id = r.id and status = 'PROPOSED';
  if open_id is null or r.status <> 'AWAITING_CLIENT'
    or r.awaiting_client_reason = 'CLARIFICATION_REQUESTED' then
    raise exception using errcode = 'P0001', message = 'NO_OPEN_PROPOSAL',
      detail = 'There''s no open proposal to discuss.';
  end if;
  insert into public.request_responses (request_id, proposal_id, author_id, author_role, type, message)
  values (r.id, open_id, p_actor, p_role,
    case when p_role = 'CLIENT' then 'CLIENT_CLARIFICATION'::public.request_response_type
      else 'PROPOSAL_NOTE'::public.request_response_type end,
    trim(p_message))
  returning id into new_id;
  perform public.attach_response_files(r.id, new_id, p_attachments);
  update public.requests set updated_at = now() where id = r.id;
  return new_id;
end;
$$;

revoke execute on function
  public.submit_request(uuid, uuid, uuid, text, public.price_state, public.currency, bigint,
    integer, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, uuid[]),
  public.ask_client(uuid, uuid, text, uuid[]),
  public.reply_to_clarification(uuid, uuid, text, uuid[]),
  public.discuss_proposal(uuid, public.participant_role, uuid, text, uuid[])
from public, anon, authenticated;
grant execute on function
  public.submit_request(uuid, uuid, uuid, text, public.price_state, public.currency, bigint,
    integer, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, uuid[]),
  public.ask_client(uuid, uuid, text, uuid[]),
  public.reply_to_clarification(uuid, uuid, text, uuid[]),
  public.discuss_proposal(uuid, public.participant_role, uuid, text, uuid[])
to service_role;

-- ---------------------------------------------------------------------------
-- Notifications (NOT-001, D-043): in-app always on, email per event
-- ---------------------------------------------------------------------------

create type public.notification_entity as enum ('REQUEST', 'PROJECT', 'SERVICE', 'SUBSCRIPTION');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Domain event name, e.g. RequestSubmitted.
  type text not null check (type ~ '^[A-Z][A-Za-z]{2,79}$'),
  entity_type public.notification_entity not null,
  entity_id uuid not null,
  title text not null check (char_length(title) between 1 and 200),
  body text not null check (char_length(body) between 1 and 1000),
  -- An in-app path, never an external link.
  href text not null check (href ~ '^/[^/]' and char_length(href) <= 500),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
create policy "People read their own notifications" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "People mark their own notifications read" on public.notifications
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Email on or off per event; no row means on (D-043).
create table public.notification_email_preferences (
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_type text not null check (event_type ~ '^[A-Z][A-Za-z]{2,79}$'),
  email_enabled boolean not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, event_type)
);
create trigger notification_email_preferences_updated_at
  before update on public.notification_email_preferences
  for each row execute function public.set_updated_at();

alter table public.notification_email_preferences enable row level security;
create policy "People manage their own email preferences" on public.notification_email_preferences
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Brevo email jobs. Server only; a failed email never reverses the action (CLAUDE.md §7).
create type public.email_job_status as enum ('PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED');

create table public.email_delivery_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  notification_id uuid references public.notifications (id) on delete set null,
  to_email text not null check (char_length(to_email) between 3 and 320),
  template text not null check (char_length(template) between 1 and 100),
  payload jsonb not null default '{}'
    check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 50000),
  -- One job per event and recipient, so a retried action doesn't email twice.
  idempotency_key text not null unique check (char_length(idempotency_key) between 1 and 200),
  status public.email_job_status not null default 'PENDING',
  attempts integer not null default 0 check (attempts between 0 and 50),
  last_error text check (char_length(last_error) <= 2000),
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  check ((status = 'SENT') = (sent_at is not null))
);
create index email_delivery_jobs_due_idx on public.email_delivery_jobs (next_attempt_at)
  where status in ('PENDING', 'FAILED');

alter table public.email_delivery_jobs enable row level security;
-- No policies: only the server reads or writes email jobs.

-- ---------------------------------------------------------------------------
-- Audit (docs/03 §69, NFR-007): append-only, Admin-readable
-- ---------------------------------------------------------------------------

create type public.audit_actor_role as enum ('CREATIVE', 'CLIENT', 'ADMIN', 'SYSTEM');

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  -- No foreign key, so the trail survives any later change to the account.
  actor_id uuid,
  actor_role public.audit_actor_role not null,
  action text not null check (action ~ '^[A-Z][A-Z_]{2,79}$'),
  entity_type text not null check (char_length(entity_type) between 1 and 60),
  entity_id uuid not null,
  previous_state text check (char_length(previous_state) <= 200),
  new_state text check (char_length(new_state) <= 200),
  reason text check (char_length(reason) <= 1000),
  metadata jsonb not null default '{}'
    check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 20000),
  occurred_at timestamptz not null default now(),
  check (actor_role = 'SYSTEM' or actor_id is not null)
);
create index audit_events_entity_idx on public.audit_events (entity_type, entity_id, occurred_at);
create index audit_events_occurred_idx on public.audit_events (occurred_at desc);
create trigger audit_events_no_change before update or delete on public.audit_events
  for each row execute function public.forbid_history_change();

alter table public.audit_events enable row level security;
create policy "Admins read the audit log" on public.audit_events
  for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.audit_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Analytics (D-025). Server only. Never private Brief content.
-- ---------------------------------------------------------------------------

create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null check (event_name ~ '^[a-z][a-z0-9_]{2,79}$'),
  user_id uuid,
  anonymous_id text check (char_length(anonymous_id) <= 100),
  properties jsonb not null default '{}'
    check (jsonb_typeof(properties) = 'object' and octet_length(properties::text) <= 4000),
  occurred_at timestamptz not null default now()
);
create index analytics_events_name_idx on public.analytics_events (event_name, occurred_at);

alter table public.analytics_events enable row level security;
-- No policies: only the server reads or writes analytics.
