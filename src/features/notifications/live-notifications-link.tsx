"use client";

import { NotificationsLink } from "@/components/layout/notifications-link";
import { useRealData } from "@/features/data/data-mode";
import type { Workspace } from "./model";
import { useUnreadCount } from "./simulated-notifications";

/** The header bell with this workspace's unread count, kept current as items are read. */
export function LiveNotificationsLink({
  href,
  userId,
  workspace,
  unreadIds,
}: {
  href: string;
  userId: string;
  workspace: Workspace;
  unreadIds: string[];
}) {
  const simulated = useUnreadCount(unreadIds, userId, workspace);
  // With real accounts the server's count is current: reading one reloads the page data.
  const unread = useRealData() ? unreadIds.length : simulated;
  return <NotificationsLink href={href} unread={unread} />;
}
