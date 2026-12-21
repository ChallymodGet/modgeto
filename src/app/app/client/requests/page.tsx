import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { repositories } from "@/features/data";
import { loadParticipantNames, loadRequestDetails } from "@/features/data/load-helpers";
import { ClientRequests } from "@/features/requests/requests-list";
import { FIXTURE_NOW } from "@/lib/fixtures/time";

export const metadata: Metadata = { title: "Requests" };

async function Requests() {
  const { user } = await getViewer();
  const requests = await repositories.requests.listForClient(user.id);
  const [details, creativeNames] = await Promise.all([
    loadRequestDetails(requests),
    loadParticipantNames(
      "CREATIVE",
      requests.map((r) => r.creativeId),
    ),
  ]);
  return (
    <ClientRequests
      details={details}
      creativeNames={creativeNames}
      now={FIXTURE_NOW.toISOString()}
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Requests />
    </Suspense>
  );
}
