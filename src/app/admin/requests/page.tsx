import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { loadRequests } from "@/features/admin/load";
import { AdminRequestsList } from "@/features/admin/requests-list";

export const metadata: Metadata = { title: "Requests" };

async function Content() {
  return <AdminRequestsList {...await loadRequests()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
