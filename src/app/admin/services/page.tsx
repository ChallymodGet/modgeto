import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { loadServices } from "@/features/admin/load";
import { ServicesList } from "@/features/admin/services-list";

export const metadata: Metadata = { title: "Services" };

async function Content() {
  return <ServicesList {...await loadServices()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
