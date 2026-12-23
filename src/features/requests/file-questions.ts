/**
 * Brief file questions. With file storage (Phase 10b, D-061) file answers are
 * file ids, linked to the Request at submission. Where storage isn't set up,
 * file questions become optional, say that uploads open soon, and any file
 * answer is left out (D-057). Sample-data mode keeps the simulated upload.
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

/**
 * Only answers to this Brief's own questions: what a submission keeps,
 * whatever else the browser sent.
 */
export function onlyBriefAnswers(brief: Brief, answers: Answers): Answers {
  const asked = new Set(brief.sections.flatMap((s) => s.questions.map((q) => q.id)));
  return Object.fromEntries(Object.entries(answers).filter(([id]) => asked.has(id)));
}

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The file ids a submitted Brief links to its Request: answers to the file
 * questions the Client saw. Null when an answer isn't a list of file ids
 * (e.g. left over from before file storage), so it must be uploaded again.
 */
export function briefFileIds(
  brief: Brief,
  answers: Answers,
  visibleQuestionIds: readonly string[],
): string[] | null {
  const visible = new Set(visibleQuestionIds);
  const ids: string[] = [];
  for (const q of brief.sections.flatMap((s) => s.questions)) {
    if (!isFileQuestion(q) || !visible.has(q.id) || answers[q.id] === undefined) continue;
    const value = answers[q.id];
    if (!Array.isArray(value) || !value.every((v) => typeof v === "string" && FILE_ID.test(v))) {
      return null;
    }
    ids.push(...value);
  }
  return [...new Set(ids)];
}
