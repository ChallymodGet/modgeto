"use client";

/**
 * Admin Audit (docs/04 §25, §31): every audit event, newest first, grouped by
 * the kind of record it touched, with search by action, person, reason or
 * record. Append-only and read-only. Includes this browser's simulated
 * Admin actions until Phase 8.
 */
import { ScrollText, Search } from "lucide-react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageContainer, PageHeader, SectionLayout } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { formatDateTime } from "@/lib/format";
import type { AuditEvent } from "@/types";
import { actorName } from "./admin-parts";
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
const link =
  "w-fit rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

export function AdminAuditLog(props: {
  audit: AuditEvent[];
  names: Record<string, string>;
  records: Record<string, string>;
}) {
  const audit = useMergedAudit(props.audit);
  const params = useSearchParams();
  const slug = params.get("group");
  const group = ORDER.find((g) => AUDIT_GROUP_SLUGS[g] === slug) ?? "ALL";
  const [query, setQuery] = useState("");
  const href = (g: AuditGroup) => (g === "ALL" ? BASE : `${BASE}?group=${AUDIT_GROUP_SLUGS[g]}`);
  const shown = searchAudit(
    audit.filter((e) => inAuditGroup(e, group)),
    query,
    props.names,
  );
  const searching = query.trim().length > 0;

  const columns: Column<AuditEvent>[] = [
    {
      key: "action",
      header: "Action",
      cell: (e) => (
        <NextLink href={`${BASE}/${e.id}`} className={`${link} font-medium text-foreground`}>
          {auditActionLabel(e.action)}
        </NextLink>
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
          <NextLink href={to} className={`${link} text-foreground`}>
            {label}
          </NextLink>
        ) : (
          label
        );
      },
    },
    { key: "reason", header: "Reason", cell: (e) => e.reason ?? "None given", wideOnCard: true },
    { key: "when", header: "When", cell: (e) => formatDateTime(e.occurredAt) },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Audit"
        description="Every recorded action, newest first. Events are never edited or removed."
      />
      <SectionLayout
        label="Audit groups"
        items={ORDER.map((g) => ({
          href: href(g),
          label: AUDIT_GROUP_LABELS[g],
          count: audit.filter((e) => inAuditGroup(e, g)).length,
        }))}
        currentHref={href(group)}
      >
        <div className="flex flex-col gap-5">
          <FormField label="Search the audit log" hideLabel className="sm:max-w-sm">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
              />
              <Input
                type="search"
                placeholder="Action, person or reason"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </FormField>
          <p role="status" className="sr-only">
            {shown.length} {shown.length === 1 ? "event" : "events"}
          </p>
          {shown.length === 0 ? (
            <EmptyState
              headingLevel="h2"
              icon={searching ? <Search /> : <ScrollText />}
              title={searching ? "No events match" : "No events here"}
              description={
                searching
                  ? "Try an action, a person's name or a word from the reason."
                  : "Events for this kind of record appear here."
              }
            />
          ) : (
            <ResponsiveTable
              caption={`${AUDIT_GROUP_LABELS[group]} audit events`}
              columns={columns}
              rows={shown}
              rowKey={(e) => e.id}
              breakpoint="lg"
            />
          )}
        </div>
      </SectionLayout>
    </PageContainer>
  );
}
