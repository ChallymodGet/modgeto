import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { loadCommissionableService } from "@/features/creative-profile/queries";
import { BriefFlow } from "@/features/requests/brief-flow";

export const metadata: Metadata = { title: "Project Brief", robots: { index: false } };

async function Brief({ username, slug }: { username: string; slug: string }) {
  const { creative, service, commitmentBps, hrefs, fileUploads } = await loadCommissionableService(
    username,
    slug,
    "brief",
  );
  return (
    <BriefFlow
      service={service}
      creativeName={creative.displayName}
      commitmentBps={commitmentBps}
      fileUploads={fileUploads}
      {...hrefs}
    />
  );
}

export default function BriefPage({ params }: PageProps<"/[username]/[serviceSlug]/brief">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>
        {(p) => <Brief username={p.username} slug={p.serviceSlug} />}
      </ResolveParams>
    </Suspense>
  );
}
