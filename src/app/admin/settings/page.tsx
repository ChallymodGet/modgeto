import type { Metadata } from "next";
import { AdminPlatformSettings } from "@/features/admin/platform-settings";
import { previewRoutesEnabled } from "@/lib/preview";

export const metadata: Metadata = { title: "Platform settings" };

export default function Page() {
  return <AdminPlatformSettings previewRoutes={previewRoutesEnabled()} />;
}
