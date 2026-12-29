import type { ReactNode } from "react";
import { LegalLayout } from "@/components/layout/focused-shells";

/** Privacy, terms and refunds (D-074). Public before launch, unlike the product (D-073). */
export default function LegalRouteLayout({ children }: { children: ReactNode }) {
  return <LegalLayout>{children}</LegalLayout>;
}
