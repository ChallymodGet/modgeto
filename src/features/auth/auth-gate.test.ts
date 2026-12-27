import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/supabase/service-client", () => ({ serviceClient: () => ({}) }));

const { emailKey } = await import("./auth-gate");

describe("emailKey (D-072)", () => {
  it("is the same for the same address however it's typed", () => {
    expect(emailKey(" Ada@Example.com ")).toBe(emailKey("ada@example.com"));
  });
  it("never contains the address and fits the limit table's key", () => {
    const key = emailKey("ada@example.com");
    expect(key).not.toContain("ada");
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });
});
