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

describe("domain events (Phase 11a, D-063)", () => {
  it("only raise emails under switches people can turn off", async () => {
    const { readFileSync } = await import("node:fs");
    const sql = [
      "supabase/migrations/20261223000009_domain_events.sql",
      "supabase/migrations/20261223000013_subscription_renewals.sql",
    ]
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    const used = [...sql.matchAll(/public\.notify\([^,]+,\s*'([A-Za-z]+)'/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(10);
    for (const id of used) expect(EMAIL_EVENT_IDS.has(id), id).toBe(true);
    // Every Client and Creative switch is in use (subscriptions since Phase 12b).
    const unused = [...EMAIL_EVENT_IDS].filter((id) => !used.includes(id));
    expect(unused).toEqual([]);
  });
});
