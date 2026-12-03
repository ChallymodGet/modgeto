"use client";

/**
 * Projects lists for both actors (docs/04 §13, §23): Active and Completed,
 * with search. V1 Projects are records of what was agreed; there is no
 * progress tracking here (CLAUDE.md §5). The group lives in the URL so
 * Dashboard and Home links can land on it.
 */
import { FolderKanban, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageContainer, PageHeader, SectionLayout } from "@/components/layout/page";
import { ProjectCard } from "@/components/project/project-card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useMergedProjects } from "@/features/requests/simulated-requests";
import type { Project } from "@/types";
import {
  type ProjectGroup,
  PROJECT_GROUP_LABELS,
  PROJECT_GROUP_SLUGS,
  projectGroup,
  searchProjects,
  sortProjects,
} from "./model";

type Actor = "CREATIVE" | "CLIENT";

const COPY: Record<
  Actor,
  {
    base: string;
    description: string;
    empty: Record<ProjectGroup, { title: string; description: string }>;
  }
> = {
  CREATIVE: {
    base: "/app/creative/projects",
    description: "Projects you've started from Requests, and the ones you've closed.",
    empty: {
      ACTIVE: {
        title: "No active Projects",
        description: "When a Request is Ready to Start and you start it, the Project appears here.",
      },
      COMPLETED: {
        title: "No completed Projects",
        description: "Projects you close appear here.",
      },
    },
  },
  CLIENT: {
    base: "/app/client/projects",
    description: "Projects Creatives have started with you.",
    empty: {
      ACTIVE: {
        title: "No active Projects",
        description: "When a Creative starts a Project from one of your Requests, it appears here.",
      },
      COMPLETED: {
        title: "No completed Projects",
        description: "Projects the Creative has closed appear here.",
      },
    },
  },
};

const ORDER: ProjectGroup[] = ["ACTIVE", "COMPLETED"];

export function ProjectsList({
  actor,
  viewerId,
  projects: base,
  names,
}: {
  actor: Actor;
  viewerId: string;
  projects: Project[];
  /** The other person on each Project, by user id. */
  names: Record<string, string>;
}) {
  const copy = COPY[actor];
  const all = sortProjects(
    useMergedProjects(base, (p) =>
      actor === "CREATIVE" ? p.creativeId === viewerId : p.clientId === viewerId,
    ),
  );
  const params = useSearchParams();
  const slug = params.get("group");
  const group = ORDER.find((g) => PROJECT_GROUP_SLUGS[g] === slug) ?? "ACTIVE";
  const [query, setQuery] = useState("");
  const fallback = actor === "CREATIVE" ? "Client" : "Creative";
  const name = (p: Project) => names[actor === "CREATIVE" ? p.clientId : p.creativeId] ?? fallback;

  const counts = Object.fromEntries(
    ORDER.map((g) => [g, all.filter((p) => projectGroup(p) === g).length]),
  ) as Record<ProjectGroup, number>;
  const shown = searchProjects(
    all.filter((p) => projectGroup(p) === group),
    query,
    name,
  );
  const href = (g: ProjectGroup) =>
    g === "ACTIVE" ? copy.base : `${copy.base}?group=${PROJECT_GROUP_SLUGS[g]}`;
  const empty = copy.empty[group];
  const searching = query.trim().length > 0;

  return (
    <PageContainer>
      <PageHeader title="Projects" description={copy.description} />
      <SectionLayout
        label="Project groups"
        items={ORDER.map((g) => ({
          href: href(g),
          label: PROJECT_GROUP_LABELS[g],
          count: counts[g],
        }))}
        currentHref={href(group)}
      >
        <div className="flex flex-col gap-5">
          {all.length > 0 && (
            <FormField label="Search Projects" hideLabel className="sm:max-w-sm">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
                />
                <Input
                  type="search"
                  placeholder={`Search Projects or ${fallback}s`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            </FormField>
          )}
          <p role="status" className="sr-only">
            {shown.length} {shown.length === 1 ? "Project" : "Projects"}
          </p>
          {shown.length === 0 ? (
            <EmptyState
              headingLevel="h2"
              icon={searching ? <Search /> : <FolderKanban />}
              title={searching ? "No Projects match" : empty.title}
              description={
                searching ? `Try another Project, Service or ${fallback} name.` : empty.description
              }
            />
          ) : (
            <ul
              className="flex flex-col gap-3"
              aria-label={`${PROJECT_GROUP_LABELS[group]} Projects`}
            >
              {shown.map((p) => (
                <li key={p.id}>
                  <ProjectCard
                    project={p}
                    actor={actor}
                    counterpart={name(p)}
                    href={`${copy.base}/${p.id}`}
                    headingLevel="h2"
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </SectionLayout>
    </PageContainer>
  );
}
