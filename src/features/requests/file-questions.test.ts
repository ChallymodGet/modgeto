import { describe, expect, it } from "vitest";
import { validateBriefAnswers } from "@/lib/domain";
import { services } from "@/lib/fixtures";
import { withFileQuestionsDeferred, withoutFileAnswers } from "./file-questions";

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
