/**
 * Brief file questions before file storage (Phase 10, D-057, owner-approved
 * 23 Dec 2026). With real accounts a Client can't upload yet, so file
 * questions become optional, say that uploads open soon, and any file answer
 * is left out of the submission. Sample-data mode keeps the simulated upload.
 */
import type { Answers, Brief, BriefQuestion } from "@/lib/domain";
import type { Service } from "@/types";

export const isFileQuestion = (q: BriefQuestion) => q.type === "FILE" || q.type === "MULTIPLE_FILE";

/** The Service with every Brief file question optional. */
export function withFileQuestionsDeferred(service: Service): Service {
  const has = service.brief.sections.some((s) => s.questions.some(isFileQuestion));
  if (!has) return service;
  return {
    ...service,
    brief: {
      ...service.brief,
      sections: service.brief.sections.map((s) => ({
        ...s,
        questions: s.questions.map((q) => (isFileQuestion(q) ? { ...q, required: false } : q)),
      })),
    },
  };
}

/**
 * Only answers to this Brief's own questions, and none for file questions:
 * what a submission keeps, whatever else the browser sent.
 */
export function withoutFileAnswers(brief: Brief, answers: Answers): Answers {
  const asked = new Set(
    brief.sections.flatMap((s) => s.questions.filter((q) => !isFileQuestion(q)).map((q) => q.id)),
  );
  return Object.fromEntries(Object.entries(answers).filter(([id]) => asked.has(id)));
}
