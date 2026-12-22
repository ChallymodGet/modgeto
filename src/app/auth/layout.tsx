import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthLayout } from "@/components/layout/focused-shells";
import { AuthBackendProvider } from "@/features/auth/auth-backend";
import { previewRoutesEnabled } from "@/lib/preview";
import { realAuthEnabled } from "@/lib/supabase/env";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AuthRouteLayout({ children }: LayoutProps<"/auth">) {
  if (!previewRoutesEnabled()) notFound();
  return (
    <AuthBackendProvider mode={realAuthEnabled() ? "real" : "simulated"}>
      <AuthLayout>{children}</AuthLayout>
    </AuthBackendProvider>
  );
}
