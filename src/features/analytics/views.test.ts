import { describe, expect, it } from "vitest";
import { notAView, viewReportSchema } from "./views";

const browser =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const h = (init: Record<string, string>) => new Headers(init);

describe("notAView (D-079)", () => {
  it("counts an ordinary browser", () => {
    expect(notAView(h({ "user-agent": browser }))).toBe(false);
  });

  it.each([
    "Googlebot/2.1 (+http://www.google.com/bot.html)",
    "facebookexternalhit/1.1",
    "Slackbot-LinkExpanding 1.0",
    "WhatsApp/2.23 preview",
    "Mozilla/5.0 HeadlessChrome/120.0",
    "curl/8.4.0",
  ])("ignores %s", (agent) => {
    expect(notAView(h({ "user-agent": agent }))).toBe(true);
  });

  it("ignores requests without a user agent", () => {
    expect(notAView(h({}))).toBe(true);
  });

  it("ignores prefetches", () => {
    expect(notAView(h({ "user-agent": browser, "sec-purpose": "prefetch" }))).toBe(true);
    expect(notAView(h({ "user-agent": browser, purpose: "prefetch" }))).toBe(true);
  });
});

describe("viewReportSchema", () => {
  const id = "8b4b61fc-7514-58d1-8b71-92bbf1511b7a";
  it("accepts a profile or Service id", () => {
    expect(viewReportSchema.safeParse({ kind: "profile", id }).success).toBe(true);
    expect(viewReportSchema.safeParse({ kind: "service", id }).success).toBe(true);
  });
  it("refuses anything else", () => {
    expect(viewReportSchema.safeParse({ kind: "request", id }).success).toBe(false);
    expect(viewReportSchema.safeParse({ kind: "profile", id: "ada" }).success).toBe(false);
    expect(viewReportSchema.safeParse(null).success).toBe(false);
  });
});
