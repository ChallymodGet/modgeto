/**
 * Capacity changes (docs/06 §69–72, docs/05 §50–53, PRD SUB-003–008,
 * D-001, D-014–D-016). Pure, so what a change means, what it costs and which
 * Services it touches are tested before any Paystack call exists (Phase 12).
 */
import {
  type Market,
  type Money,
  type Result,
  type ServiceLifecycle,
  type SubscriptionState,
  FREE_SUBSCRIPTION,
  addBillingMonth,
  allocateCapacity,
  applySubscriptionEvent,
  billingAnchorDay,
  capacityPrice,
  effectiveCapacity,
  ok,
  scheduleDowngrade,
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
  /**
   * Paid now through Paystack: first upgrade, larger capacity, renewal after
   * expiry or cancellation, or recovery of an overdue payment (D-015).
   */
  | {
      kind: "PAY";
      reason: "UPGRADE" | "RENEW" | "RECOVER";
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
    }
  /** Past due: the overdue payment must be recovered before capacity can change (docs/03 §76). */
  | { kind: "RECOVER_FIRST" };

/** The fields the domain subscription rules work on (lib/domain `applySubscriptionEvent`). */
function stateOf(s: Subscription | null): SubscriptionState {
  if (!s) return FREE_SUBSCRIPTION;
  return {
    status: s.status,
    publishedServiceLimit: s.publishedServiceLimit,
    scheduledServiceLimit: s.scheduledServiceLimit,
    pastDueSince: s.pastDueSince ? new Date(s.pastDueSince) : null,
  };
}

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

  // Past due recovers at the same capacity; any other change waits until then (docs/03 §76).
  if (status === "PAST_DUE") {
    if (target === current) {
      return { kind: "PAY", reason: "RECOVER", target, market, price, reactivate: [] };
    }
    return { kind: "RECOVER_FIRST" };
  }

  const lapsed = status === "EXPIRED" || status === "CANCELLED";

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

/**
 * Applies a payment once Paystack has confirmed it, never on browser return
 * alone (docs/06 §72). The status change goes through the domain rules: an
 * upgrade or renewal starts a new monthly cycle at the full price (D-015); a
 * recovered overdue payment keeps the capacity and pays for the period that
 * started on the missed renewal date.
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
}): Result<{ subscription: Subscription; event: SubscriptionBillingEvent }> {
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
  const recovering = plan.reason === "RECOVER";
  const state = applySubscriptionEvent(
    stateOf(base),
    recovering ? { type: "PAYMENT_RECOVERED" } : { type: "PAYMENT_VERIFIED", limit: plan.target },
    "SYSTEM",
  );
  if (!state.ok) return state;
  const firstPaid = base.market === null;
  const continuing = recovering && base.currentPeriodEnd !== null;
  const periodStart = continuing ? base.currentPeriodEnd! : now;
  // A recovered period keeps the cycle's renewal day; a new cycle starts on
  // the payment day (D-077).
  const anchor = continuing
    ? (base.billingAnchorDay ?? billingAnchorDay(base.currentPeriodStart ?? periodStart))
    : billingAnchorDay(now);
  const next: Subscription = {
    ...base,
    // Chosen once at the first upgrade; later changes need Admin support (D-014).
    market: base.market ?? plan.market,
    status: state.value.status,
    publishedServiceLimit: state.value.publishedServiceLimit,
    scheduledServiceLimit: state.value.scheduledServiceLimit,
    pastDueSince: null,
    currentPeriodStart: periodStart,
    currentPeriodEnd: addBillingMonth(periodStart, anchor),
    billingAnchorDay: anchor,
    cancelAtPeriodEnd: false,
    updatedAt: now,
  };
  return ok({
    subscription: next,
    event: {
      id: newId("be"),
      subscriptionId: next.id,
      type: firstPaid
        ? "SUBSCRIPTION_CREATED"
        : plan.reason !== "UPGRADE"
          ? "PAYMENT_SUCCEEDED"
          : "SUBSCRIPTION_UPGRADED",
      publishedServiceLimit: plan.target,
      amountMinor: plan.price.amountMinor,
      paystackReference: reference,
      occurredAt: now,
    },
  });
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
}): Result<{ subscription: Subscription; event: SubscriptionBillingEvent }> {
  const state = scheduleDowngrade(stateOf(subscription), plan.target);
  if (!state.ok) return state;
  return ok({
    subscription: {
      ...subscription,
      scheduledServiceLimit: state.value.scheduledServiceLimit,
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
  });
}

export function cancelScheduledChange(subscription: Subscription, now: string): Subscription {
  return { ...subscription, scheduledServiceLimit: null, cancelAtPeriodEnd: false, updatedAt: now };
}
