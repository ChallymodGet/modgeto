import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { repositories } from "@/features/data";
import { forWorkspace } from "@/features/notifications/model";
import { NotificationCentre } from "@/features/notifications/notification-centre";

export const metadata: Metadata = { title: "Notifications" };

async function Centre() {
  const { user } = await getViewer();
  // Only the owner's notifications are ever loaded (docs/03: owner-only access).
  const notifications = forWorkspace(
    await repositories.notifications.listForUser(user.id),
    "CREATIVE",
  );
  return (
    <NotificationCentre
      notifications={notifications}
      userId={user.id}
      workspace="CREATIVE"
      settingsHref="/app/creative/settings/notifications"
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Centre />
    </Suspense>
  );
}
