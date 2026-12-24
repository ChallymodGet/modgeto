import { describe, expect, it } from "vitest";
import { NOT_FOUND_PATH, isAdminPath, isProtectedPath } from "./session-proxy";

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

describe("isAdminPath", () => {
  it("matches the Admin area only", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/users/x")).toBe(true);
    expect(isAdminPath("/administrator")).toBe(false);
    expect(isAdminPath("/app/admin")).toBe(false);
  });

  it("sends non-Admins to a path no route matches", () => {
    // Five segments: deeper than any route, so Next.js answers 404.
    expect(NOT_FOUND_PATH.split("/").filter(Boolean)).toHaveLength(5);
  });
});
