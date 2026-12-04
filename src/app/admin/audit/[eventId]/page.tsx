import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { AdminAuditEvent } from "@/features/admin/audit-event";
import { loadAudit } from "@/features/admin/load";

export const metadata: Metadata = { title: "Audit event" };

async function Detail({ eventId }: { eventId: string }) {
  return <AdminAuditEvent eventId={eventId} {...await loadAudit()} />;
}

export default function Page({ params }: PageProps<"/admin/audit/[eventId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Detail eventId={p.eventId} />}</ResolveParams>
    </Suspense>
  );
}
