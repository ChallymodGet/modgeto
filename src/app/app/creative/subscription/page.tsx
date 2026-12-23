import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getCreativeViewer } from "@/features/auth/viewer";
import { safeNext } from "@/features/auth/policy";
import { repositories } from "@/features/data";
import {
  paystackConfig,
  usdBillingEnabled,
  CHECKOUT_REFERENCE,
} from "@/features/subscriptions/paystack";
import { SubscriptionScreen } from "@/features/subscriptions/subscription-screen";
import { realAuthEnabled } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Subscription" };

async function Subscription({
  searchParams,
}: {
  searchParams: PageProps<"/app/creative/subscription">["searchParams"];
}) {
  const creative = (await getCreativeViewer()).creative;
  const params = await searchParams;
  const raw = typeof params.returnTo === "string" ? params.returnTo : null;
  // Same-site only (security review M1); anything else is dropped.
  const returnTo = safeNext(raw, "") || null;
  const [subscription, services, paymentMethods] = await Promise.all([
    repositories.subscriptions.getForCreative(creative.userId),
    repositories.services.listByCreative(creative.userId),
    repositories.creatives.listPaymentMethods(creative.userId),
  ]);
  // Back from Paystack (D-065): the checkout it returned from, read as this Creative.
  const reference = typeof params.checkout === "string" ? params.checkout : "";
  const [events, checkout] = await Promise.all([
    subscription ? repositories.subscriptions.listBillingEvents(subscription.id) : [],
    CHECKOUT_REFERENCE.test(reference)
      ? repositories.subscriptions.getCheckout(creative.userId, reference)
      : null,
  ]);
  const billing = {
    payments: realAuthEnabled() && paystackConfig() !== null,
    usd: usdBillingEnabled(),
  };
  return (
    <SubscriptionScreen
      creative={creative}
      paymentMethods={paymentMethods}
      services={services}
      subscription={subscription}
      events={events}
      returnTo={returnTo}
      billing={billing}
      checkout={checkout}
      notPaid={params.paid === "0"}
    />
  );
}

export default function Page(props: PageProps<"/app/creative/subscription">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Subscription searchParams={props.searchParams} />
    </Suspense>
  );
}
