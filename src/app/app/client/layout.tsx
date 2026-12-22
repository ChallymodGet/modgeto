import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientAppShell } from "@/components/layout/app-shells";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";

export const metadata: Metadata = { title: { template: "%s | Modgeto", default: "Home" } };

async function Shell({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return <ClientAppShell viewer={viewer}>{children}</ClientAppShell>;
}

/** The viewer comes from the session with real sign-in, so the shell streams in per request. */
export default function ClientLayout({ children }: LayoutProps<"/app/client">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
