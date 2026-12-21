"use client";

/** Scope (SRV-017, D-036): the deliverables that become the agreed scope. */
import { Panel } from "@/components/layout/page";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { newId } from "@/lib/id";
import { BlockerMessage } from "./blockers";
import { ListEditor, useListField } from "./list-editor";
import type { SectionProps } from "./types";

export function ScopeSection({ service, update, blockers }: SectionProps) {
  const deliverables = useListField(update, "deliverables", { renumber: true });
  const packages = service.packages;
  const packageItems = [
    { value: "ALL", label: "Every package" },
    ...packages.map((p) => ({ value: p.id, label: p.name || "Untitled package" })),
  ];

  return (
    <Panel
      title="Deliverables"
      description={
        service.pricingMode === "CUSTOM_QUOTE"
          ? "Optional for a custom quote: you'll set the scope in your proposal. Listing typical deliverables helps Clients."
          : "What the Client receives. Be specific: these become the agreed scope."
      }
    >
      <BlockerMessage blockers={blockers} code="DELIVERABLES_REQUIRED" />
      <ListEditor
        items={service.deliverables}
        title={(d) => d.name}
        onMove={deliverables.move}
        onRemove={(d) => deliverables.remove(d.id)}
        addLabel="Add deliverable"
        onAdd={() =>
          deliverables.add((list) => ({
            id: newId("d"),
            packageId: null,
            name: "",
            description: null,
            displayOrder: list.length + 1,
          }))
        }
      >
        {(d) => (
          <>
            <FormField label="Deliverable" required>
              <Input
                value={d.name}
                maxLength={80}
                placeholder="For example, primary logo and variations"
                onChange={(e) => deliverables.patch(d.id, { name: e.target.value })}
              />
            </FormField>
            <FormField label="Details" optional>
              <Textarea
                rows={2}
                maxLength={240}
                value={d.description ?? ""}
                onChange={(e) => deliverables.patch(d.id, { description: e.target.value || null })}
              />
            </FormField>
            {service.pricingMode === "PACKAGE" && packages.length > 0 && (
              <FormField label="Included in">
                <OptionSelect
                  items={packageItems}
                  value={d.packageId ?? "ALL"}
                  triggerClassName="sm:max-w-sm"
                  onValueChange={(v) =>
                    deliverables.patch(d.id, { packageId: v === "ALL" ? null : v })
                  }
                />
              </FormField>
            )}
          </>
        )}
      </ListEditor>
    </Panel>
  );
}
