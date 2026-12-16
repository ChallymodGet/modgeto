/**
 * Builds supabase/seed.sql from the typed fixtures, so the local database shows
 * the same people and Services as the fixture screens (owner's choice,
 * 10 Dec 2026). Local development only; never run against production.
 *
 * Fixture ids such as "u-ada" become fixed UUIDs (fixtureUuid). Ids inside a
 * Service (packages, questions, choices) are scoped to that Service. Covers what
 * the public pages need (Phase 8e-1); Requests and Projects follow in 8e-2.
 * Regenerate with `pnpm db:seed`.
 */
import { createHash } from "node:crypto";
import type { Modifier, RevisionPolicy } from "@/lib/domain";
import * as data from "@/lib/fixtures";
import type { Service } from "@/types";

/** A fixed, valid UUID (version 5 layout) for a fixture key. */
export function fixtureUuid(key: string): string {
  const h = createHash("sha1").update(`modgeto-fixture:${key}`).digest("hex");
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Keys for ids that are only unique inside one Service. */
export const serviceKey = (serviceId: string, ...ids: string[]) => [serviceId, ...ids].join("/");

type Value = string | number | bigint | boolean | null | undefined;

function lit(v: Value): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  return `'${v.replace(/'/g, "''")}'`;
}

const id = (key: string) => lit(fixtureUuid(key));

function insert(table: string, rows: Record<string, Value>[], schema = "public"): string {
  if (rows.length === 0) return "";
  const columns = Object.keys(rows[0]!);
  const values = rows.map((r) => `  (${columns.map((c) => lit(r[c])).join(", ")})`).join(",\n");
  return `insert into ${schema}.${table} (${columns.join(", ")}) values\n${values};\n`;
}

function modifierColumns(m: Modifier | null, prefix = "modifier") {
  return {
    [`${prefix}_kind`]: m?.kind ?? null,
    [`${prefix}_amount_minor`]: m?.kind === "FIXED" ? m.amountMinor : null,
    [`${prefix}_bps`]: m?.kind === "PERCENT" ? m.bps : null,
  };
}

function revisionColumns(p: RevisionPolicy) {
  return { revision_kind: p.kind, revision_count: p.kind === "FIXED" ? p.count : null };
}

function serviceSql(s: Service): string {
  const k = (...ids: string[]) => fixtureUuid(serviceKey(s.id, ...ids));
  const sid = fixtureUuid(s.id);
  const out: string[] = [];

  out.push(
    insert("services", [
      {
        id: sid,
        creative_id: fixtureUuid(s.creativeId),
        category_id: s.categoryId === null ? null : fixtureUuid(s.categoryId),
        name: s.name,
        slug: s.slug,
        short_description: s.shortDescription,
        detailed_description: s.detailedDescription,
        currency: s.currency,
        pricing_mode: s.pricingMode,
        base_amount_minor: s.baseAmountMinor,
        ...revisionColumns(s.revisions.policy),
        additional_revision_amount_minor: s.revisions.additionalRevisionAmountMinor,
        commitment_mode: s.commitment.mode,
        commitment_bps: s.commitment.mode === "CUSTOM" ? s.commitment.bps : null,
        terms_content: s.terms.content,
        terms_version: s.terms.version,
        terms_updated_at: s.terms.updatedAt,
        brief_intro: s.brief.intro ?? null,
        lifecycle: s.lifecycle,
        moderation: s.moderation,
        display_order: s.displayOrder,
        created_at: s.createdAt,
        updated_at: s.updatedAt,
        published_at: s.publishedAt,
      },
    ]),
  );

  out.push(
    insert(
      "service_packages",
      s.packages.map((p) => ({
        id: k(p.id),
        service_id: sid,
        name: p.name,
        description: p.description,
        amount_minor: p.amountMinor,
        recommended: p.recommended,
        turnaround_value: p.turnaround.value,
        turnaround_unit: p.turnaround.unit,
        ...revisionColumns(p.revisions),
        limits_addons: p.eligibleAddOnIds !== undefined,
        display_order: p.displayOrder,
      })),
    ),
  );
  out.push(
    insert(
      "service_addons",
      s.addOns.map((a) => ({
        id: k(a.id),
        service_id: sid,
        name: a.name,
        description: a.description,
        amount_minor: a.amountMinor,
        allows_quantity: a.allowsQuantity,
        minimum_quantity: a.minimumQuantity,
        maximum_quantity: a.maximumQuantity,
        active: a.active,
        display_order: a.displayOrder,
      })),
    ),
  );
  out.push(
    insert(
      "service_package_addons",
      s.packages.flatMap((p) =>
        (p.eligibleAddOnIds ?? []).map((a) => ({
          service_id: sid,
          package_id: k(p.id),
          addon_id: k(a),
        })),
      ),
    ),
  );
  out.push(
    insert(
      "service_deliverables",
      s.deliverables.map((d) => ({
        id: k(d.id),
        service_id: sid,
        package_id: d.packageId === null ? null : k(d.packageId),
        name: d.name,
        description: d.description,
        display_order: d.displayOrder,
      })),
    ),
  );
  out.push(
    insert(
      "service_option_groups",
      s.optionGroups.map((g, i) => ({
        id: k(g.id),
        service_id: sid,
        label: g.label,
        selection_mode: g.selectionMode,
        required: g.required,
        display_order: i,
      })),
    ),
  );
  out.push(
    insert(
      "service_options",
      s.optionGroups.flatMap((g) =>
        g.options.map((o, i) => ({
          id: k(o.id),
          service_id: sid,
          option_group_id: k(g.id),
          label: o.label,
          price_modifier_minor: o.priceModifierMinor,
          display_order: i,
        })),
      ),
    ),
  );
  out.push(
    insert(
      "service_quantity_rules",
      s.quantityRules.map((q, i) => ({
        id: k(q.id),
        service_id: sid,
        unit_name: q.unitName,
        unit_amount_minor: q.unitAmountMinor,
        minimum: q.minimum,
        maximum: q.maximum,
        default_quantity: q.defaultQuantity,
        display_order: i,
      })),
    ),
  );
  out.push(
    insert(
      "service_dependencies",
      s.dependencies.map((d) => ({
        service_id: sid,
        prerequisite_type: d.prerequisite.type,
        prerequisite_id: k(d.prerequisite.id),
        dependent_type: d.dependent.type,
        dependent_id: k(d.dependent.id),
      })),
    ),
  );
  out.push(
    insert(
      "service_delivery_options",
      s.deliveryOptions.map((d, i) => ({
        id: k(d.id),
        service_id: sid,
        label: d.label,
        is_standard: d.isStandard,
        ...modifierColumns(d.modifier),
        turnaround_value: d.turnaround.value,
        turnaround_unit: d.turnaround.unit,
        display_order: i,
      })),
    ),
  );
  out.push(
    insert(
      "service_charges",
      s.charges.map((c, i) => ({
        id: k(c.id),
        service_id: sid,
        label: c.label,
        ...modifierColumns(c.modifier),
        display_order: i,
      })),
    ),
  );
  out.push(
    insert(
      "service_payment_methods",
      s.paymentMethodIds.map((m) => ({
        service_id: sid,
        creative_id: fixtureUuid(s.creativeId),
        payment_method_id: fixtureUuid(m),
      })),
    ),
  );
  out.push(
    insert(
      "service_work_samples",
      s.workSamples.map((w) => ({
        id: k(w.id),
        service_id: sid,
        title: w.title,
        description: w.description,
        external_url: w.externalUrl,
        display_order: w.displayOrder,
      })),
    ),
  );

  // Brief: sections, then questions (conditions point at earlier questions), then choices.
  out.push(
    insert(
      "brief_sections",
      s.brief.sections.map((sec, i) => ({
        id: k(sec.id),
        service_id: sid,
        title: sec.title,
        intro: sec.intro ?? null,
        display_order: i,
      })),
    ),
  );
  out.push(
    insert(
      "brief_questions",
      s.brief.sections.flatMap((sec) =>
        sec.questions.map((q, i) => ({
          id: k(q.id),
          service_id: sid,
          section_id: k(sec.id),
          type: q.type,
          label: q.label,
          description: q.description ?? null,
          guidance: q.guidance ?? null,
          required: q.required,
          allow_multiple: q.allowMultiple ?? false,
          condition_source_question_id: q.condition ? k(q.condition.sourceQuestionId) : null,
          condition_equals: q.condition
            ? k(q.condition.sourceQuestionId, q.condition.equals)
            : null,
          display_order: i,
        })),
      ),
    ),
  );
  const questions = s.brief.sections.flatMap((sec) => sec.questions);
  out.push(
    insert(
      "brief_question_choices",
      questions.flatMap((q) =>
        (q.choices ?? []).map((c, i) => ({
          id: k(q.id, c.id),
          service_id: sid,
          question_id: k(q.id),
          label: c.label,
          display_order: i,
        })),
      ),
    ),
  );
  out.push(
    insert(
      "brief_visual_examples",
      questions.flatMap((q) =>
        (q.visualExamples ?? []).map((v, i) => ({
          id: k(q.id, v.id),
          service_id: sid,
          question_id: k(q.id),
          label: v.label,
          display_order: i,
        })),
      ),
    ),
  );
  return out.filter(Boolean).join("");
}

export function buildSeedSql(): string {
  const out: string[] = [
    "-- Local development seed only. Never run against production.\n",
    "-- GENERATED from src/lib/fixtures by src/lib/db/seed-from-fixtures.ts.\n",
    "-- Do not edit by hand: change the fixtures and run `pnpm db:seed`.\n\n",
  ];

  out.push("-- People. Fictional, example.com addresses only.\n");
  out.push(
    insert(
      "users",
      data.users.map((u) => ({
        id: fixtureUuid(u.id),
        email: u.email,
        raw_user_meta_data: JSON.stringify({ full_name: u.fullName }),
        email_confirmed_at: u.emailVerifiedAt,
        is_anonymous: false,
        created_at: u.createdAt,
      })),
      "auth",
    ),
  );
  for (const u of data.users) {
    out.push(
      `update public.profiles set phone = ${lit(u.phone)}, email_verified_at = ${lit(u.emailVerifiedAt)}, ` +
        `phone_verified_at = ${lit(u.phoneVerifiedAt)}, account_status = ${lit(u.accountStatus)}, ` +
        `created_at = ${lit(u.createdAt)} where id = ${id(u.id)};\n`,
    );
  }
  out.push(
    insert(
      "admin_users",
      data.adminUsers.map((a) => ({ user_id: fixtureUuid(a.userId), granted_at: a.createdAt })),
    ),
  );

  out.push("\n-- Categories (launch list is roadmap Q6).\n");
  out.push(
    insert(
      "service_categories",
      data.categories.map((c) => ({
        id: fixtureUuid(c.id),
        name: c.name,
        display_order: c.displayOrder,
        active: c.active,
      })),
    ),
  );

  out.push("\n-- Creatives. Each gets a free subscription from a trigger, updated below.\n");
  out.push(
    insert(
      "creative_profiles",
      data.creatives.map((c) => ({
        user_id: fixtureUuid(c.userId),
        username: c.username,
        display_name: c.displayName,
        professional_title: c.professionalTitle,
        introduction: c.introduction,
        about: c.about,
        location: c.location,
        availability: c.availability,
        availability_note: c.availabilityNote,
        created_at: c.createdAt,
      })),
    ),
  );
  out.push(
    insert(
      "creative_commercial_defaults",
      data.creatives.map((c) => ({
        creative_id: fixtureUuid(c.userId),
        default_currency: c.defaultCurrency,
        default_commitment_bps: c.defaultCommitmentBps,
      })),
    ),
  );
  out.push(
    insert(
      "creative_disciplines",
      data.creatives.flatMap((c) =>
        c.disciplines.map((d) => ({ creative_id: fixtureUuid(c.userId), discipline: d })),
      ),
    ),
  );
  out.push(
    insert(
      "creative_links",
      data.creatives.flatMap((c) =>
        c.links.map((l) => ({
          id: fixtureUuid(l.id),
          creative_id: fixtureUuid(c.userId),
          type: l.type,
          label: l.label,
          url: l.url,
          display_order: l.displayOrder,
        })),
      ),
    ),
  );
  out.push(
    insert(
      "creative_payment_methods",
      data.paymentMethods.map((m) => ({
        id: fixtureUuid(m.id),
        creative_id: fixtureUuid(m.creativeId),
        type: m.type,
        label: m.label,
        instructions: m.instructions,
        active: m.active,
      })),
    ),
  );

  out.push("\n-- Subscriptions (before Services, which need capacity).\n");
  for (const s of data.subscriptions) {
    out.push(
      `update public.creative_subscriptions set id = ${id(s.id)}, market = ${lit(s.market)}, ` +
        `status = ${lit(s.status)}, published_service_limit = ${s.publishedServiceLimit}, ` +
        `scheduled_service_limit = ${lit(s.scheduledServiceLimit)}, past_due_since = ${lit(s.pastDueSince)}, ` +
        `current_period_start = ${lit(s.currentPeriodStart)}, current_period_end = ${lit(s.currentPeriodEnd)}, ` +
        `cancel_at_period_end = ${lit(s.cancelAtPeriodEnd)}, ` +
        `paystack_customer_code = ${lit(s.paystackCustomerCode)}, ` +
        `paystack_subscription_code = ${lit(s.paystackSubscriptionCode)}, created_at = ${lit(s.createdAt)} ` +
        `where creative_id = ${id(s.creativeId)};\n`,
    );
  }

  out.push("\n-- Services.\n");
  for (const s of [...data.services].sort((a, b) => a.displayOrder - b.displayOrder)) {
    out.push(`\n-- ${s.name}\n`, serviceSql(s));
  }

  out.push("\n-- Each Creative's chosen free Service.\n");
  for (const c of data.creatives) {
    if (c.selectedFreeServiceId === null) continue;
    out.push(
      `update public.creative_profiles set selected_free_service_id = ${id(c.selectedFreeServiceId)} ` +
        `where user_id = ${id(c.userId)};\n`,
    );
  }
  return out.join("");
}
