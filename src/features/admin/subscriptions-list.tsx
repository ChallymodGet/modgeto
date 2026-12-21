"use client";

/**
 * Admin Subscriptions (docs/04 §30, docs/05 §30): every Creative's platform
 * subscription, grouped by status, with search by name, username or email.
 * Read-only. Platform billing only, never Client Project payments.
 */
import { CreditCard, Receipt, Tag } from "lucide-react";
import { useState } from "react";
import { capacityPriceLabel } from "@/components/subscription/subscription";
import { servicesCount } from "@/lib/format";
import { ButtonLink } from "@/components/ui/button";
import { type Column } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { subscriptionStatusLabel } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import { AdminListScreen, RecordCell, useGroupFilter } from "./admin-list";
import {
  type SubscriptionGroup,
  type SubscriptionRow,
  MARKET_WORDS,
  SUBSCRIPTION_GROUP_LABELS,
  inSubscriptionGroup,
  searchSubscriptions,
} from "./subscriptions-model";

const ORDER: SubscriptionGroup[] = ["ALL", "ACTIVE", "PAST_DUE", "EXPIRED"];
const BASE = "/admin/subscriptions";

const COLUMNS: Column<SubscriptionRow>[] = [
  {
    key: "creative",
    header: "Creative",
    cell: (r) => (
      <RecordCell
        href={`${BASE}/${r.subscription.id}`}
        title={r.name}
        detail={r.username && `@${r.username}`}
      />
    ),
  },
  {
    key: "capacity",
    header: "Capacity",
    cell: (r) => (
      <span className="flex flex-col">
        <span>{servicesCount(r.subscription.publishedServiceLimit)}</span>
        <span className="text-caption text-foreground-secondary">{r.servicesUsed} in use</span>
      </span>
    ),
  },
  {
    key: "price",
    header: "Price",
    cell: (r) =>
      r.subscription.market
        ? capacityPriceLabel(r.subscription.publishedServiceLimit, r.subscription.market)
        : "Free",
  },
  {
    key: "market",
    header: "Market",
    cell: (r) => (r.subscription.market ? MARKET_WORDS[r.subscription.market] : "Not chosen"),
  },
  {
    key: "period",
    header: "Period ends",
    cell: (r) =>
      r.subscription.currentPeriodEnd ? formatDate(r.subscription.currentPeriodEnd) : "None",
  },
  {
    key: "status",
    header: "Status",
    wideOnCard: true,
    cell: (r) => <StatusBadge status={subscriptionStatusLabel(r.subscription.status)} />,
  },
];

export function AdminSubscriptionsList({ rows }: { rows: SubscriptionRow[] }) {
  const filter = useGroupFilter(ORDER, BASE);
  const { group } = filter;
  const [query, setQuery] = useState("");
  const shown = searchSubscriptions(
    rows.filter((r) => inSubscriptionGroup(r.subscription, group)),
    query,
  ).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <AdminListScreen
      header={{
        title: "Subscriptions",
        description: "Every Creative's platform subscription. Read-only.",
        actions: (
          <>
            <ButtonLink href={`${BASE}/capacity-pricing`} variant="secondary">
              <Tag aria-hidden="true" />
              Capacity pricing
            </ButtonLink>
            <ButtonLink href={`${BASE}/billing-events`} variant="secondary">
              <Receipt aria-hidden="true" />
              Billing events
            </ButtonLink>
          </>
        ),
      }}
      groupsLabel="Subscription groups"
      filter={filter}
      labels={SUBSCRIPTION_GROUP_LABELS}
      count={(g) => rows.filter((r) => inSubscriptionGroup(r.subscription, g)).length}
      search={{
        label: "Search subscriptions",
        placeholder: "Name, username or email",
        query,
        onQueryChange: setQuery,
      }}
      noun={["subscription", "subscriptions"]}
      empty={{
        icon: <CreditCard />,
        title: "No subscriptions here",
        description: "Subscriptions with this status appear here.",
      }}
      noMatch={{
        title: "No subscriptions match",
        description: "Try a name, a username or an email address.",
      }}
      caption={`${SUBSCRIPTION_GROUP_LABELS[group]} subscriptions`}
      columns={COLUMNS}
      rows={shown}
      rowKey={(r) => r.subscription.id}
    />
  );
}
