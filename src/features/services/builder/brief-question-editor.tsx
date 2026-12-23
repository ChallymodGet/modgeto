"use client";

/** The Brief question editor sheet (BRF-001–009, docs/06 §57). */
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, FormFieldset } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ReorderControls } from "@/components/ui/reorder-controls";
import { OptionSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { Brief, BriefQuestion, Choice, QuestionType } from "@/lib/domain";
import { moveItem } from "@/lib/collections";
import { newId } from "@/lib/id";
import { ImageField } from "@/features/files/image-field";
import { cn } from "@/lib/utils";
import { AddButton } from "./list-editor";
import { BuilderSheet } from "./preview-sheet";

export const TYPE_LABEL: Record<QuestionType, string> = {
  SHORT_TEXT: "Short answer",
  LONG_TEXT: "Long answer",
  SINGLE_CHOICE: "One choice",
  MULTIPLE_CHOICE: "Several choices",
  DROPDOWN: "Dropdown",
  NUMBER: "Number",
  URL: "Link",
  FILE: "File upload",
  MULTIPLE_FILE: "Several files",
  VISUAL_SELECTION: "Visual examples",
};
const TYPES = Object.entries(TYPE_LABEL).map(([value, label]) => ({
  value: value as QuestionType,
  label,
}));
const HAS_CHOICES: QuestionType[] = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"];

export const allQuestions = (brief: Brief) => brief.sections.flatMap((s) => s.questions);

/** The answers a condition can match: choices, or visual examples. */
const choicesOf = (q: BriefQuestion | undefined) =>
  (q?.type === "VISUAL_SELECTION" ? q.visualExamples : q?.choices) ?? [];

/** Choices, or visual examples, with Move up / Move down and Remove. */
function ChoicesEditor({
  legend,
  description,
  items,
  onChange,
  itemLabel,
  error,
  withImages = false,
}: {
  legend: string;
  description?: string;
  items: readonly Choice[];
  onChange: (items: Choice[]) => void;
  itemLabel: string;
  error?: string | null;
  /** Visual examples: each may carry the Creative's image (D-060). */
  withImages?: boolean;
}) {
  const patch = (id: string, change: Partial<Choice>) =>
    onChange(items.map((x) => (x.id === id ? { ...x, ...change } : x)));
  const noun = itemLabel.toLowerCase();
  return (
    <FormFieldset legend={legend} description={description} error={error}>
      <ol className="flex flex-col gap-2">
        {items.map((c, i) => (
          <li
            key={c.id}
            className={cn(
              "flex flex-col gap-3",
              withImages && "rounded-lg border border-border p-3",
            )}
          >
            <div className="flex items-end gap-1">
              <FormField label={`${itemLabel} ${i + 1}`} className="min-w-0 flex-1">
                <Input
                  value={c.label}
                  maxLength={120}
                  onChange={(e) => patch(c.id, { label: e.target.value })}
                />
              </FormField>
              <ReorderControls
                name={`${noun} ${i + 1}`}
                index={i}
                count={items.length}
                onMove={(d) => onChange(moveItem(items, i, d))}
                onRemove={() => onChange(items.filter((x) => x.id !== c.id))}
                buttonClassName="mb-1"
              />
            </div>
            {withImages && (
              <ImageField
                kind="BRIEF_VISUAL_EXAMPLE"
                label={`${itemLabel} ${i + 1} image`}
                value={c.image ?? null}
                onChange={(image) => patch(c.id, { image: image ?? undefined })}
              />
            )}
          </li>
        ))}
      </ol>
      <AddButton onClick={() => onChange([...items, { id: newId("c"), label: "" }])}>
        Add {noun}
      </AddButton>
    </FormFieldset>
  );
}

/** The question editor sheet. Changes apply as they're typed and autosave. */
export function QuestionEditor({
  brief,
  sectionId,
  question: q,
  error,
  onChange,
  onMoveToSection,
  onClose,
}: {
  brief: Brief;
  sectionId: string;
  question: BriefQuestion;
  error: string | null;
  onChange: (q: BriefQuestion) => void;
  onMoveToSection: (sectionId: string) => void;
  onClose: () => void;
}) {
  const set = (change: Partial<BriefQuestion>) => onChange({ ...q, ...change });
  const questions = allQuestions(brief);
  const position = questions.findIndex((x) => x.id === q.id);
  // One-level conditions only (BRF-005): earlier, unconditional questions with choices.
  const sources = questions
    .slice(0, Math.max(position, 0))
    .filter(
      (x) =>
        !x.condition &&
        (HAS_CHOICES.includes(x.type) || x.type === "VISUAL_SELECTION") &&
        choicesOf(x).length > 0,
    );
  const sourceChoices = choicesOf(sources.find((x) => x.id === q.condition?.sourceQuestionId));
  const conditionOn = (source: BriefQuestion) => ({
    sourceQuestionId: source.id,
    equals: choicesOf(source)[0]?.id ?? "",
  });

  return (
    <BuilderSheet
      title={q.label || "New question"}
      description="Changes save as you type."
      onClose={onClose}
      bodyClassName="flex flex-col gap-5"
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <FormField label="Question" required error={error}>
        <Input
          value={q.label}
          maxLength={160}
          autoFocus={!q.label}
          onChange={(e) => set({ label: e.target.value })}
        />
      </FormField>
      <FormField label="Answer type">
        <OptionSelect
          items={TYPES}
          value={q.type}
          onValueChange={(type) =>
            set({
              type,
              choices: HAS_CHOICES.includes(type)
                ? q.choices?.length
                  ? q.choices
                  : [
                      { id: newId("c"), label: "" },
                      { id: newId("c"), label: "" },
                    ]
                : undefined,
              visualExamples:
                type === "VISUAL_SELECTION"
                  ? q.visualExamples?.length
                    ? q.visualExamples
                    : [{ id: newId("v"), label: "" }]
                  : undefined,
              allowMultiple: type === "VISUAL_SELECTION" ? (q.allowMultiple ?? false) : undefined,
            })
          }
        />
      </FormField>
      <FormField label="Description" optional description="Shown under the question.">
        <Textarea
          rows={2}
          maxLength={300}
          value={q.description ?? ""}
          onChange={(e) => set({ description: e.target.value || undefined })}
        />
      </FormField>
      <FormField label="Example or guidance" optional description="For example: Bloom & Co.">
        <Input
          value={q.guidance ?? ""}
          maxLength={160}
          onChange={(e) => set({ guidance: e.target.value || undefined })}
        />
      </FormField>
      {HAS_CHOICES.includes(q.type) && (
        <ChoicesEditor
          legend="Choices"
          itemLabel="Choice"
          items={q.choices ?? []}
          onChange={(choices) => set({ choices })}
        />
      )}
      {q.type === "VISUAL_SELECTION" && (
        <>
          <ChoicesEditor
            legend="Visual examples"
            description="Add an image to each example, and describe it so every Client can choose, including screen reader users."
            itemLabel="Example"
            withImages
            items={q.visualExamples ?? []}
            onChange={(visualExamples) => set({ visualExamples })}
          />
          <FormField label="Clients can choose more than one" orientation="horizontal">
            <Switch
              checked={q.allowMultiple ?? false}
              onCheckedChange={(on) => set({ allowMultiple: on })}
            />
          </FormField>
        </>
      )}
      <FormField
        label="Clients must answer"
        description="Optional questions are marked for the Client."
        orientation="horizontal"
      >
        <Switch checked={q.required} onCheckedChange={(on) => set({ required: on })} />
      </FormField>

      <FormFieldset
        legend="Show this question"
        description="Ask it only when the Client gave a particular answer earlier."
      >
        <FormField label="Only show when" orientation="horizontal">
          <Checkbox
            checked={Boolean(q.condition)}
            disabled={sources.length === 0}
            onCheckedChange={(on) =>
              set({ condition: on && sources[0] ? conditionOn(sources[0]) : undefined })
            }
          />
        </FormField>
        {sources.length === 0 && (
          <p className="text-body-sm text-foreground-muted">
            Add a choice question before this one to make it conditional.
          </p>
        )}
        {q.condition && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Earlier question">
              <OptionSelect
                items={sources.map((x) => ({ value: x.id, label: x.label || "Untitled" }))}
                value={q.condition.sourceQuestionId}
                onValueChange={(v) =>
                  set({ condition: conditionOn(sources.find((x) => x.id === v)!) })
                }
              />
            </FormField>
            <FormField label="Answer is">
              <OptionSelect
                items={sourceChoices.map((c) => ({ value: c.id, label: c.label || "Untitled" }))}
                value={q.condition.equals}
                onValueChange={(equals) => set({ condition: { ...q.condition!, equals } })}
              />
            </FormField>
          </div>
        )}
      </FormFieldset>

      {brief.sections.length > 1 && (
        <FormField label="Section" description="Move this question to another section.">
          <OptionSelect
            items={brief.sections.map((s) => ({
              value: s.id,
              label: s.title || "Untitled section",
            }))}
            value={sectionId}
            onValueChange={onMoveToSection}
          />
        </FormField>
      )}
    </BuilderSheet>
  );
}
