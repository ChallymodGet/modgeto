-- Phase 10a: public images (D-018, D-060). A Creative's profile image,
-- Service covers, work samples and Brief visual examples upload straight to
-- storage through short-lived links; the server records each file, then checks
-- what arrived before it can be used.

-- ---------------------------------------------------------------------------
-- File records, written only by the server
-- ---------------------------------------------------------------------------

-- Records a file about to be uploaded. The owner comes from the verified
-- session (D-048); the server picks the id, which also names the stored object.
create function public.create_upload(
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
begin
  if not exists (select 1 from public.profiles where id = p_owner and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
      detail = 'Your account is suspended, so you can''t upload files.';
  end if;
  -- Public images belong to a Creative's profile and Services.
  if p_category in ('PROFILE_IMAGE', 'SERVICE_COVER', 'WORK_SAMPLE', 'BRIEF_VISUAL_EXAMPLE')
     and not exists (select 1 from public.creative_profiles where user_id = p_owner) then
    raise exception using errcode = 'P0001', message = 'NOT_CREATIVE',
      detail = 'Only Creatives add images to a profile or Service.';
  end if;
  insert into public.assets (id, owner_id, bucket, object_key, original_filename, mime_type,
                             size_bytes, visibility, category)
  values (p_id, p_owner, p_bucket, p_key, p_filename, p_mime, p_size,
          case when p_category in ('PROFILE_IMAGE', 'SERVICE_COVER', 'WORK_SAMPLE',
                                   'BRIEF_VISUAL_EXAMPLE')
               then 'PUBLIC'::public.asset_visibility else 'PRIVATE' end,
          p_category);
end;
$$;

-- The server's verdict once the upload has been checked: a public image that
-- is what it claims becomes CLEAN; anything else is BLOCKED and never used.
create function public.finish_upload(p_owner uuid, p_asset uuid, p_clean boolean)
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
  -- Private files wait for the virus scan (Phase 10c); only public images are
  -- cleared here, by checking what arrived.
  if p_clean and a.visibility <> 'PUBLIC' then
    raise exception using errcode = 'P0001', message = 'NEEDS_SCAN',
      detail = 'This file is checked for viruses before it can be used.';
  end if;
  update public.assets
     set security_status = case when p_clean then 'CLEAN'::public.asset_security_status
                                else 'BLOCKED' end
   where id = p_asset;
  return case when p_clean then 'CLEAN'::public.asset_security_status else 'BLOCKED' end;
end;
$$;

revoke execute on function
  public.create_upload(uuid, uuid, text, text, text, text, bigint, public.asset_category),
  public.finish_upload(uuid, uuid, boolean)
from public, anon, authenticated;
grant execute on function
  public.create_upload(uuid, uuid, text, text, text, text, bigint, public.asset_category),
  public.finish_upload(uuid, uuid, boolean)
to service_role;

-- ---------------------------------------------------------------------------
-- A public image is used only once it has been checked
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- Publishing writes the cover image, and reports each refusal for what it is
-- ---------------------------------------------------------------------------

create or replace function public.write_service_content(p_service uuid, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  tables constant text[] := array[
    'service_packages', 'service_addons', 'service_package_addons', 'service_deliverables',
    'service_option_groups', 'service_options', 'service_quantity_rules',
    'service_dependencies', 'service_delivery_options', 'service_charges',
    'service_payment_methods', 'service_work_samples', 'brief_sections', 'brief_questions',
    'brief_question_choices', 'brief_visual_examples'];
  s jsonb := p_rows->'service';
  t text;
  cols text;
begin
  if jsonb_typeof(s) <> 'object' then
    raise exception 'Service content is missing' using errcode = '22023';
  end if;
  update public.services set
    category_id = (s->>'category_id')::uuid,
    name = s->>'name',
    slug = s->>'slug',
    short_description = coalesce(s->>'short_description', ''),
    detailed_description = s->>'detailed_description',
    currency = (s->>'currency')::public.currency,
    pricing_mode = (s->>'pricing_mode')::public.pricing_mode,
    base_amount_minor = (s->>'base_amount_minor')::bigint,
    revision_kind = (s->>'revision_kind')::public.revision_kind,
    revision_count = (s->>'revision_count')::integer,
    additional_revision_amount_minor = (s->>'additional_revision_amount_minor')::bigint,
    commitment_mode = (s->>'commitment_mode')::public.commitment_mode,
    commitment_bps = (s->>'commitment_bps')::integer,
    terms_content = coalesce(s->>'terms_content', ''),
    brief_intro = s->>'brief_intro',
    cover_asset_id = (s->>'cover_asset_id')::uuid
  where id = p_service;

  for i in reverse array_length(tables, 1)..1 loop
    execute format('delete from public.%I where service_id = $1', tables[i]) using p_service;
  end loop;

  foreach t in array tables loop
    continue when jsonb_array_length(coalesce(p_rows->t, '[]')) = 0;
    if exists (select 1 from jsonb_array_elements(p_rows->t) r
                where r->>'service_id' is distinct from p_service::text) then
      raise exception 'A % row belongs to another Service', t using errcode = '42501';
    end if;
    select string_agg(quote_ident(k), ', ') into cols
      from jsonb_object_keys(p_rows->t->0) k;
    execute format(
      'insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1)',
      t, cols, cols, t) using p_rows->t;
  end loop;
end;
$$;

-- Turns a database error from writing content into an outcome for the app.
-- Every raised rule shares SQLSTATE P0001, so its message says which it was.
create function public.service_write_outcome(p_state text, p_constraint text, p_message text)
returns text
language sql immutable set search_path = '' as $$
  select case
    when p_state = '23505' and p_constraint = 'services_creative_id_slug_key' then 'SLUG_TAKEN'
    when p_state = 'P0001' and p_message = 'NO_CAPACITY' then 'NO_CAPACITY'
    when p_state = 'P0001' and p_message = 'ACCOUNT_SUSPENDED' then 'SUSPENDED'
    when p_state = 'P0001' and p_message = 'ASSET_NOT_USABLE' then 'FILE_NOT_USABLE'
    else 'INVALID'
  end;
$$;
revoke execute on function public.service_write_outcome(text, text, text)
  from public, anon, authenticated;

create or replace function public.publish_service(p_user uuid, p_service uuid, p_rows jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  svc record;
  state text;
  cons text;
  msg text;
begin
  select creative_id, lifecycle, moderation into svc
    from public.services where id = p_service for update;
  if not found or svc.creative_id <> p_user then return 'NOT_FOUND'; end if;
  if svc.moderation <> 'NORMAL' then return 'MODERATED'; end if;
  if svc.lifecycle <> 'DRAFT' then return 'NOT_DRAFT'; end if;
  begin
    perform public.write_service_content(p_service, p_rows);
    update public.services set lifecycle = 'PUBLISHED', published_at = now() where id = p_service;
  exception when others then
    get stacked diagnostics state = returned_sqlstate, cons = constraint_name, msg = message_text;
    return public.service_write_outcome(state, cons, msg);
  end;
  delete from public.service_pending_changes where service_id = p_service;
  return 'PUBLISHED';
end;
$$;

create or replace function public.apply_service_changes(p_user uuid, p_service uuid, p_rows jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  svc record;
  state text;
  cons text;
  msg text;
begin
  select creative_id, lifecycle, moderation into svc
    from public.services where id = p_service for update;
  if not found or svc.creative_id <> p_user then return 'NOT_FOUND'; end if;
  if svc.moderation <> 'NORMAL' then return 'MODERATED'; end if;
  if svc.lifecycle not in ('PUBLISHED', 'UNAVAILABLE', 'SUBSCRIPTION_INACTIVE') then
    return 'NOT_LIVE';
  end if;
  begin
    perform public.write_service_content(p_service, p_rows);
  exception when others then
    get stacked diagnostics state = returned_sqlstate, cons = constraint_name, msg = message_text;
    return public.service_write_outcome(state, cons, msg);
  end;
  delete from public.service_pending_changes where service_id = p_service;
  return 'APPLIED';
end;
$$;

drop function public.service_write_problem(text, text);
