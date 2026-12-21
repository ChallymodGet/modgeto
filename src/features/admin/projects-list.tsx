"use client";

/**
 * Admin Projects (docs/04 §29, docs/06 §77): every Project, Active or
 * Completed, with search by title, Service or person. Read-only; only the
 * Creative starts or closes a Project. Table on desktop, cards on phones.
 */
import { FolderKanban } from "lucide-react";
import { useState } from "react";
import { type Column } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { useMergedProjects } from "@/features/requests/simulated-requests";
import { projectStatusLabel } from "@/lib/domain";
import { formatDate, formatAmount } from "@/lib/format";
import type { Project } from "@/types";
import { AdminListScreen, RecordCell, useGroupFilter } from "./admin-list";
import {
  type ProjectGroup,
  PROJECT_GROUP_LABELS,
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
  const filter = useGroupFilter(ORDER, BASE);
  const { group } = filter;
  const [query, setQuery] = useState("");
  const name = (id: string) => names[id] ?? "Unknown user";
  const shown = searchAdminProjects(
    projects.filter((p) => inProjectGroup(p, group)),
    query,
    names,
  );

  const columns: Column<Project>[] = [
    {
      key: "title",
      header: "Project",
      cell: (p) => <RecordCell href={`${BASE}/${p.id}`} title={p.title} detail={p.service.name} />,
    },
    { key: "creative", header: "Creative", cell: (p) => name(p.creativeId) },
    { key: "client", header: "Client", cell: (p) => name(p.clientId) },
    {
      key: "price",
      header: "Agreed price",
      cell: (p) => (
        <span className="tabular-nums">
          {formatAmount(p.agreement.agreedPriceMinor, p.agreement.currency)}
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
    <AdminListScreen
      header={{
        title: "Projects",
        description:
          "Every Project on the platform. Read-only: only the Creative starts or closes a Project.",
      }}
      groupsLabel="Project groups"
      filter={filter}
      labels={PROJECT_GROUP_LABELS}
      count={(g) => projects.filter((p) => inProjectGroup(p, g)).length}
      search={{
        label: "Search Projects",
        placeholder: "Title, Service or person",
        query,
        onQueryChange: setQuery,
      }}
      noun={["Project", "Projects"]}
      empty={{
        icon: <FolderKanban />,
        title: "No Projects here",
        description: "Projects in this group appear here.",
      }}
      noMatch={{
        title: "No Projects match",
        description: "Try a title, a Service or a person's name.",
      }}
      caption={`${PROJECT_GROUP_LABELS[group]} Projects`}
      columns={columns}
      rows={shown}
      rowKey={(p) => p.id}
    />
  );
}
