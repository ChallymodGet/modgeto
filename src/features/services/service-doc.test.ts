import { describe, expect, it } from "vitest";
import { SERVICE_CHILD_TABLES, serviceChildRows } from "@/lib/db/service-rows";
import { services } from "@/lib/fixtures";
import type { Service } from "@/types";
import {
  decodeServiceDoc,
  encodeServiceDoc,
  serviceDocSchema,
  serviceIdsFor,
  withFreshChildIds,
} from "./service-doc";

const SID = "11111111-1111-4111-8111-111111111111";
const CID = "22222222-2222-4222-8222-222222222222";
const withQuestions = services.find((s) => s.brief.sections.some((x) => x.questions.length > 0))!;

describe("Service working copies (D-056)", () => {
  it("keeps money exact through JSON", () => {
    const s = services[0]!;
    const back = decodeServiceDoc(JSON.parse(JSON.stringify(encodeServiceDoc(s))));
    expect(back).toEqual(s);
  });

  it("accepts a Builder copy and refuses something else", () => {
    expect(serviceDocSchema.safeParse(encodeServiceDoc(services[0]!)).success).toBe(true);
    expect(serviceDocSchema.safeParse({ name: "x" }).success).toBe(false);
  });
});

describe("Service row ids", () => {
  const ids = serviceIdsFor(SID, CID);

  it("keeps ids already in the tables and gives Builder ids a fixed UUID", () => {
    const uuid = "33333333-3333-4333-8333-333333333333";
    expect(ids.child(uuid)).toBe(uuid);
    expect(ids.child("pkg-1")).toBe(ids.child("pkg-1"));
    expect(ids.child("pkg-1")).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids.child("pkg-1")).not.toBe(serviceIdsFor(CID, CID).child("pkg-1"));
  });

  it("produces rows that all belong to the Service", () => {
    const rows = serviceChildRows(withQuestions, ids);
    for (const t of SERVICE_CHILD_TABLES) {
      for (const r of rows[t]) expect(r.service_id).toBe(SID);
    }
    // A condition points at a choice row that exists.
    const choices = new Set(rows.brief_question_choices.map((c) => c.id));
    for (const q of rows.brief_questions) {
      if (q.condition_equals) expect(choices.has(q.condition_equals as string)).toBe(true);
    }
  });
});

describe("Duplicating a Service", () => {
  it("gives stored ids new values and keeps references in step", () => {
    const stored = decodeServiceDoc(
      JSON.parse(
        JSON.stringify(encodeServiceDoc(withQuestions), (_, v) =>
          typeof v === "string" && /^(pkg|ao|q|c|sec|dl|del|ch|og|op|ws|qr|ve)-/.test(v)
            ? serviceIdsFor(SID, CID).child(v)
            : v,
        ),
      ),
    ) as Service;
    const copy = withFreshChildIds(stored);
    const oldIds = new Set(stored.packages.map((p) => p.id));
    expect(copy.packages.every((p) => !oldIds.has(p.id))).toBe(true);
    expect(copy.paymentMethodIds).toEqual(stored.paymentMethodIds);
    expect(copy.categoryId).toBe(stored.categoryId);
    const rows = serviceChildRows(copy, serviceIdsFor(SID, CID));
    const packages = new Set(rows.service_packages.map((p) => p.id));
    for (const d of rows.service_deliverables) {
      if (d.package_id) expect(packages.has(d.package_id as string)).toBe(true);
    }
  });
});
