import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/layout/page";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { ClientNotificationSettings } from "@/features/auth/client-account";

export const metadata: Metadata = { title: "Notifications" };

async function Content() {
  const { user } = await getViewer();
  return <ClientNotificationSettings user={user} />;
}

export default function Page() {
  return (
    <Section title="Notifications">
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </Section>
  );
}
