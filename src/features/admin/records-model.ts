/**
 * Admin Requests and Projects read model (docs/04 §29, docs/05 §29). Pure
 * grouping and search for the listings. Admins inspect these records; they
 * never act on them for either participant.
 */
import { matchesQuery } from "@/lib/collections";
import type { Project, Request } from "@/types";

export type RequestGroup = "ALL" | "NEGOTIATING" | "PAYMENT" | "READY" | "CLOSED";

export const REQUEST_GROUP_LABELS: Record<RequestGroup, string> = {
  ALL: "All",
  NEGOTIATING: "In negotiation",
  PAYMENT: "Payment",
  READY: "Ready to Start",
  CLOSED: "Closed",
};

export function requestGroup(r: Pick<Request, "status">): Exclude<RequestGroup, "ALL"> {
  switch (r.status) {
    case "SUBMITTED":
    case "AWAITING_CLIENT":
    case "ACCEPTED":
    case "AWAITING_TERMS":
      return "NEGOTIATING";
    case "AWAITING_COMMITMENT":
    case "AWAITING_PAYMENT_CONFIRMATION":
    case "PARTIALLY_CONFIRMED":
      return "PAYMENT";
    case "READY_TO_START":
      return "READY";
    default:
      return "CLOSED";
  }
}

export function inRequestGroup(r: Pick<Request, "status">, group: RequestGroup): boolean {
  return group === "ALL" || requestGroup(r) === group;
}

/** Match title, reference, Service, Creative or Client name. */
export function searchRequests(
  list: Request[],
  query: string,
  names: Record<string, string>,
): Request[] {
  return list.filter((r) =>
    matchesQuery(query, [
      r.title,
      r.reference,
      r.snapshot.service.name,
      names[r.creativeId],
      names[r.clientId],
    ]),
  );
}

export type ProjectGroup = "ALL" | "ACTIVE" | "COMPLETED";

export const PROJECT_GROUP_LABELS: Record<ProjectGroup, string> = {
  ALL: "All",
  ACTIVE: "Active",
  COMPLETED: "Completed",
};

export function inProjectGroup(p: Pick<Project, "status">, group: ProjectGroup): boolean {
  return group === "ALL" || (group === "ACTIVE") === (p.status === "ACTIVE");
}

/** Match title, Service, Creative or Client name. */
export function searchAdminProjects(
  list: Project[],
  query: string,
  names: Record<string, string>,
): Project[] {
  return list.filter((p) =>
    matchesQuery(query, [p.title, p.service.name, names[p.creativeId], names[p.clientId]]),
  );
}
