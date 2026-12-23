import { describe, expect, it } from "vitest";
import {
  MAX_FILE_BYTES,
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
});
