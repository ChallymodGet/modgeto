/**
 * The Projects list and Project detail routes for both workspaces. They differ
 * only in who is looking: the Creative by their Creative profile, the Client
 * by their account.
 */
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { FilesProvider } from "@/components/request/file-list";
import { repositories } from "@/features/data";
import { briefSnapshotFileIds } from "@/features/files/file-ids";
import { getCreativeViewer, getViewer } from "@/features/auth/viewer";
import { loadProjectContext } from "@/features/projects/load";
import { ProjectDetail } from "@/features/projects/project-detail";
import { ProjectsList } from "@/features/projects/projects-list";
import type { Participant } from "@/lib/domain";

async function projectViewer(actor: Participant) {
  if (actor === "CREATIVE") {
    const { creative } = await getCreativeViewer();
    return { id: creative.userId, name: creative.displayName };
  }
  const { user } = await getViewer();
  return { id: user.id, name: user.fullName };
}

async function Projects({ actor }: { actor: Participant }) {
  const { id } = await projectViewer(actor);
  const { projects, names } = await loadProjectContext(actor, id);
  return <ProjectsList actor={actor} viewerId={id} projects={projects} names={names} />;
}

export function ProjectsRoute({ actor }: { actor: Participant }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Projects actor={actor} />
    </Suspense>
  );
}

export async function ProjectDetailRoute({
  actor,
  projectId,
}: {
  actor: Participant;
  projectId: string;
}) {
  const viewer = await projectViewer(actor);
  const { projects, names, requests } = await loadProjectContext(actor, viewer.id);
  // Only the viewer's own Projects are passed. One started in this browser
  // (fixture phase) is found by the screen, which checks ownership the same way.
  const project = projects.find((p) => p.id === projectId) ?? null;
  const files = project
    ? await repositories.files.describe(briefSnapshotFileIds(project.brief))
    : {};
  return (
    <FilesProvider files={files}>
      <ProjectDetail
        actor={actor}
        viewerId={viewer.id}
        viewerName={viewer.name}
        projectId={projectId}
        project={project}
        names={names}
        requests={requests}
      />
    </FilesProvider>
  );
}
