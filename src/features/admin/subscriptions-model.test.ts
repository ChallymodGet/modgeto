import { describe, expect, it } from "vitest";
import { capacityPrice } from "@/lib/domain";
import { billingEvents, capacityPrices, subscriptions } from "@/lib/fixtures";
import {
  type SubscriptionRow,
  inBillingGroup,
  inSubscriptionGroup,
  pricePeriods,
  priceTable,
  searchSubscriptions,
} from "./subscriptions-model";

const NOW = "2026-12-04T00:00:00.000Z";

describe("Admin Capacity Pricing (D-001, D-046)", () => {
  const table = priceTable(capacityPrices, NOW);

  it("shows exactly the approved D-001 prices for 1 to 10 Services", () => {
    expect(table.map((r) => r.limit)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const row of table) {
      expect(row.NG).toBe(capacityPrice(row.limit, "NG").amountMinor);
      expect(row.INTL).toBe(capacityPrice(row.limit, "INTL").amountMinor);
    }
  });

  it("marks only the two intended discount points, never flattening them", () => {
    expect(table.filter((r) => r.discount).map((r) => r.limit)).toEqual([5, 10]);
    expect(table[4].NG! < table[3].NG!).toBe(true);
    expect(table[9].INTL! < table[8].INTL!).toBe(true);
  });

  it("shows nothing for a date before any price was in effect", () => {
    expect(priceTable(capacityPrices, "2020-01-01T00:00:00.000Z").every((r) => r.NG === null)).toBe(
      true,
    );
  });

  it("groups records into effective-dated periods", () => {
    const later = capacityPrices.map((r) => ({
      ...r,
      id: `${r.id}-v2`,
      effectiveFrom: "2027-01-01T00:00:00.000Z",
    }));
    const closed = capacityPrices.map((r) => ({
      ...r,
      effectiveUntil: "2027-01-01T00:00:00.000Z",
    }));
    const periods = pricePeriods([...closed, ...later], NOW);
    expect(periods).toHaveLength(2);
    expect(periods[0]).toMatchObject({ effectiveFrom: "2027-01-01T00:00:00.000Z", current: false });
    expect(periods[1]).toMatchObject({ rows: 20, current: true });
  });
});

describe("Admin Subscription groups and search (docs/04 §30)", () => {
  it("groups by status and searches by name, username or email", () => {
    expect(
      subscriptions.filter((s) => inSubscriptionGroup(s, "PAST_DUE")).map((s) => s.id),
    ).toEqual(["sub-mira"]);
    expect(subscriptions.every((s) => inSubscriptionGroup(s, "ALL"))).toBe(true);
    const rows: SubscriptionRow[] = subscriptions.map((s) => ({
      subscription: s,
      name: s.creativeId === "u-ada" ? "Ada Okafor" : "Someone",
      username: s.creativeId === "u-ada" ? "ada" : null,
      email: `${s.creativeId}@example.com`,
      servicesUsed: 1,
    }));
    expect(searchSubscriptions(rows, "ADA").map((r) => r.subscription.id)).toEqual(["sub-ada"]);
    expect(searchSubscriptions(rows, "u-mira@").map((r) => r.subscription.id)).toEqual([
      "sub-mira",
    ]);
    expect(searchSubscriptions(rows, " ")).toHaveLength(rows.length);
  });

  it("splits billing events into payments, failures and changes", () => {
    for (const e of billingEvents) {
      const hits = (["PAYMENTS", "FAILED", "CHANGES"] as const).filter((g) => inBillingGroup(e, g));
      expect(hits).toHaveLength(1);
    }
    expect(billingEvents.filter((e) => inBillingGroup(e, "FAILED")).length).toBeGreaterThan(0);
  });
});
