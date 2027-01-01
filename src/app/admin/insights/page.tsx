import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { AdminInsights } from "@/features/admin/insights";
import { parsePeriod } from "@/features/admin/insights-model";
import { loadInsights } from "@/features/admin/load";

export const metadata: Metadata = { title: "Insights" };

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/admin/insights">["searchParams"];
}) {
  const days = parsePeriod((await searchParams).days);
  return <AdminInsights data={await loadInsights(days)} />;
}

export default function Page(props: PageProps<"/admin/insights">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content searchParams={props.searchParams} />
    </Suspense>
  );
}
