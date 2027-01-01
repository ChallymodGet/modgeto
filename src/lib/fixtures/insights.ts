/**
 * Sample Admin Insights for fixture mode (D-022, D-081). Deterministic, from
 * FIXTURE_NOW, so screenshots are stable. Supabase mode reads the real
 * numbers from `admin_insights`.
 */
import type { DayPoint, InsightPeriod, InsightsData } from "@/features/admin/insights-model";
import { FIXTURE_NOW } from "./time";

const DAY = 86_400_000;

/** A small repeatable wave, so the charts have shape without randomness. */
function wave(i: number, base: number, spread: number): number {
  return Math.max(0, base + ((i * 5 + 3) % (spread * 2 + 1)) - spread);
}

export function sampleInsights(days: InsightPeriod): InsightsData {
  const today = Date.UTC(
    FIXTURE_NOW.getUTCFullYear(),
    FIXTURE_NOW.getUTCMonth(),
    FIXTURE_NOW.getUTCDate(),
  );
  const series: DayPoint[] = Array.from({ length: days }, (_, i) => ({
    day: new Date(today - (days - 1 - i) * DAY).toISOString().slice(0, 10),
    signups: wave(i, 4, 3),
    published: wave(i + 2, 1, 1),
    requests: wave(i + 5, 3, 2),
    projects: wave(i + 1, 1, 1),
    views: wave(i, 60, 25),
  }));
  const scale = days / 30;
  const n = (v: number) => Math.round(v * scale);
  return {
    days,
    since: series[0].day,
    generatedAt: FIXTURE_NOW.toISOString(),
    series,
    funnels: {
      creative: [n(120), n(104), n(92), n(61), n(44), n(33), n(27)],
      client: [n(1850), n(1320), n(240), n(168), n(121), n(96)],
      commercial: [n(96), n(88), n(54), n(49), n(41), n(38), n(31)],
    },
    metrics: {
      activation: { numerator: n(33), denominator: n(120) },
      requestConversion: { numerator: n(96), denominator: n(1320) },
      projectStart: { numerator: n(31), denominator: n(96) },
      timeToFirstServiceSeconds: (2 * DAY) / 1000 + 5 * 3600,
      timeToFirstRequestSeconds: (6 * DAY) / 1000,
      submissionToStartSeconds: (4 * DAY) / 1000,
      capacity: [
        { limit: 1, creatives: 212 },
        { limit: 2, creatives: 18 },
        { limit: 3, creatives: 24 },
        { limit: 5, creatives: 31 },
        { limit: 10, creatives: 9 },
      ],
      paid: { numerator: 82, denominator: 294 },
    },
    totals: {
      accounts: 1240,
      verified: 1106,
      creatives: 294,
      clients: 512,
      publishedServices: 401,
      requests: 880,
      projects: 236,
    },
    health: {
      email: { waiting: 2, oldestWaitingSeconds: 240, sent: n(1430), failed: 0 },
      files: { waiting: 0, oldestWaitingSeconds: null, blocked: 1 },
      billing: { pastDue: 3, failedPayments: 2, checkoutProblems: 0 },
      limits: [
        { bucket: "auth_sign_in_ip", hits: 184 },
        { bucket: "auth_sign_up_ip", hits: 41 },
        { bucket: "file_upload", hits: 96 },
        { bucket: "page_view_ip", hits: 2210 },
      ],
      jobs: [
        {
          job: "billing",
          lastRunAt: new Date(FIXTURE_NOW.getTime() - 22 * 60_000).toISOString(),
          lastOk: true,
          lastOkAt: new Date(FIXTURE_NOW.getTime() - 22 * 60_000).toISOString(),
        },
        {
          job: "cleanup",
          lastRunAt: new Date(FIXTURE_NOW.getTime() - 41 * 60_000).toISOString(),
          lastOk: true,
          lastOkAt: new Date(FIXTURE_NOW.getTime() - 41 * 60_000).toISOString(),
        },
        {
          job: "send-emails",
          lastRunAt: new Date(FIXTURE_NOW.getTime() - 9 * 60_000).toISOString(),
          lastOk: true,
          lastOkAt: new Date(FIXTURE_NOW.getTime() - 9 * 60_000).toISOString(),
        },
      ],
    },
  };
}
