import { describe, expect, it } from "vitest";
import { siteUrl } from "./site";

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

describe("siteUrl (D-082)", () => {
  it("uses SITE_URL when set", () => {
    expect(siteUrl(env({ SITE_URL: "https://modgeto.com", VERCEL_ENV: "preview" }))).toBe(
      "https://modgeto.com",
    );
  });

  it("links a Preview to itself, never to production", () => {
    expect(
      siteUrl(env({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "modgeto-git-x.vercel.app" })),
    ).toBe("https://modgeto-git-x.vercel.app");
    expect(siteUrl(env({ VERCEL_ENV: "preview", VERCEL_URL: "modgeto-abc.vercel.app" }))).toBe(
      "https://modgeto-abc.vercel.app",
    );
  });

  it("falls back to the Vercel address elsewhere", () => {
    expect(siteUrl(env({}))).toBe("https://modgeto.vercel.app");
    expect(siteUrl(env({ VERCEL_ENV: "production", VERCEL_URL: "x.vercel.app" }))).toBe(
      "https://modgeto.vercel.app",
    );
  });
});
