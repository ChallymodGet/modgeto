/**
 * Moving a Guest's drafts to an account (Phase 9c, D-024 as amended by
 * D-054). Both ids come from verified sessions on the server; only the
 * service role may move drafts.
 */
import "server-only";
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
