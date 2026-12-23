"use client";

/** Work Samples (optional): evidence of previous work on the Service page. */
import { Panel } from "@/components/layout/page";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { newId } from "@/lib/id";
import { ImageField } from "@/features/files/image-field";
import { ExternalLinkField } from "./fields";
import { ListEditor, useListField } from "./list-editor";
import type { SectionProps } from "./types";

export function WorkSamplesSection({ service, update }: SectionProps) {
  const samples = useListField(update, "workSamples", { renumber: true });
  return (
    <Panel
      title="Work samples"
      description="Optional. Two to four strong examples help Clients decide."
    >
      <ListEditor
        items={service.workSamples}
        title={(w) => w.title}
        onMove={samples.move}
        onRemove={(w) => samples.remove(w.id)}
        addLabel="Add work sample"
        onAdd={() =>
          samples.add((list) => ({
            id: newId("ws"),
            title: "",
            description: null,
            image: null,
            externalUrl: null,
            displayOrder: list.length + 1,
          }))
        }
      >
        {(w) => (
          <>
            <FormField label="Title" required>
              <Input
                value={w.title}
                maxLength={80}
                onChange={(e) => samples.patch(w.id, { title: e.target.value })}
              />
            </FormField>
            <FormField label="Description" optional>
              <Textarea
                rows={2}
                maxLength={240}
                value={w.description ?? ""}
                onChange={(e) => samples.patch(w.id, { description: e.target.value || null })}
              />
            </FormField>
            <ExternalLinkField
              label="Link to the work"
              value={w.externalUrl}
              onChange={(externalUrl) => samples.patch(w.id, { externalUrl })}
            />
            <ImageField
              kind="WORK_SAMPLE"
              label="Image"
              description="JPG, PNG, WebP or GIF."
              value={w.image}
              onChange={(image) => samples.patch(w.id, { image })}
            />
          </>
        )}
      </ListEditor>
    </Panel>
  );
}
