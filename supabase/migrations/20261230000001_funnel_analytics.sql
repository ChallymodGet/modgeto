-- Phase 15g: the funnel steps D-063 left out (D-079, follows D-025).
-- Profile and Service views are daily counts with nothing about the visitor.
-- Configuration and Brief started are raised when a draft is saved; Brief
-- completed, Creative reviewed and First link shared are reported by the app
-- and recorded once each. Server only, like every analytics record.

-- ---------------------------------------------------------------------------
-- Views: one counter per profile or Service per day
-- ---------------------------------------------------------------------------

create table public.page_view_counts (
  day date not null,
  creative_id uuid not null references public.creative_profiles (user_id) on delete cascade,
  -- Null for the profile page itself.
  service_id uuid references public.services (id) on delete cascade,
  views integer not null default 0 check (views >= 0),
  unique nulls not distinct (day, creative_id, service_id)
);
create index page_view_counts_service_idx on public.page_view_counts (service_id)
  where service_id is not null;

alter table public.page_view_counts enable row level security;
-- No policies: only the server reads or writes view counts.
revoke all on public.page_view_counts from anon, authenticated;

-- Adds one view of a public profile or Service, unless the viewer is its
-- Creative. Pages that aren't public count nothing. True when counted.
create function public.record_page_view(p_kind text, p_target uuid, p_viewer uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  creative uuid;
  service uuid;
begin
  if p_kind = 'profile' then
    select c.user_id into creative
      from public.creative_profiles c join public.profiles p on p.id = c.user_id
     where c.user_id = p_target and p.account_status = 'ACTIVE';
  elsif p_kind = 'service' then
    select s.creative_id, s.id into creative, service
      from public.services s join public.profiles p on p.id = s.creative_id
     where s.id = p_target and s.lifecycle = 'PUBLISHED' and s.moderation = 'NORMAL'
       and p.account_status = 'ACTIVE';
  end if;
  if creative is null or creative = p_viewer then
    return false;
  end if;
  insert into public.page_view_counts as v (day, creative_id, service_id, views)
  values ((now() at time zone 'UTC')::date, creative, service, 1)
  on conflict (day, creative_id, service_id) do update set views = v.views + 1;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Configuration and Brief started, raised by the draft itself
-- ---------------------------------------------------------------------------

-- A draft is saved from the visitor's first choice (D-054), so a new draft is
-- a configuration started; its first answer is the Brief started. Ids only.
create function public.track_draft_steps() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  props jsonb := jsonb_build_object(
    'service_id', new.service_id,
    'creative_id', (select creative_id from public.services where id = new.service_id));
begin
  if tg_op = 'INSERT' then
    perform public.track('configuration_started', new.client_id, props);
  end if;
  if new.answers <> '{}'::jsonb
     and (tg_op = 'INSERT' or old.answers = '{}'::jsonb) then
    perform public.track('brief_started', new.client_id, props);
  end if;
  return new;
end;
$$;

create trigger draft_configurations_track after insert or update of answers
  on public.draft_configurations for each row execute function public.track_draft_steps();

-- ---------------------------------------------------------------------------
-- Steps the app reports, recorded once each
-- ---------------------------------------------------------------------------

create index analytics_events_user_idx on public.analytics_events (user_id, event_name)
  where user_id is not null;

-- brief_completed: the person has a draft for this Service; once per draft.
-- creative_reviewed: the Creative's own Request; once per Request.
-- first_link_shared: a Creative; once ever.
-- True when the step was recorded now.
create function public.note_funnel_step(p_user uuid, p_step text, p_id uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  since timestamptz;
  creative uuid;
begin
  if p_user is null then
    return false;
  end if;
  if p_step = 'brief_completed' then
    select created_at into since from public.draft_configurations
     where client_id = p_user and service_id = p_id;
    if since is null or exists (
      select 1 from public.analytics_events
       where user_id = p_user and event_name = 'brief_completed'
         and properties ->> 'service_id' = p_id::text and occurred_at >= since) then
      return false;
    end if;
    select creative_id into creative from public.services where id = p_id;
    perform public.track('brief_completed', p_user,
      jsonb_build_object('service_id', p_id, 'creative_id', creative));
  elsif p_step = 'creative_reviewed' then
    if not exists (select 1 from public.requests where id = p_id and creative_id = p_user)
       or exists (select 1 from public.analytics_events
                   where user_id = p_user and event_name = 'creative_reviewed'
                     and properties ->> 'request_id' = p_id::text) then
      return false;
    end if;
    perform public.track('creative_reviewed', p_user, jsonb_build_object('request_id', p_id));
  elsif p_step = 'first_link_shared' then
    if not exists (select 1 from public.creative_profiles where user_id = p_user)
       or exists (select 1 from public.analytics_events
                   where user_id = p_user and event_name = 'first_link_shared') then
      return false;
    end if;
    perform public.track('first_link_shared', p_user, '{}');
  else
    return false;
  end if;
  return true;
end;
$$;

revoke execute on function
  public.record_page_view(text, uuid, uuid),
  public.track_draft_steps(),
  public.note_funnel_step(uuid, text, uuid)
from public, anon, authenticated;
grant execute on function
  public.record_page_view(text, uuid, uuid),
  public.note_funnel_step(uuid, text, uuid)
to service_role;
