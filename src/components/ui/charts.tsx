/**
 * Simple charts drawn with SVG and HTML on the Modgeto tokens (D-081), no
 * chart library. Each one states its meaning in text and offers the numbers
 * as a table, so nothing depends on seeing the shape, on colour, or on hover
 * (CLAUDE.md §8, §14). Server-renderable: no state, no effects.
 */
import { cn } from "@/lib/utils";

const numberFormat = new Intl.NumberFormat("en-GB");
export const formatCount = (n: number) => numberFormat.format(n);

function DataTable({
  caption,
  headers,
  rows,
}: {
  caption: string;
  headers: [string, string, ...string[]];
  rows: (string | number)[][];
}) {
  return (
    <details className="group text-body-sm">
      <summary className="w-fit cursor-pointer rounded-sm text-label text-primary-text underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        <span className="group-open:hidden">Show table</span>
        <span className="hidden group-open:inline">Hide table</span>
      </summary>
      <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-surface-subtle">
            <tr>
              {headers.map((h, i) => (
                <th
                  key={h}
                  scope="col"
                  className={cn(
                    "px-3 py-2 text-caption font-medium text-foreground-secondary",
                    i > 0 && "text-right",
                  )}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={String(row[0])} className="border-t border-border">
                {row.map((cell, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" className="px-3 py-2 font-normal text-foreground">
                      {cell}
                    </th>
                  ) : (
                    <td key={i} className="px-3 py-2 text-right text-foreground tabular-nums">
                      {typeof cell === "number" ? formatCount(cell) : cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export type TrendPoint = { label: string; shortLabel: string; value: number };

/**
 * Daily counts as columns. The total and the busiest day are stated in text;
 * the first, middle and last dates label the axis.
 */
export function TrendChart({
  title,
  points,
  unit,
}: {
  title: string;
  points: TrendPoint[];
  /** Plural noun for the count, e.g. "sign-ups". */
  unit: string;
}) {
  const total = points.reduce((t, p) => t + p.value, 0);
  const max = Math.max(0, ...points.map((p) => p.value));
  const busiest = max > 0 ? points.find((p) => p.value === max) : undefined;
  const width = Math.max(points.length, 1) * 10;
  const height = 100;
  const ticks =
    points.length > 2 ? [0, Math.floor((points.length - 1) / 2), points.length - 1] : [0];
  return (
    <figure className="flex min-w-0 flex-col gap-3 rounded-xl bg-surface p-5">
      <figcaption className="flex flex-col gap-1">
        <span className="text-label text-foreground-secondary">{title}</span>
        <span className="text-[1.75rem] leading-none text-numeral text-foreground">
          {formatCount(total)}
        </span>
        <span className="text-caption text-foreground-muted">
          {busiest
            ? `Busiest day ${busiest.label}: ${formatCount(busiest.value)} ${unit}`
            : `No ${unit} in this period`}
        </span>
      </figcaption>
      <div>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="h-28 w-full"
          aria-hidden="true"
          focusable="false"
        >
          <line
            x1={0}
            x2={width}
            y1={height - 0.5}
            y2={height - 0.5}
            className="stroke-border-strong"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          {points.map((p, i) => {
            const h = max > 0 ? (p.value / max) * (height - 4) : 0;
            return (
              <rect
                key={p.label}
                x={i * 10 + 1.5}
                width={7}
                y={height - h}
                height={h}
                rx={1.5}
                className="fill-primary"
              />
            );
          })}
        </svg>
        <div
          aria-hidden="true"
          className="mt-1 flex justify-between text-caption text-foreground-muted"
        >
          {ticks.map((i) => (
            <span key={i}>{points[i]?.shortLabel}</span>
          ))}
        </div>
      </div>
      <DataTable
        caption={`${title} by day`}
        headers={["Day", unit[0].toUpperCase() + unit.slice(1)]}
        rows={points.map((p) => [p.label, p.value])}
      />
    </figure>
  );
}

export type FunnelChartStep = { label: string; count: number; fromPrevious: string | null };

/**
 * A funnel as a list: each step's count, a bar relative to the first step,
 * and its share of the step before. Readable as text without the bars.
 */
export function FunnelChart({ label, steps }: { label: string; steps: FunnelChartStep[] }) {
  const first = Math.max(steps[0]?.count ?? 0, ...steps.map((s) => s.count));
  return (
    <ol aria-label={label} className="flex flex-col gap-3">
      {steps.map((s, i) => (
        <li key={s.label} className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-body-sm text-foreground">
              <span className="text-foreground-muted">{i + 1}.</span> {s.label}
            </span>
            <span className="text-body-sm text-foreground tabular-nums">
              {formatCount(s.count)}
              {s.fromPrevious !== null && (
                <span className="text-foreground-muted"> · {s.fromPrevious} of previous</span>
              )}
            </span>
          </div>
          <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-surface-subtle">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: first > 0 ? `${(s.count / first) * 100}%` : "0%" }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

export type BarListItem = { label: string; value: number };

/** Horizontal bars for a short list of categories, with the value in text. */
export function BarList({
  label,
  items,
  valueLabel,
}: {
  label: string;
  items: BarListItem[];
  /** Plural noun shown after each value, e.g. "Creatives". */
  valueLabel: string;
}) {
  const max = Math.max(0, ...items.map((i) => i.value));
  return (
    <ul aria-label={label} className="flex flex-col gap-3">
      {items.map((item) => (
        <li
          key={item.label}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5"
        >
          <span className="text-body-sm text-foreground">{item.label}</span>
          <span className="text-body-sm text-foreground tabular-nums">
            {formatCount(item.value)} <span className="text-foreground-muted">{valueLabel}</span>
          </span>
          <div
            aria-hidden="true"
            className="col-span-2 h-2.5 overflow-hidden rounded-full bg-surface-subtle"
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: max > 0 ? `${(item.value / max) * 100}%` : "0%" }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
