/**
 * Admin Services and Categories (docs/04 §28, docs/05 §27–28, docs/06 §78).
 * Pure, so Phase 8 Server Actions run the same rules. Admins inspect and
 * moderate Services; they never edit a Creative's Service (docs/04 §28).
 */
import { type Result, err, ok, transitionModeration } from "@/lib/domain";
import type { AuditEvent, Service, ServiceCategory } from "@/types";

// ------------------------------------------------------------------ services

export type ServiceGroup = "ALL" | "PUBLISHED" | "DISABLED";

export const SERVICE_GROUP_LABELS: Record<ServiceGroup, string> = {
  ALL: "All",
  PUBLISHED: "Published",
  DISABLED: "Platform disabled",
};

export const SERVICE_GROUP_SLUGS: Record<ServiceGroup, string> = {
  ALL: "all",
  PUBLISHED: "published",
  DISABLED: "disabled",
};

export function inServiceGroup(s: Service, group: ServiceGroup): boolean {
  switch (group) {
    case "ALL":
      return true;
    case "PUBLISHED":
      return s.lifecycle === "PUBLISHED" && s.moderation === "NORMAL";
    case "DISABLED":
      return s.moderation === "PLATFORM_DISABLED";
  }
}

export function searchServices(
  list: Service[],
  query: string,
  creativeName: (s: Service) => string,
) {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (s) => s.name.toLowerCase().includes(q) || creativeName(s).toLowerCase().includes(q),
  );
}

export const PRICING_MODE_WORDS: Record<Service["pricingMode"], string> = {
  FIXED: "Fixed price",
  STARTING_FROM: "Starting from",
  QUANTITY: "Priced per unit",
  PACKAGE: "Packages",
  CUSTOM_QUOTE: "Custom quote",
};

export type ModerationCommand = { type: "DISABLE" | "RESTORE"; reason: string };

/**
 * Disable or restore a Service (docs/05 §27). Admin only, reason required,
 * always audited. Only the moderation overlay changes: the Creative's
 * lifecycle state is kept, so restoring never republishes a Service the
 * Creative had unpublished or that is over capacity (docs/03 §14).
 */
export function applyModerationCommand(
  service: Service,
  command: ModerationCommand,
  ctx: { adminId: string; now: string; newId: () => string },
): Result<{ service: Service; audit: AuditEvent }> {
  const reason = command.reason.trim();
  const next = transitionModeration(service.moderation, command.type, "ADMIN", reason);
  if (!next.ok) return next;
  return ok({
    service: { ...service, moderation: next.value },
    audit: {
      id: ctx.newId(),
      actorUserId: ctx.adminId,
      actorRole: "ADMIN",
      action: "SERVICE_MODERATED",
      entityType: "SERVICE",
      entityId: service.id,
      previousState: service.moderation,
      newState: next.value,
      reason,
      occurredAt: ctx.now,
    },
  });
}

// ------------------------------------------------------------------ categories

const NAME_MAX = 60;

function checkName(list: ServiceCategory[], name: string, exceptId?: string): Result<string> {
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) return err("NAME_REQUIRED", "Enter a category name.");
  if (clean.length > NAME_MAX)
    return err("NAME_TOO_LONG", `Keep the name under ${NAME_MAX} characters.`);
  if (list.some((c) => c.id !== exceptId && c.name.toLowerCase() === clean.toLowerCase()))
    return err("NAME_TAKEN", "A category with this name already exists.");
  return ok(clean);
}

/** In display order, numbered 1..n with no gaps. */
export function orderCategories(list: ServiceCategory[]): ServiceCategory[] {
  return [...list]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((c, i) => ({ ...c, displayOrder: i + 1 }));
}

export type CategoryCommand =
  | { type: "CREATE"; name: string }
  | { type: "RENAME"; id: string; name: string }
  | { type: "SET_ACTIVE"; id: string; active: boolean }
  | { type: "MOVE"; id: string; direction: "UP" | "DOWN" };

/**
 * Create, rename, disable or enable, and reorder (docs/05 §28). A disabled
 * category stops being offered to Creatives; Services already in it keep it.
 * Categories are never deleted, so history keeps its meaning.
 */
export function applyCategoryCommand(
  list: ServiceCategory[],
  command: CategoryCommand,
  newId: () => string,
): Result<ServiceCategory[]> {
  const ordered = orderCategories(list);
  const find = (id: string) => ordered.find((c) => c.id === id);
  switch (command.type) {
    case "CREATE": {
      const name = checkName(ordered, command.name);
      if (!name.ok) return name;
      return ok([
        ...ordered,
        { id: newId(), name: name.value, displayOrder: ordered.length + 1, active: true },
      ]);
    }
    case "RENAME": {
      if (!find(command.id)) return err("NOT_FOUND", "That category no longer exists.");
      const name = checkName(ordered, command.name, command.id);
      if (!name.ok) return name;
      return ok(ordered.map((c) => (c.id === command.id ? { ...c, name: name.value } : c)));
    }
    case "SET_ACTIVE": {
      const c = find(command.id);
      if (!c) return err("NOT_FOUND", "That category no longer exists.");
      if (!command.active && ordered.filter((x) => x.active).length === 1 && c.active)
        return err("LAST_ACTIVE", "Keep at least one category available to Creatives.");
      return ok(ordered.map((x) => (x.id === command.id ? { ...x, active: command.active } : x)));
    }
    case "MOVE": {
      const i = ordered.findIndex((c) => c.id === command.id);
      if (i < 0) return err("NOT_FOUND", "That category no longer exists.");
      const j = command.direction === "UP" ? i - 1 : i + 1;
      if (j < 0 || j >= ordered.length)
        return err("CANT_MOVE", "This category can't move further.");
      const next = [...ordered];
      [next[i], next[j]] = [next[j], next[i]];
      return ok(next.map((c, k) => ({ ...c, displayOrder: k + 1 })));
    }
  }
}
