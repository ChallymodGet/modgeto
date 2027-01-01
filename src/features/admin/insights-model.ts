/**
 * Admin Insights (D-081): the shape `admin_insights` returns, and the pure
 * wording and arithmetic the screen needs. Totals and ratios only; nothing
 * here names a person or carries Brief content (PRD §31).
 */

export const INSIGHT_PERIODS = [7, 30, 90] as const;
export type InsightPeriod = (typeof INSIGHT_PERIODS)[number];

export function parsePeriod(value: string | string[] | undefined): InsightPeriod {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return (INSIGHT_PERIODS as readonly number[]).includes(n) ? (n as InsightPeriod) : 30;
}

export type Ratio = { numerator: number; denominator: number };

export type DayPoint = {
  day: string;
  signups: number;
  published: number;
  requests: number;
  projects: number;
  views: number;
};

export type JobRun = {
  job: "send-emails" | "billing" | "cleanup";
  lastRunAt: string;
  lastOk: boolean;
  lastOkAt: string | null;
};

export type InsightsData = {
  days: InsightPeriod;
  since: string;
  generatedAt: string;
  series: DayPoint[];
  funnels: { creative: number[]; client: number[]; commercial: number[] };
  metrics: {
    activation: Ratio;
    requestConversion: Ratio;
    projectStart: Ratio;
    timeToFirstServiceSeconds: number | null;
    timeToFirstRequestSeconds: number | null;
    submissionToStartSeconds: number | null;
    capacity: { limit: number; creatives: number }[];
    paid: Ratio;
  };
  totals: {
    accounts: number;
    verified: number;
    creatives: number;
    clients: number;
    publishedServices: number;
    requests: number;
    projects: number;
  };
  health: {
    email: { waiting: number; oldestWaitingSeconds: number | null; sent: number; failed: number };
    files: { waiting: number; oldestWaitingSeconds: number | null; blocked: number };
    billing: { pastDue: number; failedPayments: number; checkoutProblems: number };
    limits: { bucket: string; hits: number }[];
    jobs: JobRun[];
  };
};

// ------------------------------------------------------------------ funnels

/** Step names, in the order `admin_insights` returns the counts (PRD §31). */
export const FUNNEL_STEPS = {
  creative: [
    "Signed up",
    "Email verified",
    "Phone verified",
    "Creative profile complete",
    "First Service created",
    "First Service published",
    "First link shared",
  ],
  client: [
    "Profile views",
    "Service views",
    "Configuration started",
    "Brief started",
    "Brief completed",
    "Request submitted",
  ],
  commercial: [
    "Request submitted",
    "Creative reviewed",
    "Scope and price agreed",
    "Terms accepted",
    "Commitment confirmed",
    "Ready to Start",
    "Project started",
  ],
} as const;

export type FunnelKey = keyof typeof FUNNEL_STEPS;

export type FunnelStep = {
  label: string;
  count: number;
  /** Share of the previous step, or null for the first step or an empty previous step. */
  fromPrevious: string | null;
};

export function funnelSteps(key: FunnelKey, counts: number[]): FunnelStep[] {
  return FUNNEL_STEPS[key].map((label, i) => ({
    label,
    count: counts[i] ?? 0,
    fromPrevious:
      i === 0 ? null : percent({ numerator: counts[i] ?? 0, denominator: counts[i - 1] ?? 0 }),
  }));
}

// ------------------------------------------------------------------ numbers

/**
 * A whole-number percentage, rounded half up with integers only (CLAUDE.md §4
 * keeps floating point away from business numbers). Null when there's nothing
 * to divide by.
 */
export function percent({ numerator, denominator }: Ratio): string | null {
  if (denominator <= 0) return null;
  const value = Math.floor((numerator * 200 + denominator) / (denominator * 2));
  return `${value}%`;
}

/** A median duration in words: minutes under an hour, hours under two days, else days. */
export function duration(seconds: number | null): string | null {
  if (seconds === null) return null;
  const s = Math.max(0, seconds);
  if (s < 3600) {
    const m = Math.max(1, Math.round(s / 60));
    return `${m} ${m === 1 ? "minute" : "minutes"}`;
  }
  if (s < 172_800) {
    const h = Math.round(s / 3600);
    return `${h} ${h === 1 ? "hour" : "hours"}`;
  }
  const d = Math.round(s / 86_400);
  return `${d} days`;
}

export function sum(points: DayPoint[], key: Exclude<keyof DayPoint, "day">): number {
  return points.reduce((total, p) => total + p[key], 0);
}

// ------------------------------------------------------------------ health

export type HealthState = "ok" | "attention" | "problem";
export type HealthItem = { label: string; state: HealthState; detail: string };

const JOBS: { job: JobRun["job"]; label: string; everyMinutes: number }[] = [
  { job: "send-emails", label: "Email schedule", everyMinutes: 15 },
  { job: "billing", label: "Billing schedule", everyMinutes: 60 },
  { job: "cleanup", label: "Cleanup schedule", everyMinutes: 60 },
];

const count = (n: number) => n.toLocaleString("en-GB");

function ago(seconds: number): string {
  return duration(seconds) ?? "0 minutes";
}

/**
 * One line per system the platform runs itself. Errors and uptime are in
 * Sentry and Vercel; this covers the queues and schedules in our database.
 */
export function healthItems(data: InsightsData, now: Date): HealthItem[] {
  const { email, files, billing, jobs } = data.health;
  const items: HealthItem[] = [];

  items.push({
    label: "Email queue",
    state:
      email.failed > 0 ? "problem" : (email.oldestWaitingSeconds ?? 0) > 3600 ? "attention" : "ok",
    detail:
      `${count(email.waiting)} waiting, ${count(email.sent)} sent and ${count(email.failed)} failed in this period` +
      (email.oldestWaitingSeconds !== null
        ? `. Oldest due ${ago(email.oldestWaitingSeconds)} ago`
        : ""),
  });

  items.push({
    label: "File scanning",
    state:
      (files.oldestWaitingSeconds ?? 0) > 1800 ? "problem" : files.waiting > 0 ? "attention" : "ok",
    detail:
      `${count(files.waiting)} waiting for a scan, ${count(files.blocked)} blocked in this period` +
      (files.oldestWaitingSeconds !== null
        ? `. Oldest received ${ago(files.oldestWaitingSeconds)} ago`
        : ""),
  });

  items.push({
    label: "Subscription billing",
    state:
      billing.checkoutProblems > 0
        ? "problem"
        : billing.pastDue > 0 || billing.failedPayments > 0
          ? "attention"
          : "ok",
    detail: `${count(billing.pastDue)} past due now; ${count(billing.failedPayments)} failed renewals and ${count(billing.checkoutProblems)} subscription payment problems in this period`,
  });

  for (const { job, label, everyMinutes } of JOBS) {
    const run = jobs.find((j) => j.job === job);
    if (!run) {
      items.push({ label, state: "attention", detail: "No run recorded yet" });
      continue;
    }
    const since = Math.round((now.getTime() - new Date(run.lastRunAt).getTime()) / 1000);
    // Hobby adds up to 15 minutes of jitter; allow three missed runs before flagging.
    const late = since > (everyMinutes * 3 + 15) * 60;
    items.push({
      label,
      state: !run.lastOk ? "problem" : late ? "attention" : "ok",
      detail: run.lastOk
        ? `Last ran ${ago(since)} ago`
        : `Last run ${ago(since)} ago failed` +
          (run.lastOkAt
            ? `; last success ${ago(Math.round((now.getTime() - new Date(run.lastOkAt).getTime()) / 1000))} ago`
            : ""),
    });
  }

  return items;
}

const LIMIT_LABELS: Record<string, string> = {
  auth_sign_in_ip: "Sign-in attempts, by network",
  auth_sign_in_email: "Sign-in attempts, by email",
  auth_sign_in_email_ip: "Sign-in attempts, by email and network",
  auth_sign_up_ip: "Sign-up attempts, by network",
  auth_sign_up_email: "Sign-up attempts, by email",
  auth_email_link_ip: "Email link requests, by network",
  auth_email_link_email: "Email link requests, by email",
  password_check: "Password checks",
  username_check: "Username checks",
  file_upload: "File uploads",
  guest_file_upload_network: "Guest file uploads, by network",
  image_upload: "Image uploads",
  page_view_ip: "Page views, by network",
};

export function limitLabel(bucket: string): string {
  return LIMIT_LABELS[bucket] ?? bucket.replace(/_/g, " ");
}

export const HEALTH_WORDS: Record<HealthState, string> = {
  ok: "Working",
  attention: "Check",
  problem: "Problem",
};
