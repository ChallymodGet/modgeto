import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { loadProjects } from "@/features/admin/load";
import { AdminProjectsList } from "@/features/admin/projects-list";

export const metadata: Metadata = { title: "Projects" };

async function Content() {
  return <AdminProjectsList {...await loadProjects()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
