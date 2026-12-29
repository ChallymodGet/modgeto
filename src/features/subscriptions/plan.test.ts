import { describe, expect, it } from "vitest";
import { services, subscriptions } from "@/lib/fixtures";
import type { Result } from "@/lib/domain";
import type { Subscription } from "@/types";
import {
  type ChangePlan,
  cancelScheduledChange,
  confirmPayment,
  currentCapacity,
  planChange,
  schedulePlanDowngrade,
  servicesToReactivate,
} from "./plan";

const sub = (creativeId: string) =>
  structuredClone(subscriptions.find((s) => s.creativeId === creativeId)!) as Subscription;
const svc = (creativeId: string) =>
  services
    .filter((s) => s.creativeId === creativeId)
    .map((s) => ({ id: s.id, lifecycle: s.lifecycle, publishedAt: s.publishedAt }));
const now = "2026-12-03T10:00:00.000Z";
let n = 0;
const newId = (p: string) => `${p}-${++n}`;
const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
};
const pay = (plan: ChangePlan) => {
  if (plan.kind !== "PAY") throw new Error(`expected PAY, got ${plan.kind}`);
  return plan;
};

describe("planChange (D-001, D-015)", () => {
  it("charges the full new monthly price now for an upgrade", () => {
    const plan = pay(
      planChange({ subscription: sub("u-ada"), services: svc("u-ada"), target: 10, market: "NG" }),
    );
    expect(plan).toMatchObject({ reason: "UPGRADE", target: 10 });
    expect(plan.price.amountMinor).toBe(1_200_000n);
  });

  it("keeps both discount points: 5 costs less than 4, 10 less than 9", () => {
    const price = (t: number) =>
      pay(planChange({ subscription: null, services: [], target: t, market: "INTL" })).price
        .amountMinor;
    expect(price(5)).toBeLessThan(price(4));
    expect(price(10)).toBeLessThan(price(9));
  });

  it("schedules a downgrade for the period end, with D-016's default choice", () => {
    const ada = sub("u-ada");
    const plan = planChange({ subscription: ada, services: svc("u-ada"), target: 2, market: "NG" });
    if (plan.kind !== "DOWNGRADE") throw new Error(plan.kind);
    expect(plan.effectiveAt).toBe(ada.currentPeriodEnd);
    expect(plan.needsAllocation).toBe(true);
    expect(plan.defaultKeep).toHaveLength(2);
  });

  it("treats paying again after expiry as a renewal that brings Services back (SUB-007)", () => {
    const plan = pay(
      planChange({
        subscription: sub("u-sola"),
        services: svc("u-sola"),
        target: 3,
        market: "INTL",
      }),
    );
    expect(plan.reason).toBe("RENEW");
  });

  it("does nothing when the capacity doesn't change", () => {
    expect(
      planChange({ subscription: sub("u-ada"), services: svc("u-ada"), target: 5, market: "NG" })
        .kind,
    ).toBe("NONE");
    expect(
      planChange({
        subscription: sub("u-tunde"),
        services: svc("u-tunde"),
        target: 1,
        market: "NG",
      }).kind,
    ).toBe("NONE");
  });

  it("uses the capacity in force: 1 after expiry, the paid limit during past-due grace", () => {
    expect(currentCapacity(sub("u-sola"))).toBe(1);
    expect(currentCapacity(sub("u-mira"))).toBe(sub("u-mira").publishedServiceLimit);
    expect(currentCapacity(null)).toBe(1);
  });
});

describe("reactivation (SUB-007)", () => {
  const list = [
    { id: "live", lifecycle: "PUBLISHED" as const, publishedAt: "2026-01-01T00:00:00.000Z" },
    {
      id: "older",
      lifecycle: "SUBSCRIPTION_INACTIVE" as const,
      publishedAt: "2026-02-01T00:00:00.000Z",
    },
    {
      id: "newer",
      lifecycle: "SUBSCRIPTION_INACTIVE" as const,
      publishedAt: "2026-03-01T00:00:00.000Z",
    },
    { id: "draft", lifecycle: "DRAFT" as const, publishedAt: null },
  ];
  it("fills spare slots earliest-published first, and skips Services that can't publish", () => {
    expect(servicesToReactivate(list, 2)).toEqual(["older"]);
    expect(servicesToReactivate(list, 5)).toEqual(["older", "newer"]);
    expect(servicesToReactivate(list, 5, (id) => id !== "older")).toEqual(["newer"]);
    expect(servicesToReactivate(list, 1)).toEqual([]);
  });
});

describe("confirmPayment and downgrades", () => {
  it("activates only on confirmation, starting a new monthly cycle and choosing the market once (D-014)", () => {
    const plan = pay(
      planChange({
        subscription: sub("u-tunde"),
        services: svc("u-tunde"),
        target: 3,
        market: "NG",
      }),
    );
    const { subscription, event } = value(
      confirmPayment({
        subscription: sub("u-tunde"),
        creativeId: "u-tunde",
        plan,
        now,
        reference: "ref_test",
        newId,
      }),
    );
    expect(subscription).toMatchObject({
      status: "ACTIVE",
      market: "NG",
      publishedServiceLimit: 3,
      currentPeriodStart: now,
      currentPeriodEnd: "2027-01-03T10:00:00.000Z",
      scheduledServiceLimit: null,
    });
    expect(event).toMatchObject({
      type: "SUBSCRIPTION_CREATED",
      amountMinor: 400_000n,
      paystackReference: "ref_test",
    });
  });

  it("never changes an existing market", () => {
    const plan = pay(
      planChange({ subscription: sub("u-sola"), services: svc("u-sola"), target: 5, market: "NG" }),
    );
    expect(
      value(
        confirmPayment({
          subscription: sub("u-sola"),
          creativeId: "u-sola",
          plan,
          now,
          reference: "r",
          newId,
        }),
      ).subscription.market,
    ).toBe("INTL");
  });

  it("recovers a past-due payment at the same capacity, paying for the missed period (docs/03 §76)", () => {
    const mira = sub("u-mira");
    const plan = pay(
      planChange({
        subscription: mira,
        services: svc("u-mira"),
        target: mira.publishedServiceLimit,
        market: "INTL",
      }),
    );
    expect(plan.reason).toBe("RECOVER");
    const { subscription, event } = value(
      confirmPayment({
        subscription: mira,
        creativeId: "u-mira",
        plan,
        now,
        reference: "r",
        newId,
      }),
    );
    expect(subscription).toMatchObject({
      status: "ACTIVE",
      publishedServiceLimit: mira.publishedServiceLimit,
      pastDueSince: null,
      currentPeriodStart: mira.currentPeriodEnd,
    });
    expect(event.type).toBe("PAYMENT_SUCCEEDED");
  });

  it("renews on the cycle's day after a short month (D-077)", () => {
    const tunde = sub("u-tunde");
    const first = value(
      confirmPayment({
        subscription: tunde,
        creativeId: "u-tunde",
        plan: pay(
          planChange({ subscription: tunde, services: svc("u-tunde"), target: 3, market: "NG" }),
        ),
        now: "2027-01-31T09:00:00.000Z",
        reference: "r1",
        newId,
      }),
    ).subscription;
    expect(first).toMatchObject({
      currentPeriodEnd: "2027-02-28T09:00:00.000Z",
      billingAnchorDay: 31,
    });

    const overdue: Subscription = {
      ...first,
      status: "PAST_DUE",
      pastDueSince: first.currentPeriodEnd,
    };
    const plan = pay(
      planChange({ subscription: overdue, services: svc("u-tunde"), target: 3, market: "NG" }),
    );
    expect(plan.reason).toBe("RECOVER");
    expect(
      value(
        confirmPayment({
          subscription: overdue,
          creativeId: "u-tunde",
          plan,
          now: "2027-03-02T10:00:00.000Z",
          reference: "r2",
          newId,
        }),
      ).subscription,
    ).toMatchObject({
      currentPeriodStart: "2027-02-28T09:00:00.000Z",
      currentPeriodEnd: "2027-03-31T09:00:00.000Z",
      billingAnchorDay: 31,
    });
  });

  it("asks a past-due Creative to recover before changing capacity", () => {
    const mira = sub("u-mira");
    for (const target of [1, mira.publishedServiceLimit + 1]) {
      expect(
        planChange({ subscription: mira, services: svc("u-mira"), target, market: "INTL" }).kind,
      ).toBe("RECOVER_FIRST");
    }
  });

  it("refuses an upgrade payment while past due, through the domain rules", () => {
    const mira = sub("u-mira");
    const result = confirmPayment({
      subscription: mira,
      creativeId: "u-mira",
      plan: {
        kind: "PAY",
        reason: "UPGRADE",
        target: 5,
        market: "INTL",
        price: pay(planChange({ subscription: null, services: [], target: 5, market: "INTL" }))
          .price,
        reactivate: [],
      },
      now,
      reference: "r",
      newId,
    });
    expect(result.ok).toBe(false);
  });

  it("schedules a downgrade, and down to 1 ends the paid subscription at period end", () => {
    const ada = sub("u-ada");
    const plan = planChange({ subscription: ada, services: svc("u-ada"), target: 1, market: "NG" });
    if (plan.kind !== "DOWNGRADE") throw new Error(plan.kind);
    const { subscription, event } = value(
      schedulePlanDowngrade({ subscription: ada, plan, now, newId }),
    );
    expect(subscription).toMatchObject({
      scheduledServiceLimit: 1,
      cancelAtPeriodEnd: true,
      status: "ACTIVE",
    });
    expect(event.type).toBe("SUBSCRIPTION_CANCELLED");
    expect(cancelScheduledChange(subscription, now)).toMatchObject({
      scheduledServiceLimit: null,
      cancelAtPeriodEnd: false,
    });
  });
});
