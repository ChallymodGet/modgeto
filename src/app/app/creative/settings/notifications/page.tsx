import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/layout/page";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getCreativeViewer } from "@/features/auth/viewer";
import { repositories } from "@/features/data";
import { NotificationSettings } from "@/features/creative-profile/settings-screens";

export const metadata: Metadata = { title: "Notifications" };

async function Content() {
  const viewer = await getCreativeViewer();
  const creative = viewer.creative;
  const [paymentMethods, emailPreferences] = await Promise.all([
    repositories.creatives.listPaymentMethods(creative.userId),
    repositories.users.emailPreferences(viewer.user.id),
  ]);
  return (
    <NotificationSettings
      email={viewer.user.email}
      creative={creative}
      paymentMethods={paymentMethods}
      emailPreferences={emailPreferences}
    />
  );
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
