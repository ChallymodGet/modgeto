"use server";

/**
 * Request, payment and Project actions with real accounts (Phase 8e-2c-2,
 * the security gate from the 7.13 quality review).
 *
 * Every action takes the person from the verified session, loads the stored
 * Request as that person (row level security), checks they are its Creative
 * or Client, and runs the domain state machine for a clear answer. Only then
 * does it call the database function, which locks the Request and checks the
 * same rules again. Totals are computed here, never taken from the browser.
 */
import { z } from "zod";
import { sessionUserId } from "@/features/auth/session-viewer";
import { sendEmailsAfterResponse } from "@/features/notifications/email/send-due";
import { repositories } from "@/features/data";
import { toMinorJson } from "@/lib/db/json-money";
import type { Result } from "@/lib/domain";
import { clientCommandSchema, creativeCommandSchema } from "@/lib/schemas";
import { actionsEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";
import type { RequestDetail } from "@/types";
import {
  type ClientCommand,
  type CommandContext,
  type CommandResult,
  type CreativeCommand,
  applyClientCommand,
  applyCreativeCommand,
  openProposal,
} from "./request-actions";

export type CommandActionResult = { ok: true; projectId?: string } | { ok: false; message: string };

const FAILED = "Couldn't save. Check your connection and try again.";
const GONE = "We can't find this Request. Refresh the page and try again.";
const idSchema = z.guid();

/** Database refusals the person can act on; anything else is a plain failure. */
const KNOWN = new Set([
  "ACCOUNT_SUSPENDED",
  "ASSET_NOT_USABLE",
  "BAD_TOTAL",
  "CURRENCY_MISMATCH",
  "INVALID_AMOUNT",
  "INVALID_TRANSITION",
  "NOT_AGREED",
  "NOT_READY",
  "NO_OPEN_PROPOSAL",
  "NO_PENDING_DECLARATION",
  "PAYMENT_AWAITING_ANSWER",
  "PROPOSAL_EXPIRED",
  "PROPOSAL_REQUIRED",
  "REQUEST_CLOSED",
  "TOO_MANY_MESSAGES",
  "UNKNOWN_PAYMENT_METHOD",
]);

type DbError = { message: string; details?: string | null } | null;

function outcome(error: DbError, data?: unknown): CommandActionResult {
  if (!error) return typeof data === "string" ? { ok: true, projectId: data } : { ok: true };
  if (KNOWN.has(error.message) && error.details) return { ok: false, message: error.details };
  return { ok: false, message: FAILED };
}

const ctxFor = (userId: string): CommandContext => ({
  now: new Date().toISOString(),
  userId,
  newId: (prefix) => `${prefix}-${crypto.randomUUID()}`,
});

/** The stored Request, if the signed-in person is on the given side of it. */
async function loadFor(
  requestId: unknown,
  side: "creativeId" | "clientId",
): Promise<{ userId: string; detail: RequestDetail } | { error: string }> {
  if (!actionsEnabled()) return { error: FAILED };
  const userId = await sessionUserId();
  if (!userId) return { error: "Sign in again to continue." };
  const id = idSchema.safeParse(requestId);
  if (!id.success) return { error: GONE };
  const detail = await repositories.requests.getDetail(id.data);
  if (!detail || detail.request[side] !== userId) return { error: GONE };
  return { userId, detail };
}

function domainCheck(result: Result<CommandResult>): string | null {
  return result.ok ? null : result.error.message;
}

export async function creativeCommandAction(
  requestId: unknown,
  input: unknown,
): Promise<CommandActionResult> {
  const loaded = await loadFor(requestId, "creativeId");
  if ("error" in loaded) return { ok: false, message: loaded.error };
  const parsed = creativeCommandSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the details and try again." };
  const command = parsed.data as CreativeCommand;
  const { userId: me, detail } = loaded;
  const r = detail.request;

  const checked = applyCreativeCommand(detail, command, ctxFor(me));
  const problem = domainCheck(checked);
  if (problem) return { ok: false, message: problem };

  // Sends the other person's email once this answer is on its way (D-064).
  sendEmailsAfterResponse();
  const db = serviceClient();
  switch (command.type) {
    case "ACCEPT": {
      const { error } = await db.rpc("accept_request", { p_creative: me, p_request: r.id });
      return outcome(error);
    }
    case "PROPOSE": {
      // The proposal as the domain built it: totals and commitment computed here.
      const p = checked.ok ? checked.value.detail.proposals.at(-1) : undefined;
      if (!p) return { ok: false, message: FAILED };
      const { error } = await db.rpc("send_proposal", {
        p_creative: me,
        p_request: r.id,
        p_kind: p.kind,
        p_scope: toMinorJson(p.scope) as never,
        p_currency: p.currency,
        p_subtotal_minor: p.subtotalMinor.toString() as never,
        p_discount: (p.discount ? toMinorJson(p.discount) : null) as never,
        p_charges: toMinorJson(p.charges) as never,
        p_total_minor: p.totalMinor.toString() as never,
        p_commitment_bps: p.commitmentBps as never,
        p_turnaround_value: p.turnaround.value,
        p_turnaround_unit: p.turnaround.unit,
        p_note: p.note as never,
        p_valid_until: (p.validUntil?.slice(0, 10) ?? null) as never,
      });
      return outcome(error);
    }
    case "ASK": {
      const { error } = await db.rpc("ask_client", {
        p_creative: me,
        p_request: r.id,
        p_message: command.message,
      });
      return outcome(error);
    }
    case "NOTE": {
      const { error } = await db.rpc("discuss_proposal", {
        p_actor: me,
        p_role: "CREATIVE",
        p_request: r.id,
        p_message: command.message,
      });
      return outcome(error);
    }
    case "DECLINE": {
      const { error } = await db.rpc("close_request", {
        p_actor: me,
        p_role: "CREATIVE",
        p_request: r.id,
        p_reason: command.reason as never,
      });
      return outcome(error);
    }
    case "CONFIRM_PAYMENT": {
      const { error } = await db.rpc("confirm_payment", {
        p_creative: me,
        p_request: r.id,
        p_declaration: command.declarationId,
        p_amount_minor: command.amountMinor.toString() as never,
      });
      return outcome(error);
    }
    case "NOT_RECEIVED": {
      const { error } = await db.rpc("mark_payment_not_received", {
        p_creative: me,
        p_request: r.id,
        p_declaration: command.declarationId,
        p_note: command.note,
      });
      return outcome(error);
    }
    case "ADJUST": {
      const { error } = await db.rpc("record_payment_adjustment", {
        p_creative: me,
        p_request: r.id,
        p_amount_minor: command.amountMinor.toString() as never,
        p_reason: command.reason,
      });
      return outcome(error);
    }
    case "START": {
      const { data, error } = await db.rpc("start_project", { p_creative: me, p_request: r.id });
      return outcome(error, data);
    }
  }
}

export async function clientCommandAction(
  requestId: unknown,
  input: unknown,
): Promise<CommandActionResult> {
  const loaded = await loadFor(requestId, "clientId");
  if ("error" in loaded) return { ok: false, message: loaded.error };
  const parsed = clientCommandSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the details and try again." };
  const { userId: me, detail } = loaded;
  const r = detail.request;

  let command = parsed.data as ClientCommand;
  if (command.type === "DECLARE_PAYMENT") {
    // Only a method this Request offers at its payment stage, as stored (PAY-003).
    const methodId = command.method.id;
    const offered = await repositories.requests.paymentMethodsForClient(r.id);
    const method = offered.find((m) => m.id === methodId);
    if (!method) return { ok: false, message: "Choose one of the payment methods shown." };
    command = { ...command, method: { id: method.id, type: method.type, label: method.label } };
  }

  const problem = domainCheck(applyClientCommand(detail, command, ctxFor(me)));
  if (problem) return { ok: false, message: problem };

  // Sends the other person's email once this answer is on its way (D-064).
  sendEmailsAfterResponse();
  const db = serviceClient();
  const open = openProposal(detail);
  switch (command.type) {
    case "REPLY": {
      const { error } = await db.rpc("reply_to_clarification", {
        p_client: me,
        p_request: r.id,
        p_message: command.message,
        p_attachments: command.attachmentIds ?? [],
      });
      return outcome(error);
    }
    case "ASK_ABOUT_PROPOSAL": {
      const { error } = await db.rpc("discuss_proposal", {
        p_actor: me,
        p_role: "CLIENT",
        p_request: r.id,
        p_message: command.message,
        p_attachments: command.attachmentIds ?? [],
      });
      return outcome(error);
    }
    case "ACCEPT_PROPOSAL": {
      if (!open) return { ok: false, message: "There's no proposal to accept." };
      const { error } = await db.rpc("accept_proposal", {
        p_client: me,
        p_request: r.id,
        p_proposal: open.id,
      });
      return outcome(error);
    }
    case "REJECT_PROPOSAL": {
      if (!open) return { ok: false, message: "There's no proposal to respond to." };
      const { error } = await db.rpc("reject_proposal", {
        p_client: me,
        p_request: r.id,
        p_proposal: open.id,
        p_note: command.note as never,
      });
      return outcome(error);
    }
    case "ACCEPT_TERMS": {
      const { error } = await db.rpc("accept_final_terms", { p_client: me, p_request: r.id });
      return outcome(error);
    }
    case "DECLARE_PAYMENT": {
      const { error } = await db.rpc("declare_payment", {
        p_client: me,
        p_request: r.id,
        p_payment_method: command.method.id,
        p_amount_minor: command.amountMinor.toString() as never,
        p_currency: r.snapshot.service.currency,
        p_paid_on: command.paidOn,
        p_reference: command.reference as never,
        p_evidence_asset: (command.evidenceAssetId ?? null) as never,
      });
      return outcome(error);
    }
    case "WITHDRAW": {
      const { error } = await db.rpc("close_request", {
        p_actor: me,
        p_role: "CLIENT",
        p_request: r.id,
        p_reason: command.reason as never,
      });
      return outcome(error);
    }
  }
}

/** Close Project: only its Creative, only while Active (PRJ-003). */
export async function closeProjectAction(projectId: unknown): Promise<CommandActionResult> {
  if (!actionsEnabled()) return { ok: false, message: FAILED };
  const me = await sessionUserId();
  if (!me) return { ok: false, message: "Sign in again to continue." };
  const id = idSchema.safeParse(projectId);
  if (!id.success) return { ok: false, message: "We can't find this Project." };
  const project = await repositories.projects.getById(id.data);
  if (!project || project.creativeId !== me) {
    return { ok: false, message: "We can't find this Project." };
  }
  sendEmailsAfterResponse();
  const { error } = await serviceClient().rpc("close_project", {
    p_creative: me,
    p_project: project.id,
  });
  if (error?.message === "INVALID_TRANSITION") {
    return { ok: false, message: "This Project is already closed." };
  }
  return error ? { ok: false, message: FAILED } : { ok: true };
}
