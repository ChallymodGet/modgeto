import { describe, expect, it } from "vitest";
import { creatives, services, subscriptions, users } from "@/lib/fixtures";
import type { User } from "@/types";
import {
  type UserRow,
  applyAccountCommand,
  auditActionLabel,
  inUserGroup,
  isModerationEvent,
  needsAttention,
  platformSnapshot,
  searchUsers,
  userRoles,
} from "./model";

const byId = (id: string) => users.find((u) => u.id === id)!;
const row = (id: string, over: Partial<UserRow> = {}): UserRow => ({
  user: byId(id),
  creative: creatives.find((c) => c.userId === id) ?? null,
  isAdmin: id === "u-admin",
  hasClientRequests: false,
  ...over,
});
const ctx = { adminId: "u-admin", now: "2026-12-03T10:00:00.000Z", newId: () => "ae-new" };

describe("roles and groups (docs/04 §27)", () => {
  it("names each role, and one account can be both", () => {
    expect(userRoles(row("u-ada", { hasClientRequests: true }))).toEqual(["Creative", "Client"]);
    expect(userRoles(row("u-kemi"))).toEqual(["Client"]);
    expect(userRoles(row("u-admin"))).toEqual(["Admin"]);
  });

  it("puts accounts in the right groups", () => {
    expect(inUserGroup(row("u-ada"), "CREATIVES")).toBe(true);
    expect(inUserGroup(row("u-ada"), "CLIENTS")).toBe(false);
    expect(inUserGroup(row("u-kemi"), "CLIENTS")).toBe(true);
    expect(inUserGroup(row("u-blocked"), "SUSPENDED")).toBe(true);
    expect(inUserGroup(row("u-kemi"), "SUSPENDED")).toBe(false);
  });
});

describe("searchUsers (docs/05 §25)", () => {
  const rows = users.map((u) => row(u.id));
  const ids = (q: string) => searchUsers(rows, q).map((r) => r.user.id);
  it("finds by name, email, phone and username", () => {
    expect(ids("kemi")).toContain("u-kemi");
    expect(ids("daniel@example")).toEqual(["u-daniel"]);
    expect(ids("+234 802 111")).toEqual(["u-kemi"]);
    const ada = creatives.find((c) => c.userId === "u-ada")!;
    expect(ids(`@${ada.username}`)).toContain("u-ada");
    expect(ids("   ")).toHaveLength(rows.length);
  });
});

describe("applyAccountCommand (docs/05 §26, docs/06 §78)", () => {
  it("suspends with a reason and audits it", () => {
    const r = applyAccountCommand(byId("u-kemi"), { type: "SUSPEND", reason: " Spam " }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.user.accountStatus).toBe("SUSPENDED");
    expect(r.value.audit).toMatchObject({
      action: "USER_SUSPENDED",
      actorRole: "ADMIN",
      actorUserId: "u-admin",
      entityId: "u-kemi",
      previousState: "ACTIVE",
      newState: "SUSPENDED",
      reason: "Spam",
    });
  });

  it("requires a reason", () => {
    const r = applyAccountCommand(byId("u-kemi"), { type: "SUSPEND", reason: "  " }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("REASON_REQUIRED");
  });

  it("restores a suspended account", () => {
    const r = applyAccountCommand(byId("u-blocked"), { type: "RESTORE", reason: "Appeal" }, ctx);
    expect(r.ok && r.value.user.accountStatus).toBe("ACTIVE");
    expect(r.ok && r.value.audit.action).toBe("USER_RESTORED");
  });

  it("rejects impossible moves", () => {
    expect(applyAccountCommand(byId("u-kemi"), { type: "RESTORE", reason: "x" }, ctx).ok).toBe(
      false,
    );
    expect(applyAccountCommand(byId("u-blocked"), { type: "SUSPEND", reason: "x" }, ctx).ok).toBe(
      false,
    );
    const deleting: User = { ...byId("u-kemi"), accountStatus: "DELETION_PENDING" };
    expect(applyAccountCommand(deleting, { type: "SUSPEND", reason: "x" }, ctx).ok).toBe(false);
  });

  it("stops an Admin suspending themselves", () => {
    const r = applyAccountCommand(byId("u-admin"), { type: "SUSPEND", reason: "test" }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("SELF_SUSPEND");
  });
});

describe("overview (docs/04 §26)", () => {
  const input = {
    users,
    creativeIds: creatives.map((c) => c.userId),
    services,
    requests: [],
    activeProjects: 1,
    subscriptions,
  };

  it("lists only things with a count", () => {
    const items = needsAttention(input);
    expect(items.every((i) => i.count > 0)).toBe(true);
    expect(items.map((i) => i.id)).toContain("suspended");
    expect(items.map((i) => i.id)).toContain("past-due");
  });

  it("counts the platform snapshot", () => {
    const snap = Object.fromEntries(platformSnapshot(input).map((s) => [s.label, s.value]));
    expect(snap.Accounts).toBe(users.length);
    expect(snap.Creatives).toBe(creatives.length);
    expect(snap["Active Projects"]).toBe(1);
  });
});

describe("audit wording", () => {
  it("uses plain words, never raw enums", () => {
    expect(auditActionLabel("USER_SUSPENDED")).toBe("Account suspended");
    expect(auditActionLabel("SOMETHING_NEW")).toBe("Something new");
    expect(isModerationEvent({ action: "SERVICE_MODERATED" })).toBe(true);
    expect(isModerationEvent({ action: "PROJECT_STARTED" })).toBe(false);
  });
});
