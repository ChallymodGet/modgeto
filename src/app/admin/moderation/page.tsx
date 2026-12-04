import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { loadModeration } from "@/features/admin/load";
import { Moderation } from "@/features/admin/moderation";

export const metadata: Metadata = { title: "Moderation" };

async function Content() {
  return <Moderation {...await loadModeration()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
