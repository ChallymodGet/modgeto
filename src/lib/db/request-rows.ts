/**
 * Requests and Projects as table rows, and back (Phase 8e-2c, D-057).
 *
 * `requestRows` turns a Request in the domain shape into rows for every table
 * it touches, in insert order: the seed uses it with fixture ids mapped to
 * UUIDs. `requestFromRows` and `projectFromRows` read the rows back into the
 * domain shape for the screens. Snapshots, scope, discounts and charges are
 * JSON with money as {"$minor": "…"} (json-money.ts), so amounts never pass
 * through a floating-point number.
 */
import type { Database } from "@/types/database";
import type {
  CommercialAgreement,
  CommercialProposal,
  PaymentAdjustment,
  PaymentConfirmation,
  PaymentDeclaration,
  Project,
  Request,
  RequestDetail,
  RequestResponse,
  RequestSnapshot,
  TermsAcceptance,
} from "@/types";
import { fromMinorJson, toMinorJson } from "./json-money";
import type { Row } from "./service-rows";

type Tables = Database["public"]["Tables"];
export type RequestRow = Tables["requests"]["Row"];
export type ProposalRow = Tables["commercial_proposals"]["Row"];
export type AgreementRow = Tables["commercial_agreements"]["Row"];
export type TermsAcceptanceRow = Tables["terms_acceptances"]["Row"];
export type ResponseRow = Tables["request_responses"]["Row"];
export type AttachmentRow = Tables["request_response_attachments"]["Row"];
export type DeclarationRow = Tables["project_payment_declarations"]["Row"];
export type ConfirmationRow = Tables["project_payment_confirmations"]["Row"];
export type AdjustmentRow = Tables["project_payment_adjustments"]["Row"];
export type ProjectRow = Tables["projects"]["Row"];

/** Tables a Request is written to, in insert order (parents first). */
export const REQUEST_TABLES = [
  "requests",
  "commercial_proposals",
  "commercial_agreements",
  "terms_acceptances",
  "request_responses",
  "project_payment_declarations",
  "project_payment_confirmations",
  "project_payment_adjustments",
  "projects",
] as const;
export type RequestTable = (typeof REQUEST_TABLES)[number];

/** How domain ids become database ids. The identity mapping keeps them. */
export type RequestIds = {
  /** Records of the Request itself: the Request, proposals, payments, the Project. */
  record: (id: string) => string;
  user: (id: string) => string;
  service: (id: string) => string;
  paymentMethod: (id: string) => string;
};

const json = (value: unknown) => JSON.stringify(toMinorJson(value));

function snapshotWithIds(s: RequestSnapshot, ids: RequestIds): RequestSnapshot {
  return {
    ...s,
    service: {
      ...s.service,
      serviceId: ids.service(s.service.serviceId),
      creative: { ...s.service.creative, userId: ids.user(s.service.creative.userId) },
    },
  };
}

// ---------------------------------------------------------------------------
// Domain to rows
// ---------------------------------------------------------------------------

export function requestRows(
  detail: RequestDetail,
  project: Project | null,
  ids: RequestIds,
): Record<RequestTable, Row[]> {
  const r = detail.request;
  const requestId = ids.record(r.id);
  const snapshot = snapshotWithIds(r.snapshot, ids);
  const agreementId = detail.agreement ? ids.record(detail.agreement.id) : null;
  return {
    requests: [
      {
        id: requestId,
        reference: r.reference,
        service_id: ids.service(r.serviceId),
        creative_id: ids.user(r.creativeId),
        client_id: ids.user(r.clientId),
        title: r.title,
        status: r.status,
        awaiting_client_reason: r.awaitingClientReason,
        submitted_price_state: r.submittedPriceState,
        currency: snapshot.service.currency,
        submitted_total_minor: snapshot.price.total?.amountMinor ?? null,
        submitted_commitment_bps: snapshot.commitment.bps,
        agreed: r.agreed,
        final_terms_accepted: r.finalTermsAccepted,
        required_commitment_minor: r.requiredCommitmentMinor,
        confirmed_minor: r.confirmedMinor,
        pending_declarations: r.pendingDeclarations,
        service_snapshot: json(snapshot.service),
        scope_snapshot: json(snapshot.scope),
        brief_snapshot: json(snapshot.brief),
        price_snapshot: json(snapshot.price),
        terms_snapshot: json(snapshot.terms),
        commitment_snapshot: json(snapshot.commitment),
        idempotency_key: ids.record(r.idempotencyKey),
        submitted_at: r.submittedAt,
        updated_at: r.updatedAt,
        closed_at: r.closedAt,
        closure_reason: r.closureReason,
      },
    ],
    commercial_proposals: detail.proposals.map((p) => ({
      id: ids.record(p.id),
      request_id: requestId,
      version: p.version,
      kind: p.kind,
      proposed_by: ids.user(p.proposedByUserId),
      scope: json(p.scope),
      currency: p.currency,
      subtotal_minor: p.subtotalMinor,
      discount: p.discount ? json(p.discount) : null,
      charges: json(p.charges),
      total_minor: p.totalMinor,
      commitment_bps: p.commitmentBps,
      commitment_amount_minor: p.commitmentAmountMinor,
      turnaround_value: p.turnaround.value,
      turnaround_unit: p.turnaround.unit,
      note: p.note,
      valid_until: p.validUntil?.slice(0, 10) ?? null,
      status: p.status,
      created_at: p.createdAt,
      responded_at: p.respondedAt,
    })),
    commercial_agreements: detail.agreement
      ? [
          {
            id: agreementId,
            request_id: requestId,
            proposal_id: detail.agreement.proposalId
              ? ids.record(detail.agreement.proposalId)
              : null,
            scope: json(detail.agreement.scope),
            currency: detail.agreement.currency,
            agreed_price_minor: detail.agreement.agreedPriceMinor,
            turnaround_value: detail.agreement.turnaround.value,
            turnaround_unit: detail.agreement.turnaround.unit,
            commitment_bps: detail.agreement.commitmentBps,
            commitment_amount_minor: detail.agreement.commitmentAmountMinor,
            agreed_at: detail.agreement.agreedAt,
          },
        ]
      : [],
    terms_acceptances: detail.termsAcceptances.map((t) => ({
      id: ids.record(t.id),
      request_id: requestId,
      client_id: ids.user(t.clientId),
      kind: t.kind,
      terms: json(t.terms),
      accepted_at: t.acceptedAt,
    })),
    request_responses: detail.responses.map((x) => ({
      id: ids.record(x.id),
      request_id: requestId,
      proposal_id: x.proposalId ? ids.record(x.proposalId) : null,
      author_id: ids.user(x.authorUserId),
      author_role: x.authorRole,
      type: x.type,
      message: x.message,
      created_at: x.createdAt,
    })),
    project_payment_declarations: detail.declarations.map((d) => ({
      id: ids.record(d.id),
      request_id: requestId,
      client_id: ids.user(d.clientId),
      payment_method_id: ids.paymentMethod(d.paymentMethod.id),
      payment_method_type: d.paymentMethod.type,
      payment_method_label: d.paymentMethod.label,
      declared_amount_minor: d.declaredAmountMinor,
      currency: d.currency,
      paid_on: d.paidOn,
      reference: d.reference,
      evidence_asset_id: d.evidenceAssetId,
      resolution: d.resolution,
      resolution_note: d.resolutionNote,
      declared_at: d.declaredAt,
      resolved_at: d.resolvedAt,
    })),
    project_payment_confirmations: detail.confirmations.map((c) => ({
      id: ids.record(c.id),
      request_id: requestId,
      declaration_id: c.declarationId ? ids.record(c.declarationId) : null,
      creative_id: ids.user(c.creativeId),
      confirmed_amount_minor: c.confirmedAmountMinor,
      currency: c.currency,
      confirmed_at: c.confirmedAt,
    })),
    project_payment_adjustments: detail.adjustments.map((a) => ({
      id: ids.record(a.id),
      request_id: requestId,
      creative_id: ids.user(a.creativeId),
      amount_minor: a.amountMinor,
      currency: a.currency,
      reason: a.reason,
      created_at: a.createdAt,
    })),
    projects: project
      ? [
          {
            id: ids.record(project.id),
            request_id: requestId,
            agreement_id: ids.record(project.agreement.id),
            creative_id: ids.user(project.creativeId),
            client_id: ids.user(project.clientId),
            title: project.title,
            currency: project.paymentSummary.currency,
            project_total_minor: project.paymentSummary.projectTotalMinor,
            required_commitment_minor: project.paymentSummary.requiredCommitmentMinor,
            total_confirmed_minor: project.paymentSummary.totalConfirmedMinor,
            outstanding_balance_minor: project.paymentSummary.outstandingBalanceMinor,
            agreed_turnaround_value: project.agreedTimeline.value,
            agreed_turnaround_unit: project.agreedTimeline.unit,
            status: project.status,
            started_at: project.startedAt,
            completed_at: project.completedAt,
          },
        ]
      : [],
  };
}

// ---------------------------------------------------------------------------
// Rows to domain
// ---------------------------------------------------------------------------

/** Money columns arrive as JSON numbers; amounts stay far inside the safe range. */
const minor = (v: number | string): bigint => BigInt(v);
const minorOrNull = (v: number | string | null): bigint | null => (v === null ? null : BigInt(v));
const time = (v: string): string => new Date(v).toISOString();
const timeOrNull = (v: string | null): string | null => (v === null ? null : time(v));

export function snapshotFromRow(r: RequestRow): RequestSnapshot {
  return {
    service: fromMinorJson(r.service_snapshot),
    scope: fromMinorJson(r.scope_snapshot),
    brief: fromMinorJson(r.brief_snapshot),
    price: fromMinorJson(r.price_snapshot),
    terms: fromMinorJson(r.terms_snapshot),
    commitment: fromMinorJson(r.commitment_snapshot),
  };
}

export function requestFromRow(r: RequestRow, projectId: string | null): Request {
  return {
    id: r.id,
    reference: r.reference,
    serviceId: r.service_id,
    creativeId: r.creative_id,
    clientId: r.client_id,
    title: r.title,
    status: r.status,
    awaitingClientReason: r.awaiting_client_reason,
    submittedPriceState: r.submitted_price_state,
    agreed: r.agreed,
    finalTermsAccepted: r.final_terms_accepted,
    requiredCommitmentMinor: minorOrNull(r.required_commitment_minor),
    confirmedMinor: minor(r.confirmed_minor),
    pendingDeclarations: r.pending_declarations,
    snapshot: snapshotFromRow(r),
    idempotencyKey: r.idempotency_key,
    submittedAt: time(r.submitted_at),
    updatedAt: time(r.updated_at),
    closedAt: timeOrNull(r.closed_at),
    closureReason: r.closure_reason,
    projectId,
  };
}

function agreementFromRow(a: AgreementRow): CommercialAgreement {
  return {
    id: a.id,
    requestId: a.request_id,
    proposalId: a.proposal_id,
    scope: fromMinorJson(a.scope),
    currency: a.currency,
    agreedPriceMinor: minor(a.agreed_price_minor),
    turnaround: { value: a.turnaround_value, unit: a.turnaround_unit },
    commitmentBps: a.commitment_bps,
    commitmentAmountMinor: minorOrNull(a.commitment_amount_minor),
    agreedAt: time(a.agreed_at),
  };
}

export type RequestRows = {
  request: RequestRow;
  projectId: string | null;
  proposals: ProposalRow[];
  /** The current agreement: superseded ones are left out by the caller. */
  agreement: AgreementRow | null;
  termsAcceptances: TermsAcceptanceRow[];
  responses: ResponseRow[];
  attachments: AttachmentRow[];
  declarations: DeclarationRow[];
  confirmations: ConfirmationRow[];
  adjustments: AdjustmentRow[];
};

const byTime =
  <T>(at: (x: T) => string) =>
  (a: T, b: T) =>
    at(a).localeCompare(at(b));

export function requestFromRows(rows: RequestRows): RequestDetail {
  const proposals: CommercialProposal[] = [...rows.proposals]
    .sort((a, b) => a.version - b.version)
    .map((p) => ({
      id: p.id,
      requestId: p.request_id,
      version: p.version,
      kind: p.kind,
      proposedByUserId: p.proposed_by,
      scope: fromMinorJson(p.scope),
      currency: p.currency,
      subtotalMinor: minor(p.subtotal_minor),
      discount: p.discount === null ? null : fromMinorJson(p.discount),
      charges: fromMinorJson(p.charges),
      totalMinor: minor(p.total_minor),
      commitmentBps: p.commitment_bps,
      commitmentAmountMinor: minorOrNull(p.commitment_amount_minor),
      turnaround: { value: p.turnaround_value, unit: p.turnaround_unit },
      note: p.note,
      validUntil: p.valid_until,
      status: p.status,
      createdAt: time(p.created_at),
      respondedAt: timeOrNull(p.responded_at),
    }));
  const termsAcceptances: TermsAcceptance[] = [...rows.termsAcceptances]
    .sort(byTime((t) => t.accepted_at))
    .map((t) => ({
      id: t.id,
      requestId: t.request_id,
      clientId: t.client_id,
      kind: t.kind,
      terms: fromMinorJson(t.terms),
      acceptedAt: time(t.accepted_at),
    }));
  const responses: RequestResponse[] = [...rows.responses]
    .sort(byTime((x) => x.created_at))
    .map((x) => ({
      id: x.id,
      requestId: x.request_id,
      proposalId: x.proposal_id,
      authorUserId: x.author_id,
      authorRole: x.author_role,
      type: x.type,
      message: x.message,
      attachmentIds: rows.attachments.filter((a) => a.response_id === x.id).map((a) => a.asset_id),
      createdAt: time(x.created_at),
    }));
  const declarations: PaymentDeclaration[] = [...rows.declarations]
    .sort(byTime((d) => d.declared_at))
    .map((d) => ({
      id: d.id,
      requestId: d.request_id,
      clientId: d.client_id,
      paymentMethod: {
        id: d.payment_method_id,
        type: d.payment_method_type,
        label: d.payment_method_label,
      },
      declaredAmountMinor: minor(d.declared_amount_minor),
      currency: d.currency,
      paidOn: d.paid_on,
      reference: d.reference,
      evidenceAssetId: d.evidence_asset_id,
      resolution: d.resolution,
      resolutionNote: d.resolution_note,
      declaredAt: time(d.declared_at),
      resolvedAt: timeOrNull(d.resolved_at),
    }));
  const confirmations: PaymentConfirmation[] = [...rows.confirmations]
    .sort(byTime((c) => c.confirmed_at))
    .map((c) => ({
      id: c.id,
      requestId: c.request_id,
      declarationId: c.declaration_id,
      creativeId: c.creative_id,
      confirmedAmountMinor: minor(c.confirmed_amount_minor),
      currency: c.currency,
      confirmedAt: time(c.confirmed_at),
    }));
  const adjustments: PaymentAdjustment[] = [...rows.adjustments]
    .sort(byTime((a) => a.created_at))
    .map((a) => ({
      id: a.id,
      requestId: a.request_id,
      creativeId: a.creative_id,
      amountMinor: minor(a.amount_minor),
      currency: a.currency,
      reason: a.reason,
      createdAt: time(a.created_at),
    }));
  return {
    request: requestFromRow(rows.request, rows.projectId),
    proposals,
    agreement: rows.agreement ? agreementFromRow(rows.agreement) : null,
    termsAcceptances,
    responses,
    declarations,
    confirmations,
    adjustments,
  };
}

/** A Project with the Request's Service and Brief snapshots and its agreement. */
export function projectFromRows(
  p: ProjectRow,
  request: RequestRow,
  agreement: AgreementRow,
): Project {
  const snapshot = snapshotFromRow(request);
  return {
    id: p.id,
    requestId: p.request_id,
    creativeId: p.creative_id,
    clientId: p.client_id,
    title: p.title,
    service: snapshot.service,
    agreement: agreementFromRow(agreement),
    brief: snapshot.brief,
    paymentSummary: {
      currency: p.currency,
      projectTotalMinor: minor(p.project_total_minor),
      requiredCommitmentMinor: minorOrNull(p.required_commitment_minor),
      totalConfirmedMinor: minor(p.total_confirmed_minor),
      outstandingBalanceMinor: minor(p.outstanding_balance_minor),
    },
    agreedTimeline: { value: p.agreed_turnaround_value, unit: p.agreed_turnaround_unit },
    status: p.status,
    startedAt: time(p.started_at),
    completedAt: timeOrNull(p.completed_at),
  };
}
