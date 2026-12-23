import { describe, expect, it } from "vitest";
import { CLIENT_EMAIL_EVENTS, CREATIVE_EMAIL_EVENTS, EMAIL_EVENT_IDS } from "./email-events";

describe("email switches (D-043, 8e-2d)", () => {
  const all = [...CREATIVE_EMAIL_EVENTS, ...CLIENT_EMAIL_EVENTS];

  it("uses ids the database accepts", () => {
    // notification_email_preferences.event_type check.
    for (const e of all) expect(e.id).toMatch(/^[A-Z][A-Za-z]{2,79}$/);
  });

  it("keeps Creative and Client switches apart, so one person can hold both", () => {
    expect(EMAIL_EVENT_IDS.size).toBe(all.length);
  });

  it("accepts no other ids", () => {
    expect(EMAIL_EVENT_IDS.has("REQUEST_SUBMITTED")).toBe(false);
    expect(EMAIL_EVENT_IDS.has("RequestSubmitted")).toBe(true);
  });
});
