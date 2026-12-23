/**
 * A submitted Brief, read-only (BRF-008). Shows the questions the Client
 * actually saw, in order, with their answers in words. Used by Review and
 * by both sides of a Request.
 */
import NextLink from "next/link";
import type { AnswerValue, BriefQuestion } from "@/lib/domain";
import { FileList } from "@/components/request/file-list";
import { cn } from "@/lib/utils";
import type { BriefSnapshot } from "@/types";

/** An answer in words, or null when it was left blank. */
export function answerText(
  q: BriefQuestion,
  value: AnswerValue | undefined,
  files: Record<string, { name: string }> = {},
): string | null {
  if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0))
    return null;
  const label = (id: string) =>
    [...(q.choices ?? []), ...(q.visualExamples ?? [])].find((c) => c.id === id)?.label ?? id;
  switch (q.type) {
    case "SINGLE_CHOICE":
    case "DROPDOWN":
      return label(String(value));
    case "MULTIPLE_CHOICE":
    case "VISUAL_SELECTION":
      return (value as string[]).map(label).join(", ");
    case "FILE":
    case "MULTIPLE_FILE":
      return (value as string[]).map((id) => files[id]?.name ?? "Uploaded file").join(", ");
    default:
      return String(value);
  }
}

const isFileAnswer = (q: BriefQuestion) => q.type === "FILE" || q.type === "MULTIPLE_FILE";

/** Review-before-submit mode: an Edit link per section and unanswered required questions flagged. */
type ReviewOptions = {
  sectionHref: (sectionId: string) => string;
  /** Names of files uploaded in this browser, by asset id. */
  files?: Record<string, { name: string }>;
};

const STYLES = {
  submitted: {
    list: "flex flex-col gap-6",
    section: "flex flex-col gap-3",
    dl: "flex flex-col divide-y divide-border",
    row: "flex flex-col gap-1 py-3",
    dt: "text-body-sm text-foreground-secondary",
  },
  review: {
    list: "flex flex-col gap-5",
    section: "flex flex-col gap-2",
    dl: "flex flex-col divide-y divide-border rounded-md border border-border",
    row: "flex flex-col gap-0.5 px-4 py-3",
    dt: "text-caption text-foreground-secondary",
  },
};

export function BriefAnswers({
  snapshot,
  headingLevel: Heading = "h3",
  review,
}: {
  snapshot: BriefSnapshot;
  headingLevel?: "h3" | "h4";
  review?: ReviewOptions;
}) {
  const styles = review ? STYLES.review : STYLES.submitted;
  const visible = new Set(snapshot.visibleQuestionIds);
  const sections = snapshot.brief.sections
    .map((s) => ({ ...s, questions: s.questions.filter((q) => visible.has(q.id)) }))
    // Review lists every section so each keeps its Edit link.
    .filter((s) => review || s.questions.length > 0);
  if (sections.length === 0) {
    return <p className="text-body-sm text-foreground-secondary">This Service has no Brief.</p>;
  }
  return (
    <div className={styles.list}>
      {sections.map((s) => {
        const rows = (
          <dl className={styles.dl}>
            {s.questions.map((q) => {
              const text = answerText(q, snapshot.answers[q.id], review?.files);
              return (
                <div key={q.id} className={styles.row}>
                  <dt className={styles.dt}>{q.label}</dt>
                  {review ? (
                    <dd
                      className={cn(
                        "text-body-sm whitespace-pre-line",
                        !text && q.required
                          ? "font-medium text-danger-text"
                          : text
                            ? "text-foreground"
                            : "text-foreground-muted",
                      )}
                    >
                      {text ?? (q.required ? "Not answered yet" : "Not answered")}
                    </dd>
                  ) : text && isFileAnswer(q) ? (
                    <dd>
                      <FileList ids={snapshot.answers[q.id] as string[]} />
                    </dd>
                  ) : (
                    <dd
                      className={
                        text
                          ? "text-body-sm whitespace-pre-line text-foreground"
                          : "text-body-sm text-foreground-muted italic"
                      }
                    >
                      {text ?? "Not answered"}
                    </dd>
                  )}
                </div>
              );
            })}
          </dl>
        );
        return review ? (
          <div key={s.id} className={styles.section}>
            <div className="flex items-center justify-between gap-3">
              <Heading className="text-label text-foreground">{s.title}</Heading>
              <NextLink
                href={review.sectionHref(s.id)}
                className="rounded-sm text-caption text-primary-text underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
              >
                Edit<span className="sr-only"> {s.title}</span>
              </NextLink>
            </div>
            {rows}
          </div>
        ) : (
          <section key={s.id} className={styles.section}>
            <Heading className="text-label text-foreground">{s.title}</Heading>
            {rows}
          </section>
        );
      })}
    </div>
  );
}
