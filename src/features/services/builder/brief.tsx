"use client";

/**
 * Brief Builder (BRF-001–009, docs/06 §57, docs/04 §38). Sections and
 * questions can be added, edited, reordered with Move up / Move down, moved to
 * another section, and previewed. Questions are edited in a side panel on
 * desktop and a full-screen sheet on phones.
 */
import { CornerDownRight, Eye, Pencil } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/layout/page";
import { ConditionalQuestion, QuestionRenderer } from "@/components/brief/questions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ReorderControls } from "@/components/ui/reorder-controls";
import { Textarea } from "@/components/ui/textarea";
import {
  type Answers,
  type AnswerValue,
  type Brief,
  type BriefQuestion,
  type BriefSection,
  isQuestionVisible,
} from "@/lib/domain";
import { moveItem } from "@/lib/collections";
import { newId } from "@/lib/id";
import { simulatedUpload } from "@/features/requests/simulated-upload";
import { errorFor } from "./blockers";
import { QuestionEditor, TYPE_LABEL, allQuestions } from "./brief-question-editor";
import { AddButton, ListEditor } from "./list-editor";
import { BuilderSheet } from "./preview-sheet";
import type { SectionProps } from "./types";

/** What the Client will see, answerable, so conditions can be tried out (SRV-006). */
export function BriefPreview({ brief, onClose }: { brief: Brief; onClose: () => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const questions = allQuestions(brief);
  return (
    <BuilderSheet
      title="Brief preview"
      description="What Clients see. Try answering to check your conditional questions. Nothing is saved."
      onClose={onClose}
    >
      {brief.intro && <p className="text-body text-foreground-secondary">{brief.intro}</p>}
      {brief.sections.map((s) => (
        <section key={s.id} className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h3 className="text-h4 text-foreground">{s.title || "Untitled section"}</h3>
            {s.intro && <p className="text-body-sm text-foreground-secondary">{s.intro}</p>}
          </div>
          {s.questions.map((q) => {
            if (!isQuestionVisible(q, answers)) return null;
            const node = (
              <QuestionRenderer
                question={q}
                value={answers[q.id]}
                onChange={(v: AnswerValue) => setAnswers((a) => ({ ...a, [q.id]: v }))}
                upload={simulatedUpload}
              />
            );
            const source =
              q.condition && questions.find((x) => x.id === q.condition!.sourceQuestionId);
            return (
              <div key={q.id}>
                {source ? (
                  <ConditionalQuestion reason={`Because you answered "${source.label}"`}>
                    {node}
                  </ConditionalQuestion>
                ) : (
                  node
                )}
              </div>
            );
          })}
        </section>
      ))}
    </BuilderSheet>
  );
}

export function BriefSectionEditor({ service, update, blockers }: SectionProps) {
  const brief = service.brief;
  const [editing, setEditing] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const setBrief = (fn: (b: Brief) => Brief) => update((s) => ({ ...s, brief: fn(s.brief) }));
  const setSections = (fn: (list: BriefSection[]) => BriefSection[]) =>
    setBrief((b) => ({ ...b, sections: fn([...b.sections]) }));
  const patchSection = (id: string, fn: (s: BriefSection) => BriefSection) =>
    setSections((list) => list.map((s) => (s.id === id ? fn(s) : s)));
  const patchQuestion = (id: string, q: BriefQuestion) =>
    setSections((list) =>
      list.map((s) => ({ ...s, questions: s.questions.map((x) => (x.id === id ? q : x)) })),
    );
  // Removing a question also clears conditions that pointed at it.
  const removeQuestion = (id: string) =>
    setSections((list) =>
      list.map((s) => ({
        ...s,
        questions: s.questions
          .filter((x) => x.id !== id)
          .map((x) => (x.condition?.sourceQuestionId === id ? { ...x, condition: undefined } : x)),
      })),
    );
  const addQuestion = (sectionId: string) => {
    const id = newId("q");
    patchSection(sectionId, (s) => ({
      ...s,
      questions: [...s.questions, { id, type: "SHORT_TEXT", label: "", required: true }],
    }));
    setEditing(id);
  };

  const editingSection = brief.sections.find((s) => s.questions.some((q) => q.id === editing));
  const editingQuestion = editingSection?.questions.find((q) => q.id === editing);
  const questionCount = allQuestions(brief).length;

  return (
    <>
      <Panel
        title="Brief"
        description="Ask what you need to start well. Keep it short: Clients can save and come back."
        actions={
          questionCount > 0 && (
            <Button variant="secondary" size="sm" onClick={() => setPreviewing(true)}>
              <Eye aria-hidden="true" />
              Preview Brief
            </Button>
          )
        }
      >
        <FormField label="Introduction" optional description="Shown before the first question.">
          <Textarea
            rows={2}
            maxLength={400}
            value={brief.intro ?? ""}
            onChange={(e) => setBrief((b) => ({ ...b, intro: e.target.value || undefined }))}
          />
        </FormField>
        {brief.sections.length === 0 && (
          <p className="text-body-sm text-foreground-secondary">
            A Brief is optional. Add a section to start asking questions.
          </p>
        )}
      </Panel>

      <ListEditor
        items={brief.sections}
        title={(section, si) => section.title || `Section ${si + 1}`}
        className="flex flex-col gap-6"
        aria-label="Brief sections"
        removeLabel="Remove section"
        // Brief sections have no display order: moves keep the list as it is.
        onMove={(si, d) => setSections((list) => moveItem(list, si, d))}
        onRemove={(section) => {
          const ids = section.questions.map((q) => q.id);
          setSections((list) =>
            list
              .filter((s) => s.id !== section.id)
              .map((s) => ({
                ...s,
                questions: s.questions.map((q) =>
                  q.condition && ids.includes(q.condition.sourceQuestionId)
                    ? { ...q, condition: undefined }
                    : q,
                ),
              })),
          );
        }}
        addLabel="Add section"
        addSize="md"
        onAdd={() =>
          setSections((list) => [
            ...list,
            {
              id: newId("bs"),
              title: list.length === 0 ? "About your project" : "",
              questions: [],
            },
          ])
        }
      >
        {(section) => (
          <>
            <FormField label="Section title" required error={errorFor(blockers, section.id)}>
              <Input
                value={section.title}
                maxLength={80}
                onChange={(e) => patchSection(section.id, (s) => ({ ...s, title: e.target.value }))}
              />
            </FormField>
            <FormField label="Section introduction" optional>
              <Input
                value={section.intro ?? ""}
                maxLength={200}
                onChange={(e) =>
                  patchSection(section.id, (s) => ({ ...s, intro: e.target.value || undefined }))
                }
              />
            </FormField>
            {section.questions.length > 0 && (
              <ol className="flex flex-col divide-y divide-border rounded-lg border border-border">
                {section.questions.map((q, qi) => {
                  const problem = errorFor(blockers, q.id);
                  return (
                    <li
                      key={q.id}
                      id={`bq-${q.id}`}
                      className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="text-body-sm font-medium text-foreground">
                          {q.label || "Untitled question"}
                        </span>
                        <span className="flex flex-wrap items-center gap-2">
                          <Badge tone="neutral">{TYPE_LABEL[q.type]}</Badge>
                          <span className="text-caption text-foreground-secondary">
                            {q.required ? "Required" : "Optional"}
                          </span>
                          {q.condition && (
                            <span className="flex items-center gap-1 text-caption text-foreground-secondary">
                              <CornerDownRight aria-hidden="true" className="size-3.5" />
                              Conditional
                            </span>
                          )}
                        </span>
                        {problem && (
                          <span className="text-caption font-medium text-danger">{problem}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 self-end sm:self-auto">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditing(q.id)}
                          aria-label={`Edit ${q.label || "untitled question"}`}
                        >
                          <Pencil aria-hidden="true" />
                          Edit
                        </Button>
                        <ReorderControls
                          name={q.label || "question"}
                          index={qi}
                          count={section.questions.length}
                          onMove={(d) =>
                            patchSection(section.id, (s) => ({
                              ...s,
                              questions: moveItem(s.questions, qi, d),
                            }))
                          }
                          onRemove={() => removeQuestion(q.id)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            <AddButton onClick={() => addQuestion(section.id)}>Add question</AddButton>
          </>
        )}
      </ListEditor>

      {editingQuestion && editingSection && (
        <QuestionEditor
          brief={brief}
          sectionId={editingSection.id}
          question={editingQuestion}
          error={errorFor(blockers, editingQuestion.id)}
          onChange={(q) => patchQuestion(q.id, q)}
          onMoveToSection={(target) =>
            setSections((list) =>
              list.map((s) =>
                s.id === editingSection.id
                  ? { ...s, questions: s.questions.filter((x) => x.id !== editingQuestion.id) }
                  : s.id === target
                    ? { ...s, questions: [...s.questions, editingQuestion] }
                    : s,
              ),
            )
          }
          onClose={() => {
            const id = editing;
            setEditing(null);
            // Return focus to the question's Edit button once the sheet is gone.
            requestAnimationFrame(() =>
              document.querySelector<HTMLButtonElement>(`#bq-${id} button`)?.focus(),
            );
          }}
        />
      )}
      {previewing && <BriefPreview brief={brief} onClose={() => setPreviewing(false)} />}
    </>
  );
}
