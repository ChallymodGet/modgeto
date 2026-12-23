import "server-only";
import { FIXTURE_NOW } from "@/lib/fixtures/time";
import { realAuthEnabled } from "@/lib/supabase/env";

/**
 * "Now" for screens that show ages and due dates. Sample data is written
 * around a fixed moment, so sample-data mode keeps it; real data uses the
 * real time. Call it after the page has read the session, so the page is
 * rendered per request.
 */
export function screenNow(): Date {
  return realAuthEnabled() ? new Date() : FIXTURE_NOW;
}
