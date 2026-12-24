/**
 * Admin read model and commands (docs/04 §25–32, docs/05 §25–27, docs/06
 * §76–78, PRD §27). Pure, so Phase 8 Server Actions run the same rules.
 * Admins inspect and moderate; they never act for a Creative or Client
 * (docs/04 §29, §32), so there are no commercial commands here.
 */
import { matchesQuery } from "@/lib/collections";
import { type Result, err, ok, transitionAccount } from "@/lib/domain";
import type { AuditEvent, CreativeProfile, Request, Service, Subscription, User } from "@/types";

// ------------------------------------------------------------------ users

export type UserGroup = "ALL" | "CREATIVES" | "CLIENTS" | "SUSPENDED";

export const USER_GROUP_LABELS: Record<UserGroup, string> = {
  ALL: "All users",
  CREATIVES: "Creatives",
  CLIENTS: "Clients",
  SUSPENDED: "Suspended",
};

export type UserRow = {
  user: User;
  creative: CreativeProfile | null;
  isAdmin: boolean;
  /** Has sent at least one Request as a Client. */
  hasClientRequests: boolean;
};

/** Roles in plain words. One account can be both (docs/03 §6). */
export function userRoles(row: UserRow): string[] {
  const roles: string[] = [];
  if (row.isAdmin) roles.push("Admin");
  if (row.creative) roles.push("Creative");
  if (row.hasClientRequests || (!row.creative && !row.isAdmin)) roles.push("Client");
  return roles;
}

export function inUserGroup(row: UserRow, group: UserGroup): boolean {
  switch (group) {
    case "ALL":
      return true;
    case "CREATIVES":
      return row.creative !== null;
    case "CLIENTS":
      return userRoles(row).includes("Client");
    case "SUSPENDED":
      return row.user.accountStatus === "SUSPENDED";
  }
}

/** Name, email, phone or username (docs/05 §25). Phone matches without spaces. */
export function searchUsers(rows: UserRow[], query: string): UserRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  const digits = q.replace(/[\s()-]/g, "");
  return rows.filter(
    (r) =>
      matchesQuery(q, [r.user.fullName, r.user.email]) ||
      (digits.length > 2 && (r.user.phone ?? "").includes(digits)) ||
      (r.creative?.username.toLowerCase().includes(q.replace(/^@/, "")) ?? false),
  );
}

export type AccountCommand = { type: "SUSPEND" | "RESTORE"; reason: string };

export type AccountResult = { user: User; audit: AuditEvent };

/**
 * Suspend or restore an account (docs/05 §26). Admin only, reason required,
 * always audited. An Admin can't suspend their own account. Restoring sets the
 * account Active; Services and subscription are still re-evaluated by their
 * own rules, never switched on here.
 */
export function applyAccountCommand(
  user: User,
  command: AccountCommand,
  ctx: { adminId: string; now: string; newId: () => string },
): Result<AccountResult> {
  if (command.type === "SUSPEND" && user.id === ctx.adminId)
    return err("SELF_SUSPEND", "You can't suspend your own account.");
  const reason = command.reason.trim();
  const next = transitionAccount(user.accountStatus, command.type, "ADMIN", { reason });
  if (!next.ok) return next;
  return ok({
    user: { ...user, accountStatus: next.value },
    audit: {
      id: ctx.newId(),
      actorUserId: ctx.adminId,
      actorRole: "ADMIN",
      action:
        command.type === "SUSPEND"
          ? "USER_SUSPENDED"
          : user.accountStatus === "DELETION_PENDING"
            ? "USER_DELETION_CANCELLED"
            : "USER_RESTORED",
      entityType: "USER",
      entityId: user.id,
      previousState: user.accountStatus,
      newState: next.value,
      reason,
      occurredAt: ctx.now,
    },
  });
}

// ------------------------------------------------------------------ overview

export type OverviewInput = {
  users: User[];
  creativeIds: string[];
  services: Service[];
  requests: Request[];
  activeProjects: number;
  subscriptions: Subscription[];
};

const OPEN_REQUEST: Request["status"][] = [
  "SUBMITTED",
  "AWAITING_CLIENT",
  "ACCEPTED",
  "AWAITING_TERMS",
  "AWAITING_COMMITMENT",
  "AWAITING_PAYMENT_CONFIRMATION",
  "PARTIALLY_CONFIRMED",
  "READY_TO_START",
];

export type AttentionItem = { id: string; label: string; count: number; href: string };

/** Things an Admin may need to look at (docs/04 §26). Zero counts are dropped. */
export function needsAttention(i: OverviewInput): AttentionItem[] {
  const items: AttentionItem[] = [
    {
      id: "past-due",
      label: "Subscriptions past due",
      count: i.subscriptions.filter((s) => s.status === "PAST_DUE").length,
      href: "/admin/subscriptions?group=past-due",
    },
    {
      id: "disabled",
      label: "Services disabled by the platform",
      count: i.services.filter((s) => s.moderation === "PLATFORM_DISABLED").length,
      href: "/admin/moderation",
    },
    {
      id: "suspended",
      label: "Suspended accounts",
      count: i.users.filter((u) => u.accountStatus === "SUSPENDED").length,
      href: "/admin/users?group=suspended",
    },
    {
      id: "verifying",
      label: "Accounts still verifying",
      count: i.users.filter((u) => u.accountStatus === "PENDING_VERIFICATION").length,
      href: "/admin/users",
    },
  ];
  return items.filter((x) => x.count > 0);
}

export type Snapshot = { label: string; value: number }[];

export function platformSnapshot(i: OverviewInput): Snapshot {
  return [
    { label: "Accounts", value: i.users.length },
    { label: "Creatives", value: i.creativeIds.length },
    {
      label: "Published Services",
      value: i.services.filter((s) => s.lifecycle === "PUBLISHED" && s.moderation === "NORMAL")
        .length,
    },
    {
      label: "Open Requests",
      value: i.requests.filter((r) => OPEN_REQUEST.includes(r.status)).length,
    },
    { label: "Active Projects", value: i.activeProjects },
    {
      label: "Paid subscriptions",
      value: i.subscriptions.filter((s) => s.status === "ACTIVE").length,
    },
  ];
}

// ------------------------------------------------------------------ audit wording

const ACTION_WORDS: Record<string, string> = {
  SERVICE_PUBLISHED: "Service published",
  SERVICE_UNPUBLISHED: "Service unpublished",
  SERVICE_MODERATED: "Service moderated",
  REQUEST_SUBMITTED: "Request submitted",
  CHANGES_REQUESTED: "Changes requested",
  REQUEST_RESPONSE_CREATED: "Reply added",
  PRICE_PROPOSED: "Price proposed",
  PRICE_ACCEPTED: "Price accepted",
  TERMS_ACCEPTED: "Terms accepted",
  PAYMENT_DECLARED: "Payment declared",
  PAYMENT_CONFIRMED: "Payment confirmed",
  PROJECT_STARTED: "Project started",
  PROJECT_COMPLETED: "Project completed",
  SUBSCRIPTION_CHANGED: "Subscription changed",
  USER_SUSPENDED: "Account suspended",
  USER_RESTORED: "Account restored",
  USER_DELETION_CANCELLED: "Deletion cancelled",
  ACCOUNT_DELETION_REQUESTED: "Deletion requested",
  ACCOUNT_ANONYMISED: "Account deleted",
};

/** "PLATFORM_DISABLED" → "Platform disabled". Raw enums never reach the UI. */
export function sentenceCase(value: string): string {
  const words = value.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Audit actions in plain words; unknown actions fall back to sentence case. */
export function auditActionLabel(action: string): string {
  return ACTION_WORDS[action] ?? sentenceCase(action);
}

const MODERATION_ACTIONS = [
  "USER_SUSPENDED",
  "USER_RESTORED",
  "USER_DELETION_CANCELLED",
  "SERVICE_MODERATED",
];

export function isModerationEvent(e: Pick<AuditEvent, "action">): boolean {
  return MODERATION_ACTIONS.includes(e.action);
}
