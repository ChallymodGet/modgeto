import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { loadRequestDetail } from "@/features/admin/load";
import { AdminRequestDetail } from "@/features/admin/request-detail";

export const metadata: Metadata = { title: "Request detail" };

async function Detail({ requestId }: { requestId: string }) {
  const detail = await loadRequestDetail(requestId);
  if (!detail) notFound();
  return <AdminRequestDetail {...detail} />;
}

export default function Page({ params }: PageProps<"/admin/requests/[requestId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Detail requestId={p.requestId} />}</ResolveParams>
    </Suspense>
  );
}
