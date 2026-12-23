"use server";

/**
 * The Creative's scheduled capacity changes (Phase 12b, D-015, D-066): a lower
 * capacity, or ending paid capacity, from the end of the paid month, and
 * undoing it. The Creative comes from the verified session; the database
 * checks the subscription and the Services they keep.
 */
import { z } from "zod";
import { sessionUserId } from "@/features/auth/session-viewer";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";
import { paystackConfig } from "./paystack";

export type CapacityActionResult = { ok: true } | { ok: false; message: string };

const FAILED = "We couldn't save this change. Try again.";
const KNOWN = new Set([
  "ACCOUNT_SUSPENDED",
  "NOT_ACTIVE",
  "INVALID_CAPACITY",
  "UNKNOWN_SERVICE",
  "TOO_MANY_KEPT",
  "FREE_SERVICE_NOT_KEPT",
  "NOTHING_SCHEDULED",
]);

const scheduleSchema = z.object({
  target: z.number().int().min(1).max(9),
  keep: z.array(z.uuid()).min(1).max(10).nullable().optional(),
});

async function creative(): Promise<string | { ok: false; message: string }> {
  if (!realAuthEnabled() || !paystackConfig()) {
    return { ok: false, message: "Changing your capacity isn't open yet." };
  }
  return (await sessionUserId()) ?? { ok: false, message: "Sign in again to continue." };
}

const answer = (
  error: { message: string; details?: string | null } | null,
): CapacityActionResult =>
  !error
    ? { ok: true }
    : { ok: false, message: KNOWN.has(error.message) && error.details ? error.details : FAILED };

export async function scheduleCapacityChangeAction(input: unknown): Promise<CapacityActionResult> {
  const me = await creative();
  if (typeof me !== "string") return me;
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose a lower capacity and try again." };
  const { error } = await serviceClient().rpc("schedule_capacity_change", {
    p_creative: me,
    p_target: parsed.data.target,
    p_keep: parsed.data.keep ?? undefined,
  });
  return answer(error);
}

export async function keepCurrentCapacityAction(): Promise<CapacityActionResult> {
  const me = await creative();
  if (typeof me !== "string") return me;
  const { error } = await serviceClient().rpc("keep_current_capacity", { p_creative: me });
  return answer(error);
}
