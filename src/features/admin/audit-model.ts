/**
 * Admin Audit read model (docs/04 §25, §31): every audit event, grouped by the
 * kind of record it touched, with search and a link to that record. Audit
 * events are append-only; nothing here edits them.
 */
import type { AuditEvent } from "@/types";
import { auditActionLabel } from "./model";

export type AuditGroup = "ALL" | "USER" | "SERVICE" | "REQUEST" | "PROJECT" | "SUBSCRIPTION";

export const AUDIT_GROUP_LABELS: Record<AuditGroup, string> = {
  ALL: "All",
  USER: "Accounts",
  SERVICE: "Services",
  REQUEST: "Requests",
  PROJECT: "Projects",
  SUBSCRIPTION: "Subscriptions",
};

export const AUDIT_GROUP_SLUGS: Record<AuditGroup, string> = {
  ALL: "all",
  USER: "accounts",
  SERVICE: "services",
  REQUEST: "requests",
  PROJECT: "projects",
  SUBSCRIPTION: "subscriptions",
};

export function inAuditGroup(e: Pick<AuditEvent, "entityType">, g: AuditGroup): boolean {
  return g === "ALL" || e.entityType === g;
}

const ENTITY_PATHS: Record<string, string> = {
  USER: "/admin/users",
  SERVICE: "/admin/services",
  REQUEST: "/admin/requests",
  PROJECT: "/admin/projects",
  SUBSCRIPTION: "/admin/subscriptions",
};

const ENTITY_WORDS: Record<string, string> = {
  USER: "Account",
  SERVICE: "Service",
  REQUEST: "Request",
  PROJECT: "Project",
  SUBSCRIPTION: "Subscription",
};

/** The Admin page for the record an event touched, if there is one. */
export function entityHref(e: Pick<AuditEvent, "entityType" | "entityId">): string | null {
  const base = ENTITY_PATHS[e.entityType];
  return base ? `${base}/${e.entityId}` : null;
}

export function entityWord(entityType: string): string {
  return ENTITY_WORDS[entityType] ?? sentenceCase(entityType);
}

/** "PLATFORM_DISABLED" → "Platform disabled". Raw enums never reach the UI. */
export function stateWords(state: string | null): string {
  return state ? sentenceCase(state) : "None";
}

function sentenceCase(value: string): string {
  const words = value.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Match the action, the actor's name, the reason or the record id. */
export function searchAudit(
  events: AuditEvent[],
  query: string,
  names: Record<string, string>,
): AuditEvent[] {
  const q = query.trim().toLowerCase();
  if (!q) return events;
  return events.filter((e) =>
    [
      auditActionLabel(e.action),
      e.actorUserId ? names[e.actorUserId] : null,
      e.reason,
      e.entityId,
    ].some((v) => v?.toLowerCase().includes(q)),
  );
}
