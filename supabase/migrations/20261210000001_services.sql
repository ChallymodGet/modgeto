-- Phase 8b: Services and Briefs (docs/03 §12–35, §03Q Service and Brief, §77;
-- D-003, D-005, D-010, D-011, D-013, D-036, D-042).
--
-- Live Service data is relational. A live Service's unpublished changes (D-042)
-- are one saved copy in service_pending_changes; the server checks them with the
-- domain publish rules and writes them into these tables on Publish changes.
--
-- Deliberate simplifications of docs/03 §03Q, all one-to-one with a Service or
-- question: the revision policy, commitment setting, terms and Brief intro are
-- columns on services, and a question's one-level condition is columns on
-- brief_questions. Request snapshots (8c) keep the accepted terms text, so no
-- separate terms history table is needed.
--
-- Lifecycle, moderation and publish time are never written by people directly:
-- publishing checks capacity (8d) and runs in Server Actions (8e).

-- ---------------------------------------------------------------------------
-- Types (mirror src/lib/domain)
-- ---------------------------------------------------------------------------

-- Minor units. The ceiling keeps sums of many lines far inside bigint.
create domain public.amount_minor as bigint
  check (value between 0 and 1000000000000000);
-- Basis points: 0 to 100.00% (money.ts percentToBps).
create domain public.basis_points as integer check (value between 0 and 10000);

create type public.pricing_mode as enum (
  'FIXED', 'STARTING_FROM', 'QUANTITY', 'PACKAGE', 'CUSTOM_QUOTE'
);
create type public.service_lifecycle as enum (
  'DRAFT', 'PUBLISHED', 'UNAVAILABLE', 'SUBSCRIPTION_INACTIVE', 'ARCHIVED'
);
create type public.service_moderation as enum ('NORMAL', 'PLATFORM_DISABLED');
create type public.turnaround_unit as enum ('BUSINESS_DAYS', 'CALENDAR_DAYS', 'WEEKS');
create type public.revision_kind as enum ('NONE', 'FIXED', 'UNLIMITED');
create type public.commitment_mode as enum ('NONE', 'CREATIVE_DEFAULT', 'CUSTOM');
create type public.modifier_kind as enum ('FIXED', 'PERCENT');
create type public.option_selection_mode as enum ('SINGLE', 'MULTIPLE');
create type public.priced_item_type as enum ('PACKAGE', 'ADDON', 'OPTION');
create type public.brief_question_type as enum (
  'SHORT_TEXT', 'LONG_TEXT', 'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'DROPDOWN',
  'NUMBER', 'URL', 'FILE', 'MULTIPLE_FILE', 'VISUAL_SELECTION'
);

-- ---------------------------------------------------------------------------
-- Services
-- ---------------------------------------------------------------------------

create table public.services (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid not null references public.creative_profiles (user_id) on delete cascade,
  category_id uuid references public.service_categories (id),
  name text not null check (char_length(name) between 1 and 120),
  -- Unique within the Creative's profile and kept while unpublished (SRV-013, D-005).
  slug text not null
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 64),
  short_description text not null default '' check (char_length(short_description) <= 300),
  detailed_description text check (char_length(detailed_description) <= 6000),
  cover_image_url text check (cover_image_url ~ '^https://' and char_length(cover_image_url) <= 2048),
  currency public.currency not null,
  pricing_mode public.pricing_mode not null,
  -- FIXED base or STARTING_FROM minimum.
  base_amount_minor public.amount_minor,
  -- Service revision terms (SRV-023). Null until set in a Draft.
  revision_kind public.revision_kind,
  revision_count integer,
  additional_revision_amount_minor public.amount_minor,
  -- Commitment (SRV-025). CREATIVE_DEFAULT reads creative_commercial_defaults.
  commitment_mode public.commitment_mode not null default 'CREATIVE_DEFAULT',
  commitment_bps public.basis_points,
  terms_content text not null default '' check (char_length(terms_content) <= 20000),
  -- One version per set of terms Clients could see: bumped on the first change
  -- after the current version was public, not on every autosave.
  terms_version integer not null default 1 check (terms_version >= 1),
  terms_version_was_public boolean not null default false,
  terms_updated_at timestamptz not null default now(),
  brief_intro text check (char_length(brief_intro) <= 1000),
  lifecycle public.service_lifecycle not null default 'DRAFT',
  moderation public.service_moderation not null default 'NORMAL',
  display_order integer not null default 0 check (display_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  unique (creative_id, slug),
  -- Lets child tables and the free-Service choice prove ownership with a foreign key.
  unique (creative_id, id),
  check (
    case when revision_kind = 'FIXED' then revision_count between 0 and 100
    else revision_count is null end
  ),
  check (case when commitment_mode = 'CUSTOM' then commitment_bps is not null
    else commitment_bps is null end)
);
create index services_category_idx on public.services (category_id);
create trigger services_updated_at before update on public.services
  for each row execute function public.set_updated_at();

-- Changed terms get a new version once the current version has been public,
-- so a Request snapshot can say which version was accepted (TRM, D-042).
create function public.version_service_terms() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.terms_content is distinct from old.terms_content then
    new.terms_updated_at := now();
    if old.terms_version_was_public then
      new.terms_version := old.terms_version + 1;
      new.terms_version_was_public := false;
    end if;
  end if;
  if new.lifecycle in ('PUBLISHED', 'UNAVAILABLE') then
    new.terms_version_was_public := true;
  end if;
  return new;
end;
$$;
create trigger services_version_terms before insert or update on public.services
  for each row execute function public.version_service_terms();

-- A live Service changes only through Publish changes (D-042). People may still
-- reorder it; lifecycle, moderation and publish time are already column-locked.
create function public.guard_live_service_edit() returns trigger
language plpgsql set search_path = '' as $$
declare
  allowed constant text[] := array['display_order', 'updated_at'];
begin
  if current_user in ('anon', 'authenticated') and old.lifecycle <> 'DRAFT'
    and (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
    raise exception 'Live Services change through Publish changes (D-042).'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger services_guard_live_edit before update on public.services
  for each row execute function public.guard_live_service_edit();

-- Public pages show Published and Unavailable Services that aren't moderated,
-- for active Creatives (SRV-010, PUB-009).
create function public.service_is_public(service uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.services s
    where s.id = service
      and s.lifecycle in ('PUBLISHED', 'UNAVAILABLE')
      and s.moderation = 'NORMAL'
      and public.is_public_creative(s.creative_id)
  );
$$;
grant execute on function public.service_is_public(uuid) to anon, authenticated;

create function public.owns_service(service uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.services s
    where s.id = service and s.creative_id = (select auth.uid())
  );
$$;
revoke execute on function public.owns_service(uuid) from public, anon;
grant execute on function public.owns_service(uuid) to authenticated;

-- Children of a Service are edited directly only while it is a Draft (D-042).
create function public.owns_draft_service(service uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.services s
    where s.id = service and s.creative_id = (select auth.uid()) and s.lifecycle = 'DRAFT'
  );
$$;
revoke execute on function public.owns_draft_service(uuid) from public, anon;
grant execute on function public.owns_draft_service(uuid) to authenticated;

alter table public.services enable row level security;
create policy "Anyone reads public Services" on public.services
  for select to anon, authenticated using (
    lifecycle in ('PUBLISHED', 'UNAVAILABLE') and moderation = 'NORMAL'
    and (select public.is_public_creative(creative_id))
  );
create policy "Creatives read their own Services" on public.services
  for select to authenticated using (creative_id = (select auth.uid()));
create policy "Admins read every Service" on public.services
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives create their own Services" on public.services
  for insert to authenticated with check (creative_id = (select auth.uid()));
create policy "Creatives update their own Services" on public.services
  for update to authenticated using (creative_id = (select auth.uid()))
  with check (creative_id = (select auth.uid()));
-- Only Drafts may be deleted. Request history (8c) blocks deleting a Service
-- that has any, so it is archived instead (SRV-012).
create policy "Creatives delete their own Drafts" on public.services
  for delete to authenticated using (creative_id = (select auth.uid()) and lifecycle = 'DRAFT');

revoke insert, update on public.services from anon, authenticated;
-- The app may choose the id, so a repeated create is harmless.
grant insert (
  id, creative_id, category_id, name, slug, short_description, detailed_description,
  cover_image_url, currency, pricing_mode, base_amount_minor, revision_kind,
  revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps,
  terms_content, brief_intro, display_order
) on public.services to authenticated;
grant update (
  category_id, name, slug, short_description, detailed_description,
  cover_image_url, currency, pricing_mode, base_amount_minor, revision_kind,
  revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps,
  terms_content, brief_intro, display_order
) on public.services to authenticated;

-- The free Service must be one of the Creative's own (8a left this open).
-- Which Services are eligible is checked by the server (docs/03 §60, D-016).
alter table public.creative_profiles
  add constraint creative_profiles_free_service_fkey
  foreign key (user_id, selected_free_service_id)
  references public.services (creative_id, id)
  on delete set null (selected_free_service_id);

-- ---------------------------------------------------------------------------
-- Unpublished changes to a live Service (D-042): private to its Creative
-- ---------------------------------------------------------------------------

create table public.service_pending_changes (
  service_id uuid primary key references public.services (id) on delete cascade,
  -- The whole edited Service in the domain shape; checked on Publish changes.
  document jsonb not null
    check (jsonb_typeof(document) = 'object' and octet_length(document::text) <= 1000000),
  updated_at timestamptz not null default now()
);
create trigger service_pending_changes_updated_at before update on public.service_pending_changes
  for each row execute function public.set_updated_at();

alter table public.service_pending_changes enable row level security;
create policy "Creatives manage their own unpublished changes" on public.service_pending_changes
  for all to authenticated using ((select public.owns_service(service_id)))
  with check ((select public.owns_service(service_id)));

-- ---------------------------------------------------------------------------
-- Scope and pricing children (docs/03 §17–27)
-- ---------------------------------------------------------------------------

create table public.service_packages (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 500),
  amount_minor public.amount_minor not null,
  recommended boolean not null default false,
  turnaround_value integer not null check (turnaround_value between 1 and 365),
  turnaround_unit public.turnaround_unit not null,
  revision_kind public.revision_kind not null,
  revision_count integer,
  -- False: every active add-on is offered. True: only those in service_package_addons.
  limits_addons boolean not null default false,
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  check (
    case when revision_kind = 'FIXED' then revision_count between 0 and 100
    else revision_count is null end
  )
);

create table public.service_deliverables (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  -- Set when the deliverable belongs to one package only.
  package_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 500),
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  foreign key (service_id, package_id) references public.service_packages (service_id, id)
    on delete cascade
);

create table public.service_addons (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 500),
  amount_minor public.amount_minor not null,
  allows_quantity boolean not null default false,
  minimum_quantity integer,
  maximum_quantity integer,
  active boolean not null default true,
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  check (allows_quantity or (minimum_quantity is null and maximum_quantity is null)),
  check (minimum_quantity is null or minimum_quantity between 1 and 100000),
  check (maximum_quantity is null or maximum_quantity between coalesce(minimum_quantity, 1) and 100000)
);

create table public.service_package_addons (
  service_id uuid not null,
  package_id uuid not null,
  addon_id uuid not null,
  primary key (package_id, addon_id),
  foreign key (service_id, package_id) references public.service_packages (service_id, id)
    on delete cascade,
  foreign key (service_id, addon_id) references public.service_addons (service_id, id)
    on delete cascade
);
create index service_package_addons_service_idx on public.service_package_addons (service_id);

create table public.service_option_groups (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  description text check (char_length(description) <= 500),
  selection_mode public.option_selection_mode not null,
  required boolean not null default false,
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id)
);

create table public.service_options (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null,
  option_group_id uuid not null,
  label text not null check (char_length(label) between 1 and 80),
  description text check (char_length(description) <= 500),
  -- Options never reduce the price (pricing.ts NEGATIVE_MODIFIER).
  price_modifier_minor public.amount_minor not null default 0,
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  foreign key (service_id, option_group_id) references public.service_option_groups (service_id, id)
    on delete cascade
);

create table public.service_quantity_rules (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  unit_name text not null check (char_length(unit_name) between 1 and 60),
  unit_amount_minor public.amount_minor not null,
  minimum integer not null check (minimum between 0 and 100000),
  maximum integer,
  default_quantity integer not null,
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  check (maximum is null or maximum between minimum and 100000),
  check (default_quantity >= minimum and (maximum is null or default_quantity <= maximum))
);

-- Simple prerequisites only, e.g. Brand Guidelines REQUIRES Logo Design (docs/03 §21).
create table public.service_dependencies (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  prerequisite_type public.priced_item_type not null,
  prerequisite_id uuid not null,
  dependent_type public.priced_item_type not null,
  dependent_id uuid not null,
  unique (service_id, prerequisite_id, dependent_id),
  check (prerequisite_id <> dependent_id)
);

-- Delivery options (SRV-022, D-010). The standard option has no modifier.
create table public.service_delivery_options (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  is_standard boolean not null default false,
  modifier_kind public.modifier_kind,
  modifier_amount_minor public.amount_minor,
  modifier_bps public.basis_points,
  turnaround_value integer not null check (turnaround_value between 1 and 365),
  turnaround_unit public.turnaround_unit not null,
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  check (not is_standard or modifier_kind is null),
  check (
    case modifier_kind
      when 'FIXED' then modifier_amount_minor is not null and modifier_bps is null
      when 'PERCENT' then modifier_bps is not null and modifier_amount_minor is null
      else modifier_amount_minor is null and modifier_bps is null
    end
  )
);
create unique index service_delivery_options_one_standard
  on public.service_delivery_options (service_id) where is_standard;

-- Service-level additional charges such as VAT (D-011, D-029).
create table public.service_charges (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 60),
  modifier_kind public.modifier_kind not null,
  modifier_amount_minor public.amount_minor,
  modifier_bps public.basis_points,
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  check (
    case modifier_kind
      when 'FIXED' then modifier_amount_minor is not null and modifier_bps is null
      else modifier_bps is not null and modifier_amount_minor is null
    end
  )
);

alter table public.creative_payment_methods
  add constraint creative_payment_methods_creative_id_id_key unique (creative_id, id);
-- Which of the Creative's payment methods a Service offers. Private like the
-- methods themselves: shown at the payment stage by the server (PAY-003).
create table public.service_payment_methods (
  service_id uuid not null,
  creative_id uuid not null,
  payment_method_id uuid not null,
  primary key (service_id, payment_method_id),
  foreign key (creative_id, service_id) references public.services (creative_id, id)
    on delete cascade,
  foreign key (creative_id, payment_method_id)
    references public.creative_payment_methods (creative_id, id) on delete cascade
);
create index service_payment_methods_method_idx on public.service_payment_methods (payment_method_id);

create table public.service_work_samples (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 500),
  -- Asset storage arrives in 8d; until then a public https image URL.
  image_url text check (image_url ~ '^https://' and char_length(image_url) <= 2048),
  external_url text check (external_url ~ '^https?://' and char_length(external_url) <= 2048),
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id)
);

-- Both ends of a dependency must be items of the same Service.
create function public.service_item_exists(
  service uuid, item_type public.priced_item_type, item uuid
) returns boolean
language sql stable set search_path = '' as $$
  select (item_type = 'PACKAGE' and exists (
      select 1 from public.service_packages where service_id = service and id = item))
    or (item_type = 'ADDON' and exists (
      select 1 from public.service_addons where service_id = service and id = item))
    or (item_type = 'OPTION' and exists (
      select 1 from public.service_options where service_id = service and id = item));
$$;

create function public.check_service_dependency() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not public.service_item_exists(new.service_id, new.prerequisite_type, new.prerequisite_id)
    or not public.service_item_exists(new.service_id, new.dependent_type, new.dependent_id) then
    raise exception 'A dependency must link two items of the same Service.'
      using errcode = '23503';
  end if;
  return new;
end;
$$;
create trigger service_dependencies_check before insert or update on public.service_dependencies
  for each row execute function public.check_service_dependency();

-- Removing an item removes the dependencies that mention it.
create function public.drop_item_dependencies() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.service_dependencies d
  where d.service_id = old.service_id
    and ((d.prerequisite_type = tg_argv[0]::public.priced_item_type and d.prerequisite_id = old.id)
      or (d.dependent_type = tg_argv[0]::public.priced_item_type and d.dependent_id = old.id));
  return old;
end;
$$;
create trigger service_packages_drop_dependencies after delete on public.service_packages
  for each row execute function public.drop_item_dependencies('PACKAGE');
create trigger service_addons_drop_dependencies after delete on public.service_addons
  for each row execute function public.drop_item_dependencies('ADDON');
create trigger service_options_drop_dependencies after delete on public.service_options
  for each row execute function public.drop_item_dependencies('OPTION');

-- ---------------------------------------------------------------------------
-- Brief (docs/03 §30–35, BRF-001–009). Pricing choices never live here (BRF-007).
-- ---------------------------------------------------------------------------

create table public.brief_sections (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  intro text check (char_length(intro) <= 1000),
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id)
);

create table public.brief_questions (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null,
  section_id uuid not null,
  type public.brief_question_type not null,
  label text not null check (char_length(label) between 1 and 300),
  description text check (char_length(description) <= 1000),
  guidance text check (char_length(guidance) <= 300),
  required boolean not null default false,
  -- VISUAL_SELECTION may allow several picks (BRF-004).
  allow_multiple boolean not null default false,
  -- One-level logic: show this question when the source answer equals a value (BRF-005).
  condition_source_question_id uuid,
  condition_equals text check (char_length(condition_equals) <= 300),
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  foreign key (service_id, section_id) references public.brief_sections (service_id, id)
    on delete cascade,
  foreign key (service_id, condition_source_question_id)
    references public.brief_questions (service_id, id)
    on delete set null (condition_source_question_id),
  check (condition_source_question_id is null or condition_equals is not null),
  check (condition_source_question_id <> id)
);
create index brief_questions_section_idx on public.brief_questions (service_id, section_id);
create index brief_questions_condition_idx
  on public.brief_questions (service_id, condition_source_question_id);

-- No nested conditions in V1 (docs/03 §34).
create function public.check_brief_condition() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.condition_source_question_id is not null and (
    exists (select 1 from public.brief_questions
      where id = new.condition_source_question_id
        and condition_source_question_id is not null)
    or exists (select 1 from public.brief_questions
      where condition_source_question_id = new.id)
  ) then
    raise exception 'Brief conditions are one level only.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger brief_questions_check_condition before insert or update on public.brief_questions
  for each row execute function public.check_brief_condition();

create table public.brief_question_choices (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null,
  question_id uuid not null,
  label text not null check (char_length(label) between 1 and 200),
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  foreign key (service_id, question_id) references public.brief_questions (service_id, id)
    on delete cascade
);
create index brief_question_choices_question_idx
  on public.brief_question_choices (service_id, question_id);

create table public.brief_visual_examples (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null,
  question_id uuid not null,
  label text check (char_length(label) <= 120),
  description text check (char_length(description) <= 500),
  -- Asset storage arrives in 8d; until then a public https image URL.
  image_url text check (image_url ~ '^https://' and char_length(image_url) <= 2048),
  display_order integer not null default 0 check (display_order >= 0),
  unique (service_id, id),
  foreign key (service_id, question_id) references public.brief_questions (service_id, id)
    on delete cascade
);
create index brief_visual_examples_question_idx
  on public.brief_visual_examples (service_id, question_id);

-- ---------------------------------------------------------------------------
-- Row level security for Service children. Public when the Service is public,
-- always readable by its Creative and Admins, editable only while a Draft.
-- ---------------------------------------------------------------------------

alter table public.service_packages enable row level security;
create policy "Anyone reads public packages" on public.service_packages
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own packages" on public.service_packages
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every package" on public.service_packages
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit packages of their Drafts" on public.service_packages
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_deliverables enable row level security;
create policy "Anyone reads public deliverables" on public.service_deliverables
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own deliverables" on public.service_deliverables
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every deliverable" on public.service_deliverables
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit deliverables of their Drafts" on public.service_deliverables
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_addons enable row level security;
create policy "Anyone reads public add-ons" on public.service_addons
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own add-ons" on public.service_addons
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every add-on" on public.service_addons
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit add-ons of their Drafts" on public.service_addons
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_package_addons enable row level security;
create policy "Anyone reads public package add-ons" on public.service_package_addons
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own package add-ons" on public.service_package_addons
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every package add-on" on public.service_package_addons
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit package add-ons of their Drafts" on public.service_package_addons
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_option_groups enable row level security;
create policy "Anyone reads public option groups" on public.service_option_groups
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own option groups" on public.service_option_groups
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every option group" on public.service_option_groups
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit option groups of their Drafts" on public.service_option_groups
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_options enable row level security;
create policy "Anyone reads public options" on public.service_options
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own options" on public.service_options
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every option" on public.service_options
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit options of their Drafts" on public.service_options
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_quantity_rules enable row level security;
create policy "Anyone reads public quantity rules" on public.service_quantity_rules
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own quantity rules" on public.service_quantity_rules
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every quantity rule" on public.service_quantity_rules
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit quantity rules of their Drafts" on public.service_quantity_rules
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_dependencies enable row level security;
create policy "Anyone reads public dependencies" on public.service_dependencies
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own dependencies" on public.service_dependencies
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every dependency" on public.service_dependencies
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit dependencies of their Drafts" on public.service_dependencies
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_delivery_options enable row level security;
create policy "Anyone reads public delivery options" on public.service_delivery_options
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own delivery options" on public.service_delivery_options
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every delivery option" on public.service_delivery_options
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit delivery options of their Drafts" on public.service_delivery_options
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_charges enable row level security;
create policy "Anyone reads public charges" on public.service_charges
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own charges" on public.service_charges
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every charge" on public.service_charges
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit charges of their Drafts" on public.service_charges
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

-- Not public (PAY-003).
alter table public.service_payment_methods enable row level security;
create policy "Creatives read their own Service payment methods" on public.service_payment_methods
  for select to authenticated using (creative_id = (select auth.uid()));
create policy "Admins read every Service payment method" on public.service_payment_methods
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit payment methods of their Drafts" on public.service_payment_methods
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.service_work_samples enable row level security;
create policy "Anyone reads public work samples" on public.service_work_samples
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own work samples" on public.service_work_samples
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every work sample" on public.service_work_samples
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit work samples of their Drafts" on public.service_work_samples
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.brief_sections enable row level security;
create policy "Anyone reads public Brief sections" on public.brief_sections
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own Brief sections" on public.brief_sections
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every Brief section" on public.brief_sections
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit Brief sections of their Drafts" on public.brief_sections
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.brief_questions enable row level security;
create policy "Anyone reads public Brief questions" on public.brief_questions
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own Brief questions" on public.brief_questions
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every Brief question" on public.brief_questions
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit Brief questions of their Drafts" on public.brief_questions
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.brief_question_choices enable row level security;
create policy "Anyone reads public Brief choices" on public.brief_question_choices
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own Brief choices" on public.brief_question_choices
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every Brief choice" on public.brief_question_choices
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit Brief choices of their Drafts" on public.brief_question_choices
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));

alter table public.brief_visual_examples enable row level security;
create policy "Anyone reads public visual examples" on public.brief_visual_examples
  for select to anon, authenticated using ((select public.service_is_public(service_id)));
create policy "Creatives read their own visual examples" on public.brief_visual_examples
  for select to authenticated using ((select public.owns_service(service_id)));
create policy "Admins read every visual example" on public.brief_visual_examples
  for select to authenticated using ((select public.is_admin()));
create policy "Creatives edit visual examples of their Drafts" on public.brief_visual_examples
  for all to authenticated using ((select public.owns_draft_service(service_id)))
  with check ((select public.owns_draft_service(service_id)));
