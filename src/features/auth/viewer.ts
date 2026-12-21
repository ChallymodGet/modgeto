/**
 * The signed-in person, as the shells and screens see them.
 *
 * Until Supabase Auth arrives (Phase 9) this is a fixture user chosen by
 * DEV_VIEWER (default "u-ada", who is both a Creative and a Client). Set
 * DEV_VIEWER=u-kemi to see a Client-only account.
 */
import "server-only";
import { repositories } from "@/features/data";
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

export async function getViewer(userId = process.env.DEV_VIEWER ?? "u-ada"): Promise<Viewer> {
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

/** The Admin workspace viewer (fixture admin until Phase 9). */
export function getAdminViewer() {
  return getViewer(process.env.DEV_ADMIN ?? "u-admin");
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
