"use client";

/**
 * Subscription (docs/04 §15, docs/06 §69–72, docs/05 §50–53, PRD SUB-001–008,
 * D-001, D-014–D-016). Capacity, change capacity, downgrade allocation, the
 * free Service, billing and status. Paystack checkout and its webhook are
 * SIMULATED until Phase 12; capacity changes only when "Paystack" confirms.
 * With real accounts (8e-2d, D-055) it shows the real plan and billing
 * history, and capacity changes stay off until Paystack is connected.
 * Platform subscription only: Client Project payments never pass through here.
 */
import { ArrowLeft, CreditCard, Info, LoaderCircle, ShieldCheck, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import {
  CapacityPrice,
  CapacitySelector,
  CapacityUsage,
  ServiceAllocation,
  SubscriptionStatus,
} from "@/components/subscription/subscription";
import { Button, ButtonLink } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormFieldset } from "@/components/ui/form-field";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { toast, toastSaved } from "@/components/ui/toast";
import { useCreativeProfile } from "@/features/creative-profile/simulated-profile";
import { useRealData } from "@/features/data/data-mode";
import { saveService, useMergedServices } from "@/features/services/simulated-services";
import {
  MARKET_CURRENCY,
  type Market,
  consumesCapacity,
  formatMoney,
  graceEndsAt,
  usedCapacity,
  validateKeepChoice,
} from "@/lib/domain";
import { formatAmount, formatDate, serviceWord, servicesCount } from "@/lib/format";
import { newId } from "@/lib/id";
import type {
  BillingEventType,
  CreativeProfile,
  PaymentMethod,
  Service,
  Subscription,
  SubscriptionBillingEvent,
} from "@/types";
import {
  type ChangePlan,
  cancelScheduledChange,
  confirmPayment,
  currentCapacity,
  planChange,
  schedulePlanDowngrade,
} from "./plan";
import { addEvent, useBillingEvents, useSubscriptionState } from "./simulated-subscription";

const EVENT_LABEL: Record<BillingEventType, string> = {
  SUBSCRIPTION_CREATED: "Subscription started",
  PAYMENT_SUCCEEDED: "Payment received",
  PAYMENT_FAILED: "Payment failed",
  SUBSCRIPTION_UPGRADED: "Capacity increased",
  DOWNGRADE_SCHEDULED: "Capacity change scheduled",
  SUBSCRIPTION_EXPIRED: "Subscription ended",
  SUBSCRIPTION_CANCELLED: "Paid capacity ends at period end",
};

/** How long the simulated Paystack webhook takes to confirm. */
const SIMULATED_CONFIRMATION_MS = 2500;

export function SubscriptionScreen({
  creative: baseCreative,
  paymentMethods,
  services: baseServices,
  subscription: baseSubscription,
  events: baseEvents,
  returnTo,
}: {
  creative: CreativeProfile;
  paymentMethods: PaymentMethod[];
  services: Service[];
  subscription: Subscription | null;
  events: SubscriptionBillingEvent[];
  /** Validated same-site path to go back to, e.g. the Builder's Preview and Publish. */
  returnTo: string | null;
}) {
  const creativeId = baseCreative.userId;
  const { creative, saveProfile } = useCreativeProfile(baseCreative, paymentMethods);
  const { services, store: serviceStoreRef } = useMergedServices(baseServices, creativeId);
  const real = useRealData();
  const simulated = useSubscriptionState(baseSubscription, creativeId);
  const simulatedEvents = useBillingEvents(baseEvents, creativeId);
  // With real accounts: the stored plan, and no changes until Paystack (D-055).
  const subscription = real ? baseSubscription : simulated.subscription;
  const events = real ? baseEvents : simulatedEvents;
  const { value, store } = simulated;
  const billingOpen = !real;

  const current = currentCapacity(subscription);
  const used = usedCapacity(services);
  const [chosenMarket, setChosenMarket] = useState<Market | null>(null);
  const market: Market | null = subscription?.market ?? chosenMarket;
  const [target, setTarget] = useState<number>(() =>
    // Arriving from the Builder's capacity dialog: suggest one more than in use.
    returnTo ? Math.min(Math.max(used + 1, current + 1), 10) : current,
  );
  const [keep, setKeep] = useState<string[] | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [justConfirmed, setJustConfirmed] = useState(false);

  const planServices = useMemo(
    () => services.map((s) => ({ id: s.id, lifecycle: s.lifecycle, publishedAt: s.publishedAt })),
    [services],
  );
  const freeServiceId = creative.selectedFreeServiceId;
  const plan: ChangePlan = market
    ? planChange({ subscription, services: planServices, target, market, freeServiceId })
    : { kind: "NONE" };
  const keepIds = plan.kind === "DOWNGRADE" ? (keep ?? plan.defaultKeep) : [];
  const keepProblem =
    plan.kind === "DOWNGRADE" && plan.needsAllocation
      ? validateKeepChoice({
          services: planServices.map((s) => ({
            ...s,
            publishedAt: s.publishedAt ? new Date(s.publishedAt) : null,
          })),
          limit: target,
          freeServiceId,
          keepServiceIds: keepIds,
        })
      : null;
  const byId = (id: string) => services.find((s) => s.id === id);
  const capacityServices = services.filter((s) => consumesCapacity(s.lifecycle));
  const currency = market ? MARKET_CURRENCY[market] : null;
  const pending = billingOpen ? value.pending : undefined;
  // Past due (D-015): paying again at the same capacity clears it within the grace period.
  const retryPlan =
    subscription?.status === "PAST_DUE" && subscription.market
      ? planChange({
          subscription,
          services: planServices,
          target: subscription.publishedServiceLimit,
          market: subscription.market,
        })
      : null;

  // SIMULATED Paystack webhook: the only thing that changes capacity (docs/06 §72).
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => {
      const now = new Date().toISOString();
      const result = confirmPayment({
        subscription,
        creativeId,
        plan: pending.plan,
        now,
        reference: pending.reference,
        newId,
      });
      if (!result.ok) {
        // The rules refused the change (for example, the subscription moved on meanwhile).
        store.patch({ pending: undefined });
        toast.error("We couldn't apply this payment.", {
          description:
            "Your subscription changed while you were paying. Check it below, and contact Modgeto support if you were charged.",
        });
        return;
      }
      // Bring back Services that were inactive for lack of capacity (SUB-007).
      for (const id of pending.plan.reactivate) {
        const s = services.find((x) => x.id === id);
        if (s) saveService(serviceStoreRef, { ...s, lifecycle: "PUBLISHED", updatedAt: now });
      }
      store.patch({ subscription: result.value.subscription, pending: undefined });
      addEvent(store, result.value.event);
      setJustConfirmed(true);
      toast.success(
        `Payment confirmed. You can now publish ${pending.plan.target} Services.`,
        pending.plan.reactivate.length
          ? {
              description: `${pending.plan.reactivate.length} inactive ${pending.plan.reactivate.length === 1 ? "Service is" : "Services are"} published again.`,
            }
          : undefined,
      );
    }, SIMULATED_CONFIRMATION_MS);
    return () => clearTimeout(timer);
    // Runs once per pending checkout; the other values are read at confirmation time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.reference]);

  const startCheckout = () => {
    if (!billingOpen || plan.kind !== "PAY") return;
    // Browser return alone never activates capacity: record it as pending.
    const ok = store.patch({
      pending: {
        plan,
        reference: `ref_${crypto.randomUUID().slice(0, 12)}`,
        startedAt: new Date().toISOString(),
      },
    });
    setCheckout(false);
    if (!ok) toast.error("Couldn't start checkout. Try again.");
  };

  const schedule = () => {
    if (!billingOpen || plan.kind !== "DOWNGRADE" || !subscription || keepProblem) return;
    const now = new Date().toISOString();
    const result = schedulePlanDowngrade({ subscription, plan, now, newId });
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    store.patch({
      subscription: result.value.subscription,
      scheduledKeep: plan.needsAllocation ? keepIds : undefined,
    });
    addEvent(store, result.value.event);
    toast.success(
      plan.target === 1
        ? `Your paid capacity ends on ${plan.effectiveAt ? formatDate(plan.effectiveAt) : "the end of this period"}.`
        : `Changing to ${plan.target} Services on ${plan.effectiveAt ? formatDate(plan.effectiveAt) : "the end of this period"}.`,
    );
  };

  const keepCurrent = () => {
    if (!billingOpen || !subscription) return;
    store.patch({
      subscription: cancelScheduledChange(subscription, new Date().toISOString()),
      scheduledKeep: undefined,
    });
    toast.success(`You'll keep ${subscription.publishedServiceLimit} Services.`);
  };

  return (
    <PageContainer>
      <PageHeader
        title="Subscription"
        description="How many Services you can publish, and your Modgeto billing."
        back={returnTo ? { href: returnTo, label: "Back to your Service" } : undefined}
      />

      <div className="flex flex-col gap-6">
        {pending && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-info-border bg-info-subtle p-4"
          >
            <LoaderCircle
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 animate-spin text-info motion-reduce:animate-none"
            />
            <div className="flex flex-col gap-1">
              <p className="text-label text-foreground">
                Waiting for Paystack to confirm your payment
              </p>
              <p className="text-body-sm text-foreground-secondary">
                {formatMoney(pending.plan.price)} for {pending.plan.target} Services. Your capacity
                changes once Paystack confirms it. You can leave this page.
              </p>
              <p className="text-caption text-foreground-secondary">
                Simulated until Paystack is connected.
              </p>
            </div>
          </div>
        )}

        {justConfirmed && returnTo && !pending && (
          <Callout
            tone="success"
            className="text-foreground"
            action={
              <ButtonLink href={returnTo} size="sm">
                <ArrowLeft aria-hidden="true" />
                Back to your Service
              </ButtonLink>
            }
          >
            <p>Capacity added. You can publish your Service now.</p>
          </Callout>
        )}

        {/* Overview (docs/06 §69) */}
        <Panel headingLevel="h2" title="Your capacity">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
            <div className="flex flex-col gap-4">
              <SubscriptionStatus
                status={subscription?.status ?? "FREE"}
                limit={current}
                scheduledLimit={subscription?.scheduledServiceLimit ?? null}
                periodEnd={subscription?.currentPeriodEnd ?? null}
                graceEndsAt={
                  subscription?.pastDueSince
                    ? graceEndsAt(new Date(subscription.pastDueSince)).toISOString()
                    : null
                }
                cancelAtPeriodEnd={subscription?.cancelAtPeriodEnd ?? false}
              />
              <CapacityUsage used={used} limit={current} />
            </div>
            {subscription?.market && (
              <div className="flex flex-col gap-1 md:items-end">
                <CapacityPrice limit={current} market={subscription.market} />
                <span className="text-caption text-foreground-secondary">
                  Billed in {subscription.market === "NG" ? "Naira (₦)" : "US dollars ($)"}
                </span>
              </div>
            )}
          </div>
          {billingOpen && subscription?.scheduledServiceLimit != null && (
            <Button variant="secondary" size="sm" className="self-start" onClick={keepCurrent}>
              Keep {subscription.publishedServiceLimit} Services
            </Button>
          )}
          {billingOpen && subscription?.status === "PAST_DUE" && subscription.market && (
            <Button
              className="self-start"
              onClick={() => {
                setTarget(subscription.publishedServiceLimit);
                setCheckout(true);
              }}
            >
              <CreditCard aria-hidden="true" />
              {retryPlan?.kind === "PAY" ? `Pay ${formatMoney(retryPlan.price)} now` : "Pay now"}
            </Button>
          )}
        </Panel>

        {/* Change capacity (docs/06 §70–71) */}
        <Panel
          id="change"
          headingLevel="h2"
          title="Change capacity"
          description={`You currently have ${used} active ${serviceWord(used)}. Choose how many Services you want to keep active.`}
        >
          {!billingOpen && (
            <Callout tone="info">
              Changing your capacity opens soon. Until then your current capacity stays as it is,
              and you can compare prices below.
            </Callout>
          )}

          {!subscription?.market && (
            <FormFieldset
              legend="Where are you billed?"
              description="You choose this once. Changing it later needs Modgeto support."
            >
              <RadioGroup
                value={chosenMarket ?? ""}
                onValueChange={(v) => setChosenMarket(v as Market)}
                className="sm:grid-cols-2"
              >
                <RadioItem value="NG" label="Nigeria" description="Billed in Naira (₦)." />
                <RadioItem
                  value="INTL"
                  label="Everywhere else"
                  description="Billed in US dollars ($)."
                />
              </RadioGroup>
            </FormFieldset>
          )}

          {market && (
            <>
              <CapacitySelector
                market={market}
                value={target}
                current={current}
                onValueChange={(v) => {
                  setTarget(v);
                  setKeep(null);
                }}
              />

              {plan.kind === "PAY" && (
                <div className="flex flex-col gap-3 rounded-lg bg-surface-subtle p-4">
                  <p className="text-body-sm text-foreground">
                    <span className="font-semibold">{formatMoney(plan.price)} a month</span> for{" "}
                    {plan.target} Services
                    {plan.reason === "RECOVER"
                      ? ". This pays your overdue month, and your Services stay published once Paystack confirms it."
                      : ", starting today. A new monthly billing period starts when Paystack confirms your payment."}
                  </p>
                  {plan.reactivate.length > 0 && (
                    <p className="text-body-sm text-foreground-secondary">
                      These come back once confirmed:{" "}
                      {plan.reactivate
                        .map((id) => byId(id)?.name)
                        .filter(Boolean)
                        .join(", ")}
                      .
                    </p>
                  )}
                  {billingOpen && (
                    <Button
                      className="self-start"
                      onClick={() => setCheckout(true)}
                      disabled={Boolean(pending)}
                    >
                      <TrendingUp aria-hidden="true" />
                      {plan.reason === "RENEW"
                        ? "Renew with Paystack"
                        : plan.reason === "RECOVER"
                          ? "Pay with Paystack"
                          : "Continue to Paystack"}
                    </Button>
                  )}
                </div>
              )}

              {plan.kind === "RECOVER_FIRST" && (
                <Callout tone="warning">
                  Pay the overdue amount first. You can change your capacity once your subscription
                  is up to date.
                </Callout>
              )}

              {plan.kind === "DOWNGRADE" && (
                <div className="flex flex-col gap-4 rounded-lg bg-surface-subtle p-4">
                  <p className="text-body-sm text-foreground">
                    {plan.target === 1 ? (
                      <>Your paid capacity ends</>
                    ) : (
                      <>
                        <span className="font-semibold">{formatMoney(plan.price)} a month</span> for{" "}
                        {plan.target} Services
                      </>
                    )}{" "}
                    from{" "}
                    {plan.effectiveAt ? formatDate(plan.effectiveAt) : "the end of this period"}.
                    You keep {current} Services until then.
                  </p>
                  {billingOpen && plan.needsAllocation && (
                    <ServiceAllocation
                      services={capacityServices.map((s) => ({
                        id: s.id,
                        name: s.name,
                        publishedAt: s.publishedAt,
                      }))}
                      limit={plan.target}
                      freeServiceId={freeServiceId}
                      value={keepIds}
                      onValueChange={setKeep}
                    />
                  )}
                  {plan.needsAllocation && (
                    <p className="text-body-sm text-foreground-secondary">
                      The others become inactive on that date. They keep their content, and existing
                      Requests and Projects carry on.
                    </p>
                  )}
                  {billingOpen && keepProblem && (
                    <p role="alert" className="text-body-sm font-medium text-danger">
                      {keepProblem === "TOO_MANY_KEPT"
                        ? `Choose up to ${plan.target} Services.`
                        : "Keep your free Service, or choose a different free Service below."}
                    </p>
                  )}
                  {billingOpen && (
                    <Button variant="secondary" className="self-start" onClick={schedule}>
                      {plan.target === 1 ? "End paid capacity" : "Schedule change"}
                    </Button>
                  )}
                </div>
              )}

              {plan.kind === "NONE" && (
                <p className="text-body-sm text-foreground-secondary">
                  This is your current capacity.
                </p>
              )}
            </>
          )}
        </Panel>

        {/* Free Service (SUB-003, D-016) */}
        <Panel
          headingLevel="h2"
          title="Free Service"
          description="One Published Service is always free. If your paid capacity ends, this one stays published."
        >
          {capacityServices.length === 0 ? (
            <p className="text-body-sm text-foreground-secondary">
              Publish a Service to choose your free one.
            </p>
          ) : (
            <FormFieldset legend="Your free Service" hideLegend>
              <RadioGroup
                value={freeServiceId ?? ""}
                onValueChange={(v) => {
                  toastSaved(
                    saveProfile({ selectedFreeServiceId: v as string }),
                    `${byId(v as string)?.name} is your free Service.`,
                  );
                }}
              >
                {capacityServices.map((s) => (
                  <RadioItem
                    key={s.id}
                    value={s.id}
                    label={s.name}
                    description={
                      s.publishedAt ? `Published ${formatDate(s.publishedAt)}` : undefined
                    }
                  />
                ))}
              </RadioGroup>
              {!freeServiceId && (
                <p className="flex gap-2 text-body-sm text-foreground-secondary">
                  <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  Not chosen yet: your earliest-published Service keeps the free slot.
                </p>
              )}
            </FormFieldset>
          )}
        </Panel>

        {/* Billing (SUB-008) */}
        <Panel
          headingLevel="h2"
          title="Billing"
          description="Paystack handles your Modgeto subscription. Client Project payments never go through Modgeto."
        >
          {events.length === 0 ? (
            <p className="text-body-sm text-foreground-secondary">No subscription payments yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {events.map((e) => (
                <li
                  key={e.id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-body-sm font-medium text-foreground">
                      {EVENT_LABEL[e.type]}
                    </span>
                    <span className="text-caption text-foreground-secondary">
                      {formatDate(e.occurredAt)} · {servicesCount(e.publishedServiceLimit)}
                      {e.paystackReference ? ` · Ref ${e.paystackReference}` : ""}
                    </span>
                  </div>
                  {e.amountMinor !== null && currency && (
                    <span className="text-body-sm font-medium text-foreground tabular-nums">
                      {formatAmount(e.amountMinor, currency)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Paystack checkout (SIMULATED until Phase 12) */}
      <Dialog open={checkout} onOpenChange={setCheckout}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Pay with Paystack</DialogTitle>
            <DialogDescription>
              Simulated until Paystack is connected. In the live product you finish payment on
              Paystack, and your capacity changes when Paystack confirms it.
            </DialogDescription>
          </DialogHeader>
          {plan.kind === "PAY" && (
            <DialogBody>
              <dl className="flex flex-col gap-2 text-body-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-foreground-secondary">Capacity</dt>
                  <dd className="font-medium text-foreground">{plan.target} Services</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-foreground-secondary">Monthly price</dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    {formatMoney(plan.price)}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 flex gap-2 text-caption text-foreground-secondary">
                <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
                Card details are entered on Paystack, never on Modgeto.
              </p>
            </DialogBody>
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="secondary">Cancel</Button>} />
            <Button onClick={startCheckout}>
              {plan.kind === "PAY" ? `Pay ${formatMoney(plan.price)}` : "Pay"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
