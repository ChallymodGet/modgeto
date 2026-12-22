import { describe, expect, it } from "vitest";
import { isProtectedPath } from "./session-proxy";

describe("isProtectedPath", () => {
  it("protects the workspaces and Admin", () => {
    for (const p of ["/app", "/app/creative", "/app/client/requests/x", "/admin", "/admin/users"]) {
      expect(isProtectedPath(p)).toBe(true);
    }
  });
  it("leaves public pages, auth and lookalike usernames open", () => {
    for (const p of [
      "/",
      "/charles",
      "/charles/brand",
      "/auth/sign-in",
      "/apple",
      "/administrator",
    ]) {
      expect(isProtectedPath(p)).toBe(false);
    }
  });
});
