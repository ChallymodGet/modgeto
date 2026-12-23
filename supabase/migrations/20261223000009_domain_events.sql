-- Phase 11a: domain events (PRD NOT-002, NFR-007, D-025, D-043, D-063).
-- Each change to a Request, payment or Project raises its notifications,
-- queued emails, audit event and analytics event in the same transaction, from
-- triggers on the records the command functions already write. Notifications
-- and analytics never block the change itself (CLAUDE.md §7); the audit
-- trail is part of it (NFR-007). Phase 11b sends the queued emails.
--
-- Notification types and copy match the fixture model
-- (src/features/notifications/model.ts), so both data sources read the same.
-- Only the other person is notified; the person who acted sees an on-screen
-- confirmation. Ready to Start reaches both.

-- ---------------------------------------------------------------------------
-- Helpers. Server only.
-- ---------------------------------------------------------------------------

-- The local seed loads sample history as is (D-063). Only a direct database
-- login can switch events off: never anything arriving through the API, which
-- logs in as `authenticator`, so no app path can skip its audit trail.
create function public.raising_events() returns boolean
language sql stable set search_path = '' as $$
  select session_user = 'authenticator'
      or coalesce(current_setting('modgeto.seeding', true), '') <> 'on';
$$;

-- One in-app notification, plus an email job unless the person turned that
-- email off (D-043). `p_switch` is the email switch it belongs to. A failure
-- here is logged and never undoes the change that raised it.
create function public.notify(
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

-- One audit event (NFR-007). Part of the change: if it fails, so does the change.
create function public.audit(
  p_actor uuid,
  p_role public.audit_actor_role,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_previous text default null,
  p_new text default null,
  p_metadata jsonb default '{}'
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.raising_events() then
    return;
  end if;
  insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id,
                                   previous_state, new_state, metadata)
  values (p_actor, p_role, p_action, p_entity_type, p_entity_id, p_previous, p_new, p_metadata);
end;
$$;

-- One analytics event (D-025): ids, states and amounts only, never Brief
-- content. Never blocks the change.
create function public.track(p_event text, p_user uuid, p_properties jsonb default '{}')
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.raising_events() then
    return;
  end if;
  begin
    insert into public.analytics_events (event_name, user_id, properties)
    values (p_event, p_user, p_properties);
  exception when others then
    raise warning 'track % failed: %', p_event, sqlerrm;
  end;
end;
$$;

-- What each person calls the other on a Request.
create function public.client_name(p_client uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(trim(full_name), '') from public.profiles where id = p_client),
                  'Your Client');
$$;
create function public.creative_name(p_creative uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(trim(display_name), '') from public.creative_profiles where user_id = p_creative),
                  (select nullif(trim(full_name), '') from public.profiles where id = p_creative),
                  'Your Creative');
$$;
create function public.first_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select split_part(trim(p_name), ' ', 1);
$$;

-- "₦190,000", "$1,250.50": the same as formatAmount, in integers.
create function public.format_amount(p_minor bigint, p_currency text) returns text
language sql immutable set search_path = '' as $$
  select case p_currency when 'NGN' then '₦' when 'USD' then '$' else p_currency || ' ' end
    || to_char(p_minor / 100, 'FM999,999,999,999,990')
    || case when p_minor % 100 = 0 then '' else '.' || lpad((p_minor % 100)::text, 2, '0') end;
$$;

create function public.request_href(p_role text, p_request uuid) returns text
language sql immutable set search_path = '' as $$
  select '/app/' || p_role || '/requests/' || p_request::text;
$$;

-- ---------------------------------------------------------------------------
-- Requests: submitted, declined, withdrawn, Ready to Start
-- ---------------------------------------------------------------------------

create function public.on_request_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(new.creative_id, 'RequestSubmitted', 'RequestSubmitted', 'REQUEST', new.id,
    'New Project Request',
    public.client_name(new.client_id) || ' sent a Request for ' || new.title
      || '. Review the Brief, then reply.',
    public.request_href('creative', new.id),
    jsonb_build_object('reference', new.reference));
  perform public.audit(new.client_id, 'CLIENT', 'REQUEST_SUBMITTED', 'REQUEST', new.id, null,
    new.status::text, jsonb_build_object('reference', new.reference));
  perform public.track('request_submitted', new.client_id, jsonb_build_object(
    'request_id', new.id, 'service_id', new.service_id, 'creative_id', new.creative_id,
    'price_state', new.submitted_price_state, 'currency', new.currency,
    'total_minor', new.submitted_total_minor));
  return new;
end;
$$;
create trigger requests_raise_submitted after insert on public.requests
  for each row execute function public.on_request_inserted();

create function public.on_request_status_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'DECLINED' then
    perform public.notify(new.client_id, 'RequestDeclined', 'RequestDeclined', 'REQUEST', new.id,
      'Request declined',
      public.creative_name(new.creative_id) || ' declined ' || new.title || '.',
      public.request_href('client', new.id));
    perform public.audit(new.creative_id, 'CREATIVE', 'REQUEST_DECLINED', 'REQUEST', new.id,
      old.status::text, new.status::text);
  elsif new.status = 'WITHDRAWN' then
    perform public.notify(new.creative_id, 'RequestWithdrawn', 'RequestWithdrawn', 'REQUEST', new.id,
      'Request withdrawn',
      public.client_name(new.client_id) || ' withdrew ' || new.title || '.',
      public.request_href('creative', new.id));
    perform public.audit(new.client_id, 'CLIENT', 'REQUEST_WITHDRAWN', 'REQUEST', new.id,
      old.status::text, new.status::text);
  elsif new.status = 'READY_TO_START' then
    perform public.notify(new.creative_id, 'CreativeReadyToStart', 'RequestReadyToStart', 'REQUEST',
      new.id, 'Ready to Start',
      new.title || ' has everything it needs. Start the Project when you''re ready.',
      public.request_href('creative', new.id));
    perform public.notify(new.client_id, 'ClientReadyToStart', 'RequestReadyToStart', 'REQUEST',
      new.id, 'Ready to Start',
      'Everything required for your Project with ' || public.creative_name(new.creative_id)
        || ' is complete.',
      public.request_href('client', new.id));
    perform public.track('request_ready_to_start', new.client_id, jsonb_build_object(
      'request_id', new.id, 'creative_id', new.creative_id));
  end if;
  return new;
end;
$$;
create trigger requests_raise_status after update of status on public.requests
  for each row when (old.status is distinct from new.status)
  execute function public.on_request_status_changed();

-- ---------------------------------------------------------------------------
-- Proposals and agreements
-- ---------------------------------------------------------------------------

create function public.on_proposal_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  creative text;
begin
  select * into r from public.requests where id = new.request_id;
  creative := public.first_name(public.creative_name(r.creative_id));
  -- The note send_proposal writes next belongs to this notification.
  perform set_config('modgeto.proposal_note', new.id::text, true);
  perform public.notify(r.client_id, 'ProposalReceived', 'CommercialProposalCreated', 'REQUEST', r.id,
    case when new.kind = 'QUOTE' then creative || ' sent you a quote'
      else creative || ' suggested changes' end,
    'Review the scope and price for ' || r.title || '.',
    public.request_href('client', r.id),
    jsonb_build_object('kind', new.kind));
  perform public.audit(new.proposed_by, 'CREATIVE',
    case when new.kind = 'QUOTE' then 'PRICE_PROPOSED' else 'CHANGES_REQUESTED' end,
    'REQUEST', r.id, null, null,
    jsonb_build_object('proposalId', new.id, 'version', new.version, 'totalMinor', new.total_minor,
      'currency', new.currency));
  perform public.track('proposal_sent', new.proposed_by, jsonb_build_object(
    'request_id', r.id, 'kind', new.kind, 'version', new.version, 'total_minor', new.total_minor,
    'currency', new.currency));
  return new;
end;
$$;
create trigger commercial_proposals_raise_sent after insert on public.commercial_proposals
  for each row execute function public.on_proposal_inserted();

create function public.on_proposal_answered() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  what text := case when new.kind = 'QUOTE' then 'quote' else 'proposal' end;
begin
  select * into r from public.requests where id = new.request_id;
  if new.status = 'ACCEPTED' then
    perform public.notify(r.creative_id, 'ProposalAccepted', 'CommercialProposalAccepted', 'REQUEST',
      r.id, initcap(what) || ' accepted',
      public.client_name(r.client_id) || ' accepted your ' || what || ' for ' || r.title || '.',
      public.request_href('creative', r.id));
    perform public.audit(r.client_id, 'CLIENT', 'PRICE_ACCEPTED', 'REQUEST', r.id, 'PROPOSED', 'ACCEPTED',
      jsonb_build_object('proposalId', new.id, 'totalMinor', new.total_minor, 'currency', new.currency));
  elsif new.status = 'REJECTED' then
    perform public.notify(r.creative_id, 'ClientResponded', 'CommercialProposalRejected', 'REQUEST',
      r.id, initcap(what) || ' declined',
      public.client_name(r.client_id) || ' declined your ' || what || ' for ' || r.title || '.',
      public.request_href('creative', r.id));
    perform public.audit(r.client_id, 'CLIENT', 'PRICE_REJECTED', 'REQUEST', r.id, 'PROPOSED', 'REJECTED',
      jsonb_build_object('proposalId', new.id));
  end if;
  return new;
end;
$$;
create trigger commercial_proposals_raise_answered after update of status on public.commercial_proposals
  for each row when (old.status is distinct from new.status and new.status in ('ACCEPTED', 'REJECTED'))
  execute function public.on_proposal_answered();

-- An agreement without a proposal is the Creative accepting the Request as
-- submitted; one from a proposal is covered above.
create function public.on_agreement_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = new.request_id;
  if new.proposal_id is null then
    perform public.notify(r.client_id, 'RequestAccepted', 'RequestAccepted', 'REQUEST', r.id,
      'Request accepted',
      public.creative_name(r.creative_id) || ' accepted ' || r.title || '. See what happens next.',
      public.request_href('client', r.id));
    perform public.audit(r.creative_id, 'CREATIVE', 'REQUEST_ACCEPTED', 'REQUEST', r.id, r.status::text,
      null, jsonb_build_object('agreedPriceMinor', new.agreed_price_minor, 'currency', new.currency));
  end if;
  perform public.track('scope_price_agreed', r.client_id, jsonb_build_object(
    'request_id', r.id, 'from_proposal', new.proposal_id is not null,
    'agreed_price_minor', new.agreed_price_minor, 'currency', new.currency));
  return new;
end;
$$;
create trigger commercial_agreements_raise_agreed after insert on public.commercial_agreements
  for each row execute function public.on_agreement_inserted();

create function public.on_terms_accepted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'FINAL' then
    perform public.audit(new.client_id, 'CLIENT', 'TERMS_ACCEPTED', 'REQUEST', new.request_id);
    perform public.track('terms_accepted', new.client_id, jsonb_build_object('request_id', new.request_id));
  end if;
  return new;
end;
$$;
create trigger terms_acceptances_raise after insert on public.terms_acceptances
  for each row execute function public.on_terms_accepted();

-- ---------------------------------------------------------------------------
-- Clarification and proposal conversation
-- ---------------------------------------------------------------------------

create function public.on_response_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  creative text;
begin
  select * into r from public.requests where id = new.request_id;
  perform public.audit(new.author_id, new.author_role::text::public.audit_actor_role,
    'REQUEST_RESPONSE_CREATED', 'REQUEST', r.id, null, null,
    jsonb_build_object('responseId', new.id, 'type', new.type));

  if new.author_role = 'CLIENT' then
    -- A note sent with declining a proposal is part of that notification.
    if new.type = 'PROPOSAL_RESPONSE' then
      return new;
    end if;
    perform public.notify(r.creative_id, 'ClientResponded', 'RequestResponseCreated', 'REQUEST', r.id,
      'Client responded',
      public.client_name(r.client_id) || ' replied about ' || r.title || '.',
      public.request_href('creative', r.id));
    return new;
  end if;

  -- The Creative's note sent with a new proposal is part of that notification.
  if new.proposal_id is not null
     and current_setting('modgeto.proposal_note', true) = new.proposal_id::text then
    perform set_config('modgeto.proposal_note', '', true);
    return new;
  end if;
  creative := public.first_name(public.creative_name(r.creative_id));
  perform public.notify(r.client_id, 'CreativeAsked', 'RequestResponseCreated', 'REQUEST', r.id,
    case when new.type = 'CREATIVE_CLARIFICATION' then creative || ' asked you a question'
      else creative || ' sent you a message' end,
    case when new.type = 'CREATIVE_CLARIFICATION'
      then 'Answer it so they can move ' || r.title || ' forward.'
      else 'About ' || r.title || '.' end,
    public.request_href('client', r.id),
    jsonb_build_object('question', new.type = 'CREATIVE_CLARIFICATION'));
  return new;
end;
$$;
create trigger request_responses_raise after insert on public.request_responses
  for each row execute function public.on_response_inserted();

-- ---------------------------------------------------------------------------
-- Payments. Client Project payments happen outside Modgeto: a declaration is
-- what the Client says they sent, a confirmation is what the Creative received.
-- ---------------------------------------------------------------------------

create function public.on_declaration_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = new.request_id;
  perform public.notify(r.creative_id, 'PaymentDeclared', 'PaymentDeclared', 'REQUEST', r.id,
    'Payment declared',
    public.client_name(r.client_id) || ' says they sent '
      || public.format_amount(new.declared_amount_minor, new.currency::text)
      || '. Check your account, then confirm what you received.',
    public.request_href('creative', r.id));
  perform public.audit(new.client_id, 'CLIENT', 'PAYMENT_DECLARED', 'REQUEST', r.id, null, null,
    jsonb_build_object('declarationId', new.id, 'amountMinor', new.declared_amount_minor,
      'currency', new.currency));
  perform public.track('payment_declared', new.client_id, jsonb_build_object(
    'request_id', r.id, 'amount_minor', new.declared_amount_minor, 'currency', new.currency,
    'method_type', new.payment_method_type));
  return new;
end;
$$;
create trigger project_payment_declarations_raise after insert on public.project_payment_declarations
  for each row execute function public.on_declaration_inserted();

create function public.on_declaration_not_received() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = new.request_id;
  perform public.notify(r.client_id, 'PaymentConfirmed', 'PaymentNotReceived', 'REQUEST', r.id,
    'Payment not received yet',
    public.first_name(public.creative_name(r.creative_id)) || ' hasn''t received your '
      || public.format_amount(new.declared_amount_minor, new.currency::text)
      || ' payment for ' || r.title || ' yet. Check the details.',
    public.request_href('client', r.id));
  perform public.audit(r.creative_id, 'CREATIVE', 'PAYMENT_NOT_RECEIVED', 'REQUEST', r.id,
    'PENDING', 'NOT_RECEIVED', jsonb_build_object('declarationId', new.id));
  return new;
end;
$$;
create trigger project_payment_declarations_raise_not_received
  after update of resolution on public.project_payment_declarations
  for each row when (old.resolution = 'PENDING' and new.resolution = 'NOT_RECEIVED')
  execute function public.on_declaration_not_received();

create function public.on_confirmation_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  declared bigint;
  partial boolean;
begin
  select * into r from public.requests where id = new.request_id;
  select declared_amount_minor into declared from public.project_payment_declarations
   where id = new.declaration_id;
  -- Less than the Client said they sent (NOT-002: partial payment confirmed).
  partial := declared is not null and new.confirmed_amount_minor < declared;
  perform public.notify(r.client_id, 'PaymentConfirmed', 'PaymentConfirmed', 'REQUEST', r.id,
    case when partial then 'Part of your payment confirmed' else 'Payment confirmed' end,
    public.first_name(public.creative_name(r.creative_id)) || ' confirmed receiving '
      || public.format_amount(new.confirmed_amount_minor, new.currency::text)
      || case when partial
           then ' of the ' || public.format_amount(declared, new.currency::text)
             || ' you declared. See what''s still due.'
           else '.' end,
    public.request_href('client', r.id),
    jsonb_build_object('partial', partial));
  perform public.audit(new.creative_id, 'CREATIVE', 'PAYMENT_CONFIRMED', 'REQUEST', r.id, null, null,
    jsonb_build_object('confirmationId', new.id, 'declarationId', new.declaration_id,
      'amountMinor', new.confirmed_amount_minor, 'currency', new.currency));
  perform public.track('payment_confirmed', new.creative_id, jsonb_build_object(
    'request_id', r.id, 'amount_minor', new.confirmed_amount_minor, 'currency', new.currency,
    'partial', partial));
  return new;
end;
$$;
create trigger project_payment_confirmations_raise after insert on public.project_payment_confirmations
  for each row execute function public.on_confirmation_inserted();

create function public.on_adjustment_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.audit(new.creative_id, 'CREATIVE', 'PAYMENT_ADJUSTED', 'REQUEST', new.request_id,
    null, null, jsonb_build_object('adjustmentId', new.id, 'amountMinor', new.amount_minor,
      'currency', new.currency));
  return new;
end;
$$;
create trigger project_payment_adjustments_raise after insert on public.project_payment_adjustments
  for each row execute function public.on_adjustment_inserted();

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------

create function public.on_project_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(new.client_id, 'ProjectStarted', 'ProjectStarted', 'PROJECT', new.id,
    'Project started',
    public.creative_name(new.creative_id) || ' started ' || new.title || '.',
    '/app/client/projects/' || new.id::text);
  perform public.audit(new.creative_id, 'CREATIVE', 'PROJECT_STARTED', 'PROJECT', new.id,
    'READY_TO_START', new.status::text, jsonb_build_object('requestId', new.request_id));
  perform public.track('project_started', new.creative_id, jsonb_build_object(
    'project_id', new.id, 'request_id', new.request_id, 'total_minor', new.project_total_minor,
    'currency', new.currency));
  return new;
end;
$$;
create trigger projects_raise_started after insert on public.projects
  for each row execute function public.on_project_inserted();

create function public.on_project_completed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(new.client_id, 'ProjectCompleted', 'ProjectCompleted', 'PROJECT', new.id,
    'Project completed',
    public.creative_name(new.creative_id) || ' marked ' || new.title || ' as completed.',
    '/app/client/projects/' || new.id::text);
  perform public.audit(new.creative_id, 'CREATIVE', 'PROJECT_COMPLETED', 'PROJECT', new.id,
    old.status::text, new.status::text);
  perform public.track('project_completed', new.creative_id, jsonb_build_object('project_id', new.id));
  return new;
end;
$$;
create trigger projects_raise_completed after update of status on public.projects
  for each row when (old.status = 'ACTIVE' and new.status = 'COMPLETED')
  execute function public.on_project_completed();

-- ---------------------------------------------------------------------------
-- Services and accounts: audit and the activation funnel (PRD §31)
-- ---------------------------------------------------------------------------

create function public.on_service_lifecycle_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  by_platform boolean := new.lifecycle = 'SUBSCRIPTION_INACTIVE';
begin
  if new.lifecycle = 'PUBLISHED' then
    perform public.audit(new.creative_id, 'CREATIVE', 'SERVICE_PUBLISHED', 'SERVICE', new.id,
      old.lifecycle::text, new.lifecycle::text);
    perform public.track('service_published', new.creative_id, jsonb_build_object('service_id', new.id));
  elsif old.lifecycle = 'PUBLISHED' then
    -- Subscription capacity changes are the platform's doing (D-016).
    perform public.audit(case when by_platform then null else new.creative_id end,
      (case when by_platform then 'SYSTEM' else 'CREATIVE' end)::public.audit_actor_role,
      'SERVICE_UNPUBLISHED', 'SERVICE', new.id, old.lifecycle::text, new.lifecycle::text);
  end if;
  return new;
end;
$$;
create trigger services_raise_lifecycle after update of lifecycle on public.services
  for each row when (old.lifecycle is distinct from new.lifecycle)
  execute function public.on_service_lifecycle_changed();

create function public.on_service_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.track('service_created', new.creative_id, jsonb_build_object('service_id', new.id));
  return new;
end;
$$;
create trigger services_raise_created after insert on public.services
  for each row execute function public.on_service_inserted();

create function public.on_profile_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.track('signup', new.id);
  return new;
end;
$$;
create trigger profiles_raise_signup after insert on public.profiles
  for each row execute function public.on_profile_inserted();

create function public.on_profile_verified() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.email_verified_at is null and new.email_verified_at is not null then
    perform public.track('email_verified', new.id);
  end if;
  if old.phone_verified_at is null and new.phone_verified_at is not null then
    perform public.track('phone_verified', new.id);
  end if;
  return new;
end;
$$;
create trigger profiles_raise_verified after update of email_verified_at, phone_verified_at
  on public.profiles for each row execute function public.on_profile_verified();

create function public.on_creative_profile_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.track('creative_profile_created', new.user_id);
  return new;
end;
$$;
create trigger creative_profiles_raise_created after insert on public.creative_profiles
  for each row execute function public.on_creative_profile_inserted();

-- ---------------------------------------------------------------------------
-- Nobody but the database calls these
-- ---------------------------------------------------------------------------

revoke execute on function
  public.raising_events(),
  public.notify(uuid, text, text, public.notification_entity, uuid, text, text, text, jsonb),
  public.audit(uuid, public.audit_actor_role, text, text, uuid, text, text, jsonb),
  public.track(text, uuid, jsonb),
  public.client_name(uuid),
  public.creative_name(uuid),
  public.first_name(text),
  public.format_amount(bigint, text),
  public.request_href(text, uuid),
  public.on_request_inserted(),
  public.on_request_status_changed(),
  public.on_proposal_inserted(),
  public.on_proposal_answered(),
  public.on_agreement_inserted(),
  public.on_terms_accepted(),
  public.on_response_inserted(),
  public.on_declaration_inserted(),
  public.on_declaration_not_received(),
  public.on_confirmation_inserted(),
  public.on_adjustment_inserted(),
  public.on_project_inserted(),
  public.on_project_completed(),
  public.on_service_lifecycle_changed(),
  public.on_service_inserted(),
  public.on_profile_inserted(),
  public.on_profile_verified(),
  public.on_creative_profile_inserted()
from public, anon, authenticated;
