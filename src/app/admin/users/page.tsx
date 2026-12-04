import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { loadUserRows } from "@/features/admin/load";
import { UsersList } from "@/features/admin/users-list";

export const metadata: Metadata = { title: "Users" };

async function Users() {
  return <UsersList rows={await loadUserRows()} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Users />
    </Suspense>
  );
}
