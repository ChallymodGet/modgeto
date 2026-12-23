"use client";

/**
 * SIMULATED Request writes for the fixture phase. The commands themselves are
 * real (request-actions.ts runs the domain state machine); only storage is
 * simulated, in this browser, until Phase 8 Server Actions. Both the Creative
 * and Client screens read it, so a proposal sent as Ada shows up for Kemi in
 * the same browser.
 */
import { useMemo } from "react";
import { useRealData } from "@/features/data/data-mode";
import { createLocalStore } from "@/lib/local-store";
import type { Project, RequestDetail } from "@/types";
import type { CommandResult } from "./request-actions";

type RequestStore = {
  details?: Record<string, RequestDetail>;
  /** Projects started in this browser, picked up by the Projects screens. */
  projects?: Record<string, Project>;
};

const EMPTY: RequestStore = {};
const store = createLocalStore<RequestStore>("mg-sim-request-details");

export function useRequestStore() {
  return store.useValue() ?? EMPTY;
}

/** Repository details with this browser's saved versions applied, newest first. */
export function useMergedRequests(base: RequestDetail[]): RequestDetail[] {
  const value = useRequestStore();
  const real = useRealData();
  return useMemo(
    () =>
      real
        ? base
        : base
            .map((d) => value.details?.[d.request.id] ?? d)
            .sort((a, b) => b.request.submittedAt.localeCompare(a.request.submittedAt)),
    [base, value.details, real],
  );
}

/** With real accounts the server's copy is the only one (8e-2c-2). */
export function useMergedRequest(base: RequestDetail): RequestDetail {
  const saved = useRequestStore().details?.[base.request.id];
  return useRealData() ? base : (saved ?? base);
}

/** Saves a command's result. Returns false if the browser refused. */
export function saveResult(result: CommandResult): boolean {
  const current = store.read() ?? {};
  return store.write({
    ...current,
    details: { ...current.details, [result.detail.request.id]: result.detail },
    projects: result.project
      ? { ...current.projects, [result.project.id]: result.project }
      : current.projects,
  });
}

/**
 * Repository Projects with this browser's changes applied (a Project closed
 * here replaces its repository copy), plus any started here, newest first.
 */
export function useMergedProjects(base: Project[], belongsTo: (p: Project) => boolean): Project[] {
  const value = useRequestStore();
  const real = useRealData();
  return useMemo(() => {
    if (real) return base;
    const saved = value.projects ?? {};
    const merged = base.map((b) => saved[b.id] ?? b);
    const local = Object.values(saved).filter(
      (p) => belongsTo(p) && !base.some((b) => b.id === p.id),
    );
    return [...merged, ...local].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the filter is fixed per screen
  }, [base, value.projects, real]);
}

/** One Project: this browser's saved version, else the repository's. */
export function useMergedProject(base: Project | null, projectId: string): Project | null {
  const saved = useRequestStore().projects?.[projectId];
  return useRealData() ? base : (saved ?? base);
}

/** Saves a changed Project. Returns false if the browser refused. */
export function saveProject(project: Project): boolean {
  const current = store.read() ?? {};
  return store.write({ ...current, projects: { ...current.projects, [project.id]: project } });
}
