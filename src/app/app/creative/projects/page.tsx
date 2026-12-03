import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { loadProjectContext } from "@/features/projects/load";
import { ProjectsList } from "@/features/projects/projects-list";

export const metadata: Metadata = { title: "Projects" };

async function Projects() {
  const viewer = await getViewer();
  const id = viewer.creative!.userId;
  const { projects, names } = await loadProjectContext("CREATIVE", id);
  return <ProjectsList actor="CREATIVE" viewerId={id} projects={projects} names={names} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Projects />
    </Suspense>
  );
}
