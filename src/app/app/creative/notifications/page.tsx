import type { Metadata } from "next";
import { WorkspaceNotifications } from "@/features/notifications/workspace-notifications";

export const metadata: Metadata = { title: "Notifications" };

export default function Page() {
  return <WorkspaceNotifications workspace="CREATIVE" />;
}
