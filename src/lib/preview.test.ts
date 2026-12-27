import { afterEach, describe, expect, it, vi } from "vitest";
import { devRoutesEnabled, productRoutesEnabled } from "./preview";

afterEach(() => vi.unstubAllEnvs());

function run(env: Record<string, string>) {
  vi.stubEnv("NODE_ENV", env.NODE_ENV ?? "production");
  vi.stubEnv("PRODUCT_LAUNCHED", env.PRODUCT_LAUNCHED ?? "");
  vi.stubEnv("ENABLE_DEV_ROUTES", env.ENABLE_DEV_ROUTES ?? "");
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
  it("only an exact true counts", () => {
    expect(run({ PRODUCT_LAUNCHED: "TRUE", ENABLE_DEV_ROUTES: "1" })).toEqual({
      product: false,
      showcase: false,
    });
  });
});
