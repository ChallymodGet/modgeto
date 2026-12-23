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

describe("Service images in working copies (D-060)", () => {
  const FILE = "33333333-3333-4333-8333-333333333333";
  const withImages = (cover: unknown, sample: unknown, example: unknown): Service => {
    const base = withQuestions;
    return {
      ...base,
      cover: cover as Service["cover"],
      workSamples: [
        {
          id: "ws-1",
          title: "A",
          description: null,
          image: sample as null,
          externalUrl: null,
          displayOrder: 1,
        },
      ],
      brief: {
        ...base.brief,
        sections: [
          {
            id: "s1",
            title: "Look",
            questions: [
              {
                id: "q1",
                type: "VISUAL_SELECTION",
                label: "Style",
                required: true,
                visualExamples: [{ id: "v1", label: "Bold", image: example as undefined }],
              },
            ],
          },
        ],
      },
    };
  };
  const firstExample = (s: Service) => s.brief.sections[0]!.questions[0]!.visualExamples![0]!;

  it("builds every address from the file id, never from the copy", () => {
    process.env.FILES_PUBLIC_URL = "https://files.example/";
    const sent = { assetId: FILE, url: "https://elsewhere.example/track.gif" };
    const s = decodeServiceDoc(encodeServiceDoc(withImages(sent, sent, sent)));
    const expected = { assetId: FILE, url: `https://files.example/images/${FILE}` };
    expect(s.cover).toEqual(expected);
    expect(s.workSamples[0]!.image).toEqual(expected);
    expect(firstExample(s).image).toEqual(expected);
  });

  it("drops anything that isn't a file id", () => {
    const s = decodeServiceDoc(
      encodeServiceDoc(withImages({ assetId: "../x" }, "https://x.example/a.png", { assetId: 7 })),
    );
    expect(s.cover).toBeNull();
    expect(s.workSamples[0]!.image).toBeNull();
    expect(firstExample(s)).toEqual({ id: "v1", label: "Bold" });
  });

  it("keeps file ids when no public address is set, so saving never drops images", () => {
    delete process.env.FILES_PUBLIC_URL;
    const s = decodeServiceDoc(
      encodeServiceDoc(withImages({ assetId: FILE, url: "" }, null, null)),
    );
    expect(s.cover).toEqual({ assetId: FILE, url: "" });
  });

  it("drops the image fields of copies saved before file storage", () => {
    const old = { ...withImages(null, null, null), coverImageUrl: "data:image/png;base64,AAAA" };
    const s = decodeServiceDoc(encodeServiceDoc(old));
    expect("coverImageUrl" in s).toBe(false);
    expect(s.cover).toBeNull();
  });

  it("writes image file ids to the rows", () => {
    process.env.FILES_PUBLIC_URL = "https://files.example";
    const s = decodeServiceDoc(
      encodeServiceDoc(withImages({ assetId: FILE }, { assetId: FILE }, { assetId: FILE })),
    );
    const rows = serviceChildRows(s, serviceIdsFor(SID, CID));
    expect(rows.service_work_samples[0]!.image_asset_id).toBe(FILE);
    expect(rows.brief_visual_examples[0]!.image_asset_id).toBe(FILE);
    delete process.env.FILES_PUBLIC_URL;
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
