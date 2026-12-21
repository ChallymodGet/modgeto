import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getCreativeViewer } from "@/features/auth/viewer";
import { CreativeDashboard } from "@/features/creative-profile/creative-dashboard";
import { repositories } from "@/features/data";
import { loadParticipantNames, loadRequestDetails } from "@/features/data/load-helpers";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { title: "Dashboard" };

async function Dashboard() {
  const viewer = await getCreativeViewer();
  const creative = viewer.creative;
  const [requests, services, projects, subscription, paymentMethods] = await Promise.all([
    repositories.requests.listForCreative(creative.userId),
    repositories.services.listByCreative(creative.userId),
    repositories.projects.listForCreative(creative.userId),
    repositories.subscriptions.getForCreative(creative.userId),
    repositories.creatives.listPaymentMethods(creative.userId),
  ]);
  const [details, clientNames] = await Promise.all([
    loadRequestDetails(requests),
    loadParticipantNames("CLIENT", [
      ...requests.map((r) => r.clientId),
      ...projects.map((p) => p.clientId),
    ]),
  ]);

  return (
    <CreativeDashboard
      creative={creative}
      details={details}
      services={services}
      projects={projects}
      subscription={subscription}
      paymentMethods={paymentMethods}
      clientNames={clientNames}
      siteUrl={SITE_URL}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}
