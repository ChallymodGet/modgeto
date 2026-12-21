"use client";

/** Pricing (PRC-001–006, SRV-020): currency, pricing model and its editors. */
import { Panel } from "@/components/layout/page";
import { Callout } from "@/components/ui/callout";
import { FormField } from "@/components/ui/form-field";
import { OptionSelect } from "@/components/ui/select";
import { SelectionCard, SelectionCardGroup } from "@/components/ui/selection-card";
import type { PricingMode } from "@/lib/domain";
import { CURRENCY_OPTIONS } from "@/lib/format";
import { BlockerMessage, codeError } from "./blockers";
import { MoneyField } from "./fields";
import { ChargesEditor, PackagesEditor, UnitsEditor } from "./pricing-editors";
import type { SectionProps } from "./types";

const PRICING_MODES: { value: PricingMode; title: string; description: string }[] = [
  { value: "FIXED", title: "Fixed price", description: "One exact price for the whole Service." },
  {
    value: "STARTING_FROM",
    title: "Starting from",
    description: "A minimum price. You agree the final price before the Project starts.",
  },
  {
    value: "QUANTITY",
    title: "Priced per unit",
    description: "Clients choose how many, such as posts, pages or screens.",
  },
  {
    value: "PACKAGE",
    title: "Packages",
    description: "Two or three levels, each with its own price and scope.",
  },
  {
    value: "CUSTOM_QUOTE",
    title: "Custom quote",
    description: "No price up front. You send a quote after reading the Brief.",
  },
];

export function PricingSection(props: SectionProps) {
  const { service, update, blockers } = props;
  return (
    <>
      <Panel title="Pricing model">
        <FormField
          label="Currency"
          description="One currency per Service. Prices aren't converted if you change it."
        >
          <OptionSelect
            items={CURRENCY_OPTIONS}
            value={service.currency}
            triggerClassName="sm:max-w-sm"
            onValueChange={(currency) => update((s) => ({ ...s, currency }))}
          />
        </FormField>
        <SelectionCardGroup
          legend="How is this Service priced?"
          columns={2}
          value={service.pricingMode}
          onValueChange={(v) => update((s) => ({ ...s, pricingMode: v as PricingMode }))}
        >
          {PRICING_MODES.map((m) => (
            <SelectionCard
              key={m.value}
              value={m.value}
              title={m.title}
              description={m.description}
            />
          ))}
        </SelectionCardGroup>
        {service.pricingMode === "FIXED" && (
          <MoneyField
            label="Price"
            className="sm:max-w-sm"
            currency={service.currency}
            value={service.baseAmountMinor}
            onChange={(v) => update((s) => ({ ...s, baseAmountMinor: v }))}
            error={codeError(blockers, "BASE_PRICE_REQUIRED")}
          />
        )}
        {service.pricingMode === "STARTING_FROM" && (
          <MoneyField
            label="Starting price"
            className="sm:max-w-sm"
            description={'Clients see "Starting from" until you both agree the final price.'}
            currency={service.currency}
            value={service.baseAmountMinor}
            onChange={(v) => update((s) => ({ ...s, baseAmountMinor: v }))}
            error={codeError(blockers, "MINIMUM_PRICE_REQUIRED")}
          />
        )}
        {service.pricingMode === "CUSTOM_QUOTE" && (
          <Callout tone="neutral">
            <p>
              Clients send a Request with their Brief, and you reply with a quote. Nothing is agreed
              until the Client accepts it.
            </p>
          </Callout>
        )}
        <BlockerMessage blockers={blockers} code="PACKAGE_REQUIRED" />
        <BlockerMessage blockers={blockers} code="QUANTITY_RULE_REQUIRED" />
      </Panel>
      {service.pricingMode === "PACKAGE" && <PackagesEditor {...props} />}
      {service.pricingMode !== "CUSTOM_QUOTE" && <UnitsEditor {...props} />}
      {service.pricingMode !== "CUSTOM_QUOTE" && <ChargesEditor {...props} />}
    </>
  );
}
