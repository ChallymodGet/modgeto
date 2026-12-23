/**
 * Builds supabase/seed.sql from the typed fixtures, so the local database shows
 * the same people and Services as the fixture screens (owner's choice,
 * 10 Dec 2026). Local development only; never run against production.
 *
 * Fixture ids such as "u-ada" become fixed UUIDs (fixtureUuid). Ids inside a
 * Service (packages, questions, choices) are scoped to that Service. Requests
 * and Projects (8e-2c) keep their snapshots exactly as the fixtures built them.
 * Regenerate with `pnpm db:seed`.
 */
import { createHash } from "node:crypto";
import { byDisplayOrder } from "@/lib/collections";
import * as data from "@/lib/fixtures";
import type { Service } from "@/types";
import { REQUEST_TABLES, type RequestIds, requestRows } from "./request-rows";
import {
  SERVICE_CHILD_TABLES,
  type ServiceIds,
  serviceChildRows,
  serviceContentRow,
  type RowValue,
} from "./service-rows";

/** A fixed, valid UUID (version 5 layout) for a fixture key. */
export function fixtureUuid(key: string): string {
  const h = createHash("sha1").update(`modgeto-fixture:${key}`).digest("hex");
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Keys for ids that are only unique inside one Service. */
export const serviceKey = (serviceId: string, ...ids: string[]) => [serviceId, ...ids].join("/");

type Value = RowValue;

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

function serviceSql(s: Service): string {
  const sid = fixtureUuid(s.id);
  const ids: ServiceIds = {
    service: sid,
    creative: fixtureUuid(s.creativeId),
    child: (...keys) => fixtureUuid(serviceKey(s.id, ...keys)),
    category: (c) => fixtureUuid(c),
    paymentMethod: (m) => fixtureUuid(m),
  };
  const out: string[] = [
    insert("services", [
      {
        id: sid,
        creative_id: ids.creative,
        ...serviceContentRow(s, ids),
        terms_version: s.terms.version,
        terms_updated_at: s.terms.updatedAt,
        lifecycle: s.lifecycle,
        moderation: s.moderation,
        display_order: s.displayOrder,
        created_at: s.createdAt,
        updated_at: s.updatedAt,
        published_at: s.publishedAt,
      },
    ]),
  ];
  const children = serviceChildRows(s, ids);
  for (const table of SERVICE_CHILD_TABLES) out.push(insert(table, children[table]));
  return out.filter(Boolean).join("");
}

export function buildSeedSql(): string {
  const out: string[] = [
    "-- Local development seed only. Never run against production.\n",
    "-- GENERATED from src/lib/fixtures by src/lib/db/seed-from-fixtures.ts.\n",
    "-- Do not edit by hand: change the fixtures and run `pnpm db:seed`.\n\n",
    // The sample history is loaded as is: no notifications, emails, audit or
    // analytics events are raised for it (D-063).
    "select set_config('modgeto.seeding', 'on', false);\n\n",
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
  for (const s of [...data.services].sort(byDisplayOrder)) {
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

  out.push("\n-- Requests and Projects (8e-2c): one per reachable status.\n");
  const ids: RequestIds = {
    record: fixtureUuid,
    user: fixtureUuid,
    service: fixtureUuid,
    paymentMethod: fixtureUuid,
  };
  for (const detail of data.requestDetails) {
    const project = data.projects.find((p) => p.requestId === detail.request.id) ?? null;
    const rows = requestRows(detail, project, ids);
    out.push(`\n-- ${detail.request.reference} ${detail.request.title}\n`);
    for (const table of REQUEST_TABLES) out.push(insert(table, rows[table]));
  }
  const last = Math.max(...data.requestDetails.map((d) => Number(d.request.reference.slice(3))));
  out.push(
    "\n-- New Requests take references after the sample ones.\n",
    `select setval('public.request_reference_seq', ${last});\n`,
  );

  out.push("\n-- Billing history (8e-2d).\n");
  out.push(
    insert(
      "subscription_billing_events",
      data.billingEvents.map((e) => {
        const market = data.subscriptions.find((s) => s.id === e.subscriptionId)?.market;
        return {
          id: fixtureUuid(e.id),
          subscription_id: fixtureUuid(e.subscriptionId),
          type: e.type,
          published_service_limit: e.publishedServiceLimit,
          amount_minor: e.amountMinor,
          currency: e.amountMinor === null ? null : market === "NG" ? "NGN" : "USD",
          paystack_reference: e.paystackReference,
          occurred_at: e.occurredAt,
        };
      }),
    ),
  );

  out.push("\n-- Notifications (8e-2d); links point at the seeded Requests.\n");
  out.push(
    insert(
      "notifications",
      data.notifications.map((n) => ({
        id: fixtureUuid(n.id),
        user_id: fixtureUuid(n.userId),
        type: n.type,
        entity_type: n.entityType,
        entity_id: fixtureUuid(n.entityId),
        title: n.title,
        body: n.body,
        href: n.href.replace(/[^/]+$/, (last) => fixtureUuid(last)),
        read_at: n.readAt,
        created_at: n.createdAt,
      })),
    ),
  );
  return out.join("");
}
