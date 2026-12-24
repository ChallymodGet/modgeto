"use server";

/**
 * Delete account (AUTH-008, D-069). The person confirms with their password.
 * Deletion waits until their Requests are closed and Projects completed; then
 * the account is locked at once and anonymised 30 days later.
 */
import { z } from "zod";
import { PASSWORD_LIMIT_MESSAGE, checkCurrentPassword } from "@/features/auth/password-check";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";
import { serviceClient } from "@/lib/supabase/service-client";

export type OpenWorkItem = { label: string; href: string };

export type OpenWorkResult = { ok: true; items: OpenWorkItem[] } | { ok: false };

export type DeleteAccountResult =
  { ok: true } | { ok: false; message: string; field?: "password"; work?: OpenWorkItem[] };

const FAILED = "Couldn't delete your account. Check your connection and try again.";
const KNOWN = new Set(["ALREADY_DELETING", "ADMIN_PROTECTED", "PAYMENT_IN_PROGRESS"]);

const workSchema = z.array(
  z.object({
    kind: z.enum(["REQUEST", "PROJECT"]),
    id: z.guid(),
    reference: z.string(),
    role: z.enum(["CLIENT", "CREATIVE"]),
  }),
);

/** Open Requests and Active Projects, as links to finish them. */
async function openWork(userId: string): Promise<OpenWorkItem[] | null> {
  const { data, error } = await serviceClient().rpc("open_work", { p_user: userId });
  const parsed = workSchema.safeParse(data);
  if (error || !parsed.success) return null;
  return parsed.data.map((w) => {
    const side = w.role === "CLIENT" ? "client" : "creative";
    return w.kind === "PROJECT"
      ? { label: `Project from ${w.reference}`, href: `/app/${side}/projects/${w.id}` }
      : { label: `Request ${w.reference}`, href: `/app/${side}/requests/${w.id}` };
  });
}

async function signedInUser() {
  const db = await serverClient();
  const { data } = await db.auth.getUser();
  const user = data.user;
  if (!user || user.is_anonymous || !user.email) return null;
  return { db, id: user.id, email: user.email };
}

export async function openWorkAction(): Promise<OpenWorkResult> {
  if (!realAuthEnabled()) return { ok: true, items: [] };
  const user = await signedInUser();
  if (!user) return { ok: false };
  const items = await openWork(user.id);
  return items ? { ok: true, items } : { ok: false };
}

export async function deleteAccountAction(input: unknown): Promise<DeleteAccountResult> {
  if (!realAuthEnabled()) return { ok: false, message: FAILED };
  const password = (input as { password?: unknown } | null)?.password;
  if (typeof password !== "string" || !password || password.length > 200) {
    return { ok: false, message: "Enter your password.", field: "password" };
  }
  const user = await signedInUser();
  if (!user) return { ok: false, message: "Sign in again to delete your account." };

  const check = await checkCurrentPassword(user.id, user.email, password);
  if (check === "LIMIT") return { ok: false, message: PASSWORD_LIMIT_MESSAGE, field: "password" };
  if (check === "WRONG") {
    return { ok: false, message: "That password isn't right. Try again.", field: "password" };
  }
  if (check !== "OK") return { ok: false, message: FAILED };

  const { error } = await serviceClient().rpc("request_account_deletion", { p_user: user.id });
  if (error) {
    if (error.message === "OPEN_WORK") {
      const work = await openWork(user.id);
      return {
        ok: false,
        message: "Finish your open Requests and Projects first.",
        work: work ?? [],
      };
    }
    return {
      ok: false,
      message: KNOWN.has(error.message) && error.details ? error.details : FAILED,
    };
  }
  // The account is locked and its sessions ended; clear this browser's cookies too.
  await user.db.auth.signOut({ scope: "local" }).catch(() => undefined);
  return { ok: true };
}
