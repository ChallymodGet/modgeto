/**
 * Request commands as the browser sends them to the Server Actions
 * (Phase 8e-2c-2). These only keep the input well-formed and bounded; the
 * domain state machine and the database decide whether the command is
 * allowed, and the server computes every total itself.
 */
import { z } from "zod";
import { draftSelectionSchema } from "./drafts";

/** Amounts in minor units, far above any real price and far below overflow. */
const MAX_MINOR = 10n ** 15n;
const minor = z.bigint().min(0n).max(MAX_MINOR);
const positiveMinor = z.bigint().min(1n).max(MAX_MINOR);
const bps = z.number().int().min(0).max(10_000);
const id = z.string().min(1).max(100);
const message = z.string().trim().min(1).max(2_000);
const reason = z.string().trim().max(500).nullable();

const turnaround = z.strictObject({
  value: z.number().int().min(1).max(365),
  unit: z.enum(["BUSINESS_DAYS", "CALENDAR_DAYS", "WEEKS"]),
});

const modifier = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("FIXED"), amountMinor: minor }),
  z.strictObject({ kind: z.literal("PERCENT"), bps }),
]);

const revisions = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("NONE") }),
  z.strictObject({ kind: z.literal("FIXED"), count: z.number().int().min(0).max(100) }),
  z.strictObject({ kind: z.literal("UNLIMITED") }),
]);

const scope = z.strictObject({
  selection: draftSelectionSchema,
  packageName: z.string().max(200).nullable(),
  deliverables: z
    .array(
      z.strictObject({ name: z.string().max(200), description: z.string().max(2_000).nullable() }),
    )
    .max(100),
  turnaround,
  revisions,
});

export const proposalCommandSchema = z.strictObject({
  kind: z.enum(["CHANGES", "QUOTE"]),
  scope,
  subtotalMinor: positiveMinor,
  discount: z.strictObject({ label: z.string().trim().min(1).max(60), modifier }).nullable(),
  charges: z
    .array(z.strictObject({ id, label: z.string().trim().min(1).max(60), modifier }))
    .max(20),
  commitmentBps: bps.nullable(),
  turnaround,
  note: z.string().trim().max(2_000).nullable(),
  validUntil: z.iso.date().nullable(),
});

export const creativeCommandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("ACCEPT") }),
  z.strictObject({ type: z.literal("PROPOSE"), proposal: proposalCommandSchema }),
  z.strictObject({ type: z.literal("ASK"), message }),
  z.strictObject({ type: z.literal("NOTE"), message }),
  z.strictObject({ type: z.literal("DECLINE"), reason }),
  z.strictObject({
    type: z.literal("CONFIRM_PAYMENT"),
    declarationId: id,
    amountMinor: positiveMinor,
  }),
  z.strictObject({
    type: z.literal("NOT_RECEIVED"),
    declarationId: id,
    note: z.string().trim().min(1).max(500),
  }),
  z.strictObject({
    type: z.literal("ADJUST"),
    // Corrections reverse confirmed money, so they are negative (D-030).
    amountMinor: z.bigint().max(-1n).min(-MAX_MINOR),
    reason: z.string().trim().min(1).max(500),
  }),
  z.strictObject({ type: z.literal("START") }),
]);

/** The Client's private files on a clarification note (D-009, D-018: at most 10). */
const attachmentIds = z.array(z.guid()).max(10).optional();

export const clientCommandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("REPLY"), message, attachmentIds }),
  z.strictObject({ type: z.literal("ASK_ABOUT_PROPOSAL"), message, attachmentIds }),
  z.strictObject({ type: z.literal("ACCEPT_PROPOSAL") }),
  z.strictObject({ type: z.literal("REJECT_PROPOSAL"), note: reason }),
  z.strictObject({ type: z.literal("ACCEPT_TERMS") }),
  z.strictObject({
    type: z.literal("DECLARE_PAYMENT"),
    // Type and label come from the server's own copy of the method.
    method: z.object({ id }).loose(),
    amountMinor: positiveMinor,
    paidOn: z.iso.date(),
    reference: z.string().trim().max(100).nullable(),
    evidenceAssetId: z.guid().nullable().optional(),
  }),
  z.strictObject({ type: z.literal("WITHDRAW"), reason }),
]);
