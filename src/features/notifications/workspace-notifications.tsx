import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { repositories } from "@/features/data";
import { type Workspace, forWorkspace } from "./model";
import { NotificationCentre } from "./notification-centre";

const SETTINGS_HREF: Record<Workspace, string> = {
  CREATIVE: "/app/creative/settings/notifications",
  CLIENT: "/app/client/account/notifications",
};

async function Centre({ workspace }: { workspace: Workspace }) {
  const { user } = await getViewer();
  // Only the owner's notifications are ever loaded (docs/03: owner-only access).
  const notifications = forWorkspace(
    await repositories.notifications.listForUser(user.id),
    workspace,
  );
  return (
    <NotificationCentre
      notifications={notifications}
      userId={user.id}
      workspace={workspace}
      settingsHref={SETTINGS_HREF[workspace]}
    />
  );
}

/** The Notifications page for one workspace: the viewer's notifications, loaded on the server. */
export function WorkspaceNotifications({ workspace }: { workspace: Workspace }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Centre workspace={workspace} />
    </Suspense>
  );
}
