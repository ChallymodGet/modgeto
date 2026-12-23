"use server";

/**
 * Private file uploads (Phase 10b, D-061): Brief files, clarification
 * attachments and payment evidence. Same two steps as public images (D-060):
 *
 * 1. `startFileUploadAction` records the file and returns a short-lived link
 *    that accepts exactly this type and size, in the private bucket.
 * 2. `finishFileUploadAction` checks what arrived: size, type and first
 *    bytes. A file that isn't what it claims is blocked and deleted; a good
 *    one waits for the virus scan (Phase 10c) before anyone can download it.
 *
 * Guests may upload Brief files (D-024); the person always comes from the
 * verified session (D-048). Linking a file to a Request is checked again by
 * the database when it's submitted.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { UploadedFile } from "@/components/brief/file-uploader";
import { clientIp } from "@/features/auth/request-ip";
import {
  GUEST_UPLOADS_PER_HOUR,
  GUEST_UPLOADS_PER_NETWORK_PER_HOUR,
  UPLOADS_PER_HOUR,
  MAX_FILE_BYTES,
  PRIVATE_FILE_KINDS,
  SNIFF_BYTES,
  cleanFilename,
  isPrivateFileType,
  incomingKey,
  privateBytesMatchType,
  privateFileKey,
} from "@/lib/files/rules";
import {
  copyObject,
  deleteObject,
  filesConfig,
  headObject,
  readStart,
  signedUploadUrl,
} from "@/lib/files/storage";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";
import { serviceClient } from "@/lib/supabase/service-client";

export type StartFileUploadResult =
  { ok: true; assetId: string; uploadUrl: string } | { ok: false; message: string };
export type FinishFileUploadResult =
  { ok: true; file: UploadedFile } | { ok: false; message: string };

const FAILED = "Couldn't upload the file. Check your connection and try again.";
const OFF = "File uploads aren't available yet.";
const NOT_ALLOWED =
  "isn't a supported file type. Use an image, PDF, Office document, text or ZIP file.";

const startSchema = z.strictObject({
  kind: z.enum(PRIVATE_FILE_KINDS),
  type: z.string().max(200),
  size: z.number().int().min(1).max(MAX_FILE_BYTES),
  filename: z.string().max(1000),
});
const finishSchema = z.strictObject({ assetId: z.guid() });

/** Refusals from the database that the person can act on. */
const KNOWN = new Set(["ACCOUNT_SUSPENDED", "NOT_FOUND", "SIGN_IN_REQUIRED"]);

/** The person uploading: an account or a Guest, from the verified session. */
async function uploader(): Promise<{ id: string; guest: boolean } | null> {
  const { data } = await (await serverClient()).auth.getClaims();
  const sub = data?.claims?.sub;
  return sub ? { id: sub, guest: data.claims.is_anonymous === true } : null;
}

async function uploaderId(): Promise<string | null> {
  return (await uploader())?.id ?? null;
}

/** Whether this upload is within the hourly limits; null when the check failed. */
async function withinUploadLimits(who: { id: string; guest: boolean }): Promise<boolean | null> {
  const db = serviceClient();
  const note = async (bucket: string, key: string, limit: number) => {
    const { data, error } = await db.rpc("note_action_rate", {
      p_bucket: bucket,
      p_key: key,
      p_limit: limit,
      p_window_seconds: 3600,
    });
    return error ? null : data === true;
  };
  if (!who.guest) return note("file_upload", who.id, UPLOADS_PER_HOUR);
  // The network first, so one Guest can't use up its network's share alone.
  const network = await note(
    "guest_file_upload_network",
    (await clientIp()) ?? "unknown",
    GUEST_UPLOADS_PER_NETWORK_PER_HOUR,
  );
  if (network !== true) return network;
  return note("file_upload", who.id, GUEST_UPLOADS_PER_HOUR);
}

export async function startFileUploadAction(input: unknown): Promise<StartFileUploadResult> {
  const config = filesConfig();
  if (!realAuthEnabled() || !config) return { ok: false, message: OFF };
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) {
    const tooBig = parsed.error.issues.some((i) => i.path[0] === "size" && i.code === "too_big");
    return {
      ok: false,
      message: tooBig ? "Files can be up to 25 MB. Choose a smaller one." : FAILED,
    };
  }
  const { kind, type, size, filename } = parsed.data;
  const name = cleanFilename(filename);
  if (!isPrivateFileType(type)) return { ok: false, message: `${name} ${NOT_ALLOWED}` };
  const who = await uploader();
  if (!who) return { ok: false, message: "Refresh the page, then try again." };
  const userId = who.id;

  const allowed = await withinUploadLimits(who);
  if (allowed === null) return { ok: false, message: FAILED };
  if (!allowed) return { ok: false, message: "Too many uploads. Wait an hour, then try again." };

  const db = serviceClient();

  const assetId = randomUUID();
  const { error } = await db.rpc("create_upload", {
    p_id: assetId,
    p_owner: userId,
    p_bucket: config.privateBucket,
    // Where the file ends up; the browser uploads to incoming/ (D-062).
    p_key: privateFileKey(assetId),
    p_filename: name,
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

export async function finishFileUploadAction(input: unknown): Promise<FinishFileUploadResult> {
  const config = filesConfig();
  if (!realAuthEnabled() || !config) return { ok: false, message: OFF };
  const parsed = finishSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: FAILED };
  const userId = await uploaderId();
  if (!userId) return { ok: false, message: "Refresh the page, then try again." };
  const { assetId } = parsed.data;

  const db = serviceClient();
  const { data: asset } = await db
    .from("assets")
    .select(
      "owner_id, visibility, security_status, mime_type, size_bytes, original_filename, object_key, received_at",
    )
    .eq("id", assetId)
    .maybeSingle();
  if (!asset || asset.owner_id !== userId || asset.visibility !== "PRIVATE") {
    return { ok: false, message: "That upload has expired. Choose the file again." };
  }
  const name = asset.original_filename;
  const file = { assetId, name, sizeBytes: Number(asset.size_bytes) };
  if (asset.security_status === "BLOCKED") return { ok: false, message: `${name} ${NOT_ALLOWED}` };
  // Already received or checked (a repeated finish): nothing more to do.
  if (asset.security_status === "CLEAN" || asset.received_at) return { ok: true, file };

  const bucket = config.privateBucket;
  // Checked where the browser uploaded it, then copied to where only the
  // server writes, so a reused upload link can't change it (D-062).
  const key = incomingKey(assetId);
  try {
    const stored = await headObject(config, bucket, key);
    if (!stored) return { ok: false, message: "The upload didn't finish. Try again." };
    const type = asset.mime_type;
    const good =
      stored.size === Number(asset.size_bytes) &&
      stored.contentType === type &&
      isPrivateFileType(type) &&
      privateBytesMatchType(await readStart(config, bucket, key, SNIFF_BYTES), type);
    if (!good) {
      await db.rpc("finish_upload", { p_owner: userId, p_asset: assetId, p_clean: false });
      await deleteObject(config, bucket, key);
      return {
        ok: false,
        message: `${name} isn't the kind of file its name says. Choose another.`,
      };
    }
    // A good file is marked received (only the first finish copies it), moved
    // to its place, and waits for the virus scanner as Processing (D-062).
    const { data: won, error } = await db.rpc("receive_private_upload", {
      p_owner: userId,
      p_asset: assetId,
    });
    if (error) return { ok: false, message: FAILED };
    if (!won) return { ok: true, file };
    await copyObject(config, { bucket, key }, { bucket, key: asset.object_key });
    await deleteObject(config, bucket, key).catch(() => undefined); // storage clears incoming/ daily too
    await db.rpc("release_private_upload", { p_owner: userId, p_asset: assetId });
    return { ok: true, file };
  } catch {
    return { ok: false, message: FAILED };
  }
}
