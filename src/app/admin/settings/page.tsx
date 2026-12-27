import type { Metadata } from "next";
import { AdminPlatformSettings } from "@/features/admin/platform-settings";
import { devRoutesEnabled } from "@/lib/preview";

export const metadata: Metadata = { title: "Platform settings" };

export default function Page() {
  return <AdminPlatformSettings showcase={devRoutesEnabled()} />;
}
