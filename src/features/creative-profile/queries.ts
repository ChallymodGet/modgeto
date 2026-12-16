/** Public storefront loaders shared by the profile and Service pages. */
import "server-only";
import { repositories } from "@/features/data";

/** A Creative whose profile can be shown publicly, or null (no private reason is exposed). */
export async function loadPublicCreative(username: string) {
  return repositories.creatives.getPublicByUsername(username);
}

export async function loadPublicProfile(username: string) {
  const found = await loadPublicCreative(username);
  if (!found) return null;
  const services = await repositories.services.listPublicByCreative(found.creative.userId);
  return { creative: found.creative, services };
}
