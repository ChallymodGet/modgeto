"use client";

/**
 * Admin Audit (docs/04 §25, §31): every audit event, newest first, grouped by
 * the kind of record it touched, with search by action, person, reason or
 * record. Append-only and read-only. Includes this browser's simulated
 * Admin actions until Phase 8.
 */
import { ScrollText } from "lucide-react";
import { useState } from "react";
import { type Column } from "@/components/ui/responsive-table";
import { formatDateTime } from "@/lib/format";
import type { AuditEvent } from "@/types";
import { AdminListScreen, useGroupFilter } from "./admin-list";
import { AdminLink, actorName } from "./admin-parts";
import {
  type AuditGroup,
  AUDIT_GROUP_LABELS,
  AUDIT_GROUP_SLUGS,
  entityHref,
  entityWord,
  inAuditGroup,
  searchAudit,
} from "./audit-model";
import { auditActionLabel } from "./model";
import { useMergedAudit } from "./simulated-admin";

const ORDER: AuditGroup[] = ["ALL", "USER", "SERVICE", "REQUEST", "PROJECT", "SUBSCRIPTION"];
const BASE = "/admin/audit";

export function AdminAuditLog(props: {
  audit: AuditEvent[];
  names: Record<string, string>;
  records: Record<string, string>;
}) {
  const audit = useMergedAudit(props.audit);
  const filter = useGroupFilter(ORDER, BASE, AUDIT_GROUP_SLUGS);
  const { group } = filter;
  const [query, setQuery] = useState("");
  const shown = searchAudit(
    audit.filter((e) => inAuditGroup(e, group)),
    query,
    props.names,
  );

  const columns: Column<AuditEvent>[] = [
    {
      key: "action",
      header: "Action",
      cell: (e) => (
        <AdminLink href={`${BASE}/${e.id}`} className="w-fit font-medium text-foreground">
          {auditActionLabel(e.action)}
        </AdminLink>
      ),
    },
    { key: "by", header: "By", cell: (e) => actorName(e, props.names) },
    {
      key: "record",
      header: "Record",
      cell: (e) => {
        const to = entityHref(e);
        const label = `${entityWord(e.entityType)}: ${props.records[e.entityId] ?? e.entityId}`;
        return to ? (
          <AdminLink href={to} className="w-fit text-foreground">
            {label}
          </AdminLink>
        ) : (
          label
        );
      },
    },
    { key: "reason", header: "Reason", cell: (e) => e.reason ?? "None given", wideOnCard: true },
    { key: "when", header: "When", cell: (e) => formatDateTime(e.occurredAt) },
  ];

  return (
    <AdminListScreen
      header={{
        title: "Audit",
        description: "Every recorded action, newest first. Events are never edited or removed.",
      }}
      groupsLabel="Audit groups"
      filter={filter}
      labels={AUDIT_GROUP_LABELS}
      count={(g) => audit.filter((e) => inAuditGroup(e, g)).length}
      search={{
        label: "Search the audit log",
        placeholder: "Action, person or reason",
        query,
        onQueryChange: setQuery,
      }}
      noun={["event", "events"]}
      empty={{
        icon: <ScrollText />,
        title: "No events here",
        description: "Events for this kind of record appear here.",
      }}
      noMatch={{
        title: "No events match",
        description: "Try an action, a person's name or a word from the reason.",
      }}
      caption={`${AUDIT_GROUP_LABELS[group]} audit events`}
      columns={columns}
      rows={shown}
      rowKey={(e) => e.id}
    />
  );
}
