import { describe, expect, it, vi } from "vitest";
import { plausibleToken, turnstileMode, verifyTurnstile } from "./turnstile";

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;
const keys = { TURNSTILE_SITE_KEY: "site-1", TURNSTILE_SECRET_KEY: "secret-1" };

describe("turnstileMode", () => {
  it("is on with both keys, anywhere", () => {
    expect(turnstileMode(env({ NODE_ENV: "production", ...keys }), false)).toEqual({
      kind: "on",
      siteKey: "site-1",
      secret: "secret-1",
    });
  });
  it("is off without keys locally and on Preview", () => {
    expect(turnstileMode(env({ NODE_ENV: "development" }), false).kind).toBe("off");
    expect(turnstileMode(env({ NODE_ENV: "production" }), true).kind).toBe("off");
  });
  it("refuses Guests in production without both keys", () => {
    expect(turnstileMode(env({ NODE_ENV: "production" }), false).kind).toBe("refuse");
    expect(
      turnstileMode(env({ NODE_ENV: "production", TURNSTILE_SITE_KEY: "site-1" }), false).kind,
    ).toBe("refuse");
  });
});

describe("verifyTurnstile", () => {
  const answer = (status: number, body: unknown) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status }));

  it("accepts what Cloudflare accepts, sending the secret, token and address", async () => {
    const fetcher = answer(200, { success: true, action: "guest_start" });
    expect(await verifyTurnstile("secret-1", "tok", "203.0.113.9", fetcher)).toBe(true);
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const sent = init.body as URLSearchParams;
    expect(sent.get("secret")).toBe("secret-1");
    expect(sent.get("response")).toBe("tok");
    expect(sent.get("remoteip")).toBe("203.0.113.9");
  });
  it("refuses a rejected token, another action, an error or no answer", async () => {
    expect(await verifyTurnstile("s", "tok", null, answer(200, { success: false }))).toBe(false);
    expect(
      await verifyTurnstile("s", "tok", null, answer(200, { success: true, action: "login" })),
    ).toBe(false);
    expect(await verifyTurnstile("s", "tok", null, answer(500, {}))).toBe(false);
    const down = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await verifyTurnstile("s", "tok", null, down)).toBe(false);
  });
  it("never calls Cloudflare without a plausible token", async () => {
    const fetcher = answer(200, { success: true });
    expect(await verifyTurnstile("s", "", null, fetcher)).toBe(false);
    expect(await verifyTurnstile("s", "x".repeat(2049), null, fetcher)).toBe(false);
    expect(await verifyTurnstile("s", 42, null, fetcher)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    expect(plausibleToken("abc")).toBe(true);
  });
});
