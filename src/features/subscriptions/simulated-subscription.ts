"use client";

/**
 * SIMULATED subscription state for the fixture phase. Phase 12 replaces it
 * with Paystack: checkout, then a verified webhook updates the subscription on
 * the server. Here the "verification" is a clearly labelled timer, and it is
 * still the only thing that changes capacity, never the browser return alone
 * (docs/06 §72). Paystack handles platform subscriptions only, never Client
 * Project payments.
 */
import { useMemo } from "react";
import { useRealData } from "@/features/data/data-mode";
import { createKeyedLocalStore } from "@/lib/local-store";
import type { Subscription, SubscriptionBillingEvent } from "@/types";
import type { ChangePlan } from "./plan";

type Store = {
  subscription?: Subscription;
  events?: SubscriptionBillingEvent[];
  /** Returned from checkout, waiting for confirmation. */
  pending?: { plan: Extract<ChangePlan, { kind: "PAY" }>; reference: string; startedAt: string };
  /** Services the Creative chose to keep when the scheduled downgrade applies. */
  scheduledKeep?: string[];
};

const EMPTY: Store = {};
const subscriptionStore = createKeyedLocalStore<Store>("mg-sim-subscription");

export function useSubscriptionState(base: Subscription | null, creativeId: string) {
  const store = subscriptionStore(creativeId);
  const value = store.useValue() ?? EMPTY;
  const subscription = value.subscription ?? base;
  return { subscription, value, store };
}

/**
 * The subscription with this browser's confirmed changes applied. With
 * Supabase it is the real plan, which is what publishing is checked against.
 */
export function useSubscription(
  base: Subscription | null,
  creativeId: string,
): Subscription | null {
  const simulated = useSubscriptionState(base, creativeId).subscription;
  return useRealData() ? base : simulated;
}

export function useBillingEvents(base: SubscriptionBillingEvent[], creativeId: string) {
  const value = subscriptionStore(creativeId).useValue() ?? EMPTY;
  return useMemo(
    () =>
      [...base, ...(value.events ?? [])].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    [base, value.events],
  );
}

type S = ReturnType<typeof subscriptionStore>;

export function addEvent(store: S, event: SubscriptionBillingEvent): boolean {
  const current = store.read() ?? {};
  return store.write({ ...current, events: [...(current.events ?? []), event] });
}
