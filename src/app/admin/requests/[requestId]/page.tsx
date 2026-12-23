import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FilesProvider } from "@/components/request/file-list";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { repositories } from "@/features/data";
import { requestFileIds } from "@/features/files/file-ids";
import { loadRequestDetail } from "@/features/admin/load";
import { AdminRequestDetail } from "@/features/admin/request-detail";

export const metadata: Metadata = { title: "Request detail" };

async function Detail({ requestId }: { requestId: string }) {
  const detail = await loadRequestDetail(requestId);
  if (!detail) notFound();
  const files = await repositories.files.describe(requestFileIds(detail.detail));
  return (
    <FilesProvider files={files}>
      <AdminRequestDetail {...detail} />
    </FilesProvider>
  );
}

export default function Page({ params }: PageProps<"/admin/requests/[requestId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Detail requestId={p.requestId} />}</ResolveParams>
    </Suspense>
  );
}
