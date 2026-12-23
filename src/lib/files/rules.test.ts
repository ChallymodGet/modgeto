import { describe, expect, it } from "vitest";
import {
  MAX_FILE_BYTES,
  attachmentDisposition,
  isPrivateFileType,
  privateBytesMatchType,
  privateFileKey,
  bytesMatchType,
  cleanFilename,
  isPublicImageKind,
  isPublicImageType,
  publicImageKey,
} from "./rules";

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(24).fill(0)]);

describe("file rules (D-018, D-060)", () => {
  it("caps files at 25 MB", () => {
    expect(MAX_FILE_BYTES).toBe(26_214_400);
  });

  it("allows raster images only for public images", () => {
    expect(isPublicImageType("image/png")).toBe(true);
    expect(isPublicImageType("image/svg+xml")).toBe(false);
    expect(isPublicImageType("application/pdf")).toBe(false);
  });

  it("recognises each image type by its first bytes", () => {
    expect(bytesMatchType(bytes(0xff, 0xd8, 0xff, 0xe0), "image/jpeg")).toBe(true);
    expect(bytesMatchType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), "image/png")).toBe(
      true,
    );
    expect(bytesMatchType(bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61), "image/gif")).toBe(true);
    const webp = bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50);
    expect(bytesMatchType(webp, "image/webp")).toBe(true);
  });

  it("refuses a file that only claims to be an image", () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script>");
    expect(bytesMatchType(html, "image/png")).toBe(false);
    expect(bytesMatchType(bytes(0x89, 0x50, 0x4e, 0x47), "image/jpeg")).toBe(false);
    expect(
      bytesMatchType(
        bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20),
        "image/webp",
      ),
    ).toBe(false);
  });

  it("names stored images by their file id, never by the original name", () => {
    expect(publicImageKey("0f8e7a52-3c1b-4d6e-9a2f-5b7c8d9e0a1b")).toBe(
      "images/0f8e7a52-3c1b-4d6e-9a2f-5b7c8d9e0a1b",
    );
  });

  it("knows which kinds are public images", () => {
    expect(isPublicImageKind("SERVICE_COVER")).toBe(true);
    expect(isPublicImageKind("PAYMENT_EVIDENCE")).toBe(false);
  });

  it("keeps original filenames safe to show", () => {
    expect(cleanFilename("C:\\Users\\me\\logo final.png")).toBe("logo final.png");
    expect(cleanFilename("../../etc/passwd")).toBe("passwd");
    expect(cleanFilename("a\u0000b\nc.png")).toBe("abc.png");
    expect(cleanFilename("")).toBe("file");
    expect(cleanFilename("x".repeat(300))).toHaveLength(255);
  });

  it("allows D-018's types for private files, never SVG", () => {
    expect(isPrivateFileType("application/pdf")).toBe(true);
    expect(isPrivateFileType("application/x-zip-compressed")).toBe(true);
    expect(isPrivateFileType("image/svg+xml")).toBe(false);
    expect(isPrivateFileType("text/html")).toBe(false);
    expect(privateFileKey("f1")).toBe("files/f1");
  });

  it("recognises private files by their first bytes", () => {
    const pdf = new TextEncoder().encode("%PDF-1.7\n");
    expect(privateBytesMatchType(pdf, "application/pdf")).toBe(true);
    expect(privateBytesMatchType(bytes(0x50, 0x4b, 0x03, 0x04), "application/zip")).toBe(true);
    expect(
      privateBytesMatchType(
        bytes(0x50, 0x4b, 0x03, 0x04),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ),
    ).toBe(true);
    expect(
      privateBytesMatchType(
        bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1),
        "application/msword",
      ),
    ).toBe(true);
    expect(privateBytesMatchType(new TextEncoder().encode("Brand notes"), "text/plain")).toBe(true);
  });

  it("refuses private files that aren't what they claim", () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script>");
    expect(privateBytesMatchType(html, "application/pdf")).toBe(false);
    expect(privateBytesMatchType(pdfLike(), "application/msword")).toBe(false);
    expect(privateBytesMatchType(new Uint8Array([0x4d, 0x5a, 0, 0]), "text/plain")).toBe(false);
    expect(privateBytesMatchType(new Uint8Array(), "text/plain")).toBe(false);
  });

  it("downloads under the original name, safely", () => {
    expect(attachmentDisposition("brief.pdf")).toBe(
      `attachment; filename="brief.pdf"; filename*=UTF-8''brief.pdf`,
    );
    expect(attachmentDisposition('Ọ́kra "final".pdf')).toBe(
      `attachment; filename="__kra _final_.pdf"; filename*=UTF-8''${encodeURIComponent('Ọ́kra "final".pdf')}`,
    );
    expect(attachmentDisposition("Kemi's logo (v2)!*.pdf")).toBe(
      `attachment; filename="Kemi's logo (v2)!*.pdf"; filename*=UTF-8''Kemi%27s%20logo%20%28v2%29%21%2A.pdf`,
    );
  });
});

function pdfLike() {
  return new TextEncoder().encode("%PDF-1.4");
}
