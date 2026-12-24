-- Phase 14a (D-067): limits on how fast people can create things, scheduled
-- deletion of records that hold network addresses, and a tighter
-- notification link check.
--
-- Limits (owner's choice): a Client submits at most 10 Requests an hour; each
-- person sends at most 20 messages or proposals per Request an hour; a
-- Creative creates at most 20 Service Drafts a day. They count real rows, so
-- they can't be dodged; an accidental double submit doesn't count, because
-- the same idempotency key returns the first Request before anything is added.
-- The local seed (modgeto.seeding = on) isn't limited; requests from the app
-- (session user authenticator) always are, like raising_events().

create function public.limits_apply() returns boolean
language sql stable set search_path = '' as $$
  select session_user = 'authenticator'
      or coalesce(current_setting('modgeto.seeding', true), '') <> 'on';
$$;

create function public.limit_request_submissions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.limits_apply() and (select count(*) from public.requests
       where client_id = new.client_id and submitted_at > now() - interval '1 hour') >= 10 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_REQUESTS',
      detail = 'You''ve sent 10 Requests in the last hour. Wait a little, then submit this one.';
  end if;
  return new;
end;
$$;
create trigger requests_limit_submissions before insert on public.requests
  for each row execute function public.limit_request_submissions();

-- Messages and proposals one person has sent on a Request in the last hour.
create function public.recent_request_messages(p_request uuid, p_author uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.request_responses
           where request_id = p_request and author_id = p_author and created_at > now() - interval '1 hour')
       + (select count(*) from public.commercial_proposals p join public.requests r on r.id = p.request_id
           where p.request_id = p_request and r.creative_id = p_author
             and p.created_at > now() - interval '1 hour')::integer;
$$;

create function public.limit_request_messages() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  author uuid;
begin
  if not public.limits_apply() then
    return new;
  end if;
  if tg_table_name = 'request_responses' then
    author := new.author_id;
  else
    select creative_id into author from public.requests where id = new.request_id;
  end if;
  if public.recent_request_messages(new.request_id, author) >= 20 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_MESSAGES',
      detail = 'You''ve sent 20 messages on this Request in the last hour. Wait a little, then send this one.';
  end if;
  return new;
end;
$$;
create trigger request_responses_limit before insert on public.request_responses
  for each row execute function public.limit_request_messages();
create trigger commercial_proposals_limit before insert on public.commercial_proposals
  for each row execute function public.limit_request_messages();

create function public.limit_service_drafts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.limits_apply() and (select count(*) from public.services
       where creative_id = new.creative_id and created_at > now() - interval '1 day') >= 20 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_DRAFTS',
      detail = 'You''ve created 20 Services today. You can create more tomorrow.';
  end if;
  return new;
end;
$$;
create trigger services_limit_drafts before insert on public.services
  for each row execute function public.limit_service_drafts();

-- ---------------------------------------------------------------------------
-- Scheduled deletion (D-053, 8e-2a)
-- ---------------------------------------------------------------------------

-- Phone-code records (they hold network addresses) go 30 days after they are
-- made (D-053); rate-limit hits once no limit looks back that far (the longest
-- window is an hour, so a day is kept). Returns how many of each went.
create function public.delete_expired_records() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  phone_codes integer;
  rate_hits integer;
begin
  delete from public.phone_verifications where created_at < now() - interval '30 days';
  get diagnostics phone_codes = row_count;
  delete from public.action_rate_hits where created_at < now() - interval '1 day';
  get diagnostics rate_hits = row_count;
  return jsonb_build_object('phoneCodes', phone_codes, 'rateHits', rate_hits);
end;
$$;

-- ---------------------------------------------------------------------------
-- Notification links (8e-2d quality review)
-- ---------------------------------------------------------------------------

-- A link must stay on this site: browsers read "/\" like "//", another site.
alter table public.notifications drop constraint notifications_href_check;
alter table public.notifications add constraint notifications_href_check
  check (href ~ '^/[^/\\]' and char_length(href) <= 500);

revoke execute on function
  public.limits_apply(),
  public.limit_request_submissions(),
  public.recent_request_messages(uuid, uuid),
  public.limit_request_messages(),
  public.limit_service_drafts(),
  public.delete_expired_records()
from public, anon, authenticated;
grant execute on function public.delete_expired_records() to service_role;
