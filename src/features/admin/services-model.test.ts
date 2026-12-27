import { describe, expect, it } from "vitest";
import { categories, services } from "@/lib/fixtures";
import {
  applyCategoryCommand,
  applyModerationCommand,
  inServiceGroup,
  orderCategories,
  searchServices,
} from "./services-model";

const ctx = { adminId: "u-admin", now: "2026-12-03T10:00:00.000Z", newId: () => "ae-new" };
const normal = services.find((s) => s.moderation === "NORMAL" && s.lifecycle === "PUBLISHED")!;
const disabled = services.find((s) => s.moderation === "PLATFORM_DISABLED")!;

describe("service groups and search (docs/04 §28)", () => {
  it("groups Published and Platform disabled", () => {
    expect(inServiceGroup(normal, "PUBLISHED")).toBe(true);
    expect(inServiceGroup(disabled, "PUBLISHED")).toBe(false);
    expect(inServiceGroup(disabled, "DISABLED")).toBe(true);
  });

  it("searches name and Creative", () => {
    const name = () => "Ada Okafor";
    expect(searchServices([normal], normal.name.slice(0, 5), name)).toHaveLength(1);
    expect(searchServices([normal], "okafor", name)).toHaveLength(1);
    expect(searchServices([normal], "zzz", name)).toHaveLength(0);
  });
});

describe("applyModerationCommand (docs/05 §27, docs/06 §78)", () => {
  it("disables with a reason, keeps the lifecycle, and audits it", () => {
    const r = applyModerationCommand(normal, { type: "DISABLE", reason: " Misleading " }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.service.moderation).toBe("PLATFORM_DISABLED");
    expect(r.value.service.lifecycle).toBe(normal.lifecycle);
    expect(r.value.audit).toMatchObject({
      action: "SERVICE_MODERATED",
      actorRole: "ADMIN",
      entityId: normal.id,
      previousState: "NORMAL",
      newState: "PLATFORM_DISABLED",
      reason: "Misleading",
    });
  });

  it("restores without changing the lifecycle", () => {
    const r = applyModerationCommand(disabled, { type: "RESTORE", reason: "Fixed" }, ctx);
    expect(r.ok && r.value.service.moderation).toBe("NORMAL");
    expect(r.ok && r.value.service.lifecycle).toBe(disabled.lifecycle);
  });

  it("requires a reason and a real change", () => {
    const blank = applyModerationCommand(normal, { type: "DISABLE", reason: " " }, ctx);
    expect(!blank.ok && blank.error.code).toBe("REASON_REQUIRED");
    expect(applyModerationCommand(normal, { type: "RESTORE", reason: "x" }, ctx).ok).toBe(false);
  });
});

describe("applyCategoryCommand (docs/05 §28)", () => {
  let n = 0;
  const newId = () => `cat-new-${++n}`;

  it("creates at the end with a clean, unique name", () => {
    const r = applyCategoryCommand(
      categories,
      { type: "CREATE", name: "  Illustration   and Comics " },
      newId,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const last = r.value.at(-1)!;
    expect(last).toMatchObject({ name: "Illustration and Comics", active: true });
    expect(last.displayOrder).toBe(categories.length + 1);
    const dup = applyCategoryCommand(r.value, { type: "CREATE", name: "design" }, newId);
    expect(!dup.ok && dup.error.code).toBe("NAME_TAKEN");
    const empty = applyCategoryCommand(categories, { type: "CREATE", name: " " }, newId);
    expect(!empty.ok && empty.error.code).toBe("NAME_REQUIRED");
  });

  it("renames, allowing the same name in a new case", () => {
    const r = applyCategoryCommand(
      categories,
      { type: "RENAME", id: "cat-design", name: "DESIGN" },
      newId,
    );
    expect(r.ok && r.value.find((c) => c.id === "cat-design")!.name).toBe("DESIGN");
    const clash = applyCategoryCommand(
      categories,
      { type: "RENAME", id: "cat-design", name: "Writing" },
      newId,
    );
    expect(clash.ok).toBe(false);
  });

  it("disables and enables, keeping at least one active", () => {
    const off = applyCategoryCommand(
      categories,
      { type: "SET_ACTIVE", id: "cat-writing", active: false },
      newId,
    );
    expect(off.ok && off.value.find((c) => c.id === "cat-writing")!.active).toBe(false);
    const one = [
      { ...categories[0], active: true },
      ...categories.slice(1).map((c) => ({ ...c, active: false })),
    ];
    const last = applyCategoryCommand(
      one,
      { type: "SET_ACTIVE", id: one[0].id, active: false },
      newId,
    );
    expect(!last.ok && last.error.code).toBe("LAST_ACTIVE");
  });

  it("moves up and down and renumbers", () => {
    const r = applyCategoryCommand(
      categories,
      { type: "MOVE", id: "cat-writing", direction: "UP" },
      newId,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(
      orderCategories(r.value)
        .map((c) => c.id)
        .slice(0, 3),
    ).toEqual(["cat-design", "cat-writing", "cat-development"]);
    expect(r.value.map((c) => c.displayOrder)).toEqual(categories.map((_, i) => i + 1));
    const top = applyCategoryCommand(
      categories,
      { type: "MOVE", id: "cat-design", direction: "UP" },
      newId,
    );
    expect(!top.ok && top.error.code).toBe("CANT_MOVE");
  });
});
