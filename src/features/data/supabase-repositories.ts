/**
 * Supabase repositories (Phase 8e-1). The public reads, the Creative profile and
 * the Service pages from Service detail to Submitted, come from the database
 * through the anon client, so row level security decides what a visitor sees.
 * Personal reads (8e-2) run as the signed-in person, so row level security
 * limits them to what that person may see. Fixture ids (not UUIDs) still fall
 * back to the fixtures for the component showcase.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { decodeModifier, decodeRevisionPolicy } from "@/lib/db/codecs";
import {
  type AgreementRow,
  type RequestRow,
  projectFromRows,
  requestFromRow,
  requestFromRows,
} from "@/lib/db/request-rows";
import type { BriefQuestion, BriefSection } from "@/lib/domain";
import { type PublicClient, publicClient } from "@/lib/supabase/public-client";
import { serverClient } from "@/lib/supabase/server-client";
import { publicImage } from "@/lib/files/storage";
import type {
  CreativeProfile,
  FileSummary,
  Project,
  Request,
  RequestDetail,
  Service,
  Subscription,
  User,
} from "@/types";
import type { Database } from "@/types/database";
import { decodeServiceDoc } from "@/features/services/service-doc";
import { fixtureRepositories as fixtures } from "./fixture-repositories";
import type { Repositories } from "./index";
import type { InsightsData } from "@/features/admin/insights-model";

type Tables = Database["public"]["Tables"];
type Row<T extends keyof Tables> = Tables[T]["Row"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (t: string) => new Date(t).toISOString();
const big = (n: number) => BigInt(n);
const opt = <T>(v: T | null): T | undefined => (v === null ? undefined : v);
const byOrder = <T extends { display_order: number }>(a: T, b: T) =>
  a.display_order - b.display_order;

/** Throws on a database error, so a failed read is never shown as "not found". */
function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(`Supabase read failed: ${result.error.message}`);
  return result.data as T;
}

// ---------------------------------------------------------------------------
// Creatives
// ---------------------------------------------------------------------------

/**
 * A Creative profile with its disciplines, links and commercial defaults.
 * `own` reads the defaults directly (the Creative's own session); otherwise
 * through the public function, which only answers for active Creatives.
 */
export async function loadCreative(
  db: PublicClient,
  row: Row<"creative_profiles">,
  { own = false }: { own?: boolean } = {},
): Promise<CreativeProfile> {
  const [disciplines, links, defaults] = await Promise.all([
    db.from("creative_disciplines").select("*").eq("creative_id", row.user_id),
    db.from("creative_links").select("*").eq("creative_id", row.user_id),
    own
      ? db
          .from("creative_commercial_defaults")
          .select("default_currency, default_commitment_bps")
          .eq("creative_id", row.user_id)
      : db.rpc("public_commercial_defaults", { creative: row.user_id }),
  ]);
  const d = must(defaults)[0];
  return {
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    professionalTitle: row.professional_title,
    introduction: row.introduction,
    about: row.about,
    location: row.location,
    avatar: publicImage(row.avatar_asset_id),
    disciplines: must(disciplines).map((x) => x.discipline),
    availability: row.availability,
    availabilityNote: row.availability_note,
    defaultCurrency: d?.default_currency ?? "NGN",
    defaultCommitmentBps: d?.default_commitment_bps ?? null,
    selectedFreeServiceId: row.selected_free_service_id,
    links: must(links)
      .sort(byOrder)
      .map((l) => ({
        id: l.id,
        type: l.type,
        label: l.label,
        url: l.url,
        displayOrder: l.display_order,
      })),
    createdAt: iso(row.created_at),
  };
}

// ---------------------------------------------------------------------------
// Services: one query per child table for all Services at once
// ---------------------------------------------------------------------------

async function loadServices(db: PublicClient, rows: Row<"services">[]): Promise<Service[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  // Child rows are cast to their table's row type; the table name is generic here.
  const untyped: SupabaseClient = db;
  const child = async <T extends keyof Tables>(table: T) =>
    must(await untyped.from(table).select("*").in("service_id", ids)) as Row<T>[];

  const [
    packages,
    packageAddons,
    deliverables,
    addons,
    groups,
    options,
    quantityRules,
    dependencies,
    deliveryOptions,
    charges,
    paymentMethods,
    samples,
    sections,
    questions,
    choices,
    visuals,
  ] = await Promise.all([
    child("service_packages"),
    child("service_package_addons"),
    child("service_deliverables"),
    child("service_addons"),
    child("service_option_groups"),
    child("service_options"),
    child("service_quantity_rules"),
    child("service_dependencies"),
    child("service_delivery_options"),
    child("service_charges"),
    child("service_payment_methods"),
    child("service_work_samples"),
    child("brief_sections"),
    child("brief_questions"),
    child("brief_question_choices"),
    child("brief_visual_examples"),
  ]);

  const of = <T extends { service_id: string }>(list: T[], id: string) =>
    list.filter((x) => x.service_id === id);

  return rows.map((s): Service => {
    const svcAddons = of(addons, s.id).sort(byOrder);
    const addonOrder = new Map(svcAddons.map((a, i) => [a.id, i]));
    const svcQuestions = of(questions, s.id);

    const question = (q: Row<"brief_questions">): BriefQuestion => {
      const qChoices = choices
        .filter((c) => c.question_id === q.id)
        .sort(byOrder)
        .map((c) => ({ id: c.id, label: c.label }));
      const qVisuals = visuals
        .filter((v) => v.question_id === q.id)
        .sort(byOrder)
        .map((v) => {
          const image = publicImage(v.image_asset_id);
          return image
            ? { id: v.id, label: v.label ?? "", image }
            : { id: v.id, label: v.label ?? "" };
        });
      return {
        id: q.id,
        type: q.type,
        label: q.label,
        description: opt(q.description),
        guidance: opt(q.guidance),
        required: q.required,
        choices: qChoices.length > 0 ? qChoices : undefined,
        visualExamples: q.type === "VISUAL_SELECTION" ? qVisuals : undefined,
        allowMultiple: q.type === "VISUAL_SELECTION" ? q.allow_multiple : undefined,
        condition:
          q.condition_source_question_id && q.condition_equals !== null
            ? { sourceQuestionId: q.condition_source_question_id, equals: q.condition_equals }
            : undefined,
      };
    };

    const briefSections: BriefSection[] = of(sections, s.id)
      .sort(byOrder)
      .map((sec) => ({
        id: sec.id,
        title: sec.title,
        intro: opt(sec.intro),
        questions: svcQuestions
          .filter((q) => q.section_id === sec.id)
          .sort(byOrder)
          .map(question),
      }));

    return {
      id: s.id,
      creativeId: s.creative_id,
      categoryId: s.category_id,
      name: s.name,
      slug: s.slug,
      shortDescription: s.short_description ?? "",
      detailedDescription: s.detailed_description,
      cover: publicImage(s.cover_asset_id),
      currency: s.currency,
      pricingMode: s.pricing_mode,
      baseAmountMinor: s.base_amount_minor === null ? null : big(s.base_amount_minor),
      packages: of(packages, s.id)
        .sort(byOrder)
        .map((p) => {
          const eligible = packageAddons
            .filter((x) => x.package_id === p.id)
            .map((x) => x.addon_id)
            .sort((a, b) => (addonOrder.get(a) ?? 0) - (addonOrder.get(b) ?? 0));
          return {
            id: p.id,
            name: p.name,
            amountMinor: big(p.amount_minor),
            eligibleAddOnIds: p.limits_addons ? eligible : undefined,
            description: p.description,
            recommended: p.recommended,
            turnaround: { value: p.turnaround_value, unit: p.turnaround_unit },
            revisions: decodeRevisionPolicy(p.revision_kind, p.revision_count),
            displayOrder: p.display_order,
          };
        }),
      deliverables: of(deliverables, s.id)
        .sort(byOrder)
        .map((d) => ({
          id: d.id,
          packageId: d.package_id,
          name: d.name,
          description: d.description,
          displayOrder: d.display_order,
        })),
      quantityRules: of(quantityRules, s.id)
        .sort(byOrder)
        .map((q) => ({
          id: q.id,
          unitName: q.unit_name,
          unitAmountMinor: big(q.unit_amount_minor),
          minimum: q.minimum,
          maximum: opt(q.maximum),
          defaultQuantity: q.default_quantity,
        })),
      addOns: svcAddons.map((a) => ({
        id: a.id,
        name: a.name,
        amountMinor: big(a.amount_minor),
        allowsQuantity: a.allows_quantity,
        minimumQuantity: opt(a.minimum_quantity),
        maximumQuantity: opt(a.maximum_quantity),
        active: a.active,
        description: a.description,
        displayOrder: a.display_order,
      })),
      optionGroups: of(groups, s.id)
        .sort(byOrder)
        .map((g) => ({
          id: g.id,
          label: g.label,
          selectionMode: g.selection_mode,
          required: g.required,
          options: options
            .filter((o) => o.option_group_id === g.id)
            .sort(byOrder)
            .map((o) => ({
              id: o.id,
              label: o.label,
              priceModifierMinor: big(o.price_modifier_minor),
            })),
        })),
      deliveryOptions: of(deliveryOptions, s.id)
        .sort(byOrder)
        .map((d) => ({
          id: d.id,
          label: d.label,
          isStandard: d.is_standard,
          modifier: decodeModifier(d.modifier_kind, d.modifier_amount_minor, d.modifier_bps),
          turnaround: { value: d.turnaround_value, unit: d.turnaround_unit },
        })),
      dependencies: of(dependencies, s.id)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((d) => ({
          prerequisite: { type: d.prerequisite_type, id: d.prerequisite_id },
          dependent: { type: d.dependent_type, id: d.dependent_id },
        })),
      charges: of(charges, s.id)
        .sort(byOrder)
        .map((c) => ({
          id: c.id,
          label: c.label,
          modifier: decodeModifier(c.modifier_kind, c.modifier_amount_minor, c.modifier_bps) ?? {
            kind: "FIXED",
            amountMinor: 0n,
          },
        })),
      revisions: {
        policy: decodeRevisionPolicy(s.revision_kind, s.revision_count),
        additionalRevisionAmountMinor:
          s.additional_revision_amount_minor === null
            ? null
            : big(s.additional_revision_amount_minor),
      },
      terms: {
        content: s.terms_content ?? "",
        version: s.terms_version,
        updatedAt: iso(s.terms_updated_at),
      },
      brief: { intro: opt(s.brief_intro), sections: briefSections },
      commitment:
        s.commitment_mode === "CUSTOM" && s.commitment_bps !== null
          ? { mode: "CUSTOM", bps: s.commitment_bps }
          : s.commitment_mode === "NONE"
            ? { mode: "NONE" }
            : { mode: "CREATIVE_DEFAULT", defaultBps: null },
      // Private to the Creative (PAY-003): a visitor's read returns none.
      paymentMethodIds: of(paymentMethods, s.id).map((m) => m.payment_method_id),
      workSamples: of(samples, s.id)
        .sort(byOrder)
        .map((w) => ({
          id: w.id,
          title: w.title,
          description: w.description,
          image: publicImage(w.image_asset_id),
          externalUrl: w.external_url,
          displayOrder: w.display_order,
        })),
      lifecycle: s.lifecycle,
      moderation: s.moderation,
      displayOrder: s.display_order,
      createdAt: iso(s.created_at),
      updatedAt: iso(s.updated_at),
      publishedAt: s.published_at === null ? null : iso(s.published_at),
    };
  });
}

// ---------------------------------------------------------------------------
// Repositories
// ---------------------------------------------------------------------------

/** Working copies (D-042, D-056) by Service id, read as their owner. */
async function workingCopies(db: PublicClient, ids: string[]) {
  const copies = new Map<string, { service: Service; updatedAt: string }>();
  if (ids.length === 0) return copies;
  const rows = must(
    await db
      .from("service_pending_changes")
      .select("service_id, document, updated_at")
      .in("service_id", ids),
  );
  for (const r of rows) {
    copies.set(r.service_id, {
      service: decodeServiceDoc(r.document),
      updatedAt: iso(r.updated_at),
    });
  }
  return copies;
}

/** A working copy with the facts only the tables decide: owner, status, order, dates. */
function asStored(copy: Service, stored: Service, updatedAt: string): Service {
  return {
    ...copy,
    id: stored.id,
    creativeId: stored.creativeId,
    lifecycle: stored.lifecycle,
    moderation: stored.moderation,
    displayOrder: stored.displayOrder,
    createdAt: stored.createdAt,
    publishedAt: stored.publishedAt,
    updatedAt,
  };
}

function toSubscription(r: Row<"creative_subscriptions">): Subscription {
  return {
    id: r.id,
    creativeId: r.creative_id,
    market: r.market,
    status: r.status,
    publishedServiceLimit: r.published_service_limit,
    scheduledServiceLimit: r.scheduled_service_limit,
    pastDueSince: r.past_due_since === null ? null : iso(r.past_due_since),
    currentPeriodStart: r.current_period_start === null ? null : iso(r.current_period_start),
    currentPeriodEnd: r.current_period_end === null ? null : iso(r.current_period_end),
    billingAnchorDay: r.billing_anchor_day,
    cancelAtPeriodEnd: r.cancel_at_period_end,
    paystackCustomerCode: r.paystack_customer_code,
    paystackSubscriptionCode: r.paystack_subscription_code,
    card: r.card_last4
      ? { brand: r.card_brand, last4: r.card_last4, expires: r.card_expires }
      : null,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
}

// ---------------------------------------------------------------------------
// Requests and Projects (8e-2c), as the signed-in person
// ---------------------------------------------------------------------------

type Db = SupabaseClient<Database>;

/** Details loaded during this server render, so a list and its details share one read. */
const detailCache = cache(() => new Map<string, Promise<RequestDetail | null>>());

/** Request ids with their Project ids. */
async function projectIdsFor(db: Db, requestIds: string[]): Promise<Map<string, string>> {
  if (requestIds.length === 0) return new Map();
  const rows = must(
    await db.from("projects").select("id, request_id").in("request_id", requestIds),
  );
  return new Map(rows.map((p) => [p.request_id, p.id]));
}

/** Full details for these Requests, each child table read once for all of them. */
async function loadDetails(db: Db, requests: RequestRow[]): Promise<RequestDetail[]> {
  if (requests.length === 0) return [];
  const ids = requests.map((r) => r.id);
  const [
    proposals,
    agreements,
    terms,
    responses,
    attachments,
    declarations,
    confirmations,
    adjustments,
    projectIds,
  ] = await Promise.all([
    db.from("commercial_proposals").select("*").in("request_id", ids).then(must),
    db
      .from("commercial_agreements")
      .select("*")
      .in("request_id", ids)
      .is("superseded_at", null)
      .then(must),
    db.from("terms_acceptances").select("*").in("request_id", ids).then(must),
    db.from("request_responses").select("*").in("request_id", ids).then(must),
    db.from("request_response_attachments").select("*").in("request_id", ids).then(must),
    db.from("project_payment_declarations").select("*").in("request_id", ids).then(must),
    db.from("project_payment_confirmations").select("*").in("request_id", ids).then(must),
    db.from("project_payment_adjustments").select("*").in("request_id", ids).then(must),
    projectIdsFor(db, ids),
  ]);
  const of = <T extends { request_id: string }>(rows: T[], id: string) =>
    rows.filter((x) => x.request_id === id);
  return requests.map((request) =>
    requestFromRows({
      request,
      projectId: projectIds.get(request.id) ?? null,
      proposals: of(proposals, request.id),
      agreement: agreements.find((a) => a.request_id === request.id) ?? null,
      termsAcceptances: of(terms, request.id),
      responses: of(responses, request.id),
      attachments: of(attachments, request.id),
      declarations: of(declarations, request.id),
      confirmations: of(confirmations, request.id),
      adjustments: of(adjustments, request.id),
    }),
  );
}

/** One side's Requests, newest first; their details are kept for this render. */
async function listRequests(
  column: "creative_id" | "client_id",
  userId: string,
): Promise<Request[]> {
  const db = await serverClient();
  const rows = must(
    await db
      .from("requests")
      .select("*")
      .eq(column, userId)
      .order("submitted_at", { ascending: false }),
  );
  const details = loadDetails(db, rows);
  const cached = detailCache();
  rows.forEach((r, i) =>
    cached.set(
      r.id,
      details.then((d) => d[i] ?? null),
    ),
  );
  return (await details).map((d) => d.request);
}

async function getRequestDetail(requestId: string): Promise<RequestDetail | null> {
  const cached = detailCache();
  const hit = cached.get(requestId);
  if (hit) return hit;
  const load = (async () => {
    const db = await serverClient();
    const row = must(await db.from("requests").select("*").eq("id", requestId).maybeSingle());
    return row ? ((await loadDetails(db, [row]))[0] ?? null) : null;
  })();
  cached.set(requestId, load);
  return load;
}

/** Projects with their Request snapshots and agreements, newest first. */
async function loadProjects(
  db: Db,
  /** Leave out for every Project the session may read (Admins). */
  filter?: { column: "creative_id" | "client_id" | "id"; value: string },
): Promise<Project[]> {
  const query = db.from("projects").select("*");
  const rows = must(
    await (filter ? query.eq(filter.column, filter.value) : query).order("started_at", {
      ascending: false,
    }),
  );
  if (rows.length === 0) return [];
  const [requests, agreements] = await Promise.all([
    db
      .from("requests")
      .select("*")
      .in(
        "id",
        rows.map((p) => p.request_id),
      )
      .then(must),
    db
      .from("commercial_agreements")
      .select("*")
      .in(
        "id",
        rows.map((p) => p.agreement_id),
      )
      .then(must),
  ]);
  return rows.flatMap((p) => {
    const request = requests.find((r) => r.id === p.request_id);
    const agreement = agreements.find((a: AgreementRow) => a.id === p.agreement_id);
    return request && agreement ? [projectFromRows(p, request, agreement)] : [];
  });
}

/** Who the Admins are, once per request; empty for anyone who isn't one. */
const adminIds = cache(async (): Promise<Set<string>> => {
  const ids = must(await (await serverClient()).rpc("admin_user_ids"));
  return new Set(ids);
});

/** An account as Admin screens and the viewer see it. */
export function userFromRow(p: Row<"profiles">): User {
  return {
    id: p.id,
    fullName: p.full_name,
    email: p.email,
    phone: p.phone,
    emailVerifiedAt: p.email_verified_at && new Date(p.email_verified_at).toISOString(),
    phoneVerifiedAt: p.phone_verified_at && new Date(p.phone_verified_at).toISOString(),
    accountStatus: p.account_status,
    // Only Creatives have a profile image; it's on their Creative profile (D-060).
    avatarUrl: null,
    createdAt: new Date(p.created_at).toISOString(),
  };
}

function billingEventFromRow(e: Row<"subscription_billing_events">) {
  return {
    id: e.id,
    subscriptionId: e.subscription_id,
    type: e.type,
    publishedServiceLimit: e.published_service_limit,
    amountMinor: e.amount_minor === null ? null : BigInt(e.amount_minor),
    paystackReference: e.paystack_reference,
    occurredAt: e.occurred_at,
  };
}

export function createSupabaseRepositories(): Repositories {
  const db = publicClient;
  return {
    ...fixtures,

    files: {
      // Read as the viewer: row level security returns only files they may see
      // (D-018): their own, and those of Requests they take part in.
      async describe(ids) {
        const wanted = [...new Set(ids)].filter((id) => UUID.test(id)).slice(0, 500);
        if (wanted.length === 0) return {};
        const db = await serverClient();
        const viewer = (await db.auth.getClaims()).data?.claims?.sub ?? null;
        const rows = must(
          await db
            .from("assets")
            .select("id, owner_id, original_filename, size_bytes, security_status, block_reason")
            .in("id", wanted),
        );
        return Object.fromEntries(
          rows.map((f): [string, FileSummary] => {
            const blocked = f.security_status === "BLOCKED";
            return [
              f.id,
              {
                name: f.original_filename,
                sizeBytes: Number(f.size_bytes),
                status:
                  f.security_status === "CLEAN" ? "READY" : blocked ? "UNAVAILABLE" : "PROCESSING",
                // Only the uploader learns why (D-062).
                ...(blocked && viewer !== null && f.owner_id === viewer
                  ? {
                      blockedBecause:
                        f.block_reason === "VIRUS" || f.block_reason === "UNSCANNABLE"
                          ? f.block_reason
                          : "OTHER",
                    }
                  : {}),
              },
            ];
          }),
        );
      },
    },

    creatives: {
      ...fixtures.creatives,
      async getByUserId(userId) {
        if (!UUID.test(userId)) return fixtures.creatives.getByUserId(userId);
        // Their own profile, or anyone's for an Admin (row level security).
        const own = await serverClient();
        const row = must(
          await own.from("creative_profiles").select("*").eq("user_id", userId).maybeSingle(),
        );
        return row ? loadCreative(own, row) : null;
      },
      async getPublicByUsername(username) {
        // Row level security returns only Creatives whose account is active.
        const row = must(
          await db()
            .from("creative_profiles")
            .select("*")
            .eq("username", username.trim().toLowerCase())
            .maybeSingle(),
        );
        if (!row) return null;
        return { creative: await loadCreative(db(), row), accountStatus: "ACTIVE" };
      },
      async findMoved(username, slug) {
        const rows = must(
          await db().rpc("moved_public_path", {
            p_username: username.slice(0, 64),
            ...(slug ? { p_slug: slug.slice(0, 100) } : {}),
          }),
        );
        const row = rows?.[0];
        return row ? { username: row.username, slug: row.slug } : null;
      },
      async listPaymentMethods(creativeId) {
        // Sample Creatives still come from fixtures until 8e-2 is done.
        if (!UUID.test(creativeId)) return fixtures.creatives.listPaymentMethods(creativeId);
        // Read with the signed-in session: row level security returns only the
        // Creative's own methods, so nobody else's instructions can leak.
        const rows = must(
          await (
            await serverClient()
          )
            .from("creative_payment_methods")
            .select("id, creative_id, type, label, instructions, active")
            .eq("creative_id", creativeId)
            .order("created_at")
            .order("id"),
        );
        return rows.map((m) => ({
          id: m.id,
          creativeId: m.creative_id,
          type: m.type,
          label: m.label,
          instructions: m.instructions,
          active: m.active,
        }));
      },
    },

    services: {
      ...fixtures.services,
      async listPublicByCreative(creativeId) {
        if (!UUID.test(creativeId)) return [];
        const rows = must(
          await db()
            .from("services")
            .select("*")
            .eq("creative_id", creativeId)
            .in("lifecycle", ["PUBLISHED", "UNAVAILABLE"])
            .eq("moderation", "NORMAL")
            .order("display_order"),
        );
        return loadServices(db(), rows);
      },
      async getBySlug(creativeId, slug) {
        if (!UUID.test(creativeId)) return null;
        const row = must(
          await db()
            .from("services")
            .select("*")
            .eq("creative_id", creativeId)
            .eq("slug", slug)
            .maybeSingle(),
        );
        return row ? ((await loadServices(db(), [row]))[0] ?? null) : null;
      },
      async listByCreative(creativeId) {
        if (!UUID.test(creativeId)) return fixtures.services.listByCreative(creativeId);
        // The Creative's own Services, Drafts included: row level security
        // returns them only to their owner.
        const own = await serverClient();
        const rows = must(
          await own
            .from("services")
            .select("*")
            .eq("creative_id", creativeId)
            .order("display_order")
            .order("created_at"),
        );
        const [services, copies] = await Promise.all([
          loadServices(own, rows),
          workingCopies(
            own,
            rows.filter((r) => r.lifecycle === "DRAFT").map((r) => r.id),
          ),
        ]);
        // A Draft is shown as its working copy, which holds what the Creative typed.
        return services.map((s) => {
          const doc = copies.get(s.id);
          return doc ? asStored(doc.service, s, doc.updatedAt) : s;
        });
      },
      async getForBuilder(creativeId, serviceId) {
        if (!UUID.test(serviceId)) return fixtures.services.getForBuilder(creativeId, serviceId);
        const own = await serverClient();
        const row = must(
          await own
            .from("services")
            .select("*")
            .eq("id", serviceId)
            .eq("creative_id", creativeId)
            .maybeSingle(),
        );
        if (!row) return null;
        const [[live], copies] = await Promise.all([
          loadServices(own, [row]),
          workingCopies(own, [serviceId]),
        ]);
        const doc = copies.get(serviceId);
        return {
          live: live!,
          workingCopy: doc ? asStored(doc.service, live!, doc.updatedAt) : null,
        };
      },
      async listCategories() {
        const rows = must(
          await db()
            .from("service_categories")
            .select("id, name, display_order, active")
            .eq("active", true)
            .order("display_order"),
        );
        return rows.map((c) => ({
          id: c.id,
          name: c.name,
          displayOrder: c.display_order,
          active: c.active,
        }));
      },
      async getById(serviceId) {
        // Requests made in this browser can still point at fixture Services (8e-2).
        if (!UUID.test(serviceId)) return fixtures.services.getById(serviceId);
        const row = must(await db().from("services").select("*").eq("id", serviceId).maybeSingle());
        return row ? ((await loadServices(db(), [row]))[0] ?? null) : null;
      },
    },

    users: {
      ...fixtures.users,
      async namesFor(userIds) {
        const real = userIds.filter((id) => UUID.test(id));
        const sample = await fixtures.users.namesFor(userIds.filter((id) => !UUID.test(id)));
        if (real.length === 0) return sample;
        // Names only, and only for people who share a Request with this person.
        const rows = must(
          await (await serverClient()).rpc("counterpart_names", { p_ids: [...new Set(real)] }),
        );
        return {
          ...sample,
          ...Object.fromEntries(
            rows.map((r) => [r.id, { fullName: r.full_name, displayName: r.display_name }]),
          ),
        };
      },
      async emailPreferences(userId) {
        if (!UUID.test(userId)) return fixtures.users.emailPreferences(userId);
        const rows = must(
          await (
            await serverClient()
          )
            .from("notification_email_preferences")
            .select("event_type, email_enabled")
            .eq("user_id", userId),
        );
        return Object.fromEntries(rows.map((r) => [r.event_type, r.email_enabled]));
      },
    },

    notifications: {
      async listForUser(userId) {
        if (!UUID.test(userId)) return fixtures.notifications.listForUser(userId);
        // Owner-only (docs/03): row level security returns only this person's.
        const rows = must(
          await (
            await serverClient()
          )
            .from("notifications")
            .select("*")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(200),
        );
        return rows.map((n) => ({
          id: n.id,
          userId: n.user_id,
          type: n.type,
          entityType: n.entity_type,
          entityId: n.entity_id,
          title: n.title,
          body: n.body,
          href: n.href,
          readAt: n.read_at,
          createdAt: n.created_at,
        }));
      },
      async unreadCount(userId) {
        if (!UUID.test(userId)) return fixtures.notifications.unreadCount(userId);
        const { count, error } = await (
          await serverClient()
        )
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .is("read_at", null);
        if (error) throw new Error(error.message);
        return count ?? 0;
      },
    },

    requests: {
      async listForCreative(creativeId) {
        if (!UUID.test(creativeId)) return fixtures.requests.listForCreative(creativeId);
        return listRequests("creative_id", creativeId);
      },
      async listForClient(clientId) {
        if (!UUID.test(clientId)) return fixtures.requests.listForClient(clientId);
        return listRequests("client_id", clientId);
      },
      async getDetail(requestId) {
        if (!UUID.test(requestId)) return fixtures.requests.getDetail(requestId);
        return getRequestDetail(requestId);
      },
      async paymentMethodsForClient(requestId) {
        if (!UUID.test(requestId)) return fixtures.requests.paymentMethodsForClient(requestId);
        // PAY-003: the database returns them only to this Request's Client, at the payment stage.
        const rows = must(
          await (await serverClient()).rpc("request_payment_methods", { p_request: requestId }),
        );
        return rows.map((m) => ({
          id: m.id,
          creativeId: m.creative_id,
          type: m.type,
          label: m.label,
          instructions: m.instructions,
          active: true,
        }));
      },
    },

    projects: {
      async listForCreative(creativeId) {
        if (!UUID.test(creativeId)) return fixtures.projects.listForCreative(creativeId);
        return loadProjects(await serverClient(), { column: "creative_id", value: creativeId });
      },
      async listForClient(clientId) {
        if (!UUID.test(clientId)) return fixtures.projects.listForClient(clientId);
        return loadProjects(await serverClient(), { column: "client_id", value: clientId });
      },
      async getById(projectId) {
        if (!UUID.test(projectId)) return fixtures.projects.getById(projectId);
        const found = await loadProjects(await serverClient(), { column: "id", value: projectId });
        return found[0] ?? null;
      },
    },

    admin: {
      // Every read goes through the Admin's own session: row level security
      // returns all rows only to Admins, and nothing extra to anyone else.
      async isAdmin(userId) {
        if (!UUID.test(userId)) return fixtures.admin.isAdmin(userId);
        return (await adminIds()).has(userId);
      },
      async listUsers() {
        const rows = must(
          await (
            await serverClient()
          )
            .from("profiles")
            .select("*")
            .order("created_at", { ascending: false }),
        );
        return rows.map(userFromRow);
      },
      async listServices() {
        const own = await serverClient();
        const rows = must(await own.from("services").select("*").order("updated_at"));
        return loadServices(own, rows);
      },
      async listCategories() {
        const rows = must(
          await (
            await serverClient()
          )
            .from("service_categories")
            .select("*")
            .order("display_order"),
        );
        return rows.map((c) => ({
          id: c.id,
          name: c.name,
          displayOrder: c.display_order,
          active: c.active,
        }));
      },
      async listRequests() {
        const own = await serverClient();
        const [rows, projects] = await Promise.all([
          own.from("requests").select("*").order("submitted_at", { ascending: false }).then(must),
          own.from("projects").select("id, request_id").then(must),
        ]);
        const projectOf = new Map(projects.map((p) => [p.request_id, p.id]));
        return rows.map((r) => requestFromRow(r, projectOf.get(r.id) ?? null));
      },
      async listProjects() {
        return loadProjects(await serverClient());
      },
      async listSubscriptions() {
        const rows = must(await (await serverClient()).from("creative_subscriptions").select("*"));
        return rows.map(toSubscription);
      },
      async listBillingEvents() {
        const rows = must(
          await (
            await serverClient()
          )
            .from("subscription_billing_events")
            .select("*")
            .order("occurred_at", { ascending: false }),
        );
        return rows.map(billingEventFromRow);
      },
      async listCapacityPriceRecords() {
        const rows = must(
          await (await serverClient()).from("capacity_prices").select("*").order("effective_from"),
        );
        return rows.map((r) => ({
          id: r.id,
          publishedServiceLimit: r.published_service_limit,
          market: r.market,
          amountMinor: BigInt(r.amount_minor),
          effectiveFrom: r.effective_from,
          effectiveUntil: r.effective_until,
        }));
      },
      async listAuditEvents() {
        const rows = must(
          await (
            await serverClient()
          )
            .from("audit_events")
            .select("*")
            .order("occurred_at", { ascending: false })
            .limit(1000),
        );
        return rows.map((e) => ({
          id: e.id,
          actorUserId: e.actor_id,
          actorRole: e.actor_role,
          action: e.action,
          entityType: e.entity_type,
          entityId: e.entity_id,
          previousState: e.previous_state,
          newState: e.new_state,
          reason: e.reason,
          occurredAt: e.occurred_at,
        }));
      },
      async getInsights(days) {
        // The function checks the caller is an Admin and returns totals only.
        const data = must(await (await serverClient()).rpc("admin_insights", { p_days: days }));
        return data as unknown as InsightsData;
      },
    },

    subscriptions: {
      ...fixtures.subscriptions,
      async getForCreative(creativeId) {
        if (!UUID.test(creativeId)) return fixtures.subscriptions.getForCreative(creativeId);
        // Platform billing record, readable only by its Creative (8d-1).
        const row = must(
          await (
            await serverClient()
          )
            .from("creative_subscriptions")
            .select("*")
            .eq("creative_id", creativeId)
            .maybeSingle(),
        );
        return row ? toSubscription(row) : null;
      },
      async listBillingEvents(subscriptionId) {
        if (!UUID.test(subscriptionId))
          return fixtures.subscriptions.listBillingEvents(subscriptionId);
        // Readable only by the subscription's Creative (and Admins).
        const rows = must(
          await (
            await serverClient()
          )
            .from("subscription_billing_events")
            .select("*")
            .eq("subscription_id", subscriptionId)
            .order("occurred_at", { ascending: false }),
        );
        return rows.map(billingEventFromRow);
      },
      async getCheckout(creativeId, reference) {
        if (!UUID.test(creativeId)) return null;
        // Readable only by its Creative (and Admins).
        const db = await serverClient();
        const row = must<Row<"subscription_checkouts"> | null>(
          await db
            .from("subscription_checkouts")
            .select("*")
            .eq("creative_id", creativeId)
            .eq("reference", reference)
            .maybeSingle(),
        );
        return row
          ? {
              reference: row.reference,
              status: row.status,
              reason: row.reason,
              publishedServiceLimit: row.published_service_limit,
              amountMinor: big(row.amount_minor),
              currency: row.currency === "USD" ? "USD" : "NGN",
              createdAt: iso(row.created_at),
            }
          : null;
      },
    },
  };
}
