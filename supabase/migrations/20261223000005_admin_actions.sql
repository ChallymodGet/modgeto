-- Phase 8e-2e: Admin actions (docs/05 §26–28, D-019, D-059).
--
-- Each runs on the server only (service role), with the Admin taken from the
-- verified session (D-048). Each checks `admin_users` again and writes its
-- audit event in the same transaction, so an action is never left unrecorded.
-- Admins act on accounts, Service moderation and categories only; they never
-- act for participants (docs/05 §29).

create function public.require_admin(p_admin uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_admin is null or not exists (select 1 from public.admin_users where user_id = p_admin) then
    raise exception using errcode = '42501', message = 'NOT_ADMIN',
      detail = 'Only Admins can do this.';
  end if;
end;
$$;

create function public.require_reason(p_reason text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  reason text := trim(coalesce(p_reason, ''));
begin
  if char_length(reason) = 0 then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED',
      detail = 'Enter a reason for this action.';
  end if;
  if char_length(reason) > 1000 then
    raise exception using errcode = 'P0001', message = 'REASON_TOO_LONG',
      detail = 'Keep the reason under 1,000 characters.';
  end if;
  return reason;
end;
$$;

-- Suspend or restore an account (docs/05 §26). Admins can't suspend themselves
-- or another Admin (D-059): Admin access changes only on the server (D-019).
create function public.admin_set_account_status(
  p_admin uuid,
  p_user uuid,
  p_action text,
  p_reason text
) returns public.account_status
language plpgsql security definer set search_path = '' as $$
declare
  reason text;
  previous public.account_status;
  v_next public.account_status;
begin
  perform public.require_admin(p_admin);
  reason := public.require_reason(p_reason);
  if p_user = p_admin or exists (select 1 from public.admin_users where user_id = p_user) then
    raise exception using errcode = 'P0001', message = 'ADMIN_PROTECTED',
      detail = 'Admin accounts can''t be suspended here.';
  end if;
  select account_status into previous from public.profiles where id = p_user for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'That account no longer exists.';
  end if;

  if p_action = 'SUSPEND' and previous in ('ACTIVE', 'PENDING_VERIFICATION') then
    v_next := 'SUSPENDED';
  elsif p_action = 'RESTORE' and previous = 'SUSPENDED' then
    v_next := 'ACTIVE';
  else
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION',
      detail = case when p_action = 'SUSPEND' then 'This account can''t be suspended.'
                    else 'This account isn''t suspended.' end;
  end if;

  update public.profiles set account_status = v_next where id = p_user;
  insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id,
                                   previous_state, new_state, reason)
  values (p_admin, 'ADMIN', case when v_next = 'SUSPENDED' then 'USER_SUSPENDED' else 'USER_RESTORED' end,
          'USER', p_user, previous::text, v_next::text, reason);
  return v_next;
end;
$$;

-- Disable or restore a Service (docs/05 §27). Restoring never changes the
-- lifecycle; existing Requests carry on either way (D-030).
create function public.admin_set_service_moderation(
  p_admin uuid,
  p_service uuid,
  p_action text,
  p_reason text
) returns public.service_moderation
language plpgsql security definer set search_path = '' as $$
declare
  reason text;
  previous public.service_moderation;
  v_next public.service_moderation;
begin
  perform public.require_admin(p_admin);
  reason := public.require_reason(p_reason);
  select moderation into previous from public.services where id = p_service for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'That Service no longer exists.';
  end if;

  if p_action = 'DISABLE' and previous = 'NORMAL' then
    v_next := 'PLATFORM_DISABLED';
  elsif p_action = 'RESTORE' and previous = 'PLATFORM_DISABLED' then
    v_next := 'NORMAL';
  else
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION',
      detail = case when p_action = 'DISABLE' then 'Already disabled.' else 'Not disabled.' end;
  end if;

  update public.services set moderation = v_next where id = p_service;
  insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id,
                                   previous_state, new_state, reason)
  values (p_admin, 'ADMIN', 'SERVICE_MODERATED', 'SERVICE', p_service,
          previous::text, v_next::text, reason);
  return v_next;
end;
$$;

-- Create, rename, enable or disable, and move a category (docs/05 §28).
-- Categories are never deleted, so history keeps its meaning. Returns the
-- category's id.
create function public.admin_category_command(
  p_admin uuid,
  p_type text,
  p_id uuid default null,
  p_name text default null,
  p_active boolean default null,
  p_direction text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  c public.service_categories;
  other public.service_categories;
  new_id uuid;
begin
  perform public.require_admin(p_admin);
  -- One category change at a time, so order and the last-active rule hold.
  perform pg_advisory_xact_lock(hashtext('public.service_categories'));

  if p_type in ('RENAME', 'SET_ACTIVE', 'MOVE') then
    select * into c from public.service_categories where id = p_id;
    if not found then
      raise exception using errcode = 'P0001', message = 'NOT_FOUND',
        detail = 'That category no longer exists.';
    end if;
  end if;

  if p_type in ('CREATE', 'RENAME') then
    if char_length(v_name) = 0 or char_length(v_name) > 60 then
      raise exception using errcode = 'P0001', message = 'INVALID_NAME',
        detail = 'Enter a name of up to 60 characters.';
    end if;
    if exists (select 1 from public.service_categories
               where lower(service_categories.name) = lower(v_name)
                 and id is distinct from p_id) then
      raise exception using errcode = 'P0001', message = 'DUPLICATE_NAME',
        detail = 'A category with this name already exists.';
    end if;
  end if;

  case p_type
    when 'CREATE' then
      insert into public.service_categories (name, display_order, active)
      values (v_name, coalesce((select max(display_order) from public.service_categories), 0) + 1, true)
      returning id into new_id;
      insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id, new_state)
      values (p_admin, 'ADMIN', 'CATEGORY_CREATED', 'CATEGORY', new_id, v_name);
      return new_id;
    when 'RENAME' then
      update public.service_categories set name = v_name where id = p_id;
      insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id,
                                       previous_state, new_state)
      values (p_admin, 'ADMIN', 'CATEGORY_RENAMED', 'CATEGORY', p_id, c.name, v_name);
    when 'SET_ACTIVE' then
      if p_active is null then
        raise exception using errcode = 'P0001', message = 'INVALID_COMMAND',
          detail = 'Choose whether the category is available.';
      end if;
      if c.active = p_active then
        return p_id;
      end if;
      if not p_active and (select count(*) from public.service_categories where active) = 1 then
        raise exception using errcode = 'P0001', message = 'LAST_ACTIVE',
          detail = 'Keep at least one category available to Creatives.';
      end if;
      update public.service_categories set active = p_active where id = p_id;
      insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id,
                                       previous_state, new_state)
      values (p_admin, 'ADMIN', case when p_active then 'CATEGORY_ENABLED' else 'CATEGORY_DISABLED' end,
              'CATEGORY', p_id, case when c.active then 'ACTIVE' else 'DISABLED' end,
              case when p_active then 'ACTIVE' else 'DISABLED' end);
    when 'MOVE' then
      if p_direction = 'UP' then
        select * into other from public.service_categories
         where (display_order, id) < (c.display_order, c.id)
         order by display_order desc, id desc limit 1;
      elsif p_direction = 'DOWN' then
        select * into other from public.service_categories
         where (display_order, id) > (c.display_order, c.id)
         order by display_order, id limit 1;
      else
        raise exception using errcode = 'P0001', message = 'INVALID_COMMAND',
          detail = 'Choose up or down.';
      end if;
      if not found then
        raise exception using errcode = 'P0001', message = 'CANT_MOVE',
          detail = 'This category can''t move further.';
      end if;
      -- Renumber the whole list, swapping the two, so ties never stick.
      with ordered as (
        select id, row_number() over (order by display_order, id) as pos
          from public.service_categories
      )
      update public.service_categories s
         set display_order = case
               when s.id = c.id then (select pos from ordered where id = other.id)
               when s.id = other.id then (select pos from ordered where id = c.id)
               else o.pos end
        from ordered o
       where o.id = s.id;
    else
      raise exception using errcode = 'P0001', message = 'INVALID_COMMAND',
        detail = 'That change isn''t available.';
  end case;
  return p_id;
end;
$$;

-- A suspended Creative can't publish (D-059). The app refuses first; this
-- holds whatever path the change takes.
create function public.guard_suspended_publish() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.lifecycle = 'PUBLISHED' and old.lifecycle is distinct from 'PUBLISHED'
     and not exists (select 1 from public.profiles
                     where id = new.creative_id and account_status = 'ACTIVE') then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_SUSPENDED',
      detail = 'Your account is suspended, so you can''t publish Services.';
  end if;
  return new;
end;
$$;
create trigger services_guard_suspended_publish before update of lifecycle on public.services
  for each row execute function public.guard_suspended_publish();

-- Which accounts are Admins, for the Admin screens. Answers only an Admin;
-- everyone else gets nothing (admin_users itself stays server-only, D-019).
create function public.admin_user_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select user_id from public.admin_users where public.is_admin();
$$;
revoke execute on function public.admin_user_ids() from public, anon;
grant execute on function public.admin_user_ids() to authenticated;

revoke execute on function public.require_admin(uuid), public.require_reason(text),
  public.admin_set_account_status(uuid, uuid, text, text),
  public.admin_set_service_moderation(uuid, uuid, text, text),
  public.admin_category_command(uuid, text, uuid, text, boolean, text)
from public, anon, authenticated;
grant execute on function
  public.admin_set_account_status(uuid, uuid, text, text),
  public.admin_set_service_moderation(uuid, uuid, text, text),
  public.admin_category_command(uuid, text, uuid, text, boolean, text)
to service_role;
