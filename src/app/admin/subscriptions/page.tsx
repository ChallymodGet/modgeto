import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { loadSubscriptions } from "@/features/admin/load";
import { AdminSubscriptionsList } from "@/features/admin/subscriptions-list";

export const metadata: Metadata = { title: "Subscriptions" };

async function Content() {
  return <AdminSubscriptionsList {...await loadSubscriptions()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
