import { describe, expect, it } from "vitest";
import { validateBriefAnswers } from "@/lib/domain";
import { services } from "@/lib/fixtures";
import {
  briefFileIds,
  onlyBriefAnswers,
  withFileQuestionsDeferred,
  withoutFileAnswers,
} from "./file-questions";

const brand = services.find((s) => s.id === "svc-brand-identity")!;
const answers = { "q-has-logo": "yes", "q-logo-file": ["asset-1"], "q-name": "Bloom & Co" };

describe("file questions before file storage (D-057)", () => {
  it("makes file questions optional and leaves the rest alone", () => {
    const deferred = withFileQuestionsDeferred(brand);
    const all = (s: typeof brand) => s.brief.sections.flatMap((x) => x.questions);
    expect(all(brand).find((q) => q.id === "q-logo-file")?.required).toBe(true);
    expect(all(deferred).find((q) => q.id === "q-logo-file")?.required).toBe(false);
    expect(
      all(deferred)
        .filter((q) => q.required)
        .map((q) => q.id),
    ).toEqual(
      all(brand)
        .filter((q) => q.required && q.type !== "FILE" && q.type !== "MULTIPLE_FILE")
        .map((q) => q.id),
    );
  });

  it("no longer needs a file to submit, and keeps only answers to the Brief's other questions", () => {
    const deferred = withFileQuestionsDeferred(brand);
    const kept = withoutFileAnswers(deferred.brief, { ...answers, "not-a-question": "x" });
    expect(kept).toEqual({ "q-has-logo": "yes", "q-name": "Bloom & Co" });
    const missing = (b: typeof brand.brief) => validateBriefAnswers(b, kept).map((i) => i.target);
    expect(missing(brand.brief)).toContain("q-logo-file");
    expect(missing(deferred.brief)).not.toContain("q-logo-file");
  });
});

describe("file questions with file storage (D-061)", () => {
  const FILE = "0f8e7a52-3c1b-4d6e-9a2f-5b7c8d9e0a1b";
  const allIds = brand.brief.sections.flatMap((s) => s.questions.map((q) => q.id));

  it("keeps answers to the Brief's own questions, file answers included", () => {
    const kept = onlyBriefAnswers(brand.brief, { ...answers, "not-a-question": "x" });
    expect(kept).toEqual(answers);
  });

  it("links the file ids of file questions the Client saw", () => {
    expect(briefFileIds(brand.brief, { "q-logo-file": [FILE, FILE] }, allIds)).toEqual([FILE]);
    expect(briefFileIds(brand.brief, { "q-logo-file": [FILE] }, [])).toEqual([]);
    expect(briefFileIds(brand.brief, { "q-name": FILE }, allIds)).toEqual([]);
  });

  it("asks for files to be uploaded again when an answer isn't a file id", () => {
    expect(briefFileIds(brand.brief, { "q-logo-file": ["local-1"] }, allIds)).toBeNull();
    expect(briefFileIds(brand.brief, { "q-logo-file": FILE }, allIds)).toBeNull();
  });
});
