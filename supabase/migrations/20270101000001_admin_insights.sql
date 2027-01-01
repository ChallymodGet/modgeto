-- Admin Insights (D-081, amends D-079): growth, the PRD §31 funnels and core
-- metrics, and system health, for Admins only. Totals and ratios only: no
-- names, emails, Brief content or messages leave this function.

-- ------------------------------------------------------------------ job runs

-- When each schedule last ran, for the health section. One row per job.
create table public.job_runs (
  job text primary key check (job in ('send-emails', 'billing', 'cleanup')),
  last_run_at timestamptz not null,
  last_ok boolean not null,
  last_ok_at timestamptz
);

alter table public.job_runs enable row level security;
revoke all on public.job_runs from anon, authenticated;

create function public.note_job_run(p_job text, p_ok boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.job_runs (job, last_run_at, last_ok, last_ok_at)
  values (p_job, now(), p_ok, case when p_ok then now() end)
  on conflict (job) do update
    set last_run_at = excluded.last_run_at,
        last_ok = excluded.last_ok,
        last_ok_at = coalesce(excluded.last_ok_at, public.job_runs.last_ok_at);
$$;

revoke execute on function public.note_job_run(text, boolean) from public, anon, authenticated;
grant execute on function public.note_job_run(text, boolean) to service_role;

-- ------------------------------------------------------------------ insights

create index if not exists analytics_events_time_idx on public.analytics_events (occurred_at);

create function public.admin_insights(p_days integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz;
  v_since_day date;
  v_result jsonb;
begin
  perform public.require_admin(auth.uid());
  if p_days is null or p_days not in (7, 30, 90) then
    raise exception using errcode = '22023', message = 'BAD_PERIOD',
      detail = 'The period must be 7, 30 or 90 days.';
  end if;

  v_since_day := (now() at time zone 'utc')::date - (p_days - 1);
  v_since := v_since_day::timestamp at time zone 'utc';

  with
  ev as (
    select event_name, user_id, properties, occurred_at
    from public.analytics_events
    where occurred_at >= v_since
  ),
  views as (
    select day, service_id, views from public.page_view_counts where day >= v_since_day
  ),
  days as (
    select d::date as day
    from generate_series(v_since_day, (now() at time zone 'utc')::date, interval '1 day') d
  ),
  -- One pass over the period's events, grouped by day, then joined to every day.
  daily as (
    select (occurred_at at time zone 'utc')::date as day,
           count(*) filter (where event_name = 'signup') as signups,
           count(*) filter (where event_name = 'service_published') as published,
           count(*) filter (where event_name = 'request_submitted') as requests,
           count(*) filter (where event_name = 'project_started') as projects
    from ev group by 1
  ),
  daily_views as (
    select day, sum(views) as views from views group by day
  ),
  series as (
    select jsonb_agg(jsonb_build_object(
      'day', days.day,
      'signups', coalesce(daily.signups, 0),
      'published', coalesce(daily.published, 0),
      'requests', coalesce(daily.requests, 0),
      'projects', coalesce(daily.projects, 0),
      'views', coalesce(daily_views.views, 0)
    ) order by days.day) as value
    from days
    left join daily using (day)
    left join daily_views using (day)
  ),
  -- Creative activation: distinct people reaching each step in the period.
  creative_funnel as (
    select jsonb_build_array(
      (select count(distinct user_id) from ev where event_name = 'signup'),
      (select count(distinct user_id) from ev where event_name = 'email_verified'),
      (select count(distinct user_id) from ev where event_name = 'phone_verified'),
      (select count(distinct user_id) from ev where event_name = 'creative_profile_created'),
      (select count(distinct user_id) from ev where event_name = 'service_created'),
      (select count(distinct user_id) from ev where event_name = 'service_published'),
      (select count(distinct user_id) from ev where event_name = 'first_link_shared')
    ) as value
  ),
  client_funnel as (
    select jsonb_build_array(
      (select coalesce(sum(views), 0) from views where service_id is null),
      (select coalesce(sum(views), 0) from views where service_id is not null),
      (select count(*) from ev where event_name = 'configuration_started'),
      (select count(*) from ev where event_name = 'brief_started'),
      (select count(*) from ev where event_name = 'brief_completed'),
      (select count(*) from ev where event_name = 'request_submitted')
    ) as value
  ),
  -- Commercial: distinct Requests reaching each step in the period.
  commercial_funnel as (
    select jsonb_build_array(
      (select count(distinct properties->>'request_id') from ev where event_name = 'request_submitted'),
      (select count(distinct properties->>'request_id') from ev where event_name = 'creative_reviewed'),
      (select count(distinct properties->>'request_id') from ev where event_name = 'scope_price_agreed'),
      (select count(distinct properties->>'request_id') from ev where event_name = 'terms_accepted'),
      (select count(distinct properties->>'request_id') from ev where event_name = 'payment_confirmed'),
      (select count(distinct properties->>'request_id') from ev where event_name = 'request_ready_to_start'),
      (select count(distinct properties->>'request_id') from ev where event_name = 'project_started')
    ) as value
  ),
  signed_up as (
    select user_id, min(occurred_at) as at from public.analytics_events
    where event_name = 'signup' and user_id is not null group by user_id
  ),
  first_publish as (
    select user_id, min(occurred_at) as at from public.analytics_events
    where event_name = 'service_published' and user_id is not null group by user_id
  ),
  first_request as (
    select (properties->>'creative_id')::uuid as creative_id, min(occurred_at) as at
    from public.analytics_events
    where event_name = 'request_submitted' and properties ? 'creative_id'
    group by 1
  ),
  submitted as (
    select properties->>'request_id' as request_id, min(occurred_at) as at
    from public.analytics_events where event_name = 'request_submitted' group by 1
  ),
  started as (
    select properties->>'request_id' as request_id, min(occurred_at) as at
    from public.analytics_events where event_name = 'project_started' group by 1
  ),
  metrics as (
    select jsonb_build_object(
      'activation', jsonb_build_object(
        'numerator', (select count(*) from signed_up s
                        where s.at >= v_since and exists (select 1 from first_publish p where p.user_id = s.user_id)),
        'denominator', (select count(*) from signed_up s where s.at >= v_since)),
      'requestConversion', jsonb_build_object(
        'numerator', (select count(*) from ev where event_name = 'request_submitted'),
        'denominator', (select coalesce(sum(views), 0) from views where service_id is not null)),
      'projectStart', jsonb_build_object(
        'numerator', (select count(*) from submitted s
                        where s.at >= v_since and exists (select 1 from started t where t.request_id = s.request_id)),
        'denominator', (select count(*) from submitted s where s.at >= v_since)),
      'timeToFirstServiceSeconds', (
        select round(percentile_cont(0.5) within group (order by extract(epoch from p.at - s.at)))::bigint
        from first_publish p join signed_up s using (user_id) where p.at >= v_since),
      'timeToFirstRequestSeconds', (
        select round(percentile_cont(0.5) within group (order by extract(epoch from r.at - p.at)))::bigint
        from first_request r join first_publish p on p.user_id = r.creative_id
        where r.at >= v_since and r.at >= p.at),
      'submissionToStartSeconds', (
        select round(percentile_cont(0.5) within group (order by extract(epoch from t.at - s.at)))::bigint
        from started t join submitted s using (request_id) where t.at >= v_since),
      'capacity', (
        select coalesce(jsonb_agg(jsonb_build_object('limit', lim, 'creatives', n) order by lim), '[]'::jsonb)
        from (select published_service_limit as lim, count(*) as n
              from public.creative_subscriptions group by 1) c),
      'paid', jsonb_build_object(
        'numerator', (select count(*) from public.creative_subscriptions where status in ('ACTIVE', 'PAST_DUE')),
        'denominator', (select count(*) from public.creative_profiles))
    ) as value
  ),
  totals as (
    select jsonb_build_object(
      'accounts', (select count(*) from public.profiles where anonymised_at is null),
      'verified', (select count(*) from public.profiles
                     where anonymised_at is null and email_verified_at is not null and phone_verified_at is not null),
      'creatives', (select count(*) from public.creative_profiles),
      'clients', (select count(distinct client_id) from public.requests),
      'publishedServices', (select count(*) from public.services
                              where lifecycle = 'PUBLISHED' and moderation = 'NORMAL'),
      'requests', (select count(*) from public.requests),
      'projects', (select count(*) from public.projects)
    ) as value
  ),
  health as (
    select jsonb_build_object(
      'email', jsonb_build_object(
        'waiting', (select count(*) from public.email_delivery_jobs where status in ('PENDING', 'SENDING')),
        'oldestWaitingSeconds', (select extract(epoch from now() - min(next_attempt_at))::bigint
                                   from public.email_delivery_jobs
                                   where status = 'PENDING' and next_attempt_at <= now()),
        'sent', (select count(*) from public.email_delivery_jobs where status = 'SENT' and sent_at >= v_since),
        'failed', (select count(*) from public.email_delivery_jobs where status = 'FAILED' and created_at >= v_since)),
      'files', jsonb_build_object(
        'waiting', (select count(*) from public.assets
                      where security_status = 'PENDING_SCAN' and received_at is not null),
        'oldestWaitingSeconds', (select extract(epoch from now() - min(received_at))::bigint from public.assets
                                   where security_status = 'PENDING_SCAN' and received_at is not null),
        'blocked', (select count(*) from public.assets
                      where security_status = 'BLOCKED' and scanned_at >= v_since)),
      'billing', jsonb_build_object(
        'pastDue', (select count(*) from public.creative_subscriptions where status = 'PAST_DUE'),
        'failedPayments', (select count(*) from public.subscription_billing_events
                             where type = 'PAYMENT_FAILED' and occurred_at >= v_since),
        'checkoutProblems', (select count(*) from public.subscription_checkouts
                               where status in ('FAILED', 'MISMATCH') and created_at >= v_since)),
      'limits', (select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket, 'hits', n) order by bucket), '[]'::jsonb)
                 from (select bucket, count(*) as n from public.action_rate_hits
                       where created_at >= now() - interval '24 hours' group by 1) l),
      'jobs', (select coalesce(jsonb_agg(jsonb_build_object(
                  'job', job, 'lastRunAt', last_run_at, 'lastOk', last_ok, 'lastOkAt', last_ok_at) order by job), '[]'::jsonb)
               from public.job_runs)
    ) as value
  )
  select jsonb_build_object(
    'days', p_days,
    'since', v_since_day,
    'generatedAt', now(),
    'series', coalesce((select value from series), '[]'::jsonb),
    'funnels', jsonb_build_object(
      'creative', (select value from creative_funnel),
      'client', (select value from client_funnel),
      'commercial', (select value from commercial_funnel)),
    'metrics', (select value from metrics),
    'totals', (select value from totals),
    'health', (select value from health)
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.admin_insights(integer) from public, anon;
grant execute on function public.admin_insights(integer) to authenticated;
