import { describe, expect, it } from "vitest";
import { isSafeExternalUrl, safeExternalUrl } from "./url";

describe("safeExternalUrl (security review M4)", () => {
  it("allows http and https links with a host", () => {
    expect(safeExternalUrl("https://behance.net/ada")).toBe("https://behance.net/ada");
    expect(safeExternalUrl("  http://example.com  ")).toBe("http://example.com/");
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://example.com",
    "mailto:a@b.co",
    "//evil.example",
    "/relative/path",
    "example.com",
    "https://",
    "https://exa\nmple.com",
    "https://example.com/\u0000",
    "",
    "   ",
  ])("rejects %j", (input) => {
    expect(safeExternalUrl(input)).toBeNull();
    expect(isSafeExternalUrl(input)).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(safeExternalUrl(null)).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });
});
