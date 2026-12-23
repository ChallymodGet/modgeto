/**
 * The schedule's secret check (D-064). Vercel sends CRON_SECRET as a Bearer
 * token; it must be set and at least 16 characters, and is compared in
 * constant time.
 */
import "server-only";
import { timingSafeEqual } from "node:crypto";

export function scheduleAuthorised(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
