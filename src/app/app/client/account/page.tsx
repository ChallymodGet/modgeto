import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/layout/page";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getViewer } from "@/features/auth/viewer";
import { ClientProfile } from "@/features/auth/client-account";

export const metadata: Metadata = { title: "Profile" };

async function Content() {
  const { user } = await getViewer();
  return <ClientProfile user={user} />;
}

export default function Page() {
  return (
    <Section title="Profile">
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </Section>
  );
}
