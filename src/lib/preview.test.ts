import { afterEach, describe, expect, it, vi } from "vitest";
import { devRoutesEnabled, missingLaunchSettings, productRoutesEnabled } from "./preview";

afterEach(() => vi.unstubAllEnvs());

function run(env: Record<string, string>) {
  vi.stubEnv("NODE_ENV", env.NODE_ENV ?? "production");
  vi.stubEnv("PRODUCT_LAUNCHED", env.PRODUCT_LAUNCHED ?? "");
  vi.stubEnv("ENABLE_DEV_ROUTES", env.ENABLE_DEV_ROUTES ?? "");
  vi.stubEnv("DATA_SOURCE", env.DATA_SOURCE ?? "supabase");
  return { product: productRoutesEnabled(), showcase: devRoutesEnabled() };
}

describe("launch switch (D-040, D-073)", () => {
  it("serves everything on a developer's machine", () => {
    expect(run({ NODE_ENV: "development" })).toEqual({ product: true, showcase: true });
  });
  it("serves only the prelaunch page in production before launch", () => {
    expect(run({})).toEqual({ product: false, showcase: false });
  });
  it("opens the product at launch, never the showcase", () => {
    expect(run({ PRODUCT_LAUNCHED: "true" })).toEqual({ product: true, showcase: false });
  });
  it("opens both on a protected preview", () => {
    expect(run({ ENABLE_DEV_ROUTES: "true" })).toEqual({ product: true, showcase: true });
  });
  it("stays closed at launch without real data, rather than serve sample data (D-082)", () => {
    expect(run({ PRODUCT_LAUNCHED: "true", DATA_SOURCE: "" })).toEqual({
      product: false,
      showcase: false,
    });
    expect(run({ PRODUCT_LAUNCHED: "true", DATA_SOURCE: "fixtures" })).toEqual({
      product: false,
      showcase: false,
    });
  });
  it("only an exact true counts", () => {
    expect(run({ PRODUCT_LAUNCHED: "TRUE", ENABLE_DEV_ROUTES: "1" })).toEqual({
      product: false,
      showcase: false,
    });
  });
});

describe("missingLaunchSettings (D-082)", () => {
  const complete = {
    NODE_ENV: "production",
    PRODUCT_LAUNCHED: "true",
    DATA_SOURCE: "supabase",
    SITE_URL: "https://modgeto.com",
    NEXT_PUBLIC_SUPABASE_URL: "u",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "a",
    SUPABASE_SERVICE_ROLE_KEY: "s",
    CRON_SECRET: "c",
    TURNSTILE_SITE_KEY: "t",
    TURNSTILE_SECRET_KEY: "t",
    EMAIL_DELIVERY: "brevo",
    BREVO_API_KEY: "b",
    BREVO_SENDER_EMAIL: "hello@modgeto.com",
    PHONE_CODE_DELIVERY: "termii",
  } as unknown as NodeJS.ProcessEnv;

  it("is empty before launch and on a developer's machine", () => {
    expect(missingLaunchSettings({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toEqual([]);
    expect(
      missingLaunchSettings({
        NODE_ENV: "development",
        PRODUCT_LAUNCHED: "true",
      } as NodeJS.ProcessEnv),
    ).toEqual([]);
  });

  it("is empty when everything is set", () => {
    expect(missingLaunchSettings(complete)).toEqual([]);
  });

  it("names what is missing or wrong, never a value", () => {
    const found = missingLaunchSettings({
      ...complete,
      SITE_URL: "",
      BREVO_SENDER_EMAIL: undefined,
      DATA_SOURCE: "fixtures",
      EMAIL_DELIVERY: "log",
    });
    expect(found).toEqual([
      "SITE_URL",
      "BREVO_SENDER_EMAIL",
      "DATA_SOURCE (must be supabase)",
      "EMAIL_DELIVERY (must be brevo)",
    ]);
  });
});

describe("Server Actions before launch (D-082)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("refuse real writes in Production until launch", async () => {
    const { actionsEnabled } = await import("@/lib/supabase/env");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATA_SOURCE", "supabase");
    vi.stubEnv("ENABLE_DEV_ROUTES", "");
    vi.stubEnv("PRODUCT_LAUNCHED", "");
    expect(actionsEnabled()).toBe(false);
    vi.stubEnv("PRODUCT_LAUNCHED", "true");
    expect(actionsEnabled()).toBe(true);
  });

  it("work on a protected preview, and never with sample data", async () => {
    const { actionsEnabled } = await import("@/lib/supabase/env");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATA_SOURCE", "supabase");
    vi.stubEnv("ENABLE_DEV_ROUTES", "true");
    expect(actionsEnabled()).toBe(true);
    vi.stubEnv("DATA_SOURCE", "fixture");
    expect(actionsEnabled()).toBe(false);
  });
});
