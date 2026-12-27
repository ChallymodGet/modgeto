import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkProviderCode,
  codeMessage,
  deliverPhoneCode,
  phoneCodeDelivery,
  providerMakesCode,
} from "./phone-delivery";

const termii = {
  NODE_ENV: "production",
  PHONE_CODE_DELIVERY: "termii",
  TERMII_BASE_URL: "https://v4.api.termii.example/",
  TERMII_API_KEY: "test-key",
} as unknown as NodeJS.ProcessEnv;

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("phoneCodeDelivery (D-053)", () => {
  const env = (e: Record<string, string>) => e as unknown as NodeJS.ProcessEnv;

  it("logs codes on local runs when nothing is set", () => {
    expect(phoneCodeDelivery(env({ NODE_ENV: "development" }))).toEqual({
      kind: "log",
      channel: "voice",
    });
  });

  it("is off in production unless Termii is chosen, so it never guesses", () => {
    expect(phoneCodeDelivery(env({ NODE_ENV: "production" })).kind).toBe("off");
    expect(
      phoneCodeDelivery(env({ NODE_ENV: "production", PHONE_CODE_DELIVERY: "log" })).kind,
    ).toBe("off");
  });

  it("never logs codes in a production build, even a preview (D-072)", () => {
    expect(phoneCodeDelivery(env({ NODE_ENV: "production", ENABLE_DEV_ROUTES: "true" })).kind).toBe(
      "off",
    );
  });

  it("uses Termii when chosen, by voice unless SMS is set", () => {
    expect(phoneCodeDelivery(termii)).toEqual({ kind: "termii", channel: "voice" });
    expect(phoneCodeDelivery({ ...termii, PHONE_CODE_CHANNEL: "sms" }).channel).toBe("sms");
  });
});

describe("deliverPhoneCode", () => {
  it("asks Termii Voice Token to call, with our tries and expiry, and keeps the pin id", async () => {
    const fetchMock = mockFetch(200, {
      code: "ok",
      pinId: "pin-123",
      message: "Successfully Sent",
    });
    const result = await deliverPhoneCode("+2348031234567", null, termii);
    expect(result).toEqual({ ok: true, ref: "pin-123" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://v4.api.termii.example/api/sms/otp/send/voice");
    expect(JSON.parse(init.body as string)).toEqual({
      api_key: "test-key",
      phone_number: "2348031234567",
      pin_attempts: 5,
      pin_time_to_live: 10,
      pin_length: 6,
    });
  });

  it("treats a call without a pin id as not sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch(200, { code: "ok" });
    expect(await deliverPhoneCode("+2348031234567", null, termii)).toEqual({ ok: false });
  });

  it("texts the approved message on the DND route when SMS is chosen", async () => {
    const fetchMock = mockFetch(200, { code: "ok" });
    const env = { ...termii, PHONE_CODE_CHANNEL: "sms", TERMII_SENDER_ID: "Modgeto" };
    expect(await deliverPhoneCode("+2348031234567", "482915", env)).toEqual({
      ok: true,
      ref: null,
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://v4.api.termii.example/api/sms/send");
    expect(JSON.parse(init.body as string)).toEqual({
      api_key: "test-key",
      to: "2348031234567",
      from: "Modgeto",
      sms: codeMessage("482915"),
      type: "plain",
      channel: "dnd",
    });
  });

  it("reports failure when Termii refuses, without logging the key or full number", async () => {
    mockFetch(400, { message: "Insufficient balance" });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await deliverPhoneCode("+2348031234567", null, termii)).ok).toBe(false);
    const logged = log.mock.calls.flat().join(" ");
    expect(logged).toContain("Insufficient balance");
    expect(logged).not.toContain("test-key");
    expect(logged).not.toContain("2348031234567");
  });

  it("reports failure when Termii is unreachable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network");
      }),
    );
    expect((await deliverPhoneCode("+2348031234567", null, termii)).ok).toBe(false);
  });

  it("refuses to send without https settings or a Sender ID for SMS", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = mockFetch(200, { code: "ok" });
    expect(
      (await deliverPhoneCode("+2348031234567", null, { ...termii, TERMII_BASE_URL: "http://x" }))
        .ok,
    ).toBe(false);
    expect(
      (await deliverPhoneCode("+2348031234567", "123456", { ...termii, PHONE_CODE_CHANNEL: "sms" }))
        .ok,
    ).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never sends when switched off", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = mockFetch(200, { code: "ok" });
    const off = { NODE_ENV: "production" } as unknown as NodeJS.ProcessEnv;
    const result = await deliverPhoneCode("+2348031234567", "1", off, {
      kind: "off",
      channel: "voice",
    });
    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("knows Termii makes voice codes, and the server makes the rest", () => {
    expect(providerMakesCode({ kind: "termii", channel: "voice" })).toBe(true);
    expect(providerMakesCode({ kind: "termii", channel: "sms" })).toBe(false);
    expect(providerMakesCode({ kind: "log", channel: "voice" })).toBe(false);
  });
});

describe("checkProviderCode (Termii Verify Token)", () => {
  it("sends the pin id and code, and reads Termii's verdict", async () => {
    const fetchMock = mockFetch(200, { pinId: "pin-123", verified: "True", msisdn: "234" });
    expect(await checkProviderCode("pin-123", "482915", "+2348031234567", termii)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://v4.api.termii.example/api/sms/otp/verify");
    expect(JSON.parse(init.body as string)).toEqual({
      api_key: "test-key",
      pin_id: "pin-123",
      pin: "482915",
    });
    mockFetch(200, { verified: false });
    expect(await checkProviderCode("pin-123", "000000", "+2348031234567", termii)).toBe(false);
  });

  it("counts a 400 without a verdict as a wrong code", async () => {
    mockFetch(400, { message: "Invalid pin" });
    expect(await checkProviderCode("pin-123", "000000", "+2348031234567", termii)).toBe(false);
  });

  it("does not count a try when Termii can't answer (bad key, limits, outages)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const status of [401, 403, 429, 500]) {
      mockFetch(status, { message: "nope" });
      expect(await checkProviderCode("pin-123", "000000", "+2348031234567", termii)).toBeNull();
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network");
      }),
    );
    expect(await checkProviderCode("pin-123", "000000", "+2348031234567", termii)).toBeNull();
  });
});
