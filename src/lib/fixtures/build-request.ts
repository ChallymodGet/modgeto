/**
 * Builds fixture Requests by running each step through the product's own
 * Request commands (`features/requests/request-actions`), so every fixture is a
 * state the product can actually reach and its records match what the app
 * writes. Only the Request's starting point and the clock are fixture-specific.
 */
import {
  type Answers,
  type BasisPoints,
  type ChargeConfig,
  type Discount,
  type Result,
  type Selection,
  submittedRequest,
  unwrap,
} from "@/lib/domain";
import { closeProjectCommand } from "@/features/projects/model";
import {
  type ClientCommand,
  type CommandContext,
  type CommandResult,
  type CreativeCommand,
  applyClientCommand,
  applyCreativeCommand,
  currentTerms,
  openProposal,
} from "@/features/requests/request-actions";
import { buildRequestSnapshot } from "@/features/requests/snapshot";
import type {
  CreativeProfile,
  Project,
  RequestDetail,
  RequestSnapshot,
  Service,
  Turnaround,
} from "@/types";
import { daysAgo, daysFromNow, plusHours } from "./time";

export type Step =
  | { do: "accept" }
  | { do: "clarify"; message: string }
  /** The Client's reply to a clarification, or a question about an open proposal. */
  | { do: "clientNote"; message: string }
  | {
      do: "propose";
      kind: "CHANGES" | "QUOTE";
      subtotal: bigint;
      commitmentBps: BasisPoints | null;
      note?: string;
      discount?: Discount;
      charges?: ChargeConfig[];
      turnaround?: Turnaround;
      validForDays?: number;
    }
  | { do: "acceptProposal" }
  | { do: "rejectProposal" }
  | { do: "acceptTerms" }
  | { do: "declare"; amount: bigint; methodId: string; reference?: string }
  /** Confirms the oldest payment the Client declared and is still waiting for an answer. */
  | { do: "confirm"; amount: bigint }
  | { do: "notReceived"; note: string }
  | { do: "start" }
  | { do: "close" }
  | { do: "decline"; reason?: string }
  | { do: "withdraw"; reason?: string };

export type RequestSeed = {
  id: string;
  reference: string;
  title: string;
  service: Service;
  creative: CreativeProfile;
  clientId: string;
  selection: Selection;
  answers: Answers;
  submittedDaysAgo: number;
  steps: Step[];
};

export type BuiltRequest = { detail: RequestDetail; project: Project | null };

/** Fixtures use the product's own snapshot builder, and must be complete. */
function buildSnapshot(
  service: Service,
  creative: CreativeProfile,
  selection: Selection,
  answers: Answers,
): RequestSnapshot {
  return unwrap(buildRequestSnapshot(service, creative, selection, answers));
}

const METHOD_LABELS = { PAYPAL: "PayPal", BANK_TRANSFER: "Bank transfer (Naira)" } as const;

export function buildRequest(seed: RequestSeed): BuiltRequest {
  const snapshot = buildSnapshot(seed.service, seed.creative, seed.selection, seed.answers);
  const submittedAt = daysAgo(seed.submittedDaysAgo);
  const creativeId = seed.creative.userId;

  let clock = submittedAt;
  let seq = 0;
  // Project ids stay `prj-<request>` so other fixtures (audit events) can point at them.
  const newId = (prefix: string) =>
    prefix === "proj" ? `prj-${seed.id}` : `${prefix}-${seed.id}-${++seq}`;

  let detail: RequestDetail = {
    request: {
      ...submittedRequest(snapshot.price.priceState),
      id: seed.id,
      reference: seed.reference,
      serviceId: seed.service.id,
      creativeId,
      clientId: seed.clientId,
      title: seed.title,
      snapshot,
      idempotencyKey: `idem-${seed.id}`,
      submittedAt,
      updatedAt: submittedAt,
      closedAt: null,
      closureReason: null,
      projectId: null,
    },
    proposals: [],
    agreement: null,
    termsAcceptances: [
      {
        id: newId("terms"),
        requestId: seed.id,
        clientId: seed.clientId,
        kind: "SUBMISSION",
        terms: snapshot.terms,
        acceptedAt: submittedAt,
      },
    ],
    responses: [],
    declarations: [],
    confirmations: [],
    adjustments: [],
  };
  let project: Project | null = null;

  const ctx = (userId: string): CommandContext => ({ now: clock, userId, newId });
  const apply = (label: string, result: Result<CommandResult>) => {
    if (!result.ok) {
      throw new Error(`Fixture ${seed.reference}: ${label} failed with ${result.error.code}`);
    }
    detail = result.value.detail;
    if (result.value.project) project = result.value.project;
  };
  const creative = (command: CreativeCommand) =>
    apply(command.type, applyCreativeCommand(detail, command, ctx(creativeId)));
  const client = (command: ClientCommand) =>
    apply(command.type, applyClientCommand(detail, command, ctx(seed.clientId)));
  const pending = () => {
    const declaration = detail.declarations.find((d) => d.resolution === "PENDING");
    if (!declaration) throw new Error(`Fixture ${seed.reference}: no declared payment to answer`);
    return declaration;
  };

  for (const step of seed.steps) {
    clock = plusHours(clock, 5);
    switch (step.do) {
      case "accept":
        creative({ type: "ACCEPT" });
        break;
      case "clarify":
        creative({ type: "ASK", message: step.message });
        break;
      case "clientNote":
        client(
          openProposal(detail)
            ? { type: "ASK_ABOUT_PROPOSAL", message: step.message }
            : { type: "REPLY", message: step.message },
        );
        break;
      case "propose": {
        const terms = currentTerms(detail);
        creative({
          type: "PROPOSE",
          proposal: {
            kind: step.kind,
            scope: terms.scope,
            subtotalMinor: step.subtotal,
            discount: step.discount ?? null,
            charges: step.charges ?? [],
            commitmentBps: step.commitmentBps,
            turnaround: step.turnaround ?? terms.turnaround,
            note: step.note ?? null,
            validUntil: step.validForDays === undefined ? null : daysFromNow(step.validForDays),
          },
        });
        break;
      }
      case "acceptProposal":
        client({ type: "ACCEPT_PROPOSAL" });
        break;
      case "rejectProposal":
        client({ type: "REJECT_PROPOSAL", note: null });
        break;
      case "acceptTerms":
        client({ type: "ACCEPT_TERMS" });
        break;
      case "declare": {
        const type = step.methodId.endsWith("paypal") ? "PAYPAL" : "BANK_TRANSFER";
        client({
          type: "DECLARE_PAYMENT",
          method: { id: step.methodId, type, label: METHOD_LABELS[type] },
          amountMinor: step.amount,
          paidOn: clock.slice(0, 10),
          reference: step.reference ?? null,
        });
        break;
      }
      case "confirm":
        creative({
          type: "CONFIRM_PAYMENT",
          declarationId: pending().id,
          amountMinor: step.amount,
        });
        break;
      case "notReceived":
        creative({ type: "NOT_RECEIVED", declarationId: pending().id, note: step.note });
        break;
      case "start":
        creative({ type: "START" });
        break;
      case "close": {
        // TS narrows `project` to null across loop iterations; widen it explicitly.
        const started = project as Project | null;
        if (!started) throw new Error(`Fixture ${seed.reference}: close before start`);
        project = unwrap(
          closeProjectCommand(started, { actor: "CREATIVE", userId: creativeId, now: clock }),
        ).project;
        break;
      }
      case "decline":
        creative({ type: "DECLINE", reason: step.reason ?? null });
        break;
      case "withdraw":
        client({ type: "WITHDRAW", reason: step.reason ?? null });
        break;
    }
  }

  return { detail, project };
}
