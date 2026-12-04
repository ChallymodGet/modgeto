"use client";

/**
 * Admin Requests (docs/04 §29, docs/05 §29, docs/06 §77): every Request on
 * the platform, grouped by stage, with search by title, reference, Service or
 * person. Read-only; Admins never act for either participant. Table on
 * desktop, cards on phones.
 */
import { FileText, Search } from "lucide-react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PageContainer, PageHeader, SectionLayout } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { useRequestStore } from "@/features/requests/simulated-requests";
import { adminRequestLabel } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { Request } from "@/types";
import {
  type RequestGroup,
  REQUEST_GROUP_LABELS,
  REQUEST_GROUP_SLUGS,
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
  const params = useSearchParams();
  const slug = params.get("group");
  const group = ORDER.find((g) => REQUEST_GROUP_SLUGS[g] === slug) ?? "ALL";
  const [query, setQuery] = useState("");
  const name = (id: string) => names[id] ?? "Unknown user";
  const href = (g: RequestGroup) =>
    g === "ALL" ? BASE : `${BASE}?group=${REQUEST_GROUP_SLUGS[g]}`;
  const shown = searchRequests(
    requests.filter((r) => inRequestGroup(r, group)),
    query,
    names,
  );
  const searching = query.trim().length > 0;

  const columns: Column<Request>[] = [
    {
      key: "title",
      header: "Request",
      cell: (r) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <NextLink
            href={`${BASE}/${r.id}`}
            className="w-fit rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {r.title}
          </NextLink>
          <span className="text-caption text-foreground-secondary">
            {r.reference} · {r.snapshot.service.name}
          </span>
        </div>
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
    <PageContainer>
      <PageHeader
        title="Requests"
        description="Every Request on the platform. Read-only: Admins can't act for either person."
      />
      <SectionLayout
        label="Request groups"
        items={ORDER.map((g) => ({
          href: href(g),
          label: REQUEST_GROUP_LABELS[g],
          count: requests.filter((r) => inRequestGroup(r, g)).length,
        }))}
        currentHref={href(group)}
      >
        <div className="flex flex-col gap-5">
          <FormField label="Search Requests" hideLabel className="sm:max-w-sm">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
              />
              <Input
                type="search"
                placeholder="Reference, title or person"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </FormField>
          <p role="status" className="sr-only">
            {shown.length} {shown.length === 1 ? "Request" : "Requests"}
          </p>
          {shown.length === 0 ? (
            <EmptyState
              headingLevel="h2"
              icon={searching ? <Search /> : <FileText />}
              title={searching ? "No Requests match" : "No Requests here"}
              description={
                searching
                  ? "Try a reference, a title or a person's name."
                  : "Requests at this stage appear here."
              }
            />
          ) : (
            <ResponsiveTable
              caption={`${REQUEST_GROUP_LABELS[group]} Requests`}
              columns={columns}
              rows={shown}
              rowKey={(r) => r.id}
              breakpoint="lg"
            />
          )}
        </div>
      </SectionLayout>
    </PageContainer>
  );
}
