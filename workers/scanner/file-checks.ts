/**
 * Which file types are allowed, and whether a file's first bytes really are
 * the type it claims (D-018, D-060, D-061). Shared by the app and the virus
 * scanner (D-062), so both check files the same way. Pure: no imports, and
 * only type syntax Node can strip, so the scanner runs it as is.
 */

/**
 * Raster images only. D-018 also allows SVG for a Creative's Service images;
 * it stays off until it can be cleaned of scripts (D-060).
 */
export const PUBLIC_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type PublicImageType = (typeof PUBLIC_IMAGE_TYPES)[number];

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

export function isPublicImageType(type: string): type is PublicImageType {
  return (PUBLIC_IMAGE_TYPES as readonly string[]).includes(type);
}

export function isPrivateFileType(type: string): type is PrivateFileType {
  return (PRIVATE_FILE_TYPES as readonly string[]).includes(type);
}

/** How many first bytes are read to check a file. */
export const SNIFF_BYTES = 512;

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

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

/**
 * Whether a private file's first bytes match the type it claims. Office files
 * are ZIP (new formats) or OLE (old formats) containers; plain text has no
 * signature, so it only must not contain binary zero bytes. The virus scan
 * looks inside every file.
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
