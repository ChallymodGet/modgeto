import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CreativeAppShell } from "@/components/layout/app-shells";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";

export const metadata: Metadata = { title: { template: "%s | Modgeto", default: "Dashboard" } };

async function Shell({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  // Client-only users start Creative onboarding instead (docs/04 §17).
  if (!viewer.creative) redirect("/app/onboarding");
  return <CreativeAppShell viewer={viewer}>{children}</CreativeAppShell>;
}

/** The viewer comes from the session with real sign-in, so the shell streams in per request. */
export default function CreativeLayout({ children }: LayoutProps<"/app/creative">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
