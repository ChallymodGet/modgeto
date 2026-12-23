import type { Metadata } from "next";
import { Suspense } from "react";
import { FilesProvider } from "@/components/request/file-list";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { repositories } from "@/features/data";
import { briefSnapshotFileIds } from "@/features/files/file-ids";
import { loadProjectDetail } from "@/features/admin/load";
import { AdminProjectDetail } from "@/features/admin/project-detail";

export const metadata: Metadata = { title: "Project detail" };

async function Detail({ projectId }: { projectId: string }) {
  const loaded = await loadProjectDetail(projectId);
  const files = loaded.project
    ? await repositories.files.describe(briefSnapshotFileIds(loaded.project.brief))
    : {};
  return (
    <FilesProvider files={files}>
      <AdminProjectDetail projectId={projectId} {...loaded} />
    </FilesProvider>
  );
}

export default function Page({ params }: PageProps<"/admin/projects/[projectId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Detail projectId={p.projectId} />}</ResolveParams>
    </Suspense>
  );
}
