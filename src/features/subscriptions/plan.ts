/**
 * Capacity changes (docs/06 §69–72, docs/05 §50–53, PRD SUB-003–008,
 * D-001, D-014–D-016). Pure, so what a change means, what it costs and which
 * Services it touches are tested before any Paystack call exists (Phase 12).
 */
import {
  type Market,
  type Money,
  type ServiceLifecycle,
  allocateCapacity,
  capacityPrice,
  effectiveCapacity,
  usedCapacity,
} from "@/lib/domain";
import type { Subscription, SubscriptionBillingEvent } from "@/types";

export type PlanService = {
  id: string;
  lifecycle: ServiceLifecycle;
  publishedAt: string | null;
};

export type ChangePlan =
  | { kind: "NONE" }
  /** Paid now through Paystack: first upgrade, larger capacity, or renewal (D-015). */
  | {
      kind: "PAY";
      reason: "UPGRADE" | "RENEW";
      target: number;
      market: Market;
      price: Money;
      /** Inactive Services that come back once payment is confirmed (SUB-007). */
      reactivate: string[];
    }
  /** Takes effect at the end of the paid period (D-015). */
  | {
      kind: "DOWNGRADE";
      target: number;
      market: Market;
      price: Money;
      effectiveAt: string | null;
      /** More Services are in use than the new capacity allows (docs/05 §52). */
      needsAllocation: boolean;
      /** D-016's choice, used until the Creative makes their own. */
      defaultKeep: string[];
    };

/** The capacity in force right now (D-015: past-due grace keeps it; expiry drops to 1). */
export function currentCapacity(s: Subscription | null): number {
  return s ? effectiveCapacity(s.status, s.publishedServiceLimit) : 1;
}

const toAllocatable = (services: readonly PlanService[]) =>
  services.map((s) => ({
    id: s.id,
    lifecycle: s.lifecycle,
    publishedAt: s.publishedAt ? new Date(s.publishedAt) : null,
  }));

/** Inactive Services that fit in the spare slots, earliest published first. */
export function servicesToReactivate(
  services: readonly PlanService[],
  target: number,
  canPublish: (id: string) => boolean = () => true,
): string[] {
  const spare = target - usedCapacity(services);
  if (spare <= 0) return [];
  return services
    .filter((s) => s.lifecycle === "SUBSCRIPTION_INACTIVE" && canPublish(s.id))
    .sort((a, b) => (a.publishedAt ?? "9999").localeCompare(b.publishedAt ?? "9999"))
    .slice(0, spare)
    .map((s) => s.id);
}

export function planChange({
  subscription,
  services,
  target,
  market,
  freeServiceId = null,
  canPublish,
}: {
  subscription: Subscription | null;
  services: readonly PlanService[];
  target: number;
  /** The billing market; for a first upgrade the Creative chooses it once (D-014). */
  market: Market;
  freeServiceId?: string | null;
  canPublish?: (id: string) => boolean;
}): ChangePlan {
  const status = subscription?.status ?? "FREE";
  const current = currentCapacity(subscription);
  const price = capacityPrice(target, market);
  const lapsed = status === "PAST_DUE" || status === "EXPIRED" || status === "CANCELLED";

  // Paying again at any paid size restores the subscription (SUB-007).
  if (target > 1 && (lapsed || target > current)) {
    return {
      kind: "PAY",
      reason: lapsed ? "RENEW" : "UPGRADE",
      target,
      market,
      price,
      reactivate: servicesToReactivate(services, target, canPublish),
    };
  }

  if (target < current && status === "ACTIVE") {
    const used = usedCapacity(services);
    const allocation = allocateCapacity({
      services: toAllocatable(services),
      limit: target,
      freeServiceId,
    });
    return {
      kind: "DOWNGRADE",
      target,
      market,
      price,
      effectiveAt: subscription?.currentPeriodEnd ?? null,
      needsAllocation: used > target,
      defaultKeep: allocation.keep,
    };
  }

  return { kind: "NONE" };
}

const addMonth = (iso: string) => {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString();
};

/**
 * Applies a payment once Paystack has confirmed it, never on browser return
 * alone (docs/06 §72). Starts a new monthly cycle at the full price (D-015).
 */
export function confirmPayment({
  subscription,
  creativeId,
  plan,
  now,
  reference,
  newId,
}: {
  subscription: Subscription | null;
  creativeId: string;
  plan: Extract<ChangePlan, { kind: "PAY" }>;
  now: string;
  reference: string;
  newId: (prefix: string) => string;
}): { subscription: Subscription; event: SubscriptionBillingEvent } {
  const base: Subscription = subscription ?? {
    id: newId("sub"),
    creativeId,
    market: null,
    status: "FREE",
    publishedServiceLimit: 1,
    scheduledServiceLimit: null,
    pastDueSince: null,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    paystackCustomerCode: null,
    paystackSubscriptionCode: null,
    createdAt: now,
    updatedAt: now,
  };
  const firstPaid = base.market === null;
  const next: Subscription = {
    ...base,
    // Chosen once at the first upgrade; later changes need Admin support (D-014).
    market: base.market ?? plan.market,
    status: "ACTIVE",
    publishedServiceLimit: plan.target,
    scheduledServiceLimit: null,
    pastDueSince: null,
    currentPeriodStart: now,
    currentPeriodEnd: addMonth(now),
    cancelAtPeriodEnd: false,
    updatedAt: now,
  };
  return {
    subscription: next,
    event: {
      id: newId("be"),
      subscriptionId: next.id,
      type: firstPaid
        ? "SUBSCRIPTION_CREATED"
        : plan.reason === "RENEW"
          ? "PAYMENT_SUCCEEDED"
          : "SUBSCRIPTION_UPGRADED",
      publishedServiceLimit: plan.target,
      amountMinor: plan.price.amountMinor,
      paystackReference: reference,
      occurredAt: now,
    },
  };
}

/** Schedules a smaller capacity for the end of the period (D-015). */
export function schedulePlanDowngrade({
  subscription,
  plan,
  now,
  newId,
}: {
  subscription: Subscription;
  plan: Extract<ChangePlan, { kind: "DOWNGRADE" }>;
  now: string;
  newId: (prefix: string) => string;
}): { subscription: Subscription; event: SubscriptionBillingEvent } {
  return {
    subscription: {
      ...subscription,
      scheduledServiceLimit: plan.target,
      // Down to the free capacity means the paid subscription stops at period end.
      cancelAtPeriodEnd: plan.target === 1,
      updatedAt: now,
    },
    event: {
      id: newId("be"),
      subscriptionId: subscription.id,
      type: plan.target === 1 ? "SUBSCRIPTION_CANCELLED" : "DOWNGRADE_SCHEDULED",
      publishedServiceLimit: plan.target,
      amountMinor: null,
      paystackReference: null,
      occurredAt: now,
    },
  };
}

export function cancelScheduledChange(subscription: Subscription, now: string): Subscription {
  return { ...subscription, scheduledServiceLimit: null, cancelAtPeriodEnd: false, updatedAt: now };
}
