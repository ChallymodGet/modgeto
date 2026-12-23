/**
 * The private files a Request or Project shows (D-061): Brief file answers to
 * questions the Client saw, clarification attachments and proof of payment.
 */
import type { BriefSnapshot, RequestDetail } from "@/types";

export function briefSnapshotFileIds(brief: BriefSnapshot): string[] {
  const visible = new Set(brief.visibleQuestionIds);
  return brief.brief.sections
    .flatMap((s) => s.questions)
    .filter((q) => (q.type === "FILE" || q.type === "MULTIPLE_FILE") && visible.has(q.id))
    .flatMap((q) => {
      const value = brief.answers[q.id];
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
    });
}

export function requestFileIds(detail: RequestDetail): string[] {
  return [
    ...new Set([
      ...briefSnapshotFileIds(detail.request.snapshot.brief),
      ...detail.responses.flatMap((r) => r.attachmentIds),
      ...detail.declarations.flatMap((d) => (d.evidenceAssetId ? [d.evidenceAssetId] : [])),
    ]),
  ];
}
