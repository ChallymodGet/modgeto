import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/layout/page";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { ClientNotificationSettings } from "@/features/auth/client-account";
import { repositories } from "@/features/data";

export const metadata: Metadata = { title: "Notifications" };

async function Content() {
  const { user } = await getViewer();
  const emailPreferences = await repositories.users.emailPreferences(user.id);
  return <ClientNotificationSettings user={user} emailPreferences={emailPreferences} />;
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
