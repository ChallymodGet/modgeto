import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getCreativeViewer } from "@/features/auth/viewer";
import { safeNext } from "@/features/auth/policy";
import { repositories } from "@/features/data";
import { SubscriptionScreen } from "@/features/subscriptions/subscription-screen";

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
  const events = subscription
    ? await repositories.subscriptions.listBillingEvents(subscription.id)
    : [];
  return (
    <SubscriptionScreen
      creative={creative}
      paymentMethods={paymentMethods}
      services={services}
      subscription={subscription}
      events={events}
      returnTo={returnTo}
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
