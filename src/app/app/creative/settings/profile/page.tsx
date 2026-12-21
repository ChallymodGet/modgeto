import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/layout/page";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { getCreativeViewer } from "@/features/auth/viewer";
import { CreativeProfileSettings } from "@/features/creative-profile/settings-screens";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { title: "Creative profile" };

async function Content() {
  const viewer = await getCreativeViewer();
  return <CreativeProfileSettings creative={viewer.creative} siteUrl={SITE_URL} />;
}

export default function Page() {
  return (
    <Section title="Creative profile">
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </Section>
  );
}
