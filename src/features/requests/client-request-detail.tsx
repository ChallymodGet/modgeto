"use client";

/**
 * Client Request Detail (docs/04 §22, docs/06 §64–68, D-002, D-017, D-027,
 * D-028). Overview, Your selection, Your Brief, Agreement, Payment and
 * History. The Client can review and accept or turn down proposals, ask
 * about them, accept final terms, see payment instructions, declare a
 * payment and withdraw. There is never a Start Project action for the Client.
 * Commands are real (request-actions.ts); storage is SIMULATED until Phase 8.
 */
import { ArrowRight, Check, CircleAlert, MessageSquare, Wallet, X } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { BriefAnswers } from "@/components/brief/brief-answers";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import {
  PaymentDeclarationForm,
  PaymentInstructions,
  PaymentRecord,
} from "@/components/payment/payment";
import { DetailLayout } from "@/components/request/detail-layout";
import { ClarificationPanel, TermsPanel } from "@/components/request/negotiation";
import {
  PreviousProposals,
  ProposalCard,
  ProposalComparison,
} from "@/components/request/proposals";
import { requestLabel } from "@/components/request/request-status";
import { RequestSummary, ScopeSummary } from "@/components/request/request-summaries";
import { Button, ButtonLink } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { availableRequestActions } from "@/lib/domain";
import { formatDate, formatAmount } from "@/lib/format";
import { useRealData } from "@/features/data/data-mode";
import type { PaymentMethod, RequestDetail } from "@/types";
import { clientAwaitingReply, requestHistory, requestView, termsAcceptanceState } from "./model";
import {
  type ClientCommand,
  applyClientCommand,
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
import { clientCommandAction } from "./command-actions";
import { useMergedRequest } from "./simulated-requests";
import { simulatedUpload } from "./simulated-upload";
import { privateUpload } from "@/features/files/upload-file";

const attachmentFiles = privateUpload("CLARIFICATION_ATTACHMENT");
const evidenceFiles = privateUpload("PAYMENT_EVIDENCE");

type Dialogs = "accept" | "reject" | "withdraw" | null;

export function ClientRequestDetail({
  detail: base,
  clientName,
  creativeName,
  paymentMethods,
  today,
  uploads = "OFF",
}: {
  detail: RequestDetail;
  clientName: string;
  creativeName: string;
  /** Only passed at the payment stage (PAY-003). */
  paymentMethods: PaymentMethod[];
  /** YYYY-MM-DD, for quote validity and the payment date. */
  today: string;
  /** How attachments and proof of payment upload (D-061). */
  uploads?: "REAL" | "SIMULATED" | "OFF";
}) {
  const attachmentUpload =
    uploads === "REAL" ? attachmentFiles : uploads === "SIMULATED" ? simulatedUpload : undefined;
  const evidenceUpload =
    uploads === "REAL" ? evidenceFiles : uploads === "SIMULATED" ? simulatedUpload : undefined;
  const detail = useMergedRequest(base);
  const real = useRealData();
  const { request: r } = detail;
  const currency = r.snapshot.service.currency;
  const view = requestView(detail);
  const actions = availableRequestActions(requestState(detail), "CLIENT");
  const can = (a: (typeof actions)[number]) => actions.includes(a);
  const open = openProposal(detail);
  const expired = open?.validUntil != null && open.validUntil < today;
  const terms = currentTerms(detail);
  const firstName = creativeName.split(" ")[0];
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [declaring, setDeclaring] = useState(false);
  const history = useMemo(
    () => requestHistory(detail, { CREATIVE: creativeName, CLIENT: clientName }, "CLIENT"),
    [detail, creativeName, clientName],
  );

  const run = useRequestCommand<ClientCommand>({
    detail,
    actor: "CLIENT",
    names: { creative: creativeName, client: clientName },
    apply: applyClientCommand,
    server: real ? clientCommandAction : undefined,
  });

  const due =
    r.requiredCommitmentMinor && r.requiredCommitmentMinor > r.confirmedMinor
      ? r.requiredCommitmentMinor - r.confirmedMinor
      : 0n;
  const atPaymentStage = can("DECLARE_PAYMENT");
  const { acceptedAt: termsAcceptedAt } = termsAcceptanceState(detail);
  // While the Client waits for a reply, the proposal can still be accepted (D-027).
  const waitingOnReply = open && clientAwaitingReply(detail);

  // The one main action for this state.
  const primary: ReactNode =
    can("ACCEPT_PROPOSAL") && !expired ? (
      <Button onClick={() => setDialog("accept")}>
        <Check aria-hidden="true" />
        {open?.kind === "QUOTE" ? "Accept Quote" : "Accept Changes"}
      </Button>
    ) : can("RESPOND_TO_CLARIFICATION") ? (
      <ButtonLink href="#clarification">
        <MessageSquare aria-hidden="true" />
        Reply to {firstName}
      </ButtonLink>
    ) : can("ACCEPT_TERMS") ? (
      <ButtonLink href="#terms">
        Review and accept terms
        <ArrowRight aria-hidden="true" />
      </ButtonLink>
    ) : atPaymentStage && r.status !== "AWAITING_PAYMENT_CONFIRMATION" ? (
      <ButtonLink href="#payment">
        <Wallet aria-hidden="true" />
        See payment details
      </ButtonLink>
    ) : null;

  const secondary = (
    <>
      {open && can("REJECT_PROPOSAL") && (
        <Button variant="secondary" onClick={() => setDialog("reject")}>
          {open.kind === "QUOTE" ? "Decline quote" : "Decline changes"}
        </Button>
      )}
      {open && !waitingOnReply && (
        <ButtonLink href="#clarification" variant="secondary">
          <MessageSquare aria-hidden="true" />
          Ask {firstName} a question
        </ButtonLink>
      )}
      {can("WITHDRAW") && (
        <Button variant="ghost" onClick={() => setDialog("withdraw")}>
          <X aria-hidden="true" />
          Withdraw Request
        </Button>
      )}
    </>
  );

  return (
    <PageContainer>
      <PageHeader
        title={r.title}
        back={{ href: "/app/client/requests", label: "Requests" }}
        status={<StatusBadge status={requestLabel(view, "CLIENT")} />}
      />

      <DetailLayout
        asideLabel="Request summary"
        aside={
          <RequestSidePanel
            detail={detail}
            actor="CLIENT"
            counterpart={creativeName}
            primary={primary}
            secondary={secondary}
            hasActions={actions.length > 0}
          />
        }
      >
        <Panel id="overview" headingLevel="h2" title="Overview">
          <RequestSummary request={r} actor="CLIENT" counterpart={creativeName} />
          {r.closureReason && (
            <p className="text-body-sm text-foreground-secondary">
              <span className="font-medium text-foreground">Reason given:</span> {r.closureReason}
            </p>
          )}
        </Panel>

        <Panel
          id="selection"
          headingLevel="h2"
          title={detail.agreement ? "Agreed scope" : "Your selection"}
          description={
            detail.agreement
              ? `Agreed on ${formatDate(detail.agreement.agreedAt)}.`
              : "What you chose when you submitted. It stays the same even if the Service changes."
          }
        >
          <ScopeSummary
            scope={terms.scope}
            currency={currency}
            lines={detail.agreement ? [] : r.snapshot.price.lines}
          />
        </Panel>

        <Panel
          id="brief"
          headingLevel="h2"
          title="Your Brief"
          description="You can't edit a submitted Brief. Use a question below if something needs adding."
        >
          <BriefAnswers snapshot={r.snapshot.brief} />
        </Panel>

        <Panel id="agreement" headingLevel="h2" title="Agreement">
          {open && (
            <div className="flex flex-col gap-4">
              <h3 className="text-label text-foreground">
                {open.kind === "QUOTE"
                  ? `Quote from ${firstName}`
                  : `Changes suggested by ${firstName}`}
              </h3>
              {expired && (
                <Callout tone="warning" icon={CircleAlert} className="p-3 text-foreground">
                  <p>
                    This quote expired on {formatDate(open.validUntil!)}. Ask {firstName} to renew
                    it before you accept.
                  </p>
                </Callout>
              )}
              {terms.totalMinor !== null && (
                <ProposalComparison
                  currency={currency}
                  previous={{
                    totalMinor: terms.totalMinor,
                    turnaround: terms.turnaround,
                    commitmentBps: terms.commitmentBps,
                    commitmentAmountMinor: terms.commitmentAmountMinor,
                    deliverables: terms.scope.deliverables.map((d) => d.name),
                  }}
                  proposed={{
                    totalMinor: open.totalMinor,
                    turnaround: open.turnaround,
                    commitmentBps: open.commitmentBps,
                    commitmentAmountMinor: open.commitmentAmountMinor,
                    deliverables: open.scope.deliverables.map((d) => d.name),
                  }}
                  previousLabel={detail.agreement ? "Agreed" : "You requested"}
                  proposedLabel="Proposed"
                />
              )}
              <ProposalCard proposal={open} />
            </div>
          )}
          <div id="clarification" className="scroll-mt-24">
            <ClarificationPanel
              responses={detail.responses}
              names={{ CREATIVE: creativeName, CLIENT: clientName }}
              viewerRole="CLIENT"
              upload={attachmentUpload}
              composerLabel={
                can("RESPOND_TO_CLARIFICATION")
                  ? `Reply to ${firstName}`
                  : `Ask ${firstName} about this proposal`
              }
              onSend={
                can("RESPOND_TO_CLARIFICATION")
                  ? async (message, attachmentIds) => {
                      await run(
                        { type: "REPLY", message, attachmentIds },
                        `Reply sent to ${firstName}.`,
                      );
                    }
                  : open
                    ? async (message, attachmentIds) => {
                        // A question about the proposal; it stays open to accept (D-027).
                        await run(
                          { type: "ASK_ABOUT_PROPOSAL", message, attachmentIds },
                          `Question sent to ${firstName}.`,
                        );
                      }
                    : undefined
              }
            />
          </div>
          <PreviousProposals
            proposals={detail.proposals}
            openId={open?.id}
            summary="Previous proposals"
          />
          <div id="terms" className="scroll-mt-24">
            <TermsPanel
              terms={r.snapshot.terms}
              mode="final"
              acceptedAt={termsAcceptedAt}
              onAccept={
                can("ACCEPT_TERMS")
                  ? async () => {
                      await run({ type: "ACCEPT_TERMS" }, "Terms accepted.");
                    }
                  : undefined
              }
            />
          </div>
        </Panel>

        {(r.agreed || detail.declarations.length > 0) && (
          <Panel
            id="payment"
            headingLevel="h2"
            title="Payment"
            description={`You pay ${firstName} directly. ${firstName} confirms what arrives, and only confirmed amounts count.`}
          >
            <PaymentFacts detail={detail} />
            {atPaymentStage && paymentMethods.length > 0 && due > 0n && (
              <PaymentInstructions
                methods={paymentMethods}
                amountDueMinor={due}
                currency={currency}
                reference={r.reference}
                creativeName={creativeName}
              />
            )}
            {atPaymentStage &&
              (declaring ? (
                <PaymentDeclarationForm
                  methods={paymentMethods}
                  currency={currency}
                  // The real date: payments happen now, not on the fixture clock.
                  today={new Date().toISOString().slice(0, 10)}
                  upload={evidenceUpload}
                  onSubmit={async (v) => {
                    const method = paymentMethods.find((m) => m.id === v.paymentMethodId)!;
                    const ok = await run(
                      {
                        type: "DECLARE_PAYMENT",
                        method: { id: method.id, type: method.type, label: method.label },
                        amountMinor: v.amount,
                        paidOn: v.paidOn,
                        reference: v.reference,
                        evidenceAssetId: v.evidenceAssetId,
                      },
                      `Payment declared. ${firstName} will check their account and confirm it.`,
                    );
                    if (ok) setDeclaring(false);
                  }}
                />
              ) : (
                <Button className="self-start" onClick={() => setDeclaring(true)}>
                  <Wallet aria-hidden="true" />
                  {r.status === "AWAITING_PAYMENT_CONFIRMATION"
                    ? "I've made another payment"
                    : "I've made the payment"}
                </Button>
              ))}
            <PaymentRecord
              declarations={detail.declarations}
              confirmations={detail.confirmations}
              adjustments={detail.adjustments}
            />
          </Panel>
        )}

        <Panel id="history" headingLevel="h2" title="History">
          <HistoryList entries={history} />
        </Panel>
      </DetailLayout>

      {/* Accept proposal: terms are accepted as a separate step (D-002) */}
      <Dialog open={dialog === "accept"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>
              {open?.kind === "QUOTE" ? "Accept this quote?" : "Accept these changes?"}
            </DialogTitle>
            <DialogDescription>
              {open
                ? `You agree to ${formatAmount(open.totalMinor, open.currency)} for the scope shown. Next you'll review and accept the final terms${open.commitmentAmountMinor ? `, then pay the ${formatAmount(open.commitmentAmountMinor, open.currency)} commitment directly to ${firstName}` : ""}.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary">Not yet</Button>} />
            <Button
              onClick={async () => {
                if (
                  await run({ type: "ACCEPT_PROPOSAL" }, "Accepted. Next, review the final terms.")
                )
                  setDialog(null);
              }}
            >
              <Check aria-hidden="true" />
              {open?.kind === "QUOTE" ? "Accept Quote" : "Accept Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReasonDialog
        open={dialog === "reject"}
        title={open?.kind === "QUOTE" ? "Decline this quote?" : "Decline these changes?"}
        description={`${firstName} is told and can send a new proposal. Your Request stays open.`}
        label={`Note for ${firstName}`}
        confirm={open?.kind === "QUOTE" ? "Decline quote" : "Decline changes"}
        cancel="Keep it open"
        destructive={false}
        onClose={() => setDialog(null)}
        onConfirm={async (note) => {
          if (await run({ type: "REJECT_PROPOSAL", note }, `${firstName} has been told.`))
            setDialog(null);
        }}
      />

      <ReasonDialog
        open={dialog === "withdraw"}
        title={`Withdraw ${r.title}?`}
        description={`${firstName} is told the Request is withdrawn. This can't be undone. Any payment you've already made is between you and ${firstName}.`}
        label={`Reason for ${firstName}`}
        confirm="Withdraw Request"
        cancel="Keep Request"
        destructive
        onClose={() => setDialog(null)}
        onConfirm={async (reason) => {
          if (await run({ type: "WITHDRAW", reason }, `${r.title} withdrawn.`)) setDialog(null);
        }}
      />
    </PageContainer>
  );
}
