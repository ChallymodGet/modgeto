/**
 * File rules (D-018, D-060): what each kind of upload may be, how big, and
 * whether a file's first bytes match the type it claims. Pure, so the server
 * and the tests share one copy.
 */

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

/**
 * Raster images only. D-018 also allows SVG for a Creative's Service images;
 * it stays off until it can be cleaned of scripts (D-060).
 */
export const PUBLIC_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type PublicImageType = (typeof PUBLIC_IMAGE_TYPES)[number];

export function isPublicImageType(type: string): type is PublicImageType {
  return (PUBLIC_IMAGE_TYPES as readonly string[]).includes(type);
}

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

const startsWith = (bytes: Uint8Array, sig: readonly number[], offset = 0) =>
  sig.every((b, i) => bytes[offset + i] === b);

/** Whether the file's first bytes are really this image type. */
export function bytesMatchType(bytes: Uint8Array, type: PublicImageType): boolean {
  switch (type) {
    case "image/jpeg":
      return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case "image/png":
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "image/gif":
      return startsWith(bytes, [0x47, 0x49, 0x46, 0x38]);
    case "image/webp":
      // "RIFF" .... "WEBP"
      return (
        startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
        startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
      );
  }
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

/** D-018's allowlist for files other people upload (no SVG). */
export const PRIVATE_FILE_TYPES = [
  ...PUBLIC_IMAGE_TYPES,
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "application/zip",
  "application/x-zip-compressed",
] as const;
export type PrivateFileType = (typeof PRIVATE_FILE_TYPES)[number];

export function isPrivateFileType(type: string): type is PrivateFileType {
  return (PRIVATE_FILE_TYPES as readonly string[]).includes(type);
}

/** Where a private file lives in the private bucket, named by its file id only. */
export function privateFileKey(fileId: string) {
  return `files/${fileId}`;
}

/** How many first bytes the server reads to check a file. */
export const SNIFF_BYTES = 512;

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

/**
 * Whether a private file's first bytes match the type it claims. Office files
 * are ZIP (new formats) or OLE (old formats) containers; plain text has no
 * signature, so it only must not contain binary zero bytes. The virus scan
 * (Phase 10c) looks inside every file.
 */
export function privateBytesMatchType(bytes: Uint8Array, type: PrivateFileType): boolean {
  switch (type) {
    case "image/jpeg":
    case "image/png":
    case "image/gif":
    case "image/webp":
      return bytesMatchType(bytes, type);
    case "application/pdf":
      return startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    case "application/zip":
    case "application/x-zip-compressed":
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
    case "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      return startsWith(bytes, ZIP);
    case "application/msword":
    case "application/vnd.ms-excel":
    case "application/vnd.ms-powerpoint":
      return startsWith(bytes, OLE);
    case "text/plain":
      return bytes.length > 0 && !bytes.includes(0);
  }
}

/**
 * A Content-Disposition header that downloads the file under its original
 * name, safely: plain ASCII fallback plus the exact name encoded (RFC 6266).
 */
export function attachmentDisposition(filename: string): string {
  const fallback = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename).replace(/['()*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}
