import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { AdminAuditLog } from "@/features/admin/audit-log";
import { loadAudit } from "@/features/admin/load";

export const metadata: Metadata = { title: "Audit" };

async function Content() {
  return <AdminAuditLog {...await loadAudit()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
