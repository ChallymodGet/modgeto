-- Phase 8e-2b: Services and the Service Builder on Supabase (D-055, D-056).
--
-- Every Service has one private working copy (service_pending_changes) that
-- the Builder autosaves in any state, Draft or live (D-056 extends D-042). The
-- Service tables only ever hold a complete, checked Service: content is
-- written there when the Creative publishes or publishes changes, by
-- server-only functions (D-048 pattern) after the server has checked the
-- publish rules. Small saves that RLS can police (create a Draft, save the
-- working copy, reorder) run as the person.

comment on table public.service_pending_changes is
  'The Service Builder''s private working copy of a Service, Draft or live (D-042, D-056). Goes into the Service tables only through publish_service or apply_service_changes.';

-- ---------------------------------------------------------------------------
-- As the person (security invoker: RLS decides)
-- ---------------------------------------------------------------------------

-- A new Draft: a placeholder record (name and link address until real ones are
-- valid) and its working copy.
create function public.create_service_draft(
  p_id uuid, p_currency public.currency, p_display_order integer, p_document jsonb
) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.services (id, creative_id, name, slug, currency, pricing_mode, display_order)
  values (p_id, (select auth.uid()), 'Untitled Service',
          'draft-' || replace(p_id::text, '-', ''), p_currency, 'FIXED',
          greatest(p_display_order, 0));
  insert into public.service_pending_changes (service_id, document) values (p_id, p_document);
end;
$$;

-- Saves the working copy. A Draft's record also takes the name and link
-- address once they are valid, so lists show them and the address is reserved.
create function public.save_service_working_copy(
  p_service uuid, p_document jsonb, p_name text, p_slug text
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_name text := trim(coalesce(p_name, ''));
begin
  insert into public.service_pending_changes (service_id, document) values (p_service, p_document)
  on conflict (service_id) do update set document = excluded.document;
  if char_length(v_name) between 1 and 120 then
    update public.services set name = v_name
     where id = p_service and lifecycle = 'DRAFT' and name is distinct from v_name;
  end if;
  if p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(p_slug) <= 64 then
    begin
      update public.services set slug = p_slug
       where id = p_service and lifecycle = 'DRAFT' and slug <> p_slug;
    exception when unique_violation then
      null; -- Another of the Creative's Services has it; Publish says so.
    end;
  end if;
end;
$$;

-- Profile order of the Creative's Services (SRV-014), in the order given.
create function public.set_service_order(p_ids uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.services s set display_order = o.pos - 1
    from unnest(p_ids) with ordinality as o(id, pos)
   where s.id = o.id and s.creative_id = (select auth.uid())
     and s.display_order is distinct from o.pos - 1;
end;
$$;

revoke execute on function public.create_service_draft(uuid, public.currency, integer, jsonb) from public, anon;
revoke execute on function public.save_service_working_copy(uuid, jsonb, text, text) from public, anon;
revoke execute on function public.set_service_order(uuid[]) from public, anon;
grant execute on function public.create_service_draft(uuid, public.currency, integer, jsonb) to authenticated;
grant execute on function public.save_service_working_copy(uuid, jsonb, text, text) to authenticated;
grant execute on function public.set_service_order(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Server only (security definer, service role)
-- ---------------------------------------------------------------------------

-- Writes checked content into the Service tables: the content columns, then
-- every child table replaced. p_rows = {service: {...}, <child table>: [...]}.
-- Rows must all belong to p_service; the caller has checked ownership.
create function public.write_service_content(p_service uuid, p_rows jsonb) returns void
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
    brief_intro = s->>'brief_intro'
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
create function public.service_write_problem(p_state text, p_constraint text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_state = '23505' and p_constraint = 'services_creative_id_slug_key' then 'SLUG_TAKEN'
    when p_state = 'P0001' then 'NO_CAPACITY'
    else 'INVALID'
  end;
$$;

-- Draft to Published with its working copy as the content (SRV-009, D-056).
-- A Service Modgeto disabled can't be published (D-003). Returns PUBLISHED,
-- NOT_FOUND, MODERATED, NOT_DRAFT, SLUG_TAKEN, NO_CAPACITY or INVALID.
create function public.publish_service(p_user uuid, p_service uuid, p_rows jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  svc record;
  state text;
  cons text;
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
    get stacked diagnostics state = returned_sqlstate, cons = constraint_name;
    return public.service_write_problem(state, cons);
  end;
  delete from public.service_pending_changes where service_id = p_service;
  return 'PUBLISHED';
end;
$$;

-- Publish changes on a live Service (D-042): the working copy becomes the
-- content; changed terms get a new version (version_service_terms).
-- Returns APPLIED, NOT_FOUND, MODERATED, NOT_LIVE, SLUG_TAKEN or INVALID.
create function public.apply_service_changes(p_user uuid, p_service uuid, p_rows jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  svc record;
  state text;
  cons text;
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
    get stacked diagnostics state = returned_sqlstate, cons = constraint_name;
    return public.service_write_problem(state, cons);
  end;
  delete from public.service_pending_changes where service_id = p_service;
  return 'APPLIED';
end;
$$;

-- The Creative's other lifecycle actions (docs/03 §72, D-005), mirroring
-- lib/domain/lifecycles.ts. Publishing has its own function. Returns DONE,
-- NOT_FOUND, NOT_ALLOWED, MODERATED or NO_CAPACITY.
create function public.set_service_lifecycle(p_user uuid, p_service uuid, p_action text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  svc record;
  target public.service_lifecycle;
begin
  select creative_id, lifecycle, moderation into svc
    from public.services where id = p_service for update;
  if not found or svc.creative_id <> p_user then return 'NOT_FOUND'; end if;
  target := case
    when p_action = 'UNPUBLISH' and svc.lifecycle in ('PUBLISHED', 'UNAVAILABLE') then 'DRAFT'
    when p_action = 'MAKE_UNAVAILABLE' and svc.lifecycle = 'PUBLISHED' then 'UNAVAILABLE'
    when p_action = 'RESTORE_AVAILABILITY' and svc.lifecycle = 'UNAVAILABLE' then 'PUBLISHED'
    when p_action = 'REACTIVATE' and svc.lifecycle = 'SUBSCRIPTION_INACTIVE' then 'PUBLISHED'
    when p_action = 'ARCHIVE' and svc.lifecycle <> 'ARCHIVED' then 'ARCHIVED'
    when p_action = 'RESTORE_TO_DRAFT' and svc.lifecycle = 'ARCHIVED' then 'DRAFT'
  end::public.service_lifecycle;
  if target is null then return 'NOT_ALLOWED'; end if;
  -- A Service the platform disabled can't be paused or resumed by its Creative (D-003).
  if svc.moderation <> 'NORMAL'
     and p_action in ('MAKE_UNAVAILABLE', 'RESTORE_AVAILABILITY', 'REACTIVATE') then
    return 'MODERATED';
  end if;
  begin
    update public.services set lifecycle = target where id = p_service;
  exception when raise_exception then
    return 'NO_CAPACITY';
  end;
  return 'DONE';
end;
$$;

revoke execute on function public.write_service_content(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.service_write_problem(text, text) from public, anon, authenticated;
revoke execute on function public.publish_service(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.apply_service_changes(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.set_service_lifecycle(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.publish_service(uuid, uuid, jsonb) to service_role;
grant execute on function public.apply_service_changes(uuid, uuid, jsonb) to service_role;
grant execute on function public.set_service_lifecycle(uuid, uuid, text) to service_role;
