-- Phase 14c (D-069): account deletion (AUTH-008, Q10).
--
-- Owner's rulings:
-- - Deletion is refused while the person has an open Request or an Active
--   Project, as Client or Creative (only the Creative closes a Project), or
--   while a subscription payment is still being confirmed.
-- - Confirming locks the account at once (Deletion requested): signed out
--   everywhere, can't sign in, public profile and Services offline (they show
--   only for Active accounts), paid capacity ended without a refund, the saved
--   card and drafts deleted, queued emails dropped.
-- - 30 days later the hourly schedule anonymises it: name "Deleted account",
--   email, phone, password, sign-in identities, profile photo, links,
--   disciplines, payment methods, notifications and email settings deleted.
--   Shared Requests, Projects, payments, billing, terms acceptances and audit
--   records stay with their snapshots, so the other person keeps their
--   history (RC-009). The username stays reserved.
-- - Until then an Admin can cancel the deletion with a reason (Restore).

alter table public.profiles
  add column deletion_requested_at timestamptz,
  add column anonymised_at timestamptz;

-- Requests still open and Projects still Active, as Client or Creative.
create function public.open_work(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(w order by w ->> 'reference'), '[]'::jsonb)
  from (
    select jsonb_build_object('kind', 'REQUEST', 'id', r.id, 'reference', r.reference,
             'role', case when r.client_id = p_user then 'CLIENT' else 'CREATIVE' end) as w
      from public.requests r
     where (r.client_id = p_user or r.creative_id = p_user)
       and r.status::text not in ('CONVERTED_TO_PROJECT', 'DECLINED', 'WITHDRAWN', 'EXPIRED')
    union all
    select jsonb_build_object('kind', 'PROJECT', 'id', p.id, 'reference', r.reference,
             'role', case when p.client_id = p_user then 'CLIENT' else 'CREATIVE' end)
      from public.projects p
      join public.requests r on r.id = p.request_id
     where (p.client_id = p_user or p.creative_id = p_user)
       and p.status::text = 'ACTIVE'
  ) x;
$$;

-- The person asks to delete their account. The server checks their password
-- first; the person comes from the verified session. Returns when the
-- account will be anonymised.
create function public.request_account_deletion(p_user uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  previous public.account_status;
  sub public.creative_subscriptions;
begin
  select account_status into previous from public.profiles where id = p_user for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'That account no longer exists.';
  end if;
  if previous::text = 'DELETION_PENDING' then
    raise exception using errcode = 'P0001', message = 'ALREADY_DELETING',
      detail = 'This account is already being deleted.';
  end if;
  if exists (select 1 from public.admin_users where user_id = p_user) then
    raise exception using errcode = 'P0001', message = 'ADMIN_PROTECTED',
      detail = 'Admin accounts can''t be deleted here. Ask another Admin to remove your Admin access first.';
  end if;
  if jsonb_array_length(public.open_work(p_user)) > 0 then
    raise exception using errcode = 'P0001', message = 'OPEN_WORK',
      detail = 'Finish your open Requests and Projects first.';
  end if;
  -- A payment Paystack hasn't confirmed yet would bring paid capacity back:
  -- wait for an automatic charge (settled within a day) or a checkout started
  -- in the last hour. Older unfinished checkouts were abandoned.
  if exists (select 1 from public.subscription_checkouts
              where creative_id = p_user and status::text = 'PENDING'
                and (reason::text = 'RENEWAL' or created_at > now() - interval '1 hour')) then
    raise exception using errcode = 'P0001', message = 'PAYMENT_IN_PROGRESS',
      detail = 'A subscription payment is still being confirmed. Try again in an hour.';
  end if;

  update public.profiles
     set account_status = 'DELETION_PENDING', deletion_requested_at = now()
   where id = p_user;

  -- Paid capacity ends now, without a refund; the saved card goes with it.
  select * into sub from public.creative_subscriptions where creative_id = p_user for update;
  if found and sub.status::text in ('ACTIVE', 'PAST_DUE') then
    perform public.end_paid_capacity(sub, 'CANCELLED');
  end if;
  delete from public.subscription_payment_authorizations a
   using public.creative_subscriptions s
   where a.subscription_id = s.id and s.creative_id = p_user;

  delete from public.draft_configurations where client_id = p_user;
  -- No more email to someone leaving, including the capacity notice above.
  update public.email_delivery_jobs set status = 'SKIPPED', last_error = 'account deletion'
   where user_id = p_user and status::text in ('PENDING', 'FAILED');

  -- Locked out at once: no sign-in, no session refresh.
  update auth.users set banned_until = now() + interval '100 years' where id = p_user;
  delete from auth.sessions where user_id = p_user;

  perform public.audit(p_user, 'SYSTEM', 'ACCOUNT_DELETION_REQUESTED', 'USER', p_user,
    previous::text, 'DELETION_PENDING', '{}'::jsonb);
  return now() + interval '30 days';
end;
$$;

-- Accounts due to be anonymised, oldest first, with profile photos to delete
-- from storage (other files belong to shared Requests, or are swept as unused).
create function public.accounts_due_for_anonymising(p_limit integer)
returns table (user_id uuid, files jsonb)
language sql stable security definer set search_path = '' as $$
  select p.id,
         coalesce((select jsonb_agg(jsonb_build_object('bucket', a.bucket, 'key', a.object_key))
                     from public.assets a
                    where a.owner_id = p.id
                      and a.id in (p.avatar_asset_id,
                                   (select c.avatar_asset_id from public.creative_profiles c
                                     where c.user_id = p.id))), '[]'::jsonb)
    from public.profiles p
   where p.account_status::text = 'DELETION_PENDING'
     and p.anonymised_at is null
     and p.deletion_requested_at < now() - interval '30 days'
   order by p.deletion_requested_at
   limit least(greatest(p_limit, 1), 500);
$$;

-- Anonymises one account, checking again that it is due. Its profile photos
-- must already be deleted from storage. True when it was anonymised.
create function public.anonymise_account(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  photos uuid[];
begin
  perform 1 from public.profiles
   where id = p_user and account_status::text = 'DELETION_PENDING' and anonymised_at is null
     and deletion_requested_at < now() - interval '30 days'
   for update;
  if not found then
    return false;
  end if;

  select array_remove(array[p.avatar_asset_id, c.avatar_asset_id], null) into photos
    from public.profiles p left join public.creative_profiles c on c.user_id = p.id
   where p.id = p_user;

  update public.profiles set
    full_name = 'Deleted account',
    email = 'deleted-' || p_user || '@deleted.invalid',
    phone = null,
    email_verified_at = null,
    phone_verified_at = null,
    avatar_asset_id = null,
    anonymised_at = now()
  where id = p_user;
  update public.creative_profiles set
    display_name = 'Deleted account',
    professional_title = 'Deleted account',
    introduction = 'This account has been deleted.',
    about = null,
    location = null,
    availability = 'UNAVAILABLE',
    availability_note = null,
    avatar_asset_id = null
  where user_id = p_user;

  delete from public.creative_links where creative_id = p_user;
  delete from public.creative_disciplines where creative_id = p_user;
  -- Bank and wallet details; Requests keep the instructions they showed.
  delete from public.creative_payment_methods where creative_id = p_user;
  delete from public.notifications where user_id = p_user;
  delete from public.notification_email_preferences where user_id = p_user;
  delete from public.email_delivery_jobs where user_id = p_user;
  delete from public.phone_verifications where user_id = p_user;
  delete from public.action_rate_hits where key = p_user::text;
  update public.analytics_events set user_id = null where user_id = p_user;
  delete from public.assets where id = any (photos);

  -- Sign-in details. The row stays (shared records point to it), locked.
  delete from auth.identities where user_id = p_user;
  delete from auth.sessions where user_id = p_user;
  delete from auth.mfa_factors where user_id = p_user;
  delete from auth.one_time_tokens where user_id = p_user;
  update auth.users set
    email = null,
    phone = null,
    encrypted_password = '',
    raw_user_meta_data = '{}'::jsonb,
    email_change = '',
    email_change_token_new = '',
    phone_change = '',
    banned_until = now() + interval '100 years'
  where id = p_user;

  perform public.audit(null, 'SYSTEM', 'ACCOUNT_ANONYMISED', 'USER', p_user,
    'DELETION_PENDING', 'ANONYMISED', '{}'::jsonb);
  return true;
end;
$$;

-- Admin Restore also cancels a requested deletion, until it is anonymised.
create or replace function public.admin_set_account_status(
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
  pr public.profiles;
begin
  perform public.require_admin(p_admin);
  reason := public.require_reason(p_reason);
  if p_user = p_admin or exists (select 1 from public.admin_users where user_id = p_user) then
    raise exception using errcode = 'P0001', message = 'ADMIN_PROTECTED',
      detail = 'Admin accounts can''t be suspended here.';
  end if;
  select * into pr from public.profiles where id = p_user for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'That account no longer exists.';
  end if;
  previous := pr.account_status;

  if p_action = 'SUSPEND' and previous in ('ACTIVE', 'PENDING_VERIFICATION') then
    v_next := 'SUSPENDED';
  elsif p_action = 'RESTORE' and previous = 'SUSPENDED' then
    v_next := 'ACTIVE';
  elsif p_action = 'RESTORE' and previous = 'DELETION_PENDING' and pr.anonymised_at is null then
    v_next := case when pr.email_verified_at is not null and pr.phone_verified_at is not null
                   then 'ACTIVE' else 'PENDING_VERIFICATION' end::public.account_status;
  else
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION',
      detail = case when p_action = 'SUSPEND' then 'This account can''t be suspended.'
                    when previous = 'DELETION_PENDING' then 'This account has already been deleted.'
                    else 'This account isn''t suspended.' end;
  end if;

  update public.profiles set account_status = v_next, deletion_requested_at = null
   where id = p_user;
  if previous = 'DELETION_PENDING' then
    update auth.users set banned_until = null where id = p_user;
  end if;
  insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id,
                                   previous_state, new_state, reason)
  values (p_admin, 'ADMIN',
          case when v_next = 'SUSPENDED' then 'USER_SUSPENDED'
               when previous = 'DELETION_PENDING' then 'USER_DELETION_CANCELLED'
               else 'USER_RESTORED' end,
          'USER', p_user, previous::text, v_next::text, reason);
  return v_next;
end;
$$;

-- Notifications (D-063) skip anyone being deleted.
create or replace function public.notify(
  p_user uuid,
  p_switch text,
  p_type text,
  p_entity public.notification_entity,
  p_entity_id uuid,
  p_title text,
  p_body text,
  p_href text,
  p_payload jsonb default '{}'
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n_id uuid;
  to_email text;
begin
  if not public.raising_events() or p_user is null then
    return;
  end if;
  -- Nobody being deleted is notified or emailed (D-069).
  if exists (select 1 from public.profiles
              where id = p_user and account_status::text = 'DELETION_PENDING') then
    return;
  end if;
  begin
    insert into public.notifications (user_id, type, entity_type, entity_id, title, body, href)
    values (p_user, p_type, p_entity, p_entity_id, left(p_title, 200), left(p_body, 1000), p_href)
    returning id into n_id;

  exception when others then
    raise warning 'notify % for % failed: %', p_type, p_user, sqlerrm;
    return;
  end;
  -- Queued separately, so a failed email job keeps the in-app notification.
  begin
    select email into to_email from public.profiles where id = p_user;
    if to_email is not null and not exists (
      select 1 from public.notification_email_preferences
       where user_id = p_user and event_type = p_switch and not email_enabled
    ) then
      insert into public.email_delivery_jobs (user_id, notification_id, to_email, template, payload,
                                              idempotency_key)
      values (p_user, n_id, to_email, p_type,
              p_payload || jsonb_build_object('title', left(p_title, 200), 'body', left(p_body, 1000),
                                              'href', p_href, 'switch', p_switch),
              'notification:' || n_id)
      on conflict (idempotency_key) do nothing;
    end if;
  exception when others then
    raise warning 'email job for notification % failed: %', n_id, sqlerrm;
  end;
end;
$$;

revoke execute on function
  public.open_work(uuid),
  public.request_account_deletion(uuid),
  public.accounts_due_for_anonymising(integer),
  public.anonymise_account(uuid)
from public, anon, authenticated;
grant execute on function
  public.open_work(uuid),
  public.request_account_deletion(uuid),
  public.accounts_due_for_anonymising(integer),
  public.anonymise_account(uuid)
to service_role;
