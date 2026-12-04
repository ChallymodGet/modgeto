import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { AdminBillingEvents } from "@/features/admin/billing-events";
import { loadBillingEvents } from "@/features/admin/load";

export const metadata: Metadata = { title: "Billing events" };

async function Content() {
  return <AdminBillingEvents {...await loadBillingEvents()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
