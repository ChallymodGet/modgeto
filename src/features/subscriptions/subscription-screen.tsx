"use client";

/**
 * Subscription (docs/04 §15, docs/06 §69–72, docs/05 §50–53, PRD SUB-001–008,
 * D-001, D-014–D-016). Capacity, change capacity, downgrade allocation, the
 * free Service, billing and status. With sample data Paystack is SIMULATED.
 * With real accounts (D-055, D-065) paying opens once Paystack is set up: the
 * Creative pays by card on Paystack, and capacity changes only when Paystack
 * confirms it to the server. Lowering capacity and cancelling open in 12b.
 * Platform subscription only: Client Project payments never pass through here.
 */
import { ArrowLeft, CreditCard, Info, LoaderCircle, ShieldCheck, TrendingUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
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
  SubscriptionCheckout,
} from "@/types";
import { keepCurrentCapacityAction, scheduleCapacityChangeAction } from "./capacity-actions";
import { startCheckoutAction } from "./checkout-actions";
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
/** Back from Paystack before it confirmed: check again this often, this many times. */
const CONFIRM_POLL_MS = 3000;
const CONFIRM_POLL_TRIES = 20;

/** With real accounts: whether Paystack is set up, and whether US dollars are open. */
export type BillingSettings = { payments: boolean; usd: boolean };

export function SubscriptionScreen({
  creative: baseCreative,
  paymentMethods,
  services: baseServices,
  subscription: baseSubscription,
  events: baseEvents,
  returnTo,
  billing = { payments: false, usd: false },
  checkout: returned = null,
  notPaid = false,
}: {
  creative: CreativeProfile;
  paymentMethods: PaymentMethod[];
  services: Service[];
  subscription: Subscription | null;
  events: SubscriptionBillingEvent[];
  /** Validated same-site path to go back to, e.g. the Builder's Preview and Publish. */
  returnTo: string | null;
  billing?: BillingSettings;
  /** The Paystack checkout the Creative just came back from (real accounts). */
  checkout?: SubscriptionCheckout | null;
  /** Paystack said the payment failed or was abandoned. */
  notPaid?: boolean;
}) {
  const creativeId = baseCreative.userId;
  const { creative, saveProfile } = useCreativeProfile(baseCreative, paymentMethods);
  const { services, store: serviceStoreRef } = useMergedServices(baseServices, creativeId);
  const real = useRealData();
  const simulated = useSubscriptionState(baseSubscription, creativeId);
  const simulatedEvents = useBillingEvents(baseEvents, creativeId);
  // With real accounts: the stored plan, changed only by Paystack payments (D-055, D-065).
  const subscription = real ? baseSubscription : simulated.subscription;
  const events = real ? baseEvents : simulatedEvents;
  const { value, store } = simulated;
  // Paying for capacity: simulated, or real once Paystack is set up.
  const paymentsOpen = !real || billing.payments;
  // Lowering capacity and cancelling from the period end (D-015, D-066).
  const schedulingOpen = !real || billing.payments;
  const usdOpen = !real || billing.usd;
  // A Creative already billed in US dollars waits until Paystack takes them.
  const billingOpen = paymentsOpen && (subscription?.market !== "INTL" || usdOpen);
  const router = useRouter();
  const [paying, startPaying] = useTransition();
  const [scheduling, startScheduling] = useTransition();
  const [polls, setPolls] = useState(0);
  const waiting = real && returned?.status === "PENDING" && !notPaid;

  const current = currentCapacity(subscription);
  const used = usedCapacity(services);
  const [chosenMarket, setChosenMarket] = useState<Market | null>(null);
  const market: Market | null = subscription?.market ?? chosenMarket;
  const [target, setTarget] = useState<number>(() =>
    // Arriving from the Builder's capacity dialog: suggest one more than in use.
    returnTo ? Math.min(Math.max(used + 1, current + 1), 10) : current,
  );
  const [keep, setKeep] = useState<string[] | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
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
  const pending = real ? undefined : value.pending;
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

  // Back from Paystack before it confirmed: look again until it does (the webhook applies it).
  useEffect(() => {
    if (!waiting || polls >= CONFIRM_POLL_TRIES) return;
    const timer = setTimeout(() => {
      setPolls((n) => n + 1);
      router.refresh();
    }, CONFIRM_POLL_MS);
    return () => clearTimeout(timer);
  }, [waiting, polls, router]);

  const startCheckout = () => {
    if (!billingOpen || plan.kind !== "PAY") return;
    if (real) {
      startPaying(async () => {
        const result = await startCheckoutAction({ target: plan.target, market, returnTo });
        if (result.ok) {
          // Paystack's card page; it sends the Creative back to Modgeto afterwards.
          window.location.assign(result.url);
          return;
        }
        toast.error(result.message);
      });
      return;
    }
    // Browser return alone never activates capacity: record it as pending.
    const ok = store.patch({
      pending: {
        plan,
        reference: `ref_${crypto.randomUUID().slice(0, 12)}`,
        startedAt: new Date().toISOString(),
      },
    });
    setCheckoutOpen(false);
    if (!ok) toast.error("Couldn't open Paystack. Try again.");
  };

  const schedule = () => {
    if (!schedulingOpen || plan.kind !== "DOWNGRADE" || !subscription || keepProblem) return;
    if (real) {
      const when = plan.effectiveAt ? formatDate(plan.effectiveAt) : "the end of this period";
      startScheduling(async () => {
        const result = await scheduleCapacityChangeAction({
          target: plan.target,
          keep: plan.needsAllocation ? keepIds : null,
        });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setKeep(null);
        router.refresh();
        toast.success(
          plan.target === 1
            ? `Your paid capacity ends on ${when}.`
            : `Changing to ${plan.target} Services on ${when}.`,
        );
      });
      return;
    }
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
    if (!schedulingOpen || !subscription) return;
    if (real) {
      startScheduling(async () => {
        const result = await keepCurrentCapacityAction();
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        router.refresh();
        toast.success(`You'll keep ${subscription.publishedServiceLimit} Services.`);
      });
      return;
    }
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

        {waiting && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-info-border bg-info-subtle p-4"
          >
            {polls < CONFIRM_POLL_TRIES ? (
              <LoaderCircle
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 animate-spin text-info motion-reduce:animate-none"
              />
            ) : (
              <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-info" />
            )}
            <div className="flex flex-col gap-1">
              <p className="text-label text-foreground">
                Waiting for Paystack to confirm your payment
              </p>
              <p className="text-body-sm text-foreground-secondary">
                {polls < CONFIRM_POLL_TRIES
                  ? `${servicesCount(returned.publishedServiceLimit)}. Your capacity changes once Paystack confirms it. You can leave this page.`
                  : "This is taking longer than usual. Your capacity changes once Paystack confirms it, and you're never charged twice for one payment. Check back in a few minutes."}
              </p>
            </div>
          </div>
        )}

        {real && returned?.status === "SUCCEEDED" && (
          <Callout
            tone="success"
            className="text-foreground"
            action={
              returnTo ? (
                <ButtonLink href={returnTo} size="sm">
                  <ArrowLeft aria-hidden="true" />
                  Back to your Service
                </ButtonLink>
              ) : undefined
            }
          >
            <p>
              Payment confirmed. You can now publish {servicesCount(returned.publishedServiceLimit)}
              .
            </p>
          </Callout>
        )}

        {real &&
          (returned?.status === "FAILED" || (notPaid && returned?.status !== "SUCCEEDED")) && (
            <Callout tone="warning" className="text-foreground">
              <p>Your payment didn&apos;t go through, so nothing changed. You can try again.</p>
            </Callout>
          )}

        {real && returned?.status === "MISMATCH" && (
          <Callout tone="danger" className="text-foreground">
            <p>
              Paystack reported a different amount from your capacity&apos;s price, so your capacity
              hasn&apos;t changed. Contact Modgeto support with reference {returned.reference}.
            </p>
          </Callout>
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
          {schedulingOpen && subscription?.scheduledServiceLimit != null && (
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={keepCurrent}
              disabled={scheduling}
              aria-busy={scheduling}
            >
              Keep {subscription.publishedServiceLimit} Services
            </Button>
          )}
          {billingOpen && subscription?.status === "PAST_DUE" && subscription.market && (
            <Button
              className="self-start"
              onClick={() => {
                setTarget(subscription.publishedServiceLimit);
                setCheckoutOpen(true);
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
          {paymentsOpen && !billingOpen && (
            <Callout tone="info">
              Paying in US dollars opens soon. Until then your current capacity stays as it is, and
              you can compare prices below.
            </Callout>
          )}
          {!paymentsOpen && (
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
                  description={
                    usdOpen ? "Billed in US dollars ($)." : "Billed in US dollars ($). Opens soon."
                  }
                  disabled={!usdOpen}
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
                      onClick={() => setCheckoutOpen(true)}
                      disabled={Boolean(pending) || paying}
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
                  {schedulingOpen && plan.needsAllocation && (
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
                  {schedulingOpen && keepProblem && (
                    <p role="alert" className="text-body-sm font-medium text-danger">
                      {keepProblem === "TOO_MANY_KEPT"
                        ? `Choose up to ${plan.target} Services.`
                        : "Keep your free Service, or choose a different free Service below."}
                    </p>
                  )}
                  {!schedulingOpen && (
                    <p className="text-body-sm text-foreground-secondary">
                      Lowering your capacity opens soon. Until then you keep {current} Services.
                    </p>
                  )}
                  {schedulingOpen && (
                    <Button
                      variant="secondary"
                      className="self-start"
                      onClick={schedule}
                      disabled={scheduling}
                      aria-busy={scheduling}
                    >
                      {scheduling && (
                        <LoaderCircle
                          aria-hidden="true"
                          className="animate-spin motion-reduce:animate-none"
                        />
                      )}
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
          {subscription?.card && (
            <p className="flex gap-2 text-body-sm text-foreground">
              <CreditCard aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>
                Paying with {cardBrand(subscription.card.brand)} ending {subscription.card.last4}
                {subscription.card.expires ? `, expires ${subscription.card.expires}` : ""}.
              </span>
            </p>
          )}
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

      {/* Paystack checkout (D-065; simulated with sample data) */}
      <Dialog open={checkoutOpen} onOpenChange={(open) => !paying && setCheckoutOpen(open)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Pay with Paystack</DialogTitle>
            <DialogDescription>
              {real
                ? "You pay by card on Paystack. Your capacity changes when Paystack confirms the payment, and the same card renews it each month."
                : "Simulated with sample data. In the live product you pay by card on Paystack, and your capacity changes when Paystack confirms it."}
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
            <DialogClose
              render={
                <Button variant="secondary" disabled={paying}>
                  Cancel
                </Button>
              }
            />
            <Button onClick={startCheckout} disabled={paying} aria-busy={paying}>
              {paying && (
                <LoaderCircle
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              )}
              {paying
                ? "Opening Paystack"
                : plan.kind === "PAY"
                  ? `Pay ${formatMoney(plan.price)}`
                  : "Pay"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

/** Card brand as Paystack names it, in a readable form. */
function cardBrand(brand: string | null): string {
  if (!brand) return "card";
  const b = brand.trim().toLowerCase();
  if (b === "visa") return "Visa";
  if (b === "mastercard") return "Mastercard";
  if (b === "verve") return "Verve";
  if (b.startsWith("american")) return "American Express";
  return "card";
}
