/**
 * File rules (D-018, D-060): what each kind of upload may be, how big, and
 * whether a file's first bytes match the type it claims. Pure, so the server
 * and the tests share one copy. The type checks live with the virus scanner
 * (D-062), so the app and the scanner check files the same way.
 */

export {
  PRIVATE_FILE_TYPES,
  PUBLIC_IMAGE_TYPES,
  SNIFF_BYTES,
  bytesMatchType,
  isPrivateFileType,
  isPublicImageType,
  privateBytesMatchType,
  type PrivateFileType,
  type PublicImageType,
} from "../../../workers/scanner/file-checks";

/** 25 MB per file (D-018). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Uploads started per person per hour, per kind (images, private files): plenty for real use, few enough to stop abuse. */
export const UPLOADS_PER_HOUR = 60;

/**
 * Guests (not signed in) upload Brief files on a tighter leash (D-061): each
 * Guest, and all Guests on one network together, since a network can start
 * many Guests an hour (D-054).
 */
export const GUEST_UPLOADS_PER_HOUR = 20;
export const GUEST_UPLOADS_PER_NETWORK_PER_HOUR = 60;

/** Images on storefronts: a Creative's own uploads, shown publicly. */
export const PUBLIC_IMAGE_KINDS = [
  "PROFILE_IMAGE",
  "SERVICE_COVER",
  "WORK_SAMPLE",
  "BRIEF_VISUAL_EXAMPLE",
] as const;
export type PublicImageKind = (typeof PUBLIC_IMAGE_KINDS)[number];

export function isPublicImageKind(kind: string): kind is PublicImageKind {
  return (PUBLIC_IMAGE_KINDS as readonly string[]).includes(kind);
}

/**
 * Where a public image lives: named by its random file id only, so its
 * address follows from the id, can't be guessed, and never shows the
 * original filename. Storage keeps the checked content type.
 */
export function publicImageKey(fileId: string) {
  return `images/${fileId}`;
}

/**
 * Where an upload waits in the private bucket until it has been checked.
 * Storage deletes anything left here after a day (R2 lifecycle rule, D-060).
 */
export function incomingKey(fileId: string) {
  return `incoming/${fileId}`;
}

/** A display-safe original filename: no paths or control characters, at most 255 characters. */
export function cleanFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (cleaned || "file").slice(0, 255);
}

// ---------------------------------------------------------------------------
// Private files (Phase 10b, D-061)
// ---------------------------------------------------------------------------

/** Files people share inside a Request; never public. */
export const PRIVATE_FILE_KINDS = [
  "CLIENT_BRIEF_UPLOAD",
  "CLARIFICATION_ATTACHMENT",
  "PAYMENT_EVIDENCE",
] as const;
export type PrivateFileKind = (typeof PRIVATE_FILE_KINDS)[number];

/** Where a private file lives in the private bucket, named by its file id only. */
export function privateFileKey(fileId: string) {
  return `files/${fileId}`;
}

/**
 * A Content-Disposition header that downloads the file under its original
 * name, safely: plain ASCII fallback plus the exact name encoded (RFC 6266).
 */
export function attachmentDisposition(filename: string): string {
  const fallback = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename).replace(/['()*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}
