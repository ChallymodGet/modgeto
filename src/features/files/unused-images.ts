/**
 * Public images nobody uses (D-078), run by `/api/jobs/cleanup`: a profile
 * photo, Service cover, work sample or visual example replaced, removed or
 * never saved, more than 7 days old. The database picks them and blocks each
 * one first, so it can't be added anywhere meanwhile; then the stored object
 * is deleted, then the record. An image whose object can't be deleted stays
 * blocked and is tried again next run.
 */
import "server-only";
import { type FilesConfig, deleteObject } from "@/lib/files/storage";
import type { serviceClient } from "@/lib/supabase/service-client";

type Db = ReturnType<typeof serviceClient>;

/** At most this many images per run, so a run stays well inside its time. */
export const IMAGE_BATCH = 100;

export type ImageRun = { removed: number; kept: number };

export async function removeUnusedImages(
  db: Db,
  config: FilesConfig | null,
  remove: typeof deleteObject = deleteObject,
): Promise<ImageRun> {
  const result: ImageRun = { removed: 0, kept: 0 };
  // Without storage nothing can be deleted, so nothing is blocked either.
  if (!config) return result;
  const { data, error } = await db.rpc("unused_public_images", { p_limit: IMAGE_BATCH });
  if (error) throw new Error(`unused_public_images: ${error.message}`);
  for (const image of data ?? []) {
    // Only ever delete from the public bucket.
    if (image.bucket !== config.publicBucket) {
      result.kept++;
      continue;
    }
    const { data: retired, error: e1 } = await db.rpc("retire_unused_image", {
      p_asset: image.id,
    });
    if (e1 || retired !== true) {
      result.kept++;
      continue;
    }
    try {
      await remove(config, image.bucket, image.object_key);
    } catch {
      result.kept++;
      continue;
    }
    const { data: forgotten, error: e2 } = await db.rpc("forget_retired_image", {
      p_asset: image.id,
    });
    if (e2 || forgotten !== true) {
      result.kept++;
      continue;
    }
    result.removed++;
  }
  return result;
}
