/**
 * The signed-in person from Supabase Auth (Phase 9a, DATA_SOURCE=supabase).
 * Reads go through the person's own session, so row level security limits
 * them to their own profile. Notifications move over in Phase 8e-2.
 */
import "server-only";
import { loadCreative } from "@/features/data/supabase-repositories";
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
  return claims.sub;
}

export async function loadSessionViewer(): Promise<Viewer | null> {
  const userId = await sessionUserId();
  if (!userId) return null;
  const db = await serverClient();
  const [profile, creativeRow, admin] = await Promise.all([
    db.from("profiles").select("*").eq("id", userId).maybeSingle(),
    db.from("creative_profiles").select("*").eq("user_id", userId).maybeSingle(),
    db.rpc("is_admin"),
  ]);
  if (profile.error || creativeRow.error) throw new Error("Couldn't load your account.");
  // The profile is created with the account; a missing row means no usable account.
  if (!profile.data) return null;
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
  return { user, creative, isAdmin: admin.data === true, unreadIds: { CREATIVE: [], CLIENT: [] } };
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
