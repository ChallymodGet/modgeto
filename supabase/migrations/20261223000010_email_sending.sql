-- Phase 11b: sending queued emails (D-064, follows D-043 and D-063).
-- The app claims due jobs, sends them through Brevo and records the result.
-- A job is tried up to 6 times: retries after 1 minute, 5 minutes, 30
-- minutes, 2 hours and 6 hours, then it is given up (FAILED). Errors that
-- won't fix themselves fail at once. Nothing here touches the notification
-- or the business change that queued the email (docs/03 rule 50).
--
-- Statuses: PENDING waits for next_attempt_at; SENDING is held by one sender
-- until next_attempt_at (a 5-minute lease, longer than a batch can take, so
-- a crashed sender's jobs come back but a slow one's aren't sent twice); SENT; FAILED is final; SKIPPED means it shouldn't go any more.

comment on column public.email_delivery_jobs.status is
  'PENDING waits; SENDING is leased until next_attempt_at; SENT; FAILED (given up); SKIPPED (no longer wanted).';

create index email_delivery_jobs_claim_idx on public.email_delivery_jobs (next_attempt_at)
  where status in ('PENDING', 'SENDING');

-- Hands out up to p_limit due jobs, each to one sender only. Jobs that
-- shouldn't go any more are skipped here: the account is gone, or its owner
-- has since turned that email off. The address is the account's current one.
create function public.claim_email_jobs(p_limit integer)
returns table (
  id uuid,
  to_email text,
  first_name text,
  template text,
  payload jsonb,
  attempts integer
)
language plpgsql security definer set search_path = '' as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'INVALID_LIMIT';
  end if;

  update public.email_delivery_jobs j set status = 'SKIPPED', last_error = 'No longer wanted'
   where j.status in ('PENDING', 'SENDING') and j.next_attempt_at <= now()
     and (j.user_id is null
          or exists (select 1 from public.notification_email_preferences p
                      where p.user_id = j.user_id and p.event_type = j.payload ->> 'switch'
                        and not p.email_enabled));
  -- A sender that stopped mid-way on the last try: give it up.
  update public.email_delivery_jobs j set status = 'FAILED',
         last_error = coalesce(j.last_error, 'Stopped while sending')
   where j.status = 'SENDING' and j.next_attempt_at <= now() and j.attempts >= 6;

  return query
  with due as (
    select j.id from public.email_delivery_jobs j
     where j.status in ('PENDING', 'SENDING') and j.next_attempt_at <= now()
       and j.attempts < 6
     order by j.next_attempt_at
     limit p_limit
     for update skip locked
  )
  update public.email_delivery_jobs j
     set status = 'SENDING', attempts = j.attempts + 1,
         next_attempt_at = now() + interval '5 minutes',
         to_email = coalesce((select pr.email from public.profiles pr where pr.id = j.user_id), j.to_email)
    from due
   where j.id = due.id
  returning j.id, j.to_email,
    (select nullif(split_part(trim(pr.full_name), ' ', 1), '') from public.profiles pr where pr.id = j.user_id),
    j.template, j.payload, j.attempts;
end;
$$;

-- Records what happened to a claimed job. Only a job still held (SENDING)
-- changes, so a late answer can't undo a newer one.
create function public.finish_email_job(
  p_id uuid,
  p_sent boolean,
  p_error text default null,
  p_permanent boolean default false
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  j public.email_delivery_jobs;
  next_status public.email_job_status;
begin
  select * into j from public.email_delivery_jobs where id = p_id for update;
  if not found or j.status <> 'SENDING' then
    return null;
  end if;
  if p_sent then
    update public.email_delivery_jobs
       set status = 'SENT', sent_at = now(), last_error = null
     where id = p_id;
    return 'SENT';
  end if;
  next_status := case when p_permanent or j.attempts >= 6 then 'FAILED'::public.email_job_status
                      else 'PENDING'::public.email_job_status end;
  update public.email_delivery_jobs
     set status = next_status,
         last_error = left(coalesce(nullif(trim(p_error), ''), 'Unknown error'), 2000),
         next_attempt_at = case next_status when 'PENDING' then now() + case j.attempts
             when 1 then interval '1 minute'
             when 2 then interval '5 minutes'
             when 3 then interval '30 minutes'
             when 4 then interval '2 hours'
             else interval '6 hours' end
           else j.next_attempt_at end
   where id = p_id;
  return next_status::text;
end;
$$;

-- Hands back a claimed job the sender didn't get to, without using a try.
create function public.release_email_job(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.email_delivery_jobs
     set status = 'PENDING', attempts = greatest(attempts - 1, 0), next_attempt_at = now()
   where id = p_id and status = 'SENDING';
$$;

revoke execute on function public.claim_email_jobs(integer),
  public.finish_email_job(uuid, boolean, text, boolean), public.release_email_job(uuid)
  from public, anon, authenticated;
grant execute on function public.claim_email_jobs(integer),
  public.finish_email_job(uuid, boolean, text, boolean), public.release_email_job(uuid)
  to service_role;
