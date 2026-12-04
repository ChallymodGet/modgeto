"use client";

/**
 * Admin Subscriptions (docs/04 §30, docs/05 §30): every Creative's platform
 * subscription, grouped by status, with search by name, username or email.
 * Read-only. Platform billing only, never Client Project payments.
 */
import { CreditCard, Receipt, Search, Tag } from "lucide-react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageContainer, PageHeader, SectionLayout } from "@/components/layout/page";
import { capacityPriceLabel } from "@/components/subscription/subscription";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { subscriptionStatusLabel } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import {
  type SubscriptionGroup,
  type SubscriptionRow,
  MARKET_WORDS,
  SUBSCRIPTION_GROUP_LABELS,
  SUBSCRIPTION_GROUP_SLUGS,
  inSubscriptionGroup,
  searchSubscriptions,
  servicesCount as services,
} from "./subscriptions-model";

const ORDER: SubscriptionGroup[] = ["ALL", "ACTIVE", "PAST_DUE", "EXPIRED"];
const BASE = "/admin/subscriptions";

export function AdminSubscriptionsList({ rows }: { rows: SubscriptionRow[] }) {
  const params = useSearchParams();
  const slug = params.get("group");
  const group = ORDER.find((g) => SUBSCRIPTION_GROUP_SLUGS[g] === slug) ?? "ALL";
  const [query, setQuery] = useState("");
  const href = (g: SubscriptionGroup) =>
    g === "ALL" ? BASE : `${BASE}?group=${SUBSCRIPTION_GROUP_SLUGS[g]}`;
  const shown = searchSubscriptions(
    rows.filter((r) => inSubscriptionGroup(r.subscription, group)),
    query,
  ).sort((a, b) => a.name.localeCompare(b.name));
  const searching = query.trim().length > 0;

  const columns: Column<SubscriptionRow>[] = [
    {
      key: "creative",
      header: "Creative",
      cell: (r) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <NextLink
            href={`${BASE}/${r.subscription.id}`}
            className="w-fit rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {r.name}
          </NextLink>
          {r.username && (
            <span className="text-caption text-foreground-secondary">@{r.username}</span>
          )}
        </div>
      ),
    },
    {
      key: "capacity",
      header: "Capacity",
      cell: (r) => (
        <span className="flex flex-col">
          <span>{services(r.subscription.publishedServiceLimit)}</span>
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

  return (
    <PageContainer>
      <PageHeader
        title="Subscriptions"
        description="Every Creative's platform subscription. Read-only."
        actions={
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
        }
      />
      <SectionLayout
        label="Subscription groups"
        items={ORDER.map((g) => ({
          href: href(g),
          label: SUBSCRIPTION_GROUP_LABELS[g],
          count: rows.filter((r) => inSubscriptionGroup(r.subscription, g)).length,
        }))}
        currentHref={href(group)}
      >
        <div className="flex flex-col gap-5">
          <FormField label="Search subscriptions" hideLabel className="sm:max-w-sm">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
              />
              <Input
                type="search"
                placeholder="Name, username or email"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </FormField>
          <p role="status" className="sr-only">
            {shown.length} {shown.length === 1 ? "subscription" : "subscriptions"}
          </p>
          {shown.length === 0 ? (
            <EmptyState
              headingLevel="h2"
              icon={searching ? <Search /> : <CreditCard />}
              title={searching ? "No subscriptions match" : "No subscriptions here"}
              description={
                searching
                  ? "Try a name, a username or an email address."
                  : "Subscriptions with this status appear here."
              }
            />
          ) : (
            <ResponsiveTable
              caption={`${SUBSCRIPTION_GROUP_LABELS[group]} subscriptions`}
              columns={columns}
              rows={shown}
              rowKey={(r) => r.subscription.id}
              breakpoint="lg"
            />
          )}
        </div>
      </SectionLayout>
    </PageContainer>
  );
}
