"use client";

/**
 * Admin Request Detail (docs/04 §29, docs/05 §29). Participants, snapshots,
 * agreement, payment, state and audit, read-only. Admins can't accept
 * Requests, accept terms, confirm Client Project payments or start Projects
 * for anyone, so this screen has no actions at all. It reads this browser's
 * simulated state so it matches what the participants see.
 */
import { ArrowRight, Eye, ShieldCheck } from "lucide-react";
import NextLink from "next/link";
import { useMemo } from "react";
import { BriefAnswers } from "@/components/brief/brief-answers";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { PaymentRecord } from "@/components/payment/payment";
import { ClarificationPanel, TermsPanel } from "@/components/request/negotiation";
import { ProposalCard } from "@/components/request/proposals";
import { RequestPrice, ScopeSummary } from "@/components/request/request-summaries";
import { ButtonLink } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { HistoryList, PaymentFacts } from "@/features/requests/request-detail-parts";
import { requestHistory, requestView } from "@/features/requests/model";
import { useMergedRequest } from "@/features/requests/simulated-requests";
import { adminRequestLabel } from "@/lib/domain";
import { formatDate, formatDateTime } from "@/lib/format";
import type { AuditEvent, RequestDetail } from "@/types";
import { AuditList, Facts, linkClass } from "./admin-parts";
import { REQUEST_GROUP_LABELS, requestGroup } from "./records-model";
import { useMergedAudit } from "./simulated-admin";

export function AdminRequestDetail(props: {
  detail: RequestDetail;
  audit: AuditEvent[];
  names: Record<string, string>;
}) {
  const detail = useMergedRequest(props.detail);
  const { request: r, agreement } = detail;
  const audit = useMergedAudit(props.audit).filter((e) => e.entityId === r.id);
  const creative = props.names[r.creativeId] ?? r.snapshot.service.creative.displayName;
  const client = props.names[r.clientId] ?? "Unknown Client";
  const view = requestView(detail);
  const history = useMemo(
    () => requestHistory(detail, { CREATIVE: creative, CLIENT: client }, "ADMIN"),
    [detail, creative, client],
  );
  const finalAcceptance = [...detail.termsAcceptances].reverse().find((t) => t.kind === "FINAL");
  const submissionAck = detail.termsAcceptances.find((t) => t.kind === "SUBMISSION");
  const proposals = [...detail.proposals].sort((a, b) => b.version - a.version);
  const currency = r.snapshot.service.currency;

  return (
    <PageContainer>
      <PageHeader
        title={r.title}
        eyebrow={r.reference}
        back={{ href: "/admin/requests", label: "Requests" }}
        status={<StatusBadge status={adminRequestLabel(view)} />}
        actions={
          r.projectId ? (
            <ButtonLink href={`/admin/projects/${r.projectId}`} variant="secondary">
              View Project
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-6">
        <p className="flex items-start gap-2 rounded-lg bg-surface-subtle px-4 py-3 text-body-sm text-foreground-secondary">
          <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-foreground-muted" />
          Read-only. Admins can&apos;t accept, change, confirm payments or start a Project for
          either person.
        </p>

        <Panel id="overview" headingLevel="h2" title="Overview">
          <Facts
            rows={[
              [
                "Creative",
                <NextLink key="cr" href={`/admin/users/${r.creativeId}`} className={linkClass}>
                  {creative}
                </NextLink>,
              ],
              [
                "Client",
                <NextLink key="cl" href={`/admin/users/${r.clientId}`} className={linkClass}>
                  {client}
                </NextLink>,
              ],
              [
                "Service",
                <NextLink key="sv" href={`/admin/services/${r.serviceId}`} className={linkClass}>
                  {r.snapshot.service.name}
                </NextLink>,
              ],
              ["Stage", REQUEST_GROUP_LABELS[requestGroup(r)]],
              ["Submitted", formatDateTime(r.submittedAt)],
              ["Last updated", formatDateTime(r.updatedAt)],
              ["Closed on", r.closedAt ? formatDateTime(r.closedAt) : "Still open"],
              [
                "Price",
                <RequestPrice
                  key="pr"
                  price={r.snapshot.price}
                  agreedMinor={agreement?.agreedPriceMinor ?? null}
                  className="items-start"
                />,
              ],
            ]}
          />
          {r.closureReason && (
            <p className="text-body-sm text-foreground-secondary">
              <span className="font-medium text-foreground">Reason given:</span> {r.closureReason}
            </p>
          )}
        </Panel>

        <Panel
          id="submitted"
          headingLevel="h2"
          title="Submitted selection"
          description="Captured at submission. It stays the same even if the Service changes."
        >
          <ScopeSummary
            scope={r.snapshot.scope}
            currency={currency}
            lines={r.snapshot.price.lines}
          />
        </Panel>

        {agreement && (
          <Panel
            id="agreed"
            headingLevel="h2"
            title="Agreed scope"
            description={`Agreed on ${formatDate(agreement.agreedAt)}${agreement.proposalId ? " from an accepted proposal" : " at the submitted price"}.`}
          >
            <ScopeSummary scope={agreement.scope} currency={agreement.currency} />
          </Panel>
        )}

        <Panel id="brief" headingLevel="h2" title="Brief" description="As the Client submitted it.">
          <BriefAnswers snapshot={r.snapshot.brief} />
        </Panel>

        <Panel id="negotiation" headingLevel="h2" title="Negotiation">
          <div className="flex flex-col gap-3">
            <h3 className="text-label text-foreground">Proposals ({proposals.length})</h3>
            {proposals.length === 0 ? (
              <p className="text-body-sm text-foreground-secondary">No proposals were sent.</p>
            ) : (
              proposals.map((p) => <ProposalCard key={p.id} proposal={p} headingLevel="h4" />)
            )}
          </div>
          <div className="flex flex-col gap-3">
            <h3 className="text-label text-foreground">Questions and replies</h3>
            <ClarificationPanel
              responses={detail.responses}
              names={{ CREATIVE: creative, CLIENT: client }}
              viewerRole="ADMIN"
            />
          </div>
          <TermsPanel
            terms={r.snapshot.terms}
            mode="final"
            acceptedBy={client}
            acceptedAt={
              finalAcceptance?.acceptedAt ??
              (r.finalTermsAccepted ? submissionAck?.acceptedAt : null)
            }
          />
          {!finalAcceptance && !r.finalTermsAccepted && (
            <p className="text-body-sm text-foreground-secondary">
              {submissionAck
                ? `${client} acknowledged these terms at submission on ${formatDate(submissionAck.acceptedAt)}. Final acceptance is still outstanding.`
                : "Not accepted yet."}
            </p>
          )}
        </Panel>

        <Panel
          id="payment"
          headingLevel="h2"
          title="Payment"
          description="Only amounts the Creative confirmed count. A Client's declaration isn't confirmed receipt."
        >
          <PaymentFacts detail={detail} />
          <PaymentRecord
            declarations={detail.declarations}
            confirmations={detail.confirmations}
            adjustments={detail.adjustments}
          />
          <p className="flex items-start gap-2 text-body-sm text-foreground-secondary">
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-foreground-muted"
            />
            Modgeto does not collect Client Project payments. These are records of payments made
            directly between {client} and {creative}.
          </p>
        </Panel>

        <Panel id="history" headingLevel="h2" title="History">
          <HistoryList entries={history} />
        </Panel>

        <Panel id="audit" headingLevel="h2" title="Audit events">
          <AuditList events={audit} names={props.names} empty="No audit events for this Request." />
        </Panel>
      </div>
    </PageContainer>
  );
}
