import type { ReactNode } from "react";
import { DraftSync } from "@/features/requests/draft-store";
import { realAuthEnabled } from "@/lib/supabase/env";

/** Configure, Brief and Review keep drafts on the server with Supabase (Phase 9c). */
export default function FlowLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <DraftSync enabled={realAuthEnabled()} />
      {children}
    </>
  );
}
