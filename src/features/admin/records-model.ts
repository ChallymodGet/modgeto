/**
 * Admin Requests and Projects read model (docs/04 §29, docs/05 §29). Pure
 * grouping and search for the listings. Admins inspect these records; they
 * never act on them for either participant.
 */
import type { Project, Request } from "@/types";

export type RequestGroup = "ALL" | "NEGOTIATING" | "PAYMENT" | "READY" | "CLOSED";

export const REQUEST_GROUP_LABELS: Record<RequestGroup, string> = {
  ALL: "All",
  NEGOTIATING: "In negotiation",
  PAYMENT: "Payment",
  READY: "Ready to Start",
  CLOSED: "Closed",
};

export const REQUEST_GROUP_SLUGS: Record<RequestGroup, string> = {
  ALL: "all",
  NEGOTIATING: "negotiating",
  PAYMENT: "payment",
  READY: "ready",
  CLOSED: "closed",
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
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((r) =>
    [r.title, r.reference, r.snapshot.service.name, names[r.creativeId], names[r.clientId]].some(
      (v) => v?.toLowerCase().includes(q),
    ),
  );
}

export type ProjectGroup = "ALL" | "ACTIVE" | "COMPLETED";

export const PROJECT_GROUP_LABELS: Record<ProjectGroup, string> = {
  ALL: "All",
  ACTIVE: "Active",
  COMPLETED: "Completed",
};

export const PROJECT_GROUP_SLUGS: Record<ProjectGroup, string> = {
  ALL: "all",
  ACTIVE: "active",
  COMPLETED: "completed",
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
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((p) =>
    [p.title, p.service.name, names[p.creativeId], names[p.clientId]].some((v) =>
      v?.toLowerCase().includes(q),
    ),
  );
}
