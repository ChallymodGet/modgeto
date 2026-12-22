import { notFound } from "next/navigation";
import { DataModeProvider } from "@/features/data/data-mode";
import { previewRoutesEnabled } from "@/lib/preview";
import { realAuthEnabled } from "@/lib/supabase/env";

/** Creative and Client workspaces (D-039). Hidden in production until launch (D-040). */
export default function WorkspaceLayout({ children }: LayoutProps<"/app">) {
  if (!previewRoutesEnabled()) notFound();
  return <DataModeProvider real={realAuthEnabled()}>{children}</DataModeProvider>;
}
