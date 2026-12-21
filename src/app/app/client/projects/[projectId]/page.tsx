import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { ProjectDetailRoute } from "@/app/app/_components/project-routes";

export const metadata: Metadata = { title: "Project" };

export default function Page({ params }: PageProps<"/app/client/projects/[projectId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>
        {(p) => <ProjectDetailRoute actor="CLIENT" projectId={p.projectId} />}
      </ResolveParams>
    </Suspense>
  );
}
