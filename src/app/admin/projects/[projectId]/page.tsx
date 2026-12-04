import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { loadProjectDetail } from "@/features/admin/load";
import { AdminProjectDetail } from "@/features/admin/project-detail";

export const metadata: Metadata = { title: "Project detail" };

async function Detail({ projectId }: { projectId: string }) {
  return <AdminProjectDetail projectId={projectId} {...await loadProjectDetail(projectId)} />;
}

export default function Page({ params }: PageProps<"/admin/projects/[projectId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Detail projectId={p.projectId} />}</ResolveParams>
    </Suspense>
  );
}
