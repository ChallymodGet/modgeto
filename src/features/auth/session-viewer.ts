/**
 * The signed-in person from Supabase Auth (Phase 9a, DATA_SOURCE=supabase).
 * Reads go through the person's own session, so row level security limits
 * them to their own profile and their own notifications (8e-2d).
 */
import "server-only";
import * as Sentry from "@sentry/nextjs";
import { loadCreative } from "@/features/data/supabase-repositories";
import { forWorkspace } from "@/features/notifications/model";
import { serverClient } from "@/lib/supabase/server-client";
import type { User } from "@/types";
import type { Identity } from "./simulated-auth";
import type { Viewer } from "./viewer";

/** The verified session's user id, or null when signed out or a Guest. */
export async function sessionUserId(): Promise<string | null> {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub || claims.is_anonymous === true) return null;
  // Error reports from this request carry the account id, and nothing else
  // about the person (D-075).
  Sentry.setUser({ id: claims.sub });
  return claims.sub;
}

/** What a suspended person is told when they try to change something (D-059). */
export const SUSPENDED_MESSAGE =
  "Your account is suspended, so you can't make changes. Contact Modgeto support for help.";

/**
 * The signed-in person who may make changes: null when signed out, or the
 * suspended message when an Admin has suspended the account (D-059).
 */
export async function activeSessionUserId(): Promise<
  { userId: string } | { userId: null; message: string } | null
> {
  const userId = await sessionUserId();
  if (!userId) return null;
  const { data } = await (
    await serverClient()
  )
    .from("profiles")
    .select("account_status")
    .eq("id", userId)
    .maybeSingle();
  if (data?.account_status === "SUSPENDED") return { userId: null, message: SUSPENDED_MESSAGE };
  // Being deleted: treated as signed out, even while an old sign-in token lasts (D-069).
  if (data?.account_status === "DELETION_PENDING") return null;
  return { userId };
}

export async function loadSessionViewer(): Promise<Viewer | null> {
  const userId = await sessionUserId();
  if (!userId) return null;
  const db = await serverClient();
  const [profile, creativeRow, admin, unread] = await Promise.all([
    db.from("profiles").select("*").eq("id", userId).maybeSingle(),
    db.from("creative_profiles").select("*").eq("user_id", userId).maybeSingle(),
    db.rpc("is_admin"),
    // The header bells: unread ids only, by the workspace each links into (D-039).
    db
      .from("notifications")
      .select("id, href")
      .eq("user_id", userId)
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (profile.error || creativeRow.error || unread.error) {
    throw new Error("Couldn't load your account.");
  }
  // The profile is created with the account; a missing row means no usable account.
  if (!profile.data) return null;
  // An account being deleted can't be used, even while an old sign-in token lasts (D-069).
  if (profile.data.account_status === "DELETION_PENDING") return null;
  const p = profile.data;
  const user: User = {
    id: p.id,
    fullName: p.full_name,
    email: p.email,
    phone: p.phone,
    emailVerifiedAt: p.email_verified_at && new Date(p.email_verified_at).toISOString(),
    phoneVerifiedAt: p.phone_verified_at && new Date(p.phone_verified_at).toISOString(),
    accountStatus: p.account_status,
    // Images arrive with file storage (Phase 10).
    avatarUrl: null,
    createdAt: new Date(p.created_at).toISOString(),
  };
  const creative = creativeRow.data
    ? await loadCreative(db, creativeRow.data, { own: true })
    : null;
  const unreadIds = {
    CREATIVE: forWorkspace(unread.data, "CREATIVE").map((n) => n.id),
    CLIENT: forWorkspace(unread.data, "CLIENT").map((n) => n.id),
  };
  return { user, creative, isAdmin: admin.data === true, unreadIds };
}

/**
 * Who is signed in, for public pages that only need to know whether they may
 * submit (Review, CFG-005). Guests and signed-out visitors get null.
 */
export async function loadSessionIdentity(): Promise<Identity | null> {
  const userId = await sessionUserId();
  if (!userId) return null;
  const db = await serverClient();
  const { data } = await db
    .from("profiles")
    .select("email, full_name, email_verified_at, phone_verified_at")
    .eq("id", userId)
    .maybeSingle();
  if (!data) return null;
  return {
    email: data.email,
    fullName: data.full_name,
    emailVerified: Boolean(data.email_verified_at),
    phoneVerified: Boolean(data.phone_verified_at),
  };
}
