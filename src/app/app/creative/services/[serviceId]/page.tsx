import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { getCreativeViewer } from "@/features/auth/viewer";
import { repositories } from "@/features/data";
import { ServiceBuilder } from "@/features/services/service-builder";
import { isLocalId } from "@/features/services/builder-model";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { title: "Service Builder" };

async function Builder({ serviceId }: { serviceId: string }) {
  const creative = (await getCreativeViewer()).creative;
  const [found, creativeServices, categories, paymentMethods, subscription] = await Promise.all([
    isLocalId(serviceId) ? null : repositories.services.getForBuilder(creative.userId, serviceId),
    repositories.services.listByCreative(creative.userId),
    repositories.services.listCategories(),
    repositories.creatives.listPaymentMethods(creative.userId),
    repositories.subscriptions.getForCreative(creative.userId),
  ]);
  // Only the owning Creative can open a Service in the Builder (SRV-001).
  if (!isLocalId(serviceId) && !found) notFound();

  return (
    <ServiceBuilder
      serviceId={serviceId}
      base={found?.live ?? null}
      workingCopy={found?.workingCopy ?? null}
      creativeServices={creativeServices}
      creative={creative}
      categories={categories}
      paymentMethods={paymentMethods}
      subscription={subscription}
      siteUrl={SITE_URL}
    />
  );
}

export default function Page({ params }: PageProps<"/app/creative/services/[serviceId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Builder serviceId={p.serviceId} />}</ResolveParams>
    </Suspense>
  );
}
