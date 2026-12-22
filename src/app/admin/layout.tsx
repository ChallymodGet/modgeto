import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminAppShell } from "@/components/layout/admin-shell";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getAdminViewer } from "@/features/auth/viewer";
import { previewRoutesEnabled } from "@/lib/preview";

export const metadata: Metadata = {
  title: { template: "%s | Modgeto Admin", default: "Overview" },
  robots: { index: false, follow: false },
};

async function Shell({ children }: { children: React.ReactNode }) {
  const viewer = await getAdminViewer();
  if (!viewer.isAdmin) notFound();
  return (
    <AdminAppShell name={viewer.user.fullName} email={viewer.user.email}>
      {children}
    </AdminAppShell>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  if (!previewRoutesEnabled()) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
