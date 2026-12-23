import "server-only";
import { filesEnabled } from "@/lib/files/storage";
import { realAuthEnabled } from "@/lib/supabase/env";

/**
 * How private uploads work on this deployment: to storage with real accounts
 * (D-061), simulated with the fixtures, or off where storage isn't set up.
 */
export type UploadMode = "REAL" | "SIMULATED" | "OFF";

export function uploadMode(): UploadMode {
  if (!realAuthEnabled()) return "SIMULATED";
  return filesEnabled() ? "REAL" : "OFF";
}
