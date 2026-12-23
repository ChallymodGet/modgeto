import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FilesProvider } from "@/components/request/file-list";
import { PageSkeleton, ResolveParams } from "@/components/layout/route-helpers";
import { requestFileIds } from "@/features/files/file-ids";
import { uploadMode } from "@/features/files/upload-mode";
import { getViewer } from "@/features/auth/viewer";
import { repositories } from "@/features/data";
import { loadParticipantNames } from "@/features/data/load-helpers";
import { ClientRequestDetail } from "@/features/requests/client-request-detail";
import { screenNow } from "@/features/data/now";

export const metadata: Metadata = { title: "Request" };

async function Detail({ requestId }: { requestId: string }) {
  const { user } = await getViewer();
  const detail = await repositories.requests.getDetail(requestId);
  // Only the Request's own Client sees this view.
  if (!detail || detail.request.clientId !== user.id) notFound();
  // PAY-003: payment details are for this Request's Client at the payment stage only.
  const [names, paymentMethods, files] = await Promise.all([
    loadParticipantNames("CREATIVE", [detail.request.creativeId]),
    repositories.requests.paymentMethodsForClient(requestId),
    repositories.files.describe(requestFileIds(detail)),
  ]);
  return (
    <FilesProvider files={files}>
      <ClientRequestDetail
        detail={detail}
        clientName={user.fullName}
        creativeName={
          names[detail.request.creativeId] ?? detail.request.snapshot.service.creative.displayName
        }
        paymentMethods={paymentMethods}
        today={screenNow().toISOString().slice(0, 10)}
        uploads={uploadMode()}
      />
    </FilesProvider>
  );
}

export default function Page({ params }: PageProps<"/app/client/requests/[requestId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ResolveParams params={params}>{(p) => <Detail requestId={p.requestId} />}</ResolveParams>
    </Suspense>
  );
}
