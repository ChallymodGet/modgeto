"use client";

/**
 * Admin Billing Events (docs/04 §30): every Paystack subscription event on
 * the platform, newest first, grouped into payments, failed payments and
 * changes, with search by Creative or Paystack reference. Read-only.
 * Platform subscription billing only; Client Project payments never appear here.
 */
import { Receipt } from "lucide-react";
import { useState } from "react";
import { servicesCount } from "@/lib/format";
import { type Column } from "@/components/ui/responsive-table";
import { type Market, MARKET_CURRENCY } from "@/lib/domain";
import { matchesQuery } from "@/lib/collections";
import { formatDateTime, formatAmount } from "@/lib/format";
import type { SubscriptionBillingEvent } from "@/types";
import { AdminListScreen, useGroupFilter } from "./admin-list";
import { AdminLink } from "./admin-parts";
import {
  type BillingGroup,
  BILLING_EVENT_WORDS,
  BILLING_GROUP_LABELS,
  inBillingGroup,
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
  const filter = useGroupFilter(ORDER, BASE);
  const { group } = filter;
  const [query, setQuery] = useState("");
  const creative = (e: SubscriptionBillingEvent) =>
    names[owners[e.subscriptionId]?.creativeId ?? ""] ?? "Unknown Creative";
  const shown = events
    .filter((e) => inBillingGroup(e, group))
    .filter((e) => matchesQuery(query, [creative(e), e.paystackReference]));
  const amount = (e: SubscriptionBillingEvent) => {
    const market = owners[e.subscriptionId]?.market;
    return e.amountMinor === null || !market
      ? "None"
      : formatAmount(e.amountMinor, MARKET_CURRENCY[market]);
  };

  const columns: Column<SubscriptionBillingEvent>[] = [
    {
      key: "event",
      header: "Event",
      cell: (e) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-foreground">{BILLING_EVENT_WORDS[e.type]}</span>
          <AdminLink
            href={`/admin/subscriptions/${e.subscriptionId}`}
            className="w-fit text-caption text-foreground-secondary"
          >
            {creative(e)}
          </AdminLink>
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
    <AdminListScreen
      header={{
        title: "Billing events",
        description:
          "Paystack events for Creative subscriptions. Client Project payments never appear here.",
        back: { href: "/admin/subscriptions", label: "Subscriptions" },
      }}
      groupsLabel="Billing event groups"
      filter={filter}
      labels={BILLING_GROUP_LABELS}
      count={(g) => events.filter((e) => inBillingGroup(e, g)).length}
      search={{
        label: "Search billing events",
        placeholder: "Creative or reference",
        query,
        onQueryChange: setQuery,
      }}
      noun={["event", "events"]}
      empty={{
        icon: <Receipt />,
        title: "No events here",
        description: "Events of this kind appear here.",
      }}
      noMatch={{
        title: "No events match",
        description: "Try a Creative's name or a Paystack reference.",
      }}
      caption={`${BILLING_GROUP_LABELS[group]} billing events`}
      columns={columns}
      rows={shown}
      rowKey={(e) => e.id}
    />
  );
}
