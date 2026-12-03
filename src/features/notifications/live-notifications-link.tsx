"use client";

import { NotificationsLink } from "@/components/layout/notifications-link";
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
  return <NotificationsLink href={href} unread={useUnreadCount(unreadIds, userId, workspace)} />;
}
