"use client";

/**
 * Admin Requests (docs/04 §29, docs/05 §29, docs/06 §77): every Request on
 * the platform, grouped by stage, with search by title, reference, Service or
 * person. Read-only; Admins never act for either participant. Table on
 * desktop, cards on phones.
 */
import { FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { type Column } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { useRequestStore } from "@/features/requests/simulated-requests";
import { adminRequestLabel } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { Request } from "@/types";
import { AdminListScreen, RecordCell, useGroupFilter } from "./admin-list";
import {
  type RequestGroup,
  REQUEST_GROUP_LABELS,
  inRequestGroup,
  searchRequests,
} from "./records-model";

const ORDER: RequestGroup[] = ["ALL", "NEGOTIATING", "PAYMENT", "READY", "CLOSED"];
const BASE = "/admin/requests";

export function AdminRequestsList({
  requests: base,
  names,
}: {
  requests: Request[];
  names: Record<string, string>;
}) {
  // This browser's simulated changes, so the list matches the detail pages.
  const saved = useRequestStore().details;
  const requests = useMemo(() => base.map((r) => saved?.[r.id]?.request ?? r), [base, saved]);
  const filter = useGroupFilter(ORDER, BASE);
  const { group } = filter;
  const [query, setQuery] = useState("");
  const name = (id: string) => names[id] ?? "Unknown user";
  const shown = searchRequests(
    requests.filter((r) => inRequestGroup(r, group)),
    query,
    names,
  );

  const columns: Column<Request>[] = [
    {
      key: "title",
      header: "Request",
      cell: (r) => (
        <RecordCell
          href={`${BASE}/${r.id}`}
          title={r.title}
          detail={`${r.reference} · ${r.snapshot.service.name}`}
        />
      ),
    },
    { key: "creative", header: "Creative", cell: (r) => name(r.creativeId) },
    { key: "client", header: "Client", cell: (r) => name(r.clientId) },
    { key: "submitted", header: "Submitted", cell: (r) => formatDate(r.submittedAt) },
    {
      key: "status",
      header: "Status",
      wideOnCard: true,
      cell: (r) => (
        <StatusBadge
          status={adminRequestLabel({
            status: r.status,
            awaitingClientReason: r.awaitingClientReason,
          })}
        />
      ),
    },
  ];

  return (
    <AdminListScreen
      header={{
        title: "Requests",
        description:
          "Every Request on the platform. Read-only: Admins can't act for either person.",
      }}
      groupsLabel="Request groups"
      filter={filter}
      labels={REQUEST_GROUP_LABELS}
      count={(g) => requests.filter((r) => inRequestGroup(r, g)).length}
      search={{
        label: "Search Requests",
        placeholder: "Reference, title or person",
        query,
        onQueryChange: setQuery,
      }}
      noun={["Request", "Requests"]}
      empty={{
        icon: <FileText />,
        title: "No Requests here",
        description: "Requests at this stage appear here.",
      }}
      noMatch={{
        title: "No Requests match",
        description: "Try a reference, a title or a person's name.",
      }}
      caption={`${REQUEST_GROUP_LABELS[group]} Requests`}
      columns={columns}
      rows={shown}
      rowKey={(r) => r.id}
    />
  );
}
