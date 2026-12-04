import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { loadServiceDetail } from "@/features/admin/load";
import { AdminServiceDetail } from "@/features/admin/service-detail";
import { getAdminViewer } from "@/features/auth/viewer";

export const metadata: Metadata = { title: "Service detail" };

async function Detail({ serviceId }: { serviceId: string }) {
  const [viewer, detail] = await Promise.all([getAdminViewer(), loadServiceDetail(serviceId)]);
  if (!detail) notFound();
  return <AdminServiceDetail adminId={viewer.user.id} {...detail} />;
}

export default function Page({ params }: PageProps<"/admin/services/[serviceId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Detail serviceId={p.serviceId} />}</ResolveParams>
    </Suspense>
  );
}
