import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toast";
import { devRoutesEnabled } from "@/lib/preview";

export const metadata: Metadata = {
  title: "Component showcase",
  robots: { index: false, follow: false },
};

/**
 * Internal development routes (CLAUDE.md §19). Not found in production unless
 * ENABLE_DEV_ROUTES=true is set, for example on a protected preview. The
 * launch switch (PRODUCT_LAUNCHED) never opens them (D-073).
 */
export default function DevLayout({ children }: LayoutProps<"/dev">) {
  if (!devRoutesEnabled()) notFound();
  return (
    <TooltipProvider>
      {children}
      <Toaster />
    </TooltipProvider>
  );
}
