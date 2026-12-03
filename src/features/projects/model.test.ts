import { describe, expect, it } from "vitest";
import { projects } from "@/lib/fixtures";
import type { Project } from "@/types";
import {
  closeProjectCommand,
  projectCompletedNotification,
  projectGroup,
  searchProjects,
  sortProjects,
} from "./model";

const active = projects.find((p) => p.status === "ACTIVE")!;
const completed = projects.find((p) => p.status === "COMPLETED")!;
const NOW = "2026-12-03T10:00:00.000Z";

describe("closeProjectCommand (PRJ-005)", () => {
  it("lets the owning Creative close an Active Project", () => {
    const r = closeProjectCommand(active, {
      actor: "CREATIVE",
      userId: active.creativeId,
      now: NOW,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.project.status).toBe("COMPLETED");
    expect(r.value.project.completedAt).toBe(NOW);
    expect(r.value.events).toEqual(["ProjectCompleted"]);
    // Everything agreed stays as it was.
    expect(r.value.project.agreement).toEqual(active.agreement);
    expect(r.value.project.paymentSummary).toEqual(active.paymentSummary);
    expect(r.value.project.startedAt).toBe(active.startedAt);
  });

  it("never lets the Client close a Project", () => {
    const r = closeProjectCommand(active, { actor: "CLIENT", userId: active.clientId, now: NOW });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("WRONG_ACTOR");
  });

  it("rejects another Creative", () => {
    const r = closeProjectCommand(active, { actor: "CREATIVE", userId: "u-other", now: NOW });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("NOT_OWNER");
  });

  it("can't close a Completed Project twice", () => {
    const r = closeProjectCommand(completed, {
      actor: "CREATIVE",
      userId: completed.creativeId,
      now: NOW,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("INVALID_TRANSITION");
  });

  it("is blocked while the Creative is suspended", () => {
    const r = closeProjectCommand(active, {
      actor: "CREATIVE",
      userId: active.creativeId,
      now: NOW,
      creativeSuspended: true,
    });
    expect(r.ok).toBe(false);
  });
});

describe("projectCompletedNotification (NOT-002)", () => {
  it("tells the Client and links into the Client workspace", () => {
    const n = projectCompletedNotification(active, "Ada Okafor", NOW, "ntf-1");
    expect(n.userId).toBe(active.clientId);
    expect(n.entityType).toBe("PROJECT");
    expect(n.href).toBe(`/app/client/projects/${active.id}`);
    expect(`${n.title} ${n.body}`).not.toMatch(/\b(gig|order|paid|job|delivered)\b/i);
  });
});

describe("grouping, sorting and search", () => {
  const mk = (
    id: string,
    status: Project["status"],
    startedAt: string,
    completedAt: string | null,
  ) => ({ ...active, id, status, startedAt, completedAt }) as Project;

  it("groups by status", () => {
    expect(projectGroup(active)).toBe("ACTIVE");
    expect(projectGroup(completed)).toBe("COMPLETED");
  });

  it("sorts active by start and completed by close, newest first", () => {
    const list = [
      mk("a", "ACTIVE", "2026-10-01", null),
      mk("b", "ACTIVE", "2026-11-01", null),
      mk("c", "COMPLETED", "2026-01-01", "2026-09-01"),
      mk("d", "COMPLETED", "2026-02-01", "2026-08-01"),
    ];
    const ids = sortProjects(list).map((p) => p.id);
    expect(ids.filter((id) => id === "a" || id === "b")).toEqual(["b", "a"]);
    expect(ids.filter((id) => id === "c" || id === "d")).toEqual(["c", "d"]);
  });

  it("searches title, Service and the other person", () => {
    const name = () => "Kemi Adeyemi";
    expect(searchProjects([active], "kemi", name)).toHaveLength(1);
    expect(searchProjects([active], active.service.name.slice(0, 4), name)).toHaveLength(1);
    expect(searchProjects([active], "zzz", name)).toHaveLength(0);
    expect(searchProjects([active], "  ", name)).toHaveLength(1);
  });
});
