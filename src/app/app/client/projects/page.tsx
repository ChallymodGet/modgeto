import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { loadProjectContext } from "@/features/projects/load";
import { ProjectsList } from "@/features/projects/projects-list";

export const metadata: Metadata = { title: "Projects" };

async function Projects() {
  const { user } = await getViewer();
  const id = user.id;
  const { projects, names } = await loadProjectContext("CLIENT", id);
  return <ProjectsList actor="CLIENT" viewerId={id} projects={projects} names={names} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Projects />
    </Suspense>
  );
}
