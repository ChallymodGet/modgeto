/**
 * Server-side loading shared by the four Project routes. Everything is scoped
 * to the viewer: their own Projects, the people on their own Requests, and
 * their own Request references. Projects started in this browser during the
 * fixture phase come from those Requests, so their names resolve too.
 */
import "server-only";
import { repositories } from "@/features/data";
import type { RequestRef } from "./model";

export async function loadProjectContext(actor: "CREATIVE" | "CLIENT", viewerId: string) {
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
  const otherIds = [
    ...new Set([
      ...requests.map((r) => (actor === "CREATIVE" ? r.clientId : r.creativeId)),
      ...projects.map((p) => (actor === "CREATIVE" ? p.clientId : p.creativeId)),
    ]),
  ];
  const names: Record<string, string> = Object.fromEntries(
    await Promise.all(
      otherIds.map(
        async (id) =>
          [
            id,
            actor === "CREATIVE"
              ? ((await repositories.users.getById(id))?.fullName ?? "Client")
              : ((await repositories.creatives.getByUserId(id))?.displayName ?? "Creative"),
          ] as const,
      ),
    ),
  );
  const refs: Record<string, RequestRef> = Object.fromEntries(
    requests.map((r) => [r.id, { reference: r.reference, submittedAt: r.submittedAt }]),
  );
  return { projects, names, requests: refs };
}
