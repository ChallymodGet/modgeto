import { describe, expect, it } from "vitest";
import { auditEvents } from "@/lib/fixtures";
import { entityHref, entityWord, inAuditGroup, searchAudit, stateWords } from "./audit-model";

const names = { "u-admin": "Modgeto Support", "u-ada": "Ada Okafor" };

describe("Admin Audit (docs/04 §31)", () => {
  it("groups each event by the record it touched", () => {
    for (const e of auditEvents) {
      expect(inAuditGroup(e, "ALL")).toBe(true);
      const groups = (["USER", "SERVICE", "REQUEST", "PROJECT", "SUBSCRIPTION"] as const).filter(
        (g) => inAuditGroup(e, g),
      );
      expect(groups).toHaveLength(1);
    }
  });

  it("links to the record's Admin page and names it in words", () => {
    expect(entityHref({ entityType: "SERVICE", entityId: "svc-1" })).toBe("/admin/services/svc-1");
    expect(entityHref({ entityType: "SUBSCRIPTION", entityId: "sub-1" })).toBe(
      "/admin/subscriptions/sub-1",
    );
    expect(entityHref({ entityType: "SOMETHING_ELSE", entityId: "x" })).toBeNull();
    expect(entityWord("USER")).toBe("Account");
    expect(entityWord("PAYMENT_METHOD")).toBe("Payment method");
  });

  it("never shows raw enum states", () => {
    expect(stateWords("PLATFORM_DISABLED")).toBe("Platform disabled");
    expect(stateWords(null)).toBe("None");
  });

  it("searches action, actor, reason and record id", () => {
    expect(searchAudit(auditEvents, "spam", names).map((e) => e.id)).toEqual(["ae-2"]);
    expect(searchAudit(auditEvents, "ada okafor", names).map((e) => e.id)).toEqual(["ae-3"]);
    expect(searchAudit(auditEvents, "account suspended", names).map((e) => e.id)).toEqual(["ae-2"]);
    expect(searchAudit(auditEvents, "sub-sola", names).map((e) => e.id)).toEqual(["ae-4"]);
    expect(searchAudit(auditEvents, "", names)).toHaveLength(auditEvents.length);
  });
});
