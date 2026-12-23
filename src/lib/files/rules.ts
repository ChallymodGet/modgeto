/**
 * File rules (D-018, D-060): what each kind of upload may be, how big, and
 * whether a file's first bytes match the type it claims. Pure, so the server
 * and the tests share one copy.
 */

/** 25 MB per file (D-018). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Uploads started per person per hour: plenty for building a Service, few enough to stop abuse. */
export const IMAGE_UPLOADS_PER_HOUR = 60;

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
