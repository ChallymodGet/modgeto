/**
 * The signed-in person, as the shells and screens see them.
 *
 * With DATA_SOURCE=supabase this is the real Supabase Auth session (Phase 9a):
 * signed-out visitors are sent to sign in, and people whose phone isn't
 * verified yet are sent to verify it, then brought back (Phase 9b, D-053).
 * This server check is the real gate; the proxy's redirect is only a shortcut.
 *
 * In sample-data mode it is a fixture user chosen by DEV_VIEWER (default
 * "u-ada", who is both a Creative and a Client). Set DEV_VIEWER=u-kemi to see
 * a Client-only account.
 */
import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { repositories } from "@/features/data";
import { realAuthEnabled } from "@/lib/supabase/env";
import { REQUEST_PATH_HEADER } from "@/lib/supabase/session-proxy";
import { withNext } from "./policy";
import { loadSessionViewer } from "./session-viewer";
import { type Workspace, forWorkspace } from "@/features/notifications/model";
import type { CreativeProfile, User } from "@/types";

export type Viewer = {
  user: User;
  /** Present when the user has Creative capability (docs/03 §6). */
  creative: CreativeProfile | null;
  isAdmin: boolean;
  /** Unread notification ids, by the workspace they link into (D-039). */
  unreadIds: Record<Workspace, string[]>;
};

export async function getViewer(): Promise<Viewer> {
  if (realAuthEnabled()) return sessionViewerOrSignIn();
  return fixtureViewer(process.env.DEV_VIEWER ?? "u-ada");
}

async function sessionViewerOrSignIn(): Promise<Viewer> {
  const viewer = await loadSessionViewer();
  if (!viewer) redirect("/auth/sign-in");
  if (!viewer.user.phoneVerifiedAt) {
    const back = (await headers()).get(REQUEST_PATH_HEADER);
    redirect(withNext("/auth/verify-phone", back));
  }
  return viewer;
}

async function fixtureViewer(userId: string): Promise<Viewer> {
  const user = await repositories.users.getById(userId);
  if (!user) throw new Error(`Unknown viewer ${userId}`);
  const [creative, isAdmin, notifications] = await Promise.all([
    repositories.creatives.getByUserId(user.id),
    repositories.admin.isAdmin(user.id),
    repositories.notifications.listForUser(user.id),
  ]);
  const unread = notifications.filter((n) => n.readAt === null);
  const unreadIds = {
    CREATIVE: forWorkspace(unread, "CREATIVE").map((n) => n.id),
    CLIENT: forWorkspace(unread, "CLIENT").map((n) => n.id),
  };
  return { user, creative, isAdmin, unreadIds };
}

/** The Admin workspace viewer; the Admin layout refuses anyone who isn't an Admin. */
export function getAdminViewer(): Promise<Viewer> {
  if (realAuthEnabled()) return sessionViewerOrSignIn();
  return fixtureViewer(process.env.DEV_ADMIN ?? "u-admin");
}

/**
 * The viewer in the Creative workspace, whose layout only renders for people
 * with a Creative profile.
 */
export async function getCreativeViewer(): Promise<Viewer & { creative: CreativeProfile }> {
  const viewer = await getViewer();
  if (!viewer.creative) throw new Error(`Viewer ${viewer.user.id} has no Creative profile`);
  return { ...viewer, creative: viewer.creative };
}
