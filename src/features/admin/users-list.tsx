"use client";

/**
 * Admin Users (docs/04 §27, docs/05 §25): All, Creatives, Clients and
 * Suspended, with search by name, email, phone or username. A table on
 * wider screens, cards on phones (docs/06 §77).
 */
import { Users } from "lucide-react";
import { useState } from "react";
import { type Column } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { accountStatusLabel } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import { AdminListScreen, RecordCell, useGroupFilter } from "./admin-list";
import {
  type UserGroup,
  type UserRow,
  USER_GROUP_LABELS,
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
      <RecordCell
        href={`${BASE}/${r.user.id}`}
        title={r.user.fullName}
        detail={r.user.email}
        detailClassName="break-all"
      />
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
  const filter = useGroupFilter(ORDER, BASE);
  const { group } = filter;
  const [query, setQuery] = useState("");
  const shown = searchUsers(
    rows.filter((r) => inUserGroup(r, group)),
    query,
  ).sort((a, b) => a.user.fullName.localeCompare(b.user.fullName));

  return (
    <AdminListScreen
      header={{ title: "Users", description: "Creatives, Clients and suspended accounts." }}
      groupsLabel="User groups"
      filter={filter}
      labels={USER_GROUP_LABELS}
      count={(g) => rows.filter((r) => inUserGroup(r, g)).length}
      search={{
        label: "Search users",
        placeholder: "Name, email, phone or username",
        query,
        onQueryChange: setQuery,
      }}
      noun={["user", "users"]}
      empty={{
        icon: <Users />,
        title: `No ${USER_GROUP_LABELS[group].toLowerCase()}`,
        description: "Accounts in this group appear here.",
      }}
      noMatch={{
        title: "No users match",
        description: "Try a name, email address, phone number or username.",
      }}
      caption={USER_GROUP_LABELS[group]}
      columns={COLUMNS}
      rows={shown}
      rowKey={(r) => r.user.id}
    />
  );
}
