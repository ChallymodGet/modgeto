"use client";

/** Add-ons and Options (SRV-018, SRV-019, SRV-021). */
import { Trash2 } from "lucide-react";
import { Panel } from "@/components/layout/page";
import { FormField, FormFieldset } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { OptionSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { DependencyConfig } from "@/lib/domain";
import { newId } from "@/lib/id";
import type { Service } from "@/types";
import { BlockerMessage, errorFor } from "./blockers";
import { MoneyField } from "./fields";
import { AddButton, ListEditor, useListField } from "./list-editor";
import type { SectionProps } from "./types";

function requirementOf(service: Service, addOnId: string): string {
  const dep = service.dependencies.find(
    (d) => d.dependent.type === "ADDON" && d.dependent.id === addOnId,
  );
  return dep ? `${dep.prerequisite.type}:${dep.prerequisite.id}` : "NONE";
}

export function AddOnsOptionsSection({ service, update, blockers }: SectionProps) {
  const addOns = useListField(update, "addOns", { renumber: true });
  const setRequirement = (addOnId: string, value: string) =>
    update((s) => {
      const others = s.dependencies.filter(
        (d) => !(d.dependent.type === "ADDON" && d.dependent.id === addOnId),
      );
      if (value === "NONE") return { ...s, dependencies: others };
      const [type, id] = value.split(":") as ["ADDON" | "PACKAGE", string];
      const dep: DependencyConfig = {
        prerequisite: { type, id },
        dependent: { type: "ADDON", id: addOnId },
      };
      return { ...s, dependencies: [...others, dep] };
    });

  return (
    <>
      <Panel
        title="Add-ons"
        description="Optional extras with their own price. Clients see the price before they add one."
      >
        <BlockerMessage blockers={blockers} code="BROKEN_DEPENDENCY" />
        <ListEditor
          items={service.addOns}
          title={(a) => a.name}
          onMove={addOns.move}
          onRemove={(a) =>
            addOns.remove(a.id, (s) => ({
              ...s,
              dependencies: s.dependencies.filter(
                (d) => d.prerequisite.id !== a.id && d.dependent.id !== a.id,
              ),
              packages: s.packages.map((p) =>
                p.eligibleAddOnIds
                  ? { ...p, eligibleAddOnIds: p.eligibleAddOnIds.filter((id) => id !== a.id) }
                  : p,
              ),
            }))
          }
          addLabel="Add add-on"
          onAdd={() =>
            addOns.add((list) => ({
              id: newId("ao"),
              name: "",
              description: null,
              amountMinor: 0n,
              allowsQuantity: false,
              active: true,
              displayOrder: list.length + 1,
            }))
          }
        >
          {(a) => {
            const requirementItems = [
              { value: "NONE", label: "Nothing" },
              ...service.addOns
                .filter((x) => x.id !== a.id)
                .map((x) => ({ value: `ADDON:${x.id}`, label: x.name || "Untitled add-on" })),
              ...(service.pricingMode === "PACKAGE"
                ? service.packages.map((p) => ({
                    value: `PACKAGE:${p.id}`,
                    label: `${p.name || "Untitled"} package`,
                  }))
                : []),
            ];
            return (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField label="Add-on name" required>
                    <Input
                      value={a.name}
                      maxLength={60}
                      onChange={(e) => addOns.patch(a.id, { name: e.target.value })}
                    />
                  </FormField>
                  <MoneyField
                    label={a.allowsQuantity ? "Price each" : "Price"}
                    currency={service.currency}
                    value={a.amountMinor || null}
                    onChange={(v) => addOns.patch(a.id, { amountMinor: v ?? 0n })}
                    error={errorFor(blockers, a.id)}
                  />
                </div>
                <FormField label="Description" optional>
                  <Textarea
                    rows={2}
                    maxLength={200}
                    value={a.description ?? ""}
                    onChange={(e) => addOns.patch(a.id, { description: e.target.value || null })}
                  />
                </FormField>
                <FormField
                  label="Clients choose a quantity"
                  description="For example, a number of extra templates."
                  orientation="horizontal"
                >
                  <Switch
                    checked={a.allowsQuantity}
                    onCheckedChange={(on) =>
                      addOns.patch(a.id, {
                        allowsQuantity: on,
                        minimumQuantity: on ? 1 : undefined,
                        maximumQuantity: undefined,
                      })
                    }
                  />
                </FormField>
                {a.allowsQuantity && (
                  <div className="grid grid-cols-2 gap-4 sm:max-w-md">
                    <FormField label="Minimum">
                      <NumberInput
                        min={1}
                        value={a.minimumQuantity ?? 1}
                        onValueChange={(v) => addOns.patch(a.id, { minimumQuantity: v ?? 1 })}
                      />
                    </FormField>
                    <FormField label="Maximum" optional>
                      <NumberInput
                        min={1}
                        value={a.maximumQuantity ?? null}
                        onValueChange={(v) =>
                          addOns.patch(a.id, { maximumQuantity: v ?? undefined })
                        }
                      />
                    </FormField>
                  </div>
                )}
                {requirementItems.length > 1 && (
                  <FormField
                    label="Requires"
                    description="Clients must choose this first. For example, social templates require brand guidelines."
                  >
                    <OptionSelect
                      items={requirementItems}
                      value={requirementOf(service, a.id)}
                      triggerClassName="sm:max-w-sm"
                      onValueChange={(v) => setRequirement(a.id, v)}
                    />
                  </FormField>
                )}
                <FormField
                  label="Offer this add-on"
                  description="Turn off to hide it from new Requests without deleting it."
                  orientation="horizontal"
                >
                  <Switch
                    checked={a.active}
                    onCheckedChange={(on) => addOns.patch(a.id, { active: on })}
                  />
                </FormField>
              </>
            );
          }}
        </ListEditor>
      </Panel>
      <OptionsEditor service={service} update={update} blockers={blockers} />
    </>
  );
}

function OptionsEditor({
  service,
  update,
  blockers,
}: Pick<SectionProps, "service" | "update" | "blockers">) {
  type Group = Service["optionGroups"][number];
  // Option groups have no display order: moves keep the list as it is.
  const groups = useListField(update, "optionGroups");
  const patchGroup = (id: string, fn: (g: Group) => Group) =>
    groups.set((list) => list.map((g) => (g.id === id ? fn(g) : g)));
  const patchOption = (
    groupId: string,
    optionId: string,
    change: Partial<Group["options"][number]>,
  ) =>
    patchGroup(groupId, (x) => ({
      ...x,
      options: x.options.map((y) => (y.id === optionId ? { ...y, ...change } : y)),
    }));

  return (
    <Panel
      title="Options"
      description="Choices the Client makes, such as which platform to build on. An option can be free or add to the price."
    >
      <ListEditor
        items={service.optionGroups}
        title={(g) => g.label}
        removeLabel="Remove choice"
        onMove={groups.move}
        onRemove={(g) =>
          groups.remove(g.id, (s) => ({
            ...s,
            dependencies: s.dependencies.filter(
              (d) => !g.options.some((o) => o.id === d.prerequisite.id || o.id === d.dependent.id),
            ),
          }))
        }
        addLabel="Add choice"
        onAdd={() =>
          groups.add(() => ({
            id: newId("og"),
            label: "",
            selectionMode: "SINGLE",
            required: true,
            options: [],
          }))
        }
      >
        {(g) => (
          <>
            <FormField label="Question for the Client" required>
              <Input
                value={g.label}
                maxLength={80}
                placeholder="For example, Website platform"
                onChange={(e) => groups.patch(g.id, { label: e.target.value })}
              />
            </FormField>
            <div className="flex flex-col gap-4 sm:flex-row sm:gap-8">
              <FormFieldset legend="Clients can choose">
                <RadioGroup
                  value={g.selectionMode}
                  onValueChange={(v) =>
                    groups.patch(g.id, { selectionMode: v as "SINGLE" | "MULTIPLE" })
                  }
                >
                  <RadioItem value="SINGLE" label="One option" />
                  <RadioItem value="MULTIPLE" label="Several options" />
                </RadioGroup>
              </FormFieldset>
              <FormField label="Clients must answer" orientation="horizontal">
                <Switch
                  checked={g.required}
                  onCheckedChange={(on) => groups.patch(g.id, { required: on })}
                />
              </FormField>
            </div>
            <FormFieldset
              legend="Options"
              description="Leave the extra cost empty for a free option."
              error={errorFor(blockers, g.id)}
            >
              <ul className="flex flex-col gap-3">
                {g.options.map((o, oi) => (
                  <li
                    key={o.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_auto]"
                  >
                    <FormField label={`Option ${oi + 1}`}>
                      <Input
                        value={o.label}
                        maxLength={60}
                        onChange={(e) => patchOption(g.id, o.id, { label: e.target.value })}
                      />
                    </FormField>
                    <MoneyField
                      label={`Extra cost for option ${oi + 1}`}
                      className="col-start-1 row-start-2 sm:col-start-auto sm:row-start-auto"
                      currency={service.currency}
                      value={o.priceModifierMinor || null}
                      optional
                      onChange={(v) => patchOption(g.id, o.id, { priceModifierMinor: v ?? 0n })}
                    />
                    <IconButton
                      variant="ghost"
                      label={`Remove ${o.label || `option ${oi + 1}`}`}
                      icon={<Trash2 />}
                      className="col-start-2 row-start-1 sm:col-start-auto sm:row-start-auto"
                      onClick={() =>
                        patchGroup(g.id, (x) => ({
                          ...x,
                          options: x.options.filter((y) => y.id !== o.id),
                        }))
                      }
                    />
                  </li>
                ))}
              </ul>
              <AddButton
                onClick={() =>
                  patchGroup(g.id, (x) => ({
                    ...x,
                    options: [
                      ...x.options,
                      { id: newId("opt"), label: "", priceModifierMinor: 0n },
                    ],
                  }))
                }
              >
                Add option
              </AddButton>
            </FormFieldset>
          </>
        )}
      </ListEditor>
    </Panel>
  );
}
