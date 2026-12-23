"use server";

/**
 * Admin actions with real accounts (Phase 8e-2e, D-059). Each takes the Admin
 * from the verified session, checks the input, and calls a server-only
 * database function that checks `admin_users` again and writes the audit
 * event in the same transaction (D-019, D-048). Admins act on accounts,
 * Service moderation and categories only, never for participants.
 */
import { z } from "zod";
import { sessionUserId } from "@/features/auth/session-viewer";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";

export type AdminActionResult = { ok: true } | { ok: false; message: string };

const FAILED = "Couldn't save. Check your connection and try again.";

/** Refusals the Admin can act on; anything else is a plain failure. */
const KNOWN = new Set([
  "ADMIN_PROTECTED",
  "CANT_MOVE",
  "DUPLICATE_NAME",
  "INVALID_NAME",
  "INVALID_TRANSITION",
  "LAST_ACTIVE",
  "NOT_ADMIN",
  "NOT_FOUND",
  "REASON_REQUIRED",
  "REASON_TOO_LONG",
]);

const reason = z.string().trim().min(1).max(500);
const accountSchema = z.strictObject({
  userId: z.guid(),
  type: z.enum(["SUSPEND", "RESTORE"]),
  reason,
});
const moderationSchema = z.strictObject({
  serviceId: z.guid(),
  type: z.enum(["DISABLE", "RESTORE"]),
  reason,
});
const categoryName = z.string().trim().min(1).max(60);
const categorySchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("CREATE"), name: categoryName }),
  z.strictObject({ type: z.literal("RENAME"), id: z.guid(), name: categoryName }),
  z.strictObject({ type: z.literal("SET_ACTIVE"), id: z.guid(), active: z.boolean() }),
  z.strictObject({ type: z.literal("MOVE"), id: z.guid(), direction: z.enum(["UP", "DOWN"]) }),
]);

type DbError = { message: string; details?: string | null } | null;

function outcome(error: DbError): AdminActionResult {
  if (!error) return { ok: true };
  if (KNOWN.has(error.message) && error.details) return { ok: false, message: error.details };
  return { ok: false, message: FAILED };
}

async function adminId(): Promise<string | null> {
  if (!realAuthEnabled()) return null;
  return sessionUserId();
}

/** Suspend or restore an account, with a reason (docs/05 §26). */
export async function setAccountStatusAction(input: unknown): Promise<AdminActionResult> {
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter a reason for this action." };
  const admin = await adminId();
  if (!admin) return { ok: false, message: "Sign in again to continue." };
  const { error } = await serviceClient().rpc("admin_set_account_status", {
    p_admin: admin,
    p_user: parsed.data.userId,
    p_action: parsed.data.type,
    p_reason: parsed.data.reason,
  });
  return outcome(error);
}

/** Disable or restore a Service, with a reason (docs/05 §27). */
export async function setServiceModerationAction(input: unknown): Promise<AdminActionResult> {
  const parsed = moderationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter a reason for this action." };
  const admin = await adminId();
  if (!admin) return { ok: false, message: "Sign in again to continue." };
  const { error } = await serviceClient().rpc("admin_set_service_moderation", {
    p_admin: admin,
    p_service: parsed.data.serviceId,
    p_action: parsed.data.type,
    p_reason: parsed.data.reason,
  });
  return outcome(error);
}

/** Create, rename, enable or disable, or move a category (docs/05 §28). */
export async function categoryCommandAction(input: unknown): Promise<AdminActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter a name of up to 60 characters." };
  const admin = await adminId();
  if (!admin) return { ok: false, message: "Sign in again to continue." };
  const c = parsed.data;
  const { error } = await serviceClient().rpc("admin_category_command", {
    p_admin: admin,
    p_type: c.type,
    p_id: c.type === "CREATE" ? undefined : c.id,
    p_name: c.type === "CREATE" || c.type === "RENAME" ? c.name : undefined,
    p_active: c.type === "SET_ACTIVE" ? c.active : undefined,
    p_direction: c.type === "MOVE" ? c.direction : undefined,
  });
  return outcome(error);
}
