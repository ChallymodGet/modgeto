import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { loadUserDetail } from "@/features/admin/load";
import { UserDetail } from "@/features/admin/user-detail";
import { getAdminViewer } from "@/features/auth/viewer";

export const metadata: Metadata = { title: "User detail" };

async function Detail({ userId }: { userId: string }) {
  const [viewer, detail] = await Promise.all([getAdminViewer(), loadUserDetail(userId)]);
  if (!detail) notFound();
  return <UserDetail adminId={viewer.user.id} {...detail} />;
}

export default function Page({ params }: PageProps<"/admin/users/[userId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Detail userId={p.userId} />}</ResolveParams>
    </Suspense>
  );
}
