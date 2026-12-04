import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { AdminOverview } from "@/features/admin/admin-overview";
import { loadOverview } from "@/features/admin/load";

export const metadata: Metadata = { title: "Overview" };

async function Overview() {
  return <AdminOverview {...await loadOverview()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview />
    </Suspense>
  );
}
