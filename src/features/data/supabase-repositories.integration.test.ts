/**
 * Reads the seeded local database through the Supabase repository and checks it
 * returns exactly what the fixtures hold, as a visitor would see it. Needs local
 * Supabase with the seed (`pnpm db:reset`) and NEXT_PUBLIC_SUPABASE_URL /
 * NEXT_PUBLIC_SUPABASE_ANON_KEY set (values from `pnpm exec supabase status`);
 * skipped otherwise. Suspended Creatives are covered by the pgTAP tests.
 */
import { describe, expect, it } from "vitest";
import { fixtureUuid, serviceKey } from "@/lib/db/seed-from-fixtures";
import * as data from "@/lib/fixtures";
import type { CreativeProfile, Service } from "@/types";
import { fixtureRepositories as fixtures } from "./fixture-repositories";
import { createSupabaseRepositories } from "./supabase-repositories";

const configured =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const u = fixtureUuid;

/** The fixture Creative with database ids, as the public sees it. */
function publicCreative(c: CreativeProfile): CreativeProfile {
  return {
    ...c,
    userId: u(c.userId),
    selectedFreeServiceId: c.selectedFreeServiceId && u(c.selectedFreeServiceId),
    links: c.links.map((l) => ({ ...l, id: u(l.id) })),
  };
}

/** The fixture Service with database ids, as the public sees it. */
function publicService(s: Service): Service {
  const k = (...ids: string[]) => u(serviceKey(s.id, ...ids));
  const byId = <T extends { id: string }>(x: T) => ({ ...x, id: k(x.id) });
  return {
    ...s,
    id: u(s.id),
    creativeId: u(s.creativeId),
    categoryId: s.categoryId && u(s.categoryId),
    packages: s.packages.map((p) => ({
      ...byId(p),
      eligibleAddOnIds: p.eligibleAddOnIds?.map((a) => k(a)),
    })),
    deliverables: s.deliverables.map((d) => ({
      ...byId(d),
      packageId: d.packageId && k(d.packageId),
    })),
    quantityRules: s.quantityRules.map(byId),
    addOns: s.addOns.map(byId),
    optionGroups: s.optionGroups.map((g) => ({ ...byId(g), options: g.options.map(byId) })),
    deliveryOptions: s.deliveryOptions.map(byId),
    dependencies: s.dependencies
      .map((d) => ({
        prerequisite: { ...d.prerequisite, id: k(d.prerequisite.id) },
        dependent: { ...d.dependent, id: k(d.dependent.id) },
      }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    charges: s.charges.map(byId),
    brief: {
      ...s.brief,
      sections: s.brief.sections.map((sec) => ({
        ...byId(sec),
        questions: sec.questions.map((q) => ({
          ...byId(q),
          choices: q.choices?.map((c) => ({ ...c, id: k(q.id, c.id) })),
          visualExamples: q.visualExamples?.map((v) => ({ ...v, id: k(q.id, v.id) })),
          allowMultiple: q.type === "VISUAL_SELECTION" ? (q.allowMultiple ?? false) : undefined,
          condition: q.condition && {
            sourceQuestionId: k(q.condition.sourceQuestionId),
            equals: k(q.condition.sourceQuestionId, q.condition.equals),
          },
        })),
      })),
    },
    // Private to the Creative (PAY-003); images arrive with file storage (Phase 10).
    paymentMethodIds: [],
    coverImageUrl: null,
    workSamples: s.workSamples.map((w) => ({ ...byId(w), imageUrl: null })),
  };
}

const sortDependencies = (s: Service): Service => ({
  ...s,
  dependencies: [...s.dependencies].sort((a, b) =>
    JSON.stringify(a).localeCompare(JSON.stringify(b)),
  ),
});

describe.skipIf(!configured)("Supabase public reads match the fixtures", () => {
  const db = configured ? createSupabaseRepositories() : null;

  it.each(data.creatives.map((c) => c.username))("profile and Services of %s", async (name) => {
    const expected = await fixtures.creatives.getPublicByUsername(name);
    const actual = await db!.creatives.getPublicByUsername(name.toUpperCase());
    if (!expected) return expect(actual).toBeNull();
    expect(actual).toEqual({
      creative: publicCreative(expected.creative),
      accountStatus: expected.accountStatus,
    });

    const services = await db!.services.listPublicByCreative(u(expected.creative.userId));
    const fixtureServices = await fixtures.services.listPublicByCreative(expected.creative.userId);
    expect(services.map(sortDependencies)).toEqual(fixtureServices.map(publicService));
  });

  it("finds a public Service by slug and by id, with no payment methods for visitors", async () => {
    const service = data.services.find(
      (s) => s.lifecycle === "PUBLISHED" && s.paymentMethodIds.length,
    )!;
    const bySlug = await db!.services.getBySlug(u(service.creativeId), service.slug);
    expect(bySlug && sortDependencies(bySlug)).toEqual(publicService(service));
    expect(bySlug?.paymentMethodIds).toEqual([]);
    expect(await db!.services.getById(u(service.id))).toEqual(bySlug);
  });

  it("shows visitors no Draft, Archived or moderated Service", async () => {
    const hidden = data.services.filter(
      (s) => !["PUBLISHED", "UNAVAILABLE"].includes(s.lifecycle) || s.moderation !== "NORMAL",
    );
    expect(hidden.length).toBeGreaterThan(0);
    for (const s of hidden) {
      expect(await db!.services.getBySlug(u(s.creativeId), s.slug), s.slug).toBeNull();
    }
  });

  it("returns nothing for an unknown username", async () => {
    expect(await db!.creatives.getPublicByUsername("nobody-here")).toBeNull();
  });
});
