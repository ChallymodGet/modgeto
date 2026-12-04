import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { loadSubscriptionDetail } from "@/features/admin/load";
import { AdminSubscriptionDetail } from "@/features/admin/subscription-detail";

export const metadata: Metadata = { title: "Subscription detail" };

async function Detail({ subscriptionId }: { subscriptionId: string }) {
  const detail = await loadSubscriptionDetail(subscriptionId);
  if (!detail) notFound();
  return <AdminSubscriptionDetail {...detail} />;
}

export default function Page({ params }: PageProps<"/admin/subscriptions/[subscriptionId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>
        {(p) => <Detail subscriptionId={p.subscriptionId} />}
      </ResolveParams>
    </Suspense>
  );
}
