/**
 * Rules for counting a public page view (D-079): what a report must look like
 * and which requests are never counted. Framework-free, so it is unit-tested.
 */
import { z } from "zod";

export const viewReportSchema = z.object({
  kind: z.enum(["profile", "service"]),
  id: z.guid(),
});
export type ViewReport = z.infer<typeof viewReportSchema>;

/** Largest report body accepted, in bytes. */
export const VIEW_BODY_LIMIT = 200;

/** Views counted per network per hour; more are ignored, not refused. */
export const VIEW_LIMIT = { limit: 120, windowSeconds: 3600 };

const BOT =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|pingdom|monitor|curl|wget|python-requests|httpclient/i;

/** Crawlers, link previews, monitors and prefetches aren't views. */
export function notAView(headers: Headers): boolean {
  const agent = headers.get("user-agent") ?? "";
  if (!agent || BOT.test(agent)) return true;
  const purpose = `${headers.get("sec-purpose") ?? ""} ${headers.get("purpose") ?? ""}`;
  return /prefetch|prerender/i.test(purpose);
}
