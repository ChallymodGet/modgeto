import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { loadCommissionableService } from "@/features/creative-profile/queries";
import { ConfigurationFlow } from "@/features/requests/configuration-flow";

export const metadata: Metadata = { title: "Configure your Project", robots: { index: false } };

async function Configure({ username, slug }: { username: string; slug: string }) {
  const { creative, service, commitmentBps, hrefs } = await loadCommissionableService(
    username,
    slug,
    "configure",
  );
  return (
    <ConfigurationFlow
      service={service}
      creativeName={creative.displayName}
      commitmentBps={commitmentBps}
      {...hrefs}
    />
  );
}

export default function ConfigurePage({
  params,
}: PageProps<"/[username]/[serviceSlug]/configure">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>
        {(p) => <Configure username={p.username} slug={p.serviceSlug} />}
      </ResolveParams>
    </Suspense>
  );
}
