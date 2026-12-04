"use client";

/**
 * Admin Subscription Detail (docs/04 §30, docs/05 §30): capacity, Service
 * use, the free Service, billing period, status and events, read-only.
 * Billing changes happen through Paystack and the Creative's own
 * Subscription page. Platform billing only; never Client Project payments.
 * Reads this browser's simulated subscription so it matches the Creative's view.
 */
import { ArrowRight, Eye } from "lucide-react";
import NextLink from "next/link";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { capacityPriceLabel } from "@/components/subscription/subscription";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { useBillingEvents, useSubscription } from "@/features/subscriptions/simulated-subscription";
import {
  consumesCapacity,
  effectiveCapacity,
  formatMoney,
  graceEndsAt,
  MARKET_CURRENCY,
  money,
  serviceStatusLabel,
  subscriptionStatusLabel,
} from "@/lib/domain";
import { formatDate, formatDateTime } from "@/lib/format";
import type {
  AuditEvent,
  CreativeProfile,
  Service,
  Subscription,
  SubscriptionBillingEvent,
} from "@/types";
import { AuditList, Facts, linkClass } from "./admin-parts";
import { BILLING_EVENT_WORDS, MARKET_WORDS, servicesCount } from "./subscriptions-model";

export function AdminSubscriptionDetail(props: {
  subscription: Subscription;
  creative: CreativeProfile | null;
  services: Service[];
  events: SubscriptionBillingEvent[];
  audit: AuditEvent[];
  names: Record<string, string>;
}) {
  const s = useSubscription(props.subscription, props.subscription.creativeId)!;
  const events = useBillingEvents(props.events, s.creativeId);
  const name = props.names[s.creativeId] ?? "Unknown Creative";
  const inEffect = effectiveCapacity(s.status, s.publishedServiceLimit);
  const inUse = props.services.filter((x) => consumesCapacity(x.lifecycle)).length;
  const freeId = props.creative?.selectedFreeServiceId ?? null;
  const services = props.services.filter((x) => x.lifecycle !== "ARCHIVED");
  const amount = (minor: bigint | null) =>
    minor === null || !s.market ? "None" : formatMoney(money(minor, MARKET_CURRENCY[s.market]));

  return (
    <PageContainer>
      <PageHeader
        title={name}
        eyebrow="Subscription"
        back={{ href: "/admin/subscriptions", label: "Subscriptions" }}
        status={<StatusBadge status={subscriptionStatusLabel(s.status)} />}
        actions={
          <ButtonLink href={`/admin/users/${s.creativeId}`} variant="secondary">
            View account
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
        }
      />

      <div className="flex flex-col gap-6">
        <p className="flex items-start gap-2 rounded-lg bg-surface-subtle px-4 py-3 text-body-sm text-foreground-secondary">
          <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-foreground-muted" />
          Read-only. Billing changes happen through Paystack and {name.split(" ")[0]}&apos;s own
          Subscription page.
        </p>

        <Panel id="capacity" headingLevel="h2" title="Capacity">
          <Facts
            rows={[
              ["Purchased", servicesCount(s.publishedServiceLimit)],
              ["In effect now", servicesCount(inEffect)],
              ["Using capacity", servicesCount(inUse)],
              ["Price", s.market ? capacityPriceLabel(s.publishedServiceLimit, s.market) : "Free"],
              ["Market", s.market ? MARKET_WORDS[s.market] : "Not chosen yet"],
              [
                "Scheduled change",
                s.scheduledServiceLimit !== null && s.currentPeriodEnd
                  ? `${servicesCount(s.scheduledServiceLimit)} from ${formatDate(s.currentPeriodEnd)}`
                  : "None",
              ],
            ]}
          />
          {inEffect < s.publishedServiceLimit && (
            <p className="text-body-sm text-foreground-secondary">
              Only the one free Published Service counts while the subscription is{" "}
              {subscriptionStatusLabel(s.status).label.toLowerCase()}.
            </p>
          )}
        </Panel>

        <Panel id="period" headingLevel="h2" title="Billing period">
          <Facts
            rows={[
              [
                "Period",
                s.currentPeriodStart && s.currentPeriodEnd
                  ? `${formatDate(s.currentPeriodStart)} to ${formatDate(s.currentPeriodEnd)}`
                  : "No billing period",
              ],
              ["Ends at period end", s.cancelAtPeriodEnd ? "Yes" : "No"],
              ["Past due since", s.pastDueSince ? formatDate(s.pastDueSince) : "Not past due"],
              [
                "Grace period ends",
                s.status === "PAST_DUE" && s.pastDueSince
                  ? formatDate(graceEndsAt(new Date(s.pastDueSince)).toISOString())
                  : "Not applicable",
              ],
              ["Paystack customer", s.paystackCustomerCode ?? "None"],
              ["Paystack subscription", s.paystackSubscriptionCode ?? "None"],
              ["Started", formatDate(s.createdAt)],
              ["Last updated", formatDate(s.updatedAt)],
            ]}
          />
        </Panel>

        <Panel
          id="services"
          headingLevel="h2"
          title={`Services (${services.length})`}
          description="Published and Unavailable Services use capacity. One of them is always free."
        >
          {services.length === 0 ? (
            <p className="text-body-sm text-foreground-secondary">No Services yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {services.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span className="flex flex-wrap items-center gap-2">
                    <NextLink href={`/admin/services/${x.id}`} className={linkClass}>
                      {x.name}
                    </NextLink>
                    {x.id === freeId && <Badge tone="neutral">Free Service</Badge>}
                  </span>
                  <StatusBadge status={serviceStatusLabel(x.lifecycle, x.moderation)} />
                </li>
              ))}
            </ul>
          )}
          {!freeId && services.length > 0 && (
            <p className="text-body-sm text-foreground-secondary">
              No free Service chosen. If capacity falls to 1, the earliest-published eligible
              Service keeps the free slot.
            </p>
          )}
        </Panel>

        <Panel
          id="events"
          headingLevel="h2"
          title="Billing events"
          description="From Paystack. Platform subscription billing only."
        >
          {events.length === 0 ? (
            <p className="text-body-sm text-foreground-secondary">No billing events yet.</p>
          ) : (
            <ol className="flex flex-col divide-y divide-border">
              {events.map((e) => (
                <li
                  key={e.id}
                  className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                >
                  <span className="flex flex-col gap-0.5">
                    <span className="text-label text-foreground">
                      {BILLING_EVENT_WORDS[e.type]}
                    </span>
                    <span className="text-caption text-foreground-secondary">
                      {servicesCount(e.publishedServiceLimit)}
                      {e.paystackReference ? ` · Ref ${e.paystackReference}` : ""}
                    </span>
                  </span>
                  <span className="flex flex-col gap-0.5 sm:items-end">
                    <span className="text-body-sm text-foreground tabular-nums">
                      {amount(e.amountMinor)}
                    </span>
                    <time
                      dateTime={e.occurredAt}
                      className="text-caption text-foreground-secondary"
                    >
                      {formatDateTime(e.occurredAt)}
                    </time>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel id="audit" headingLevel="h2" title="Audit events">
          <AuditList
            events={props.audit}
            names={props.names}
            empty="No audit events for this subscription."
          />
        </Panel>
      </div>
    </PageContainer>
  );
}
