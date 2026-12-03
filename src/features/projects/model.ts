/**
 * Project read model and the V1 Close command (docs/03 §47–52, PRJ-004/005,
 * NOT-002). Pure, so Phase 8 Server Actions run the same rules. V1 Projects
 * are a record of what was agreed: no tasks, milestones, chat, deliverables
 * or balance-payment stages (CLAUDE.md §5).
 */
import { type Actor, type Result, closeProject, err, ok } from "@/lib/domain";
import type { Notification, Project } from "@/types";

/** Enough of the original Request to identify it (docs/04 §44). */
export type RequestRef = { reference: string; submittedAt: string };

export type ProjectGroup = "ACTIVE" | "COMPLETED";

export const PROJECT_GROUP_LABELS: Record<ProjectGroup, string> = {
  ACTIVE: "Active",
  COMPLETED: "Completed",
};

export const PROJECT_GROUP_SLUGS: Record<ProjectGroup, string> = {
  ACTIVE: "active",
  COMPLETED: "completed",
};

export function projectGroup(p: Pick<Project, "status">): ProjectGroup {
  return p.status === "ACTIVE" ? "ACTIVE" : "COMPLETED";
}

/** Active newest-started first; completed newest-closed first. */
export function sortProjects(list: Project[]): Project[] {
  return [...list].sort((a, b) =>
    a.status === "COMPLETED" && b.status === "COMPLETED"
      ? (b.completedAt ?? "").localeCompare(a.completedAt ?? "")
      : b.startedAt.localeCompare(a.startedAt),
  );
}

export function searchProjects(list: Project[], query: string, name: (p: Project) => string) {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (p) =>
      p.title.toLowerCase().includes(q) ||
      p.service.name.toLowerCase().includes(q) ||
      name(p).toLowerCase().includes(q),
  );
}

export type CloseResult = { project: Project; events: ["ProjectCompleted"] };

/**
 * Only the owning Creative closes an Active Project (PRJ-005). Closing is a
 * status change only: it says nothing about deliverables or balance payments,
 * which stay outside Modgeto in V1.
 */
export function closeProjectCommand(
  project: Project,
  ctx: { actor: Actor; userId: string; now: string; creativeSuspended?: boolean },
): Result<CloseResult> {
  if (ctx.actor === "CREATIVE" && ctx.userId !== project.creativeId)
    return err("NOT_OWNER", "Only this Project's Creative can close it.");
  const next = closeProject(project.status, ctx.actor, ctx.creativeSuspended);
  if (!next.ok) return next;
  return ok({
    project: { ...project, status: next.value, completedAt: ctx.now },
    events: ["ProjectCompleted"],
  });
}

/** NOT-002: the Client is told in-app and by email; the Creative sees a confirmation. */
export function projectCompletedNotification(
  project: Project,
  creativeName: string,
  now: string,
  id: string,
): Notification {
  return {
    id,
    userId: project.clientId,
    type: "ProjectCompleted",
    entityType: "PROJECT",
    entityId: project.id,
    title: "Project completed",
    body: `${creativeName} marked ${project.title} as completed.`,
    href: `/app/client/projects/${project.id}`,
    readAt: null,
    createdAt: now,
  };
}
