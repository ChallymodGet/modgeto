"use client";

/**
 * Admin Users (docs/04 §27, docs/05 §25): All, Creatives, Clients and
 * Suspended, with search by name, email, phone or username. A table on
 * wider screens, cards on phones (docs/06 §77).
 */
import { Search, Users } from "lucide-react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageContainer, PageHeader, SectionLayout } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { accountStatusLabel } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import {
  type UserGroup,
  type UserRow,
  USER_GROUP_LABELS,
  USER_GROUP_SLUGS,
  inUserGroup,
  searchUsers,
  userRoles,
} from "./model";
import { useMergedUsers } from "./simulated-admin";

const ORDER: UserGroup[] = ["ALL", "CREATIVES", "CLIENTS", "SUSPENDED"];
const BASE = "/admin/users";

const COLUMNS: Column<UserRow>[] = [
  {
    key: "name",
    header: "Name",
    cell: (r) => (
      <div className="flex min-w-0 flex-col gap-0.5">
        <NextLink
          href={`${BASE}/${r.user.id}`}
          className="w-fit rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {r.user.fullName}
        </NextLink>
        <span className="text-caption break-all text-foreground-secondary">{r.user.email}</span>
      </div>
    ),
  },
  { key: "roles", header: "Roles", cell: (r) => userRoles(r).join(", ") },
  {
    key: "username",
    header: "Username",
    cell: (r) => (r.creative ? `@${r.creative.username}` : "None"),
  },
  {
    key: "status",
    header: "Status",
    cell: (r) => <StatusBadge status={accountStatusLabel(r.user.accountStatus)} />,
  },
  { key: "joined", header: "Joined", cell: (r) => formatDate(r.user.createdAt) },
];

export function UsersList({ rows: base }: { rows: UserRow[] }) {
  const users = useMergedUsers(base.map((r) => r.user));
  const rows = base.map((r, i) => ({ ...r, user: users[i] }));
  const params = useSearchParams();
  const slug = params.get("group");
  const group = ORDER.find((g) => USER_GROUP_SLUGS[g] === slug) ?? "ALL";
  const [query, setQuery] = useState("");
  const href = (g: UserGroup) => (g === "ALL" ? BASE : `${BASE}?group=${USER_GROUP_SLUGS[g]}`);
  const shown = searchUsers(
    rows.filter((r) => inUserGroup(r, group)),
    query,
  ).sort((a, b) => a.user.fullName.localeCompare(b.user.fullName));
  const searching = query.trim().length > 0;

  return (
    <PageContainer>
      <PageHeader title="Users" description="Creatives, Clients and suspended accounts." />
      <SectionLayout
        label="User groups"
        items={ORDER.map((g) => ({
          href: href(g),
          label: USER_GROUP_LABELS[g],
          count: rows.filter((r) => inUserGroup(r, g)).length,
        }))}
        currentHref={href(group)}
      >
        <div className="flex flex-col gap-5">
          <FormField label="Search users" hideLabel className="sm:max-w-sm">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
              />
              <Input
                type="search"
                placeholder="Name, email, phone or username"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </FormField>
          <p role="status" className="sr-only">
            {shown.length} {shown.length === 1 ? "user" : "users"}
          </p>
          {shown.length === 0 ? (
            <EmptyState
              headingLevel="h2"
              icon={searching ? <Search /> : <Users />}
              title={searching ? "No users match" : `No ${USER_GROUP_LABELS[group].toLowerCase()}`}
              description={
                searching
                  ? "Try a name, email address, phone number or username."
                  : "Accounts in this group appear here."
              }
            />
          ) : (
            <ResponsiveTable
              caption={USER_GROUP_LABELS[group]}
              columns={COLUMNS}
              rows={shown}
              rowKey={(r) => r.user.id}
              breakpoint="lg"
            />
          )}
        </div>
      </SectionLayout>
    </PageContainer>
  );
}
