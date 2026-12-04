import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { Categories } from "@/features/admin/categories";
import { loadCategories } from "@/features/admin/load";

export const metadata: Metadata = { title: "Categories" };

async function Content() {
  return <Categories {...await loadCategories()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
