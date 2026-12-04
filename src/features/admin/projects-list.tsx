"use client";

/**
 * Admin Projects (docs/04 §29, docs/06 §77): every Project, Active or
 * Completed, with search by title, Service or person. Read-only; only the
 * Creative starts or closes a Project. Table on desktop, cards on phones.
 */
import { FolderKanban, Search } from "lucide-react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageContainer, PageHeader, SectionLayout } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { useMergedProjects } from "@/features/requests/simulated-requests";
import { formatMoney, money, projectStatusLabel } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { Project } from "@/types";
import {
  type ProjectGroup,
  PROJECT_GROUP_LABELS,
  PROJECT_GROUP_SLUGS,
  inProjectGroup,
  searchAdminProjects,
} from "./records-model";

const ORDER: ProjectGroup[] = ["ALL", "ACTIVE", "COMPLETED"];
const BASE = "/admin/projects";
const everyone = () => true;

export function AdminProjectsList({
  projects: base,
  names,
}: {
  projects: Project[];
  names: Record<string, string>;
}) {
  const projects = useMergedProjects(base, everyone);
  const params = useSearchParams();
  const slug = params.get("group");
  const group = ORDER.find((g) => PROJECT_GROUP_SLUGS[g] === slug) ?? "ALL";
  const [query, setQuery] = useState("");
  const name = (id: string) => names[id] ?? "Unknown user";
  const href = (g: ProjectGroup) =>
    g === "ALL" ? BASE : `${BASE}?group=${PROJECT_GROUP_SLUGS[g]}`;
  const shown = searchAdminProjects(
    projects.filter((p) => inProjectGroup(p, group)),
    query,
    names,
  );
  const searching = query.trim().length > 0;

  const columns: Column<Project>[] = [
    {
      key: "title",
      header: "Project",
      cell: (p) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <NextLink
            href={`${BASE}/${p.id}`}
            className="w-fit rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {p.title}
          </NextLink>
          <span className="text-caption text-foreground-secondary">{p.service.name}</span>
        </div>
      ),
    },
    { key: "creative", header: "Creative", cell: (p) => name(p.creativeId) },
    { key: "client", header: "Client", cell: (p) => name(p.clientId) },
    {
      key: "price",
      header: "Agreed price",
      cell: (p) => (
        <span className="tabular-nums">
          {formatMoney(money(p.agreement.agreedPriceMinor, p.agreement.currency))}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (p) => <StatusBadge status={projectStatusLabel(p.status)} />,
    },
    { key: "started", header: "Started", cell: (p) => formatDate(p.startedAt) },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Projects"
        description="Every Project on the platform. Read-only: only the Creative starts or closes a Project."
      />
      <SectionLayout
        label="Project groups"
        items={ORDER.map((g) => ({
          href: href(g),
          label: PROJECT_GROUP_LABELS[g],
          count: projects.filter((p) => inProjectGroup(p, g)).length,
        }))}
        currentHref={href(group)}
      >
        <div className="flex flex-col gap-5">
          <FormField label="Search Projects" hideLabel className="sm:max-w-sm">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
              />
              <Input
                type="search"
                placeholder="Title, Service or person"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </FormField>
          <p role="status" className="sr-only">
            {shown.length} {shown.length === 1 ? "Project" : "Projects"}
          </p>
          {shown.length === 0 ? (
            <EmptyState
              headingLevel="h2"
              icon={searching ? <Search /> : <FolderKanban />}
              title={searching ? "No Projects match" : "No Projects here"}
              description={
                searching
                  ? "Try a title, a Service or a person's name."
                  : "Projects in this group appear here."
              }
            />
          ) : (
            <ResponsiveTable
              caption={`${PROJECT_GROUP_LABELS[group]} Projects`}
              columns={columns}
              rows={shown}
              rowKey={(p) => p.id}
              breakpoint="lg"
            />
          )}
        </div>
      </SectionLayout>
    </PageContainer>
  );
}
