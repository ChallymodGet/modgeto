/**
 * Admin Insights (D-081, amends D-079): growth, the PRD §31 funnels and core
 * metrics, and the health of the queues and schedules the platform runs.
 * Totals and ratios only. Errors and uptime live in Sentry and Vercel.
 */
import { CircleAlert, CircleCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import NextLink from "next/link";
import { PageContainer, PageHeader, Panel, Section } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import {
  BarList,
  FunnelChart,
  TrendChart,
  formatCount,
  type TrendPoint,
} from "@/components/ui/charts";
import { StatTile } from "@/components/ui/stat-tile";
import { cn } from "@/lib/utils";
import {
  HEALTH_WORDS,
  INSIGHT_PERIODS,
  duration,
  funnelSteps,
  healthItems,
  limitLabel,
  percent,
  type DayPoint,
  type HealthState,
  type InsightsData,
} from "./insights-model";

const longDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const shortDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const generatedFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

function points(series: DayPoint[], key: Exclude<keyof DayPoint, "day">): TrendPoint[] {
  return series.map((p) => {
    const date = new Date(`${p.day}T00:00:00Z`);
    return { label: longDay.format(date), shortLabel: shortDay.format(date), value: p[key] };
  });
}

const STATE_STYLE: Record<
  HealthState,
  { tone: "success" | "warning" | "danger"; Icon: LucideIcon }
> = {
  ok: { tone: "success", Icon: CircleCheck },
  attention: { tone: "warning", Icon: TriangleAlert },
  problem: { tone: "danger", Icon: CircleAlert },
};

function PeriodPicker({ days }: { days: number }) {
  return (
    <nav aria-label="Period">
      <ul className="flex gap-1 rounded-full border border-border bg-surface p-1">
        {INSIGHT_PERIODS.map((d) => (
          <li key={d}>
            <NextLink
              href={`/admin/insights?days=${d}`}
              aria-current={d === days ? "page" : undefined}
              className={cn(
                "flex h-9 min-w-11 items-center justify-center rounded-full px-3 text-label whitespace-nowrap",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                d === days
                  ? "bg-foreground font-semibold text-surface"
                  : "text-foreground-secondary hover:bg-surface-subtle hover:text-foreground",
              )}
            >
              {d} days
            </NextLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Metric({ label, value, note }: { label: string; value: string | null; note: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-surface p-4">
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="flex flex-col gap-1">
        <span className="text-[1.75rem] leading-none text-numeral text-foreground">
          {value ?? "—"}
        </span>
        <span className="text-caption text-foreground-muted">
          {value === null ? "Not enough data in this period" : note}
        </span>
      </dd>
    </div>
  );
}

export function AdminInsights({ data }: { data: InsightsData }) {
  const { series, funnels, metrics, totals, health } = data;
  const now = new Date(data.generatedAt);
  const checks = healthItems(data, now);
  const capacity = metrics.capacity.map((c) => ({
    label: c.limit === 1 ? "1 Service (free)" : `${c.limit} Services`,
    value: c.creatives,
  }));
  const ratio = (r: { numerator: number; denominator: number }) =>
    `${formatCount(r.numerator)} of ${formatCount(r.denominator)}`;

  return (
    <PageContainer className="flex flex-col gap-8 md:gap-10">
      <PageHeader
        title="Insights"
        description={`Growth, funnels and system health for the last ${data.days} days, from ${shortDay.format(new Date(`${data.since}T00:00:00Z`))}. Totals only: no names, messages or Brief content.`}
        actions={<PeriodPicker days={data.days} />}
        className="mb-0 md:mb-0"
      />

      <Section id="totals" title="Platform totals" description="Everyone, since launch.">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          <StatTile label="Accounts" value={formatCount(totals.accounts)} />
          <StatTile label="Fully verified" value={formatCount(totals.verified)} />
          <StatTile label="Creatives" value={formatCount(totals.creatives)} />
          <StatTile label="Clients with a Request" value={formatCount(totals.clients)} />
          <StatTile label="Published Services" value={formatCount(totals.publishedServices)} />
          <StatTile label="Requests" value={formatCount(totals.requests)} />
          <StatTile label="Projects" value={formatCount(totals.projects)} />
        </dl>
      </Section>

      <Section id="growth" title="Growth" description="Counts per day, in UTC.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <TrendChart title="Sign-ups" unit="sign-ups" points={points(series, "signups")} />
          <TrendChart
            title="Services published"
            unit="Services published"
            points={points(series, "published")}
          />
          <TrendChart
            title="Requests submitted"
            unit="Requests"
            points={points(series, "requests")}
          />
          <TrendChart
            title="Projects started"
            unit="Projects"
            points={points(series, "projects")}
          />
          <TrendChart
            title="Profile and Service views"
            unit="views"
            points={points(series, "views")}
          />
        </div>
      </Section>

      <Section
        id="funnels"
        title="Funnels"
        description="How many reached each step in this period. People or Requests can enter a step without the one before it in the same period."
      >
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Panel
            headingLevel="h3"
            title="Creative activation"
            description="People reaching each step."
          >
            <FunnelChart
              label="Creative activation funnel"
              steps={funnelSteps("creative", funnels.creative)}
            />
          </Panel>
          <Panel headingLevel="h3" title="Client" description="Page views, then Client steps.">
            <FunnelChart label="Client funnel" steps={funnelSteps("client", funnels.client)} />
          </Panel>
          <Panel headingLevel="h3" title="Commercial" description="Requests reaching each step.">
            <FunnelChart
              label="Commercial funnel"
              steps={funnelSteps("commercial", funnels.commercial)}
            />
          </Panel>
        </div>
      </Section>

      <Section id="metrics" title="Core metrics" description="Times are medians.">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Creative activation rate"
            value={percent(metrics.activation)}
            note={`${ratio(metrics.activation)} who signed up have published a Service`}
          />
          <Metric
            label="Request conversion"
            value={percent(metrics.requestConversion)}
            note={`${ratio(metrics.requestConversion)}: Requests per Service view`}
          />
          <Metric
            label="Project start conversion"
            value={percent(metrics.projectStart)}
            note={`${ratio(metrics.projectStart)} Requests have started a Project`}
          />
          <Metric
            label="Free-to-paid"
            value={percent(metrics.paid)}
            note={`${ratio(metrics.paid)} Creatives on a paid plan now`}
          />
          <Metric
            label="Time to first published Service"
            value={duration(metrics.timeToFirstServiceSeconds)}
            note="From sign-up"
          />
          <Metric
            label="Time to first Request"
            value={duration(metrics.timeToFirstRequestSeconds)}
            note="From the Creative's first published Service"
          />
          <Metric
            label="Request to Project start"
            value={duration(metrics.submissionToStartSeconds)}
            note="From submission to Start Project"
          />
        </dl>
        <Panel
          headingLevel="h3"
          title="Service capacity"
          description="Creatives by their current Published Service limit."
        >
          {capacity.length > 0 ? (
            <BarList
              label="Creatives by Service capacity"
              items={capacity}
              valueLabel="Creatives"
            />
          ) : (
            <p className="text-body-sm text-foreground-secondary">No Creatives yet.</p>
          )}
        </Panel>
      </Section>

      <Section
        id="health"
        title="System health"
        description={`The queues and schedules Modgeto runs itself. Errors, uptime and function logs are in Sentry and Vercel. Checked ${generatedFormat.format(now)}.`}
      >
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {checks.map((item) => {
            const { tone, Icon } = STATE_STYLE[item.state];
            return (
              <li key={item.label} className="flex flex-col gap-2 rounded-xl bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-label text-foreground">{item.label}</span>
                  <Badge tone={tone}>
                    <Icon aria-hidden="true" className="size-3.5" />
                    {HEALTH_WORDS[item.state]}
                  </Badge>
                </div>
                <p className="text-body-sm text-foreground-secondary">{item.detail}.</p>
              </li>
            );
          })}
        </ul>
        <Panel
          headingLevel="h3"
          title="Activity limits, last 24 hours"
          description="Attempts recorded by the rate limits. A sudden rise can mean a bot."
        >
          {health.limits.length > 0 ? (
            <BarList
              label="Rate-limit records in the last 24 hours"
              items={health.limits.map((l) => ({ label: limitLabel(l.bucket), value: l.hits }))}
              valueLabel="attempts"
            />
          ) : (
            <p className="text-body-sm text-foreground-secondary">
              Nothing recorded in the last 24 hours.
            </p>
          )}
        </Panel>
      </Section>
    </PageContainer>
  );
}
