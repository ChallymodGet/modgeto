"use server";

/**
 * Public image uploads (Phase 10a, D-060). Two steps, so file bytes never pass
 * through the app server:
 *
 * 1. `startImageUploadAction` records the file (PENDING) and returns a
 *    short-lived link that accepts exactly this type and size, in the private
 *    bucket.
 * 2. After the browser uploads, `finishImageUploadAction` checks what arrived:
 *    the size, the type, and that the first bytes really are that image. A
 *    good file is copied to the public bucket and marked CLEAN; anything else
 *    is BLOCKED and deleted. Only CLEAN images can be linked (D-018).
 *
 * The person always comes from the verified session (D-048).
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { activeSessionUserId } from "@/features/auth/session-viewer";
import type { StoredImage } from "@/lib/domain";
import {
  IMAGE_UPLOADS_PER_HOUR,
  MAX_FILE_BYTES,
  PUBLIC_IMAGE_KINDS,
  PUBLIC_IMAGE_TYPES,
  bytesMatchType,
  cleanFilename,
  incomingKey,
  isPublicImageType,
  publicImageKey,
} from "@/lib/files/rules";
import {
  copyObject,
  deleteObject,
  filesConfig,
  headObject,
  publicImage,
  readStart,
  signedUploadUrl,
} from "@/lib/files/storage";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";

export type StartImageUploadResult =
  { ok: true; assetId: string; uploadUrl: string } | { ok: false; message: string };
export type FinishImageUploadResult =
  { ok: true; image: StoredImage } | { ok: false; message: string };

const FAILED = "Couldn't upload the image. Check your connection and try again.";
const OFF = "Image uploads aren't available yet.";
const SIGNED_OUT = "Sign in again to upload.";
const NOT_AN_IMAGE = "That file isn't a JPG, PNG, WebP or GIF image. Choose another.";

const startSchema = z.strictObject({
  kind: z.enum(PUBLIC_IMAGE_KINDS),
  type: z.enum(PUBLIC_IMAGE_TYPES),
  size: z.number().int().min(1).max(MAX_FILE_BYTES),
  filename: z.string().max(1000),
});
const finishSchema = z.strictObject({ assetId: z.guid() });

/** Refusals from the database that the person can act on. */
const KNOWN = new Set(["ACCOUNT_SUSPENDED", "NOT_CREATIVE", "NOT_FOUND"]);

async function uploader(): Promise<{ userId: string } | { message: string }> {
  const session = await activeSessionUserId();
  if (!session) return { message: SIGNED_OUT };
  if (session.userId === null) return { message: session.message };
  return { userId: session.userId };
}

export async function startImageUploadAction(input: unknown): Promise<StartImageUploadResult> {
  const config = filesConfig();
  if (!realAuthEnabled() || !config) return { ok: false, message: OFF };
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) {
    const tooBig = parsed.error.issues.some((i) => i.path[0] === "size" && i.code === "too_big");
    const badType = parsed.error.issues.some((i) => i.path[0] === "type");
    return {
      ok: false,
      message: tooBig
        ? "Images can be up to 25 MB. Choose a smaller one."
        : badType
          ? NOT_AN_IMAGE
          : FAILED,
    };
  }
  const who = await uploader();
  if (!("userId" in who)) return { ok: false, message: who.message };
  const { kind, type, size, filename } = parsed.data;

  const db = serviceClient();
  const { data: allowed, error: limitError } = await db.rpc("note_action_rate", {
    p_bucket: "image_upload",
    p_key: who.userId,
    p_limit: IMAGE_UPLOADS_PER_HOUR,
    p_window_seconds: 3600,
  });
  if (limitError) return { ok: false, message: FAILED };
  if (!allowed) return { ok: false, message: "Too many uploads. Wait an hour, then try again." };

  const assetId = randomUUID();
  const { error } = await db.rpc("create_upload", {
    p_id: assetId,
    p_owner: who.userId,
    p_bucket: config.publicBucket,
    p_key: publicImageKey(assetId),
    p_filename: cleanFilename(filename),
    p_mime: type,
    p_size: size,
    p_category: kind,
  });
  if (error) {
    return {
      ok: false,
      message: KNOWN.has(error.message) && error.details ? error.details : FAILED,
    };
  }
  try {
    const uploadUrl = await signedUploadUrl(
      config,
      config.privateBucket,
      incomingKey(assetId),
      type,
      size,
    );
    return { ok: true, assetId, uploadUrl };
  } catch {
    return { ok: false, message: FAILED };
  }
}

export async function finishImageUploadAction(input: unknown): Promise<FinishImageUploadResult> {
  const config = filesConfig();
  if (!realAuthEnabled() || !config) return { ok: false, message: OFF };
  const parsed = finishSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: FAILED };
  const who = await uploader();
  if (!("userId" in who)) return { ok: false, message: who.message };
  const { assetId } = parsed.data;

  const db = serviceClient();
  const { data: asset } = await db
    .from("assets")
    .select("owner_id, visibility, security_status, mime_type, size_bytes")
    .eq("id", assetId)
    .maybeSingle();
  if (!asset || asset.owner_id !== who.userId || asset.visibility !== "PUBLIC") {
    return { ok: false, message: "That upload has expired. Choose the image again." };
  }
  const image = publicImage(assetId);
  if (!image) return { ok: false, message: OFF };
  if (asset.security_status === "CLEAN") return { ok: true, image };
  if (asset.security_status !== "PENDING_SCAN") return { ok: false, message: NOT_AN_IMAGE };

  const incoming = { bucket: config.privateBucket, key: incomingKey(assetId) };
  const verdict = (clean: boolean) =>
    db.rpc("finish_upload", { p_owner: who.userId, p_asset: assetId, p_clean: clean });
  try {
    const stored = await headObject(config, incoming.bucket, incoming.key);
    if (!stored) return { ok: false, message: "The upload didn't finish. Try again." };
    const type = asset.mime_type;
    const good =
      stored.size === Number(asset.size_bytes) &&
      stored.contentType === type &&
      isPublicImageType(type) &&
      bytesMatchType(await readStart(config, incoming.bucket, incoming.key), type);
    if (!good) {
      await verdict(false);
      await deleteObject(config, incoming.bucket, incoming.key);
      return { ok: false, message: NOT_AN_IMAGE };
    }
    await copyObject(config, incoming, {
      bucket: config.publicBucket,
      key: publicImageKey(assetId),
    });
    const { error } = await verdict(true);
    if (error) return { ok: false, message: FAILED };
    // The checked copy is public now; the waiting copy can go. A leftover is
    // removed by the bucket's lifecycle rule, so a failure here doesn't matter.
    await deleteObject(config, incoming.bucket, incoming.key).catch(() => undefined);
    return { ok: true, image };
  } catch {
    return { ok: false, message: FAILED };
  }
}
