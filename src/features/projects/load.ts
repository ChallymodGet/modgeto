/**
 * Server-side loading shared by the four Project routes. Everything is scoped
 * to the viewer: their own Projects, the people on their own Requests, and
 * their own Request references. Projects started in this browser during the
 * fixture phase come from those Requests, so their names resolve too.
 */
import "server-only";
import { repositories } from "@/features/data";
import { loadParticipantNames } from "@/features/data/load-helpers";
import type { Participant } from "@/lib/domain";
import type { RequestRef } from "./model";

export async function loadProjectContext(actor: Participant, viewerId: string) {
  const [projects, requests] = await Promise.all(
    actor === "CREATIVE"
      ? [
          repositories.projects.listForCreative(viewerId),
          repositories.requests.listForCreative(viewerId),
        ]
      : [
          repositories.projects.listForClient(viewerId),
          repositories.requests.listForClient(viewerId),
        ],
  );
  const otherIds = [...requests, ...projects].map((x) =>
    actor === "CREATIVE" ? x.clientId : x.creativeId,
  );
  const names = await loadParticipantNames(actor === "CREATIVE" ? "CLIENT" : "CREATIVE", otherIds);
  const refs: Record<string, RequestRef> = Object.fromEntries(
    requests.map((r) => [r.id, { reference: r.reference, submittedAt: r.submittedAt }]),
  );
  return { projects, names, requests: refs };
}
