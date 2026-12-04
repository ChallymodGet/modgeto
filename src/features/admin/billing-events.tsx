"use client";

/**
 * Admin Billing Events (docs/04 §30): every Paystack subscription event on
 * the platform, newest first, grouped into payments, failed payments and
 * changes, with search by Creative or Paystack reference. Read-only.
 * Platform subscription billing only; Client Project payments never appear here.
 */
import { Receipt, Search } from "lucide-react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageContainer, PageHeader, SectionLayout } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { type Market, MARKET_CURRENCY, formatMoney, money } from "@/lib/domain";
import { formatDateTime } from "@/lib/format";
import type { SubscriptionBillingEvent } from "@/types";
import {
  type BillingGroup,
  BILLING_EVENT_WORDS,
  BILLING_GROUP_LABELS,
  BILLING_GROUP_SLUGS,
  inBillingGroup,
  servicesCount,
} from "./subscriptions-model";

const ORDER: BillingGroup[] = ["ALL", "PAYMENTS", "FAILED", "CHANGES"];
const BASE = "/admin/subscriptions/billing-events";

export function AdminBillingEvents({
  events,
  owners,
  names,
}: {
  events: SubscriptionBillingEvent[];
  owners: Record<string, { creativeId: string; market: Market | null }>;
  names: Record<string, string>;
}) {
  const params = useSearchParams();
  const slug = params.get("group");
  const group = ORDER.find((g) => BILLING_GROUP_SLUGS[g] === slug) ?? "ALL";
  const [query, setQuery] = useState("");
  const href = (g: BillingGroup) =>
    g === "ALL" ? BASE : `${BASE}?group=${BILLING_GROUP_SLUGS[g]}`;
  const creative = (e: SubscriptionBillingEvent) =>
    names[owners[e.subscriptionId]?.creativeId ?? ""] ?? "Unknown Creative";
  const q = query.trim().toLowerCase();
  const shown = events
    .filter((e) => inBillingGroup(e, group))
    .filter(
      (e) =>
        !q ||
        creative(e).toLowerCase().includes(q) ||
        (e.paystackReference ?? "").toLowerCase().includes(q),
    );
  const amount = (e: SubscriptionBillingEvent) => {
    const market = owners[e.subscriptionId]?.market;
    return e.amountMinor === null || !market
      ? "None"
      : formatMoney(money(e.amountMinor, MARKET_CURRENCY[market]));
  };

  const columns: Column<SubscriptionBillingEvent>[] = [
    {
      key: "event",
      header: "Event",
      cell: (e) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-foreground">{BILLING_EVENT_WORDS[e.type]}</span>
          <NextLink
            href={`/admin/subscriptions/${e.subscriptionId}`}
            className="w-fit rounded-sm text-caption text-foreground-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {creative(e)}
          </NextLink>
        </div>
      ),
    },
    { key: "capacity", header: "Capacity", cell: (e) => servicesCount(e.publishedServiceLimit) },
    {
      key: "amount",
      header: "Amount",
      cell: (e) => <span className="tabular-nums">{amount(e)}</span>,
    },
    { key: "reference", header: "Paystack reference", cell: (e) => e.paystackReference ?? "None" },
    { key: "when", header: "When", cell: (e) => formatDateTime(e.occurredAt) },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Billing events"
        description="Paystack events for Creative subscriptions. Client Project payments never appear here."
        back={{ href: "/admin/subscriptions", label: "Subscriptions" }}
      />
      <SectionLayout
        label="Billing event groups"
        items={ORDER.map((g) => ({
          href: href(g),
          label: BILLING_GROUP_LABELS[g],
          count: events.filter((e) => inBillingGroup(e, g)).length,
        }))}
        currentHref={href(group)}
      >
        <div className="flex flex-col gap-5">
          <FormField label="Search billing events" hideLabel className="sm:max-w-sm">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
              />
              <Input
                type="search"
                placeholder="Creative or reference"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </FormField>
          <p role="status" className="sr-only">
            {shown.length} {shown.length === 1 ? "event" : "events"}
          </p>
          {shown.length === 0 ? (
            <EmptyState
              headingLevel="h2"
              icon={q ? <Search /> : <Receipt />}
              title={q ? "No events match" : "No events here"}
              description={
                q
                  ? "Try a Creative's name or a Paystack reference."
                  : "Events of this kind appear here."
              }
            />
          ) : (
            <ResponsiveTable
              caption={`${BILLING_GROUP_LABELS[group]} billing events`}
              columns={columns}
              rows={shown}
              rowKey={(e) => e.id}
              breakpoint="lg"
            />
          )}
        </div>
      </SectionLayout>
    </PageContainer>
  );
}
