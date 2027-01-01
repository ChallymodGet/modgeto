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

describe("sign-in limits (D-082)", () => {
  it("count one email from one network tightly, so others can't lock a person out", async () => {
    const { limitChecks, emailNetworkKey } = await import("./auth-gate");
    const here = limitChecks("signIn", "ada@example.com", "203.0.113.5");
    expect(here.map((c) => [c.bucket, c.limit])).toEqual([
      ["auth_sign_in_email_ip", 10],
      ["auth_sign_in_email", 50],
      ["auth_sign_in_ip", 60],
    ]);
    const elsewhere = limitChecks("signIn", "ada@example.com", "198.51.100.7");
    expect(elsewhere[0].key).not.toBe(here[0].key);
    expect(here[0].key).toBe(emailNetworkKey(" Ada@Example.com ", "203.0.113.5"));
    expect(here[0].key).not.toContain("ada");
  });

  it("leave sign-up and emailed links on the per-email and per-network limits", async () => {
    const { limitChecks } = await import("./auth-gate");
    expect(limitChecks("signUp", "ada@example.com", null).map((c) => c.bucket)).toEqual([
      "auth_sign_up_email",
      "auth_sign_up_ip",
    ]);
    expect(limitChecks("emailLink", "ada@example.com", null)[1].key).toBe("unknown");
  });
});
