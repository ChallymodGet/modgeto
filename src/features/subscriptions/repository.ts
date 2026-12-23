import type {
  CapacityPriceRecord,
  Subscription,
  SubscriptionBillingEvent,
  SubscriptionCheckout,
} from "@/types";

export interface SubscriptionRepository {
  getForCreative(creativeId: string): Promise<Subscription | null>;
  /** Prices in effect at `at` (defaults to now). */
  listCapacityPrices(at?: Date): Promise<CapacityPriceRecord[]>;
  listBillingEvents(subscriptionId: string): Promise<SubscriptionBillingEvent[]>;
  /** One of the Creative's own checkouts, by reference (D-065). */
  getCheckout(creativeId: string, reference: string): Promise<SubscriptionCheckout | null>;
}
