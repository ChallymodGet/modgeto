/**
 * Admin Capacity Pricing (docs/04 §30, docs/06 §79, D-001, D-046). Read-only
 * in V1: the approved prices for both markets with the two intended discount
 * points marked, and the effective-dated price periods. A price change is a
 * product decision first; it then ships as new rows that never rewrite past
 * billing events.
 */
import { Info, TrendingDown } from "lucide-react";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { formatMoney, money } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { CapacityPriceRecord } from "@/types";
import { pricePeriods, priceTable, servicesCount } from "./subscriptions-model";

export function AdminCapacityPricing({
  records,
  now,
}: {
  records: CapacityPriceRecord[];
  /** ISO time used to pick the prices in effect. */
  now: string;
}) {
  const rows = priceTable(records, now);
  const periods = pricePeriods(records, now);
  const price = (minor: bigint | null, currency: "NGN" | "USD") =>
    minor === null ? "Not set" : minor === 0n ? "Free" : formatMoney(money(minor, currency));

  return (
    <PageContainer>
      <PageHeader
        title="Capacity pricing"
        description="Monthly prices for Published-Service capacity in each market."
        back={{ href: "/admin/subscriptions", label: "Subscriptions" }}
      />
      <div className="flex flex-col gap-6">
        <p className="flex items-start gap-2 rounded-lg bg-surface-subtle px-4 py-3 text-body-sm text-foreground-secondary">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-foreground-muted" />
          Read-only in V1. Prices change only through a recorded product decision, and a change adds
          new dated prices without touching past billing.
        </p>

        <Panel
          id="prices"
          headingLevel="h2"
          title="Prices in effect"
          description="5 Services cost less than 4, and 10 cost less than 9. Both are intended."
        >
          <div
            role="region"
            aria-label="Prices in effect"
            tabIndex={0}
            className="overflow-x-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-focus"
          >
            <table className="w-full text-body-sm">
              <caption className="sr-only">Monthly price by number of Published Services</caption>
              <thead className="bg-surface-subtle text-left">
                <tr>
                  <th
                    scope="col"
                    className="px-2.5 py-2.5 font-medium text-foreground-secondary sm:px-4"
                  >
                    Capacity
                  </th>
                  <th
                    scope="col"
                    className="px-2.5 py-2.5 text-right font-medium text-foreground-secondary sm:px-4"
                  >
                    <span className="flex flex-col items-end">
                      <span className="max-sm:sr-only">Nigeria</span>
                      <span className="text-caption font-normal">NGN</span>
                    </span>
                  </th>
                  <th
                    scope="col"
                    className="px-2.5 py-2.5 text-right font-medium text-foreground-secondary sm:px-4"
                  >
                    <span className="flex flex-col items-end">
                      <span className="max-sm:sr-only">International</span>
                      <span className="text-caption font-normal">USD</span>
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.limit}>
                    <th
                      scope="row"
                      className="px-2.5 py-2.5 text-left font-medium text-foreground sm:px-4"
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        {servicesCount(r.limit)}
                        {r.discount && (
                          <Badge tone="info">
                            <TrendingDown aria-hidden="true" />
                            Discount
                            <span className="sr-only">
                              : costs less than {r.limit - 1} Services
                            </span>
                          </Badge>
                        )}
                      </span>
                    </th>
                    <td className="px-2.5 py-2.5 text-right text-foreground tabular-nums sm:px-4">
                      {price(r.NG, "NGN")}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-foreground tabular-nums sm:px-4">
                      {price(r.INTL, "USD")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-body-sm text-foreground-secondary">
            One Published Service is always free. Nigerian prices are fixed plan prices, not
            currency conversions.
          </p>
        </Panel>

        <Panel
          id="history"
          headingLevel="h2"
          title="Price periods"
          description="Each period is a set of dated prices. Past periods stay as they were."
        >
          <ol className="flex flex-col divide-y divide-border">
            {periods.map((p) => (
              <li
                key={p.effectiveFrom}
                className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
              >
                <span className="flex flex-col gap-0.5">
                  <span className="text-label text-foreground">
                    From {formatDate(p.effectiveFrom)}
                    {p.effectiveUntil ? ` to ${formatDate(p.effectiveUntil)}` : ""}
                  </span>
                  <span className="text-caption text-foreground-secondary">{p.rows} prices</span>
                </span>
                {p.current ? (
                  <Badge tone="success">In effect</Badge>
                ) : (
                  <Badge tone="neutral">{p.effectiveFrom > now ? "Scheduled" : "Ended"}</Badge>
                )}
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </PageContainer>
  );
}
