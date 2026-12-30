import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  followMovedLink,
  loadPublicCreative,
  requestBlockFor,
} from "@/features/creative-profile/queries";
import { repositories } from "@/features/data";
import { isPubliclyVisible, serviceCommitmentBps } from "@/features/services/model";
import { ViewBeacon } from "@/features/analytics/view-beacon";
import { ServiceDetail, ServiceUnavailable } from "@/features/services/service-detail";

async function load(username: string, slug: string) {
  const found = await loadPublicCreative(username);
  if (!found) return null;
  const service = await repositories.services.getBySlug(found.creative.userId, slug);
  return { ...found, service };
}

export async function generateMetadata({
  params,
}: PageProps<"/[username]/[serviceSlug]">): Promise<Metadata> {
  const { username, serviceSlug } = await params;
  const data = await load(username, serviceSlug);
  // The friendly "isn't available" page answers 200, so keep it out of search results.
  if (!data?.service || !isPubliclyVisible(data.service)) {
    return { title: "Service not available", robots: { index: false } };
  }
  const { service, creative } = data;
  return {
    title: `${service.name} by ${creative.displayName}`,
    description: service.shortDescription,
    openGraph: {
      title: `${service.name} by ${creative.displayName}`,
      description: service.shortDescription,
    },
  };
}

/**
 * Blocking on purpose (D-072): the server finds the Creative and Service before
 * it answers, so an unknown Creative is a real 404 and an old link a real
 * redirect, which link previews and search engines need.
 */
export const instant = false;

export default async function ServiceDetailPage({
  params,
}: PageProps<"/[username]/[serviceSlug]">) {
  const { username, serviceSlug: slug } = await params;
  const data = await load(username, slug);
  // Old usernames (D-047) and Service links (D-070) keep working for 12 months.
  if (!data?.service) await followMovedLink(username, slug);
  if (!data) notFound();
  const { creative, service } = data;

  if (!service || !isPubliclyVisible(service)) {
    const others = await repositories.services.listPublicByCreative(creative.userId);
    return (
      <ServiceUnavailable
        creative={creative}
        others={others.filter((s) => s.lifecycle === "PUBLISHED")}
      />
    );
  }

  // The reason stays internal; the page only knows whether Requests are open (CLAUDE.md §12).
  const blocked = requestBlockFor(data, service);

  return (
    <>
      <ServiceDetail
        creative={creative}
        service={service}
        configureHref={blocked ? null : `/${creative.username}/${service.slug}/configure`}
        commitmentBps={serviceCommitmentBps(service, creative)}
      />
      <ViewBeacon kind="service" id={service.id} />
    </>
  );
}
