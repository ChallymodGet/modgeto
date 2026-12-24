/**
 * Scheduled deletion of people's data, run by `/api/jobs/cleanup`:
 * - Guests not used for 30 days, with their drafts and uploaded Brief files
 *   (D-054, D-068).
 * - Accounts whose deletion was requested 30 days ago are anonymised, after
 *   their profile photos are deleted from storage (D-069).
 * The database picks who is due; stored files are deleted first, then the
 * database finishes, checking again. Anyone whose files can't be deleted
 * (storage down or not set up) waits for the next run.
 */
import "server-only";
import { type FilesConfig, deleteObject } from "@/lib/files/storage";
import type { serviceClient } from "@/lib/supabase/service-client";

type Db = ReturnType<typeof serviceClient>;
type StoredFile = { bucket: string; key: string };

/** At most this many people of each kind per run, so a run stays well inside its time. */
export const DELETION_BATCH = 100;

export type DeletionRun = { done: number; files: number; kept: number };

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

async function filesThenFinish(
  due: { id: string; files: unknown }[],
  config: FilesConfig | null,
  remove: typeof deleteObject,
  finish: (id: string) => Promise<boolean>,
): Promise<DeletionRun> {
  const result: DeletionRun = { done: 0, files: 0, kept: 0 };
  for (const person of due) {
    const files = storedFiles(person.files);
    try {
      if (files.length > 0 && !config) throw new Error("file storage isn't set up");
      for (const f of files) await remove(config as FilesConfig, f.bucket, f.key);
    } catch {
      result.kept++;
      continue;
    }
    if (!(await finish(person.id))) {
      result.kept++;
      continue;
    }
    result.done++;
    result.files += files.length;
  }
  return result;
}

export async function deleteExpiredGuests(
  db: Db,
  config: FilesConfig | null,
  remove: typeof deleteObject = deleteObject,
): Promise<DeletionRun> {
  const { data, error } = await db.rpc("expired_guests", { p_limit: DELETION_BATCH });
  if (error) throw new Error(`expired_guests: ${error.message}`);
  const due = (data ?? []).map((g) => ({ id: g.guest_id, files: g.files }));
  return filesThenFinish(due, config, remove, async (id) => {
    const { data: deleted, error: e } = await db.rpc("delete_expired_guest", { p_guest: id });
    return !e && deleted === true;
  });
}

export async function anonymiseDeletedAccounts(
  db: Db,
  config: FilesConfig | null,
  remove: typeof deleteObject = deleteObject,
): Promise<DeletionRun> {
  const { data, error } = await db.rpc("accounts_due_for_anonymising", { p_limit: DELETION_BATCH });
  if (error) throw new Error(`accounts_due_for_anonymising: ${error.message}`);
  const due = (data ?? []).map((a) => ({ id: a.user_id, files: a.files }));
  return filesThenFinish(due, config, remove, async (id) => {
    const { data: done, error: e } = await db.rpc("anonymise_account", { p_user: id });
    return !e && done === true;
  });
}
