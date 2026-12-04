/**
 * Admin Subscriptions, Billing Events and Capacity Pricing read model
 * (docs/04 §30, docs/05 §30, D-001, D-014, D-015, D-046). Platform
 * subscription billing only; never mixed with Client Project payments.
 * Everything here is read-only in V1.
 */
import { MAX_CAPACITY, MIN_CAPACITY, type Market } from "@/lib/domain";
import type {
  BillingEventType,
  CapacityPriceRecord,
  Subscription,
  SubscriptionBillingEvent,
} from "@/types";

export type SubscriptionRow = {
  subscription: Subscription;
  name: string;
  username: string | null;
  email: string;
  /** Services using capacity now: Published and Unavailable (docs/03 §59). */
  servicesUsed: number;
};

export type SubscriptionGroup = "ALL" | "ACTIVE" | "PAST_DUE" | "EXPIRED";

export const SUBSCRIPTION_GROUP_LABELS: Record<SubscriptionGroup, string> = {
  ALL: "All",
  ACTIVE: "Active",
  PAST_DUE: "Past due",
  EXPIRED: "Expired",
};

export const SUBSCRIPTION_GROUP_SLUGS: Record<SubscriptionGroup, string> = {
  ALL: "all",
  ACTIVE: "active",
  PAST_DUE: "past-due",
  EXPIRED: "expired",
};

export function inSubscriptionGroup(s: Pick<Subscription, "status">, g: SubscriptionGroup) {
  return g === "ALL" || s.status === g;
}

export function searchSubscriptions(rows: SubscriptionRow[], query: string): SubscriptionRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((r) =>
    [r.name, r.username, r.email].some((v) => v?.toLowerCase().includes(q)),
  );
}

/** "1 Service", "5 Services". */
export function servicesCount(n: number): string {
  return `${n} ${n === 1 ? "Service" : "Services"}`;
}

export const MARKET_WORDS: Record<Market, string> = {
  NG: "Nigeria (NGN)",
  INTL: "International (USD)",
};

export const BILLING_EVENT_WORDS: Record<BillingEventType, string> = {
  SUBSCRIPTION_CREATED: "Subscription started",
  PAYMENT_SUCCEEDED: "Payment received",
  PAYMENT_FAILED: "Payment failed",
  SUBSCRIPTION_UPGRADED: "Capacity increased",
  DOWNGRADE_SCHEDULED: "Decrease scheduled",
  SUBSCRIPTION_EXPIRED: "Subscription expired",
  SUBSCRIPTION_CANCELLED: "Subscription cancelled",
};

export type BillingGroup = "ALL" | "PAYMENTS" | "FAILED" | "CHANGES";

export const BILLING_GROUP_LABELS: Record<BillingGroup, string> = {
  ALL: "All",
  PAYMENTS: "Payments",
  FAILED: "Failed payments",
  CHANGES: "Changes",
};

export const BILLING_GROUP_SLUGS: Record<BillingGroup, string> = {
  ALL: "all",
  PAYMENTS: "payments",
  FAILED: "failed",
  CHANGES: "changes",
};

export function inBillingGroup(e: Pick<SubscriptionBillingEvent, "type">, g: BillingGroup) {
  switch (g) {
    case "ALL":
      return true;
    case "PAYMENTS":
      return e.type === "PAYMENT_SUCCEEDED";
    case "FAILED":
      return e.type === "PAYMENT_FAILED";
    case "CHANGES":
      return e.type !== "PAYMENT_SUCCEEDED" && e.type !== "PAYMENT_FAILED";
  }
}

export type PriceRow = {
  limit: number;
  NG: bigint | null;
  INTL: bigint | null;
  /** Cheaper than one Service fewer in both markets: an intended D-001 discount point. */
  discount: boolean;
};

/** The prices in effect at `at`, one row per capacity from 1 to 10. */
export function priceTable(records: CapacityPriceRecord[], at: string): PriceRow[] {
  const current = (limit: number, market: Market) =>
    records.find(
      (r) =>
        r.publishedServiceLimit === limit &&
        r.market === market &&
        r.effectiveFrom <= at &&
        (r.effectiveUntil === null || r.effectiveUntil > at),
    )?.amountMinor ?? null;
  const rows: PriceRow[] = [];
  for (let limit = MIN_CAPACITY; limit <= MAX_CAPACITY; limit++) {
    const prev = rows.at(-1);
    const NG = current(limit, "NG");
    const INTL = current(limit, "INTL");
    const cheaper = (now: bigint | null, before: bigint | null | undefined) =>
      now !== null && before != null && now < before;
    rows.push({
      limit,
      NG,
      INTL,
      discount: !!prev && cheaper(NG, prev.NG) && cheaper(INTL, prev.INTL),
    });
  }
  return rows;
}

export type PricePeriod = {
  effectiveFrom: string;
  effectiveUntil: string | null;
  rows: number;
  current: boolean;
};

/** Effective-dated price periods, newest first. Rows are added, never rewritten. */
export function pricePeriods(records: CapacityPriceRecord[], at: string): PricePeriod[] {
  const byStart = new Map<string, CapacityPriceRecord[]>();
  for (const r of records)
    byStart.set(r.effectiveFrom, [...(byStart.get(r.effectiveFrom) ?? []), r]);
  return [...byStart.entries()]
    .map(([effectiveFrom, rows]) => {
      const until = rows.every((r) => r.effectiveUntil === rows[0].effectiveUntil)
        ? rows[0].effectiveUntil
        : null;
      return {
        effectiveFrom,
        effectiveUntil: until,
        rows: rows.length,
        current: effectiveFrom <= at && (until === null || until > at),
      };
    })
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
}
