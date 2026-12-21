import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getCreativeViewer } from "@/features/auth/viewer";
import { repositories } from "@/features/data";
import { loadParticipantNames, loadRequestDetails } from "@/features/data/load-helpers";
import { CreativeRequests } from "@/features/requests/requests-list";
import { FIXTURE_NOW } from "@/lib/fixtures/time";

export const metadata: Metadata = { title: "Requests" };

async function Requests() {
  const creative = (await getCreativeViewer()).creative;
  const requests = await repositories.requests.listForCreative(creative.userId);
  const [details, clientNames] = await Promise.all([
    loadRequestDetails(requests),
    loadParticipantNames(
      "CLIENT",
      requests.map((r) => r.clientId),
    ),
  ]);
  return (
    <CreativeRequests details={details} clientNames={clientNames} now={FIXTURE_NOW.toISOString()} />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Requests />
    </Suspense>
  );
}
