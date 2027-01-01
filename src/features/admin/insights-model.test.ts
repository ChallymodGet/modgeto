import { describe, expect, it } from "vitest";
import { sampleInsights } from "@/lib/fixtures/insights";
import {
  FUNNEL_STEPS,
  duration,
  funnelSteps,
  healthItems,
  limitLabel,
  parsePeriod,
  percent,
  type InsightsData,
} from "./insights-model";

describe("parsePeriod", () => {
  it("accepts 7, 30 and 90 and falls back to 30", () => {
    expect(parsePeriod("7")).toBe(7);
    expect(parsePeriod(["90", "7"])).toBe(90);
    expect(parsePeriod("14")).toBe(30);
    expect(parsePeriod(undefined)).toBe(30);
    expect(parsePeriod("7.0x")).toBe(30);
  });
});

describe("percent", () => {
  it("rounds half up with whole numbers", () => {
    expect(percent({ numerator: 1, denominator: 8 })).toBe("13%"); // 12.5
    expect(percent({ numerator: 1, denominator: 3 })).toBe("33%");
    expect(percent({ numerator: 2, denominator: 3 })).toBe("67%");
    expect(percent({ numerator: 5, denominator: 5 })).toBe("100%");
    expect(percent({ numerator: 0, denominator: 9 })).toBe("0%");
  });

  it("is empty when there is nothing to divide by", () => {
    expect(percent({ numerator: 0, denominator: 0 })).toBeNull();
  });
});

describe("duration", () => {
  it("uses minutes, hours or days", () => {
    expect(duration(null)).toBeNull();
    expect(duration(20)).toBe("1 minute");
    expect(duration(45 * 60)).toBe("45 minutes");
    expect(duration(3600)).toBe("1 hour");
    expect(duration(30 * 3600)).toBe("30 hours");
    expect(duration(4 * 86_400)).toBe("4 days");
  });
});

describe("funnelSteps", () => {
  it("names every step and gives each its share of the one before", () => {
    const steps = funnelSteps("commercial", [10, 8, 0, 0, 0, 0, 0]);
    expect(steps.map((s) => s.label)).toEqual([...FUNNEL_STEPS.commercial]);
    expect(steps[0].fromPrevious).toBeNull();
    expect(steps[1].fromPrevious).toBe("80%");
    expect(steps[2].fromPrevious).toBe("0%");
    expect(steps[3].fromPrevious).toBeNull(); // nothing at the step before
  });

  it("matches the counts admin_insights returns for each funnel", () => {
    const data = sampleInsights(30);
    for (const key of ["creative", "client", "commercial"] as const) {
      expect(data.funnels[key]).toHaveLength(FUNNEL_STEPS[key].length);
    }
  });
});

describe("healthItems", () => {
  const now = new Date("2027-01-01T12:00:00Z");
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

  function withHealth(health: Partial<InsightsData["health"]>): InsightsData {
    const base = sampleInsights(7);
    return { ...base, health: { ...base.health, ...health } };
  }

  it("is all working on the sample data", () => {
    const sample = sampleInsights(7);
    const items = healthItems(sample, new Date(sample.generatedAt));
    expect(items.map((i) => i.label)).toEqual([
      "Email queue",
      "File scanning",
      "Subscription billing",
      "Email schedule",
      "Billing schedule",
      "Cleanup schedule",
    ]);
    expect(items.find((i) => i.label === "Email queue")?.state).toBe("ok");
    expect(items.find((i) => i.label === "Email schedule")?.state).toBe("ok");
  });

  it("flags failed emails and slow scans", () => {
    const items = healthItems(
      withHealth({
        email: { waiting: 4, oldestWaitingSeconds: 60, sent: 10, failed: 2 },
        files: { waiting: 3, oldestWaitingSeconds: 3600, blocked: 0 },
      }),
      now,
    );
    expect(items[0]).toMatchObject({ state: "problem" });
    expect(items[0].detail).toContain("2 failed");
    expect(items[1]).toMatchObject({ state: "problem" });
  });

  it("flags a schedule that hasn't run, ran late or failed", () => {
    const items = healthItems(
      withHealth({
        jobs: [
          { job: "send-emails", lastRunAt: minutesAgo(90), lastOk: true, lastOkAt: minutesAgo(90) },
          { job: "billing", lastRunAt: minutesAgo(30), lastOk: false, lastOkAt: minutesAgo(150) },
        ],
      }),
      now,
    );
    const byLabel = Object.fromEntries(items.map((i) => [i.label, i]));
    expect(byLabel["Email schedule"].state).toBe("attention");
    expect(byLabel["Billing schedule"].state).toBe("problem");
    expect(byLabel["Billing schedule"].detail).toContain("last success 3 hours ago");
    expect(byLabel["Cleanup schedule"]).toMatchObject({
      state: "attention",
      detail: "No run recorded yet",
    });
  });
});

describe("limitLabel", () => {
  it("names known limits and keeps unknown ones readable", () => {
    expect(limitLabel("auth_sign_in_ip")).toBe("Sign-in attempts, by network");
    expect(limitLabel("new_limit")).toBe("new limit");
  });
});
