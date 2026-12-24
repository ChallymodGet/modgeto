import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { loadSessionIdentity } from "@/features/auth/session-viewer";
import { loadCommissionableService } from "@/features/creative-profile/queries";
import { ReviewFlow } from "@/features/requests/review-flow";
import { realAuthEnabled } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Review your Project Request",
  robots: { index: false },
};

async function Review({ username, slug }: { username: string; slug: string }) {
  const { creative, service, commitmentBps, hrefs, submittedHref } =
    await loadCommissionableService(username, slug, "review");
  // With Supabase, the real account decides whether they may submit (Phase 9c).
  const identity = realAuthEnabled() ? await loadSessionIdentity() : undefined;
  return (
    <ReviewFlow
      service={service}
      creative={{
        displayName: creative.displayName,
        username: creative.username,
        avatar: creative.avatar,
        professionalTitle: creative.professionalTitle,
      }}
      commitmentBps={commitmentBps}
      {...hrefs}
      submittedHref={submittedHref}
      identity={identity}
    />
  );
}

export default function ReviewPage({ params }: PageProps<"/[username]/[serviceSlug]/review">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>
        {(p) => <Review username={p.username} slug={p.serviceSlug} />}
      </ResolveParams>
    </Suspense>
  );
}
