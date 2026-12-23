import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { AdminCapacityPricing } from "@/features/admin/capacity-pricing";
import { loadCapacityPricing } from "@/features/admin/load";
import { screenNow } from "@/features/data/now";

export const metadata: Metadata = { title: "Capacity pricing" };

async function Content() {
  return <AdminCapacityPricing {...await loadCapacityPricing()} now={screenNow().toISOString()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
