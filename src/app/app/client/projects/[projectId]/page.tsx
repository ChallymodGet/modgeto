import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { loadProjectContext } from "@/features/projects/load";
import { ProjectDetail } from "@/features/projects/project-detail";

export const metadata: Metadata = { title: "Project" };

async function Detail({ projectId }: { projectId: string }) {
  const { user } = await getViewer();
  const id = user.id;
  const name = user.fullName;
  const { projects, names, requests } = await loadProjectContext("CLIENT", id);
  // Only the viewer's own Projects are passed. One started in this browser
  // (fixture phase) is found by the screen, which checks ownership the same way.
  const project = projects.find((p) => p.id === projectId) ?? null;
  return (
    <ProjectDetail
      actor="CLIENT"
      viewerId={id}
      viewerName={name}
      projectId={projectId}
      project={project}
      names={names}
      requests={requests}
    />
  );
}

export default function Page({ params }: PageProps<"/app/client/projects/[projectId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Detail projectId={p.projectId} />}</ResolveParams>
    </Suspense>
  );
}
