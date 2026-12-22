import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CLIENT_HOME, CREATIVE_HOME } from "@/components/layout/nav-items";
import { getViewer } from "@/features/auth/viewer";

async function OpenWorkspace(): Promise<null> {
  const viewer = await getViewer();
  redirect(viewer.creative ? CREATIVE_HOME : CLIENT_HOME);
}

/** /app opens the Creative workspace when the user has one, otherwise the Client workspace. */
export default function AppIndex() {
  return (
    <Suspense>
      <OpenWorkspace />
    </Suspense>
  );
}
