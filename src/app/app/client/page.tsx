import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { repositories } from "@/features/data";
import { loadParticipantNames, loadRequestDetails } from "@/features/data/load-helpers";
import { ClientHome } from "@/features/requests/client-home-screen";
import { FIXTURE_NOW } from "@/lib/fixtures/time";

export const metadata: Metadata = { title: "Home" };

async function Home() {
  const { user } = await getViewer();
  const [requests, projects] = await Promise.all([
    repositories.requests.listForClient(user.id),
    repositories.projects.listForClient(user.id),
  ]);
  const [details, creativeNames] = await Promise.all([
    loadRequestDetails(requests),
    loadParticipantNames("CREATIVE", [
      ...requests.map((r) => r.creativeId),
      ...projects.map((p) => p.creativeId),
    ]),
  ]);
  return (
    <ClientHome
      clientId={user.id}
      clientName={user.fullName}
      details={details}
      projects={projects}
      creativeNames={creativeNames}
      now={FIXTURE_NOW.toISOString()}
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Home />
    </Suspense>
  );
}
