import { describe, expect, it } from "vitest";
import { creatives, services } from "@/lib/fixtures";
import type { Service } from "@/types";
import { reviewedFrom, reviewedSchema, sameAsReviewed } from "./reviewed";
import { buildRequestSnapshot } from "./snapshot";

const service = services.find((s) => s.id === "svc-brand-identity")!;
const creative = creatives.find((c) => c.userId === service.creativeId)!;
const selection = { packageId: "pkg-standard", options: { "og-use": ["opt-digital"] } };
const answers = {
  "q-name": "Bloom & Co",
  "q-about": "A florist.",
  "q-stage": "trading",
  "q-has-logo": "no",
  "q-directions": ["wordmark"],
  "q-values": ["bold"],
};

function seen(s: Service) {
  const built = buildRequestSnapshot(s, creative, selection, answers);
  if (!built.ok) throw new Error(built.error.message);
  return reviewedFrom(built.value.price, built.value.terms.version);
}

describe("what the Client reviewed (PRD §29, D-070)", () => {
  const reviewed = seen(service);

  it("is plain, serialisable data the schema accepts", () => {
    expect(reviewedSchema.parse(JSON.parse(JSON.stringify(reviewed)))).toEqual(reviewed);
    expect(reviewed.totalMinor).toMatch(/^\d+$/);
  });

  it("matches when nothing changed", () => {
    expect(sameAsReviewed(reviewed, seen(service))).toBe(true);
  });

  it("differs when the price changed", () => {
    const repriced: Service = {
      ...service,
      packages: service.packages.map((p) =>
        p.id === "pkg-standard" ? { ...p, amountMinor: p.amountMinor + 100n } : p,
      ),
    };
    expect(sameAsReviewed(reviewed, seen(repriced))).toBe(false);
  });

  it("differs when the terms changed", () => {
    const newTerms: Service = {
      ...service,
      terms: { ...service.terms, version: service.terms.version + 1 },
    };
    expect(sameAsReviewed(reviewed, seen(newTerms))).toBe(false);
  });

  it("differs when the commitment changed", () => {
    expect(sameAsReviewed(reviewed, { ...reviewed, commitmentMinor: null })).toBe(false);
  });
});
