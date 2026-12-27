/**
 * Moving a Guest's drafts to an account (Phase 9c, D-024 as amended by
 * D-054). Both ids come from verified sessions on the server; only the
 * service role may move drafts.
 */
import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import type { serverClient } from "@/lib/supabase/server-client";
import { serviceClient } from "@/lib/supabase/service-client";

type SessionClient = Awaited<ReturnType<typeof serverClient>>;

/** The Guest session's id, when this visitor is a Guest. */
export async function guestId(supabase: SessionClient): Promise<string | null> {
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.is_anonymous === true ? data.claims.sub : null;
}

/**
 * Moves a Guest's drafts to an account, then removes the empty Guest.
 * `newAccount` is the sign-up case: only into the account just created, never
 * replacing a draft. Otherwise (sign-in, email link) a Guest draft replaces
 * the account's draft for the same Service. Returns whether the move happened;
 * a failure never blocks signing in, and the drafts stay with the Guest.
 */
export async function moveGuestDrafts(
  guest: string,
  userId: string,
  newAccount: boolean,
): Promise<boolean> {
  const admin = serviceClient();
  const { error } = await admin.rpc("move_guest_drafts", {
    p_guest: guest,
    p_user: userId,
    p_new_account: newAccount,
  });
  if (error) {
    console.error("[guest drafts] move refused or failed", error.code);
    return false;
  }
  const { error: deleteError } = await admin.auth.admin.deleteUser(guest);
  if (deleteError) console.error("[guest drafts] guest not removed", deleteError.code);
  return true;
}

/**
 * Emailed links move drafts only into the account this browser signed up with
 * (D-072). Otherwise someone could send a Guest their own account's link and
 * receive the Guest's Brief. The cookie holds a hash of the sign-up email.
 */
const PENDING_SIGN_UP = "mg-pending-sign-up";
const pendingValue = (email: string) =>
  createHash("sha256").update(`sign-up:${email.trim().toLowerCase()}`).digest("hex");

/** Called when sign-up couldn't move the drafts yet; they move when this browser opens the link. */
export async function rememberPendingSignUp(email: string): Promise<void> {
  (await cookies()).set(PENDING_SIGN_UP, pendingValue(email), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/auth",
    maxAge: 24 * 60 * 60,
  });
}

/** True, once, when this browser signed up with `email`. */
export async function takePendingSignUp(email: string | undefined): Promise<boolean> {
  const jar = await cookies();
  const saved = jar.get(PENDING_SIGN_UP)?.value;
  if (!saved) return false;
  jar.delete({ name: PENDING_SIGN_UP, path: "/auth" });
  return Boolean(email) && saved === pendingValue(email as string);
}
