import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { ProjectDetailRoute } from "@/app/app/_components/project-routes";

export const metadata: Metadata = { title: "Project" };

export default function Page({ params }: PageProps<"/app/creative/projects/[projectId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>
        {(p) => <ProjectDetailRoute actor="CREATIVE" projectId={p.projectId} />}
      </ResolveParams>
    </Suspense>
  );
}
