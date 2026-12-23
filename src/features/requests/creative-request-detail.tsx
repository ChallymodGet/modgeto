"use client";

/**
 * Creative Request Detail (docs/04 §10, docs/06 §59–63, D-002, D-008,
 * D-027–D-030). Overview, Scope, Client Brief, Agreement, Payment and
 * History, with only the actions the domain allows right now. Commands are
 * real (request-actions.ts); storage is SIMULATED until Phase 8.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  Check,
  CircleCheck,
  FileText,
  MessageSquare,
  PlayCircle,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { BriefAnswers } from "@/components/brief/brief-answers";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import {
  ExternalPaymentNote,
  PaymentConfirmationForm,
  PaymentRecord,
} from "@/components/payment/payment";
import { DetailLayout } from "@/components/request/detail-layout";
import { ClarificationPanel, TermsPanel } from "@/components/request/negotiation";
import { PreviousProposals, ProposalCard } from "@/components/request/proposals";
import { requestLabel } from "@/components/request/request-status";
import { RequestSummary, ScopeSummary } from "@/components/request/request-summaries";
import { Button, ButtonLink } from "@/components/ui/button";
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
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { type ChargeConfig, availableRequestActions, isClosed } from "@/lib/domain";
import { formatDate, formatAmount } from "@/lib/format";
import { paymentAdjustmentSchema } from "@/lib/schemas";
import { useRealData } from "@/features/data/data-mode";
import type { RequestDetail } from "@/types";
import { requestHistory, requestView, termsAcceptanceState } from "./model";
import { ProposalEditor } from "./proposal-editor";
import {
  type CreativeCommand,
  applyCreativeCommand,
  currentTerms,
  openProposal,
  requestState,
} from "./request-actions";
import {
  HistoryList,
  PaymentFacts,
  ReasonDialog,
  RequestSidePanel,
  useRequestCommand,
} from "./request-detail-parts";
import { creativeCommandAction } from "./command-actions";
import { useMergedRequest } from "./simulated-requests";

type Dialogs = "accept" | "decline" | "start" | null;

export function CreativeRequestDetail({
  detail: base,
  clientName,
  creativeName,
  charges,
}: {
  detail: RequestDetail;
  clientName: string;
  creativeName: string;
  /** The Service's current charges (e.g. VAT), offered in proposals. */
  charges: ChargeConfig[];
}) {
  const detail = useMergedRequest(base);
  const real = useRealData();
  const router = useRouter();
  const { request: r } = detail;
  const currency = r.snapshot.service.currency;
  const view = requestView(detail);
  const actions = availableRequestActions(requestState(detail), "CREATIVE");
  const can = (a: (typeof actions)[number]) => actions.includes(a);
  const open = openProposal(detail);
  const terms = currentTerms(detail);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [editor, setEditor] = useState<"CHANGES" | "QUOTE" | null>(null);
  const history = useMemo(
    () => requestHistory(detail, { CREATIVE: creativeName, CLIENT: clientName }, "CREATIVE"),
    [detail, creativeName, clientName],
  );

  /** Runs a command and saves it. Returns false and explains if it was refused. */
  const run = useRequestCommand<CreativeCommand>({
    detail,
    actor: "CREATIVE",
    names: { creative: creativeName, client: clientName },
    apply: applyCreativeCommand,
    server: real ? creativeCommandAction : undefined,
    onDone: ({ projectStarted }) => {
      if (projectStarted) router.push("/app/creative/projects");
    },
  });

  const quoteNeeded = !r.agreed && r.submittedPriceState !== "CALCULATED";
  const pending = detail.declarations.filter((d) => d.resolution === "PENDING");
  const closed = isClosed(r.status);
  const showPayment = r.agreed || detail.declarations.length > 0 || detail.confirmations.length > 0;
  const { acceptedAt: termsAcceptedAt } = termsAcceptanceState(detail);

  // The one main action for this state (docs/06 §63, docs/04 §42).
  const primary: ReactNode = can("START_PROJECT") ? (
    <Button onClick={() => setDialog("start")}>
      <PlayCircle aria-hidden="true" />
      Start Project
    </Button>
  ) : pending.length > 0 ? (
    <ButtonLink href="#payment">
      Confirm Amount Received
      <ArrowRight aria-hidden="true" />
    </ButtonLink>
  ) : can("ACCEPT_REQUEST") ? (
    <Button onClick={() => setDialog("accept")}>
      <Check aria-hidden="true" />
      Accept Request
    </Button>
  ) : can("SEND_PROPOSAL") && quoteNeeded && r.status === "SUBMITTED" ? (
    <Button onClick={() => setEditor("QUOTE")}>
      <FileText aria-hidden="true" />
      Send Quote
    </Button>
  ) : null;

  const secondary = (
    <>
      {can("SEND_PROPOSAL") && !(quoteNeeded && r.status === "SUBMITTED" && !open) && (
        <Button variant="secondary" onClick={() => setEditor(quoteNeeded ? "QUOTE" : "CHANGES")}>
          <FileText aria-hidden="true" />
          {open ? "Revise proposal" : quoteNeeded ? "Send Quote" : "Request Changes"}
        </Button>
      )}
      {can("REQUEST_CLARIFICATION") && (
        <ButtonLink href="#clarification" variant="secondary">
          <MessageSquare aria-hidden="true" />
          Ask a question
        </ButtonLink>
      )}
      {can("DECLINE") && (
        <Button variant="ghost" onClick={() => setDialog("decline")}>
          <X aria-hidden="true" />
          Decline Request
        </Button>
      )}
    </>
  );

  const checklist = [
    { label: "Scope agreed", done: r.agreed },
    { label: "Price agreed", done: r.agreed },
    { label: "Brief complete", done: true },
    { label: "Terms accepted", done: r.finalTermsAccepted },
    {
      label: r.requiredCommitmentMinor ? "Commitment confirmed" : "No commitment required",
      done: !r.requiredCommitmentMinor || r.confirmedMinor >= r.requiredCommitmentMinor,
    },
    // A waiting declaration is answered before Start Project (D-050).
    ...(pending.length > 0 ? [{ label: "Declared payments answered", done: false }] : []),
  ];

  return (
    <PageContainer>
      <PageHeader
        title={r.title}
        back={{ href: "/app/creative/requests", label: "Requests" }}
        status={<StatusBadge status={requestLabel(view, "CREATIVE")} />}
      />

      {/* Summary and actions: first on phones, a sticky side panel on desktop */}
      <DetailLayout
        asideLabel="Request summary"
        aside={
          <RequestSidePanel
            detail={detail}
            actor="CREATIVE"
            counterpart={clientName}
            primary={primary}
            secondary={secondary}
            hasActions={actions.length > 0}
          />
        }
      >
        <Panel id="overview" headingLevel="h2" title="Overview">
          <RequestSummary request={r} actor="CREATIVE" counterpart={clientName} />
          {r.closureReason && (
            <p className="text-body-sm text-foreground-secondary">
              <span className="font-medium text-foreground">Reason given:</span> {r.closureReason}
            </p>
          )}
        </Panel>

        <Panel
          id="scope"
          headingLevel="h2"
          title={detail.agreement ? "Agreed scope" : "Scope requested"}
          description={
            detail.agreement
              ? `Agreed on ${formatDate(detail.agreement.agreedAt)}.`
              : "What the Client chose when they submitted. It doesn't change if you edit the Service."
          }
        >
          <ScopeSummary
            scope={terms.scope}
            currency={currency}
            lines={detail.agreement ? [] : r.snapshot.price.lines}
          />
        </Panel>

        <Panel id="brief" headingLevel="h2" title="Client Brief">
          <BriefAnswers snapshot={r.snapshot.brief} />
        </Panel>

        <Panel id="agreement" headingLevel="h2" title="Agreement">
          {open && (
            <div className="flex flex-col gap-3">
              <h3 className="text-label text-foreground">Waiting for {clientName}</h3>
              <ProposalCard proposal={open} />
            </div>
          )}
          <div id="clarification" className="scroll-mt-24">
            <ClarificationPanel
              responses={detail.responses}
              names={{ CREATIVE: creativeName, CLIENT: clientName }}
              viewerRole="CREATIVE"
              composerLabel={
                can("REQUEST_CLARIFICATION") ? "Ask the Client a question" : "Reply to the Client"
              }
              onSend={
                can("REQUEST_CLARIFICATION")
                  ? async (message) => {
                      await run({ type: "ASK", message }, `Question sent to ${clientName}.`);
                    }
                  : open
                    ? async (message) => {
                        // A note about the open proposal; the status doesn't change (D-027).
                        await run({ type: "NOTE", message }, `Reply sent to ${clientName}.`);
                      }
                    : undefined
              }
            />
          </div>
          <PreviousProposals
            proposals={detail.proposals}
            openId={open?.id}
            summary="Earlier proposals"
            className="group"
          />
          <TermsPanel
            acceptedBy={clientName}
            terms={r.snapshot.terms}
            acceptedAt={termsAcceptedAt}
          />
        </Panel>

        {showPayment && (
          <Panel
            id="payment"
            headingLevel="h2"
            title="Payment"
            description="Check your account before confirming what arrived: only the amount you confirm counts."
          >
            <ExternalPaymentNote audience="CREATIVE" />
            <PaymentFacts detail={detail} />
            {pending.map((d) => (
              <PaymentConfirmationForm
                key={d.id}
                declaration={d}
                onConfirm={async (amount) => {
                  await run(
                    { type: "CONFIRM_PAYMENT", declarationId: d.id, amountMinor: amount },
                    `${formatAmount(amount, currency)} confirmed.`,
                  );
                }}
                onNotReceived={async (note) => {
                  await run(
                    { type: "NOT_RECEIVED", declarationId: d.id, note },
                    `${clientName} has been told the payment hasn't arrived.`,
                  );
                }}
              />
            ))}
            <PaymentRecord
              declarations={detail.declarations}
              confirmations={detail.confirmations}
              adjustments={detail.adjustments}
            />
            {r.confirmedMinor > 0n && !closed && (
              <AdjustmentForm
                currency={currency}
                confirmedMinor={r.confirmedMinor}
                onSubmit={(amountMinor, reason) =>
                  run({ type: "ADJUST", amountMinor: -amountMinor, reason }, "Correction recorded.")
                }
              />
            )}
          </Panel>
        )}

        <Panel id="history" headingLevel="h2" title="History">
          <HistoryList entries={history} />
        </Panel>
      </DetailLayout>

      {editor && (
        <ProposalEditor
          detail={detail}
          kind={editor}
          charges={charges}
          onClose={() => setEditor(null)}
          onSubmit={async (proposal) => {
            const ok = await run(
              { type: "PROPOSE", proposal },
              proposal.kind === "QUOTE"
                ? `Quote sent to ${clientName}.`
                : `Changes sent to ${clientName}.`,
            );
            if (ok) setEditor(null);
            return ok;
          }}
        />
      )}

      {/* Accept */}
      <Dialog open={dialog === "accept"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Accept {r.title}?</DialogTitle>
            <DialogDescription>
              You agree to the scope and price {clientName} submitted.
              {r.snapshot.commitment.amountMinor
                ? ` ${clientName} then pays the ${formatAmount(r.snapshot.commitment.amountMinor, currency)} commitment to you directly.`
                : " No commitment is required, so it's Ready to Start straight away."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary">Not yet</Button>} />
            <Button
              onClick={async () => {
                if (await run({ type: "ACCEPT" }, `You accepted ${r.title}.`)) setDialog(null);
              }}
            >
              Accept Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Decline */}
      <ReasonDialog
        open={dialog === "decline"}
        title={`Decline ${r.title}?`}
        description={`${clientName} is told the Request is declined. This can't be undone.`}
        label="Reason for the Client"
        confirm="Decline Request"
        cancel="Keep Request"
        destructive
        onClose={() => setDialog(null)}
        onConfirm={async (reason) => {
          if (await run({ type: "DECLINE", reason }, `${r.title} declined.`)) setDialog(null);
        }}
      />

      {/* Start Project (docs/06 §63) */}
      <Dialog open={dialog === "start"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Start the Project?</DialogTitle>
            <DialogDescription>
              {r.title} becomes an active Project. The Request closes and its agreement is kept with
              the Project.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <ul className="flex flex-col gap-2">
              {checklist.map((c) => (
                <li key={c.label} className="flex items-center gap-2 text-body-sm text-foreground">
                  <CircleCheck aria-hidden="true" className="size-4 text-success" />
                  {c.label}
                </li>
              ))}
            </ul>
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary">Not yet</Button>} />
            <Button
              onClick={async () => {
                if (
                  await run(
                    { type: "START" },
                    `${r.title} has started. Good luck with the Project.`,
                  )
                )
                  setDialog(null);
              }}
            >
              <PlayCircle aria-hidden="true" />
              Start Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

/** Reversing correction for a confirmed payment (D-030). Confirmations are never edited. */
function AdjustmentForm({
  currency,
  confirmedMinor,
  onSubmit,
}: {
  currency: RequestDetail["request"]["snapshot"]["service"]["currency"];
  confirmedMinor: bigint;
  onSubmit: (amountMinor: bigint, reason: string) => Promise<boolean>;
}) {
  const [openForm, setOpenForm] = useState(false);
  const form = useForm({
    resolver: zodResolver(paymentAdjustmentSchema(currency)),
    defaultValues: { amount: "", reason: "" } as never,
  });
  if (!openForm) {
    return (
      <Button variant="ghost" size="sm" className="self-start" onClick={() => setOpenForm(true)}>
        Correct a confirmed amount
      </Button>
    );
  }
  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-lg border border-border p-4"
      onSubmit={form.handleSubmit(async (v) => {
        const { amount, reason } = v as unknown as { amount: bigint; reason: string };
        if (amount > confirmedMinor) {
          form.setError("amount" as never, {
            message: `You can correct up to ${formatAmount(confirmedMinor, currency)}.`,
          });
          return;
        }
        if (await onSubmit(amount, reason)) setOpenForm(false);
      })}
    >
      <p className="text-label text-foreground">Correct a confirmed amount</p>
      <p className="text-body-sm text-foreground-secondary">
        Use this if money you confirmed didn&apos;t stay in your account, for example a reversed
        transfer. The correction is recorded with your reason.
      </p>
      <Controller
        control={form.control}
        name={"amount" as never}
        render={({ field, fieldState }) => (
          <FormField
            label="Amount to take off"
            required
            error={fieldState.error?.message}
            className="sm:max-w-xs"
          >
            <Input
              {...(field as object)}
              value={String((field as { value?: unknown }).value ?? "")}
              inputMode="decimal"
            />
          </FormField>
        )}
      />
      <Controller
        control={form.control}
        name={"reason" as never}
        render={({ field, fieldState }) => (
          <FormField label="Reason" required error={fieldState.error?.message}>
            <Textarea
              {...(field as object)}
              value={String((field as { value?: unknown }).value ?? "")}
              rows={2}
              maxLength={500}
            />
          </FormField>
        )}
      />
      <div className="flex gap-2">
        <Button type="submit" variant="secondary">
          Record correction
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpenForm(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
