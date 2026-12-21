"use client";

/** Pricing sub-editors: packages, units and additional charges (PRC-001–006, SRV-020). */
import { Trash2 } from "lucide-react";
import { Panel } from "@/components/layout/page";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, FormFieldset } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { newId } from "@/lib/id";
import type { ServicePackage } from "@/types";
import { errorFor } from "./blockers";
import { ModifierField, MoneyField, RevisionsField, TurnaroundField } from "./fields";
import { AddButton, ListEditor, useListField } from "./list-editor";
import type { SectionProps } from "./types";

export function PackagesEditor({ service, update, blockers }: SectionProps) {
  const packages = useListField(update, "packages", { renumber: true });
  // Every package write renumbers, as moves and removals do.
  const patch = (id: string, change: Partial<ServicePackage>) =>
    packages.set((list) => list.map((p) => (p.id === id ? { ...p, ...change } : p)));

  return (
    <Panel
      title="Packages"
      description="Most Creatives offer two or three. Mark one as recommended to guide the Client."
    >
      <ListEditor
        items={service.packages}
        title={(p) => p.name}
        onMove={packages.move}
        onRemove={(p) =>
          packages.remove(p.id, (s) => ({
            ...s,
            // Package-only deliverables and dependencies go with the package.
            deliverables: s.deliverables.filter((d) => d.packageId !== p.id),
            dependencies: s.dependencies.filter(
              (d) => !(d.prerequisite.type === "PACKAGE" && d.prerequisite.id === p.id),
            ),
          }))
        }
        addLabel="Add package"
        onAdd={() =>
          packages.set((list) => [
            ...list,
            {
              id: newId("pkg"),
              name:
                ["Essential", "Standard", "Complete"][list.length] ?? `Package ${list.length + 1}`,
              description: null,
              amountMinor: 0n,
              recommended: false,
              turnaround: { value: 2, unit: "WEEKS" },
              revisions: { kind: "FIXED", count: 2 },
              displayOrder: list.length + 1,
            },
          ])
        }
      >
        {(p) => (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Package name" required>
                <Input
                  value={p.name}
                  maxLength={40}
                  onChange={(e) => patch(p.id, { name: e.target.value })}
                />
              </FormField>
              <MoneyField
                label="Price"
                currency={service.currency}
                value={p.amountMinor || null}
                onChange={(v) => patch(p.id, { amountMinor: v ?? 0n })}
                error={errorFor(blockers, p.id)}
              />
            </div>
            <FormField label="What's included" optional>
              <Textarea
                rows={2}
                maxLength={240}
                value={p.description ?? ""}
                onChange={(e) => patch(p.id, { description: e.target.value || null })}
              />
            </FormField>
            <TurnaroundField
              label="Turnaround"
              value={p.turnaround}
              onChange={(turnaround) => patch(p.id, { turnaround })}
            />
            <RevisionsField
              label="Revisions"
              value={p.revisions}
              onChange={(revisions) => patch(p.id, { revisions })}
            />
            {service.addOns.length > 0 && (
              <FormFieldset
                legend="Add-ons offered with this package"
                description="Clients choosing this package only see the add-ons you tick."
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  {service.addOns.map((a) => (
                    <FormField
                      key={a.id}
                      label={a.name || "Untitled add-on"}
                      orientation="horizontal"
                    >
                      <Checkbox
                        checked={!p.eligibleAddOnIds || p.eligibleAddOnIds.includes(a.id)}
                        onCheckedChange={(on) => {
                          const current = p.eligibleAddOnIds ?? service.addOns.map((x) => x.id);
                          const next = on
                            ? [...current, a.id]
                            : current.filter((id) => id !== a.id);
                          patch(p.id, {
                            eligibleAddOnIds:
                              next.length === service.addOns.length ? undefined : next,
                          });
                        }}
                      />
                    </FormField>
                  ))}
                </div>
              </FormFieldset>
            )}
            <FormField
              label="Recommended package"
              description="Highlighted to Clients. Only one package can be recommended."
              orientation="horizontal"
            >
              <Switch
                checked={p.recommended}
                onCheckedChange={(on) =>
                  packages.set((list) =>
                    list.map((x) => ({
                      ...x,
                      recommended: x.id === p.id ? on : on ? false : x.recommended,
                    })),
                  )
                }
              />
            </FormField>
          </>
        )}
      </ListEditor>
    </Panel>
  );
}

export function UnitsEditor({ service, update, blockers }: SectionProps) {
  const required = service.pricingMode === "QUANTITY";
  // Units have no display order: moves keep the list as it is.
  const rules = useListField(update, "quantityRules");
  return (
    <Panel
      title={required ? "Units" : "Extra units"}
      description={
        required
          ? "What the Client is choosing a number of, and the price for each."
          : "Optional. Let Clients add more of something, such as extra logo concepts."
      }
    >
      <ListEditor
        items={service.quantityRules}
        title={(r) => r.unitName}
        onMove={rules.move}
        onRemove={(r) => rules.remove(r.id)}
        addLabel={required ? "Add unit" : "Add extra unit"}
        onAdd={() =>
          rules.add(() => ({
            id: newId("qr"),
            unitName: "",
            unitAmountMinor: 0n,
            minimum: required ? 1 : 0,
            defaultQuantity: required ? 1 : 0,
          }))
        }
      >
        {(r) => (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Unit name" required description="For example, social post.">
                <Input
                  value={r.unitName}
                  maxLength={40}
                  onChange={(e) => rules.patch(r.id, { unitName: e.target.value })}
                />
              </FormField>
              <MoneyField
                label="Price per unit"
                currency={service.currency}
                value={r.unitAmountMinor || null}
                onChange={(v) => rules.patch(r.id, { unitAmountMinor: v ?? 0n })}
                error={errorFor(blockers, r.id)}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="Minimum">
                <NumberInput
                  min={0}
                  value={r.minimum}
                  onValueChange={(v) => rules.patch(r.id, { minimum: v ?? 0 })}
                />
              </FormField>
              <FormField label="Maximum" optional>
                <NumberInput
                  min={0}
                  value={r.maximum ?? null}
                  onValueChange={(v) => rules.patch(r.id, { maximum: v ?? undefined })}
                />
              </FormField>
              <FormField label="Starts at">
                <NumberInput
                  min={0}
                  value={r.defaultQuantity}
                  onValueChange={(v) => rules.patch(r.id, { defaultQuantity: v ?? 0 })}
                />
              </FormField>
            </div>
          </>
        )}
      </ListEditor>
    </Panel>
  );
}

export function ChargesEditor({ service, update, blockers }: SectionProps) {
  const charges = useListField(update, "charges");
  return (
    <Panel
      title="Additional charges"
      description="Optional. Charges such as VAT, shown separately in the Client's price."
    >
      {service.charges.length > 0 && (
        <ul className="flex flex-col gap-4">
          {service.charges.map((c) => (
            <li key={c.id} className="flex flex-col gap-4 rounded-lg border border-border p-4">
              <div className="flex items-end gap-2">
                <FormField label="Charge name" className="flex-1">
                  <Input
                    value={c.label}
                    maxLength={40}
                    placeholder="For example, VAT"
                    onChange={(e) => charges.patch(c.id, { label: e.target.value })}
                  />
                </FormField>
                <IconButton
                  variant="ghost"
                  label={`Remove ${c.label || "charge"}`}
                  icon={<Trash2 />}
                  onClick={() => charges.remove(c.id)}
                />
              </div>
              <ModifierField
                label="Amount"
                currency={service.currency}
                value={c.modifier}
                error={errorFor(blockers, c.id)}
                onChange={(m) =>
                  charges.patch(c.id, { modifier: m ?? { kind: "FIXED", amountMinor: 0n } })
                }
              />
            </li>
          ))}
        </ul>
      )}
      <AddButton
        onClick={() =>
          charges.add(() => ({ id: newId("ch"), label: "", modifier: { kind: "PERCENT", bps: 0 } }))
        }
      >
        Add charge
      </AddButton>
    </Panel>
  );
}
