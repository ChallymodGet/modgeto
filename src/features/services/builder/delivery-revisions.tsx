"use client";

/** Delivery and Revisions (SRV-022, SRV-023). */
import { Panel } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { moveItem } from "@/lib/collections";
import { newId } from "@/lib/id";
import { codeError, errorFor } from "./blockers";
import { ModifierField, MoneyField, RevisionsField, TurnaroundField } from "./fields";
import { ListEditor, useListField } from "./list-editor";
import type { SectionProps } from "./types";

export function DeliveryRevisionsSection({ service, update, blockers }: SectionProps) {
  const standard = service.deliveryOptions.find((d) => d.isStandard);
  const faster = service.deliveryOptions.filter((d) => !d.isStandard);
  const options = useListField(update, "deliveryOptions");

  return (
    <>
      <Panel
        title="Delivery"
        description={
          service.pricingMode === "PACKAGE"
            ? "Your usual turnaround. Each package also has its own, set in Pricing."
            : "Your usual turnaround, and faster options Clients can pay more for."
        }
      >
        {standard ? (
          <TurnaroundField
            label="Standard turnaround"
            value={standard.turnaround}
            onChange={(turnaround) => options.patch(standard.id, { turnaround })}
            error={codeError(blockers, "TURNAROUND_REQUIRED")}
          />
        ) : (
          <Button
            variant="secondary"
            className="self-start"
            onClick={() =>
              options.set((list) => [
                {
                  id: newId("dl"),
                  label: "Standard",
                  isStandard: true,
                  modifier: null,
                  turnaround: { value: 0, unit: "BUSINESS_DAYS" },
                },
                ...list,
              ])
            }
          >
            Set a standard turnaround
          </Button>
        )}
        <ListEditor
          items={faster}
          title={(d) => d.label}
          // Faster options move among themselves; the standard option stays first.
          onMove={(i, delta) =>
            options.set((list) => [
              ...list.filter((x) => x.isStandard),
              ...moveItem(
                list.filter((x) => !x.isStandard),
                i,
                delta,
              ),
            ])
          }
          onRemove={(d) => options.remove(d.id)}
          addLabel="Add faster option"
          onAdd={
            faster.length < 2
              ? () =>
                  options.add(() => ({
                    id: newId("dl"),
                    label: faster.some((f) => f.label === "Priority") ? "Rush" : "Priority",
                    isStandard: false,
                    modifier: { kind: "PERCENT", bps: 2_500 },
                    turnaround: { value: 1, unit: "WEEKS" },
                  }))
              : undefined
          }
        >
          {(d) => (
            <>
              <FormField label="Option name" required>
                <Input
                  value={d.label}
                  maxLength={30}
                  onChange={(e) => options.patch(d.id, { label: e.target.value })}
                />
              </FormField>
              <TurnaroundField
                label="Turnaround"
                value={d.turnaround}
                onChange={(turnaround) => options.patch(d.id, { turnaround })}
              />
              <ModifierField
                label="Extra cost"
                currency={service.currency}
                value={d.modifier}
                error={errorFor(blockers, d.id)}
                onChange={(modifier) => options.patch(d.id, { modifier })}
              />
            </>
          )}
        </ListEditor>
      </Panel>
      <Panel
        title="Revisions"
        description="How many rounds of changes are included. Shown to Clients before they submit."
      >
        <RevisionsField
          label="Included revisions"
          value={service.revisions.policy}
          error={codeError(blockers, "INVALID_REVISIONS")}
          onChange={(policy) => update((s) => ({ ...s, revisions: { ...s.revisions, policy } }))}
        />
        {service.revisions.policy.kind !== "UNLIMITED" && (
          <MoneyField
            label="Price per extra revision"
            optional
            className="sm:max-w-sm"
            description="Leave empty to agree extra revisions case by case."
            currency={service.currency}
            value={service.revisions.additionalRevisionAmountMinor}
            onChange={(v) =>
              update((s) => ({
                ...s,
                revisions: { ...s.revisions, additionalRevisionAmountMinor: v },
              }))
            }
          />
        )}
      </Panel>
    </>
  );
}
