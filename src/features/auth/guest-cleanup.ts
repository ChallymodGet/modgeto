/**
 * Guest clean-up (D-054, D-068): a Guest not used for 30 days is deleted with
 * its drafts and uploaded Brief files. The database picks the Guests; their
 * stored files are deleted first, then the Guest. A Guest whose files can't
 * be deleted (storage down or not set up) is kept until the next run.
 */
import "server-only";
import { type FilesConfig, deleteObject } from "@/lib/files/storage";
import type { serviceClient } from "@/lib/supabase/service-client";

type Db = ReturnType<typeof serviceClient>;
type StoredFile = { bucket: string; key: string };

/** At most this many Guests per run, so a run stays well inside its time. */
export const GUEST_BATCH = 100;

export type GuestCleanup = { guests: number; files: number; kept: number };

function storedFiles(value: unknown): StoredFile[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (f): f is StoredFile =>
      typeof f === "object" &&
      f !== null &&
      typeof (f as StoredFile).bucket === "string" &&
      typeof (f as StoredFile).key === "string",
  );
}

export async function deleteExpiredGuests(
  db: Db,
  config: FilesConfig | null,
  remove: typeof deleteObject = deleteObject,
): Promise<GuestCleanup> {
  const { data, error } = await db.rpc("expired_guests", { p_limit: GUEST_BATCH });
  if (error) throw new Error(`expired_guests: ${error.message}`);
  const result: GuestCleanup = { guests: 0, files: 0, kept: 0 };
  for (const guest of data ?? []) {
    const files = storedFiles(guest.files);
    try {
      if (files.length > 0 && !config) throw new Error("file storage isn't set up");
      for (const f of files) await remove(config as FilesConfig, f.bucket, f.key);
    } catch {
      result.kept++;
      continue;
    }
    const { data: deleted, error: deleteError } = await db.rpc("delete_expired_guest", {
      p_guest: guest.guest_id,
    });
    if (deleteError || !deleted) {
      result.kept++;
      continue;
    }
    result.guests++;
    result.files += files.length;
  }
  return result;
}
