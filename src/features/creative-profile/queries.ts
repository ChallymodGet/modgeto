/** Public storefront loaders shared by the profile and Service pages. */
import "server-only";
import { notFound, redirect } from "next/navigation";
import { repositories } from "@/features/data";
import { isPubliclyVisible, serviceCommitmentBps } from "@/features/services/model";
import { withFileQuestionsDeferred } from "@/features/requests/file-questions";
import { newRequestBlock } from "@/lib/domain";
import { uploadMode } from "@/features/files/upload-mode";
import type { Service } from "@/types";

/** A Creative whose profile can be shown publicly, or null (no private reason is exposed). */
export async function loadPublicCreative(username: string) {
  return repositories.creatives.getPublicByUsername(username);
}

type PublicCreative = NonNullable<Awaited<ReturnType<typeof loadPublicCreative>>>;

export async function loadPublicProfile(username: string) {
  const found = await loadPublicCreative(username);
  if (!found) return null;
  const services = await repositories.services.listPublicByCreative(found.creative.userId);
  return { creative: found.creative, services };
}

/**
 * Why new Requests are blocked for this Service, or null when they're open.
 * The reason stays internal; pages only use whether Requests are open (CLAUDE.md §12).
 */
export function requestBlockFor({ creative, accountStatus }: PublicCreative, service: Service) {
  return newRequestBlock({
    creativeAccountOperational: accountStatus === "ACTIVE",
    moderation: service.moderation,
    availability: creative.availability,
    lifecycle: service.lifecycle,
    withinSubscriptionCapacity: true,
  });
}

/**
 * The Creative and Service for the configure, Brief and review steps. An
 * unknown Creative is a 404. A hidden Service, or one not taking Requests,
 * sends the Client back to the Service page, which explains (PUB-009).
 * Called on every step, so the Service is revalidated before submission
 * (docs/05 §19).
 */
export async function loadCommissionableService(username: string, slug: string) {
  const found = await loadPublicCreative(username);
  if (!found) notFound();
  const { creative } = found;
  const base = `/${creative.username}/${slug}`;
  const service = await repositories.services.getBySlug(creative.userId, slug);
  if (!service || !isPubliclyVisible(service)) redirect(base);
  if (requestBlockFor(found, service)) redirect(base);

  // Brief files upload to storage with real accounts (D-061), or are simulated
  // with the fixtures. Without storage set up they wait, as before (D-057).
  const fileUploads = uploadMode();
  return {
    creative,
    service: fileUploads === "OFF" ? withFileQuestionsDeferred(service) : service,
    fileUploads,
    commitmentBps: serviceCommitmentBps(service, creative),
    hrefs: {
      serviceHref: base,
      configureHref: `${base}/configure`,
      briefHref: `${base}/brief`,
      reviewHref: `${base}/review`,
    },
    submittedHref: `${base}/submitted`,
  };
}
