"use client";

/** Commitment and Payment (SRV-025). */
import { Panel } from "@/components/layout/page";
import { ButtonLink } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, FormFieldset } from "@/components/ui/form-field";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { TextLink } from "@/components/ui/text-link";
import { formatPercent } from "@/lib/format";
import { BlockerMessage, codeError } from "./blockers";
import { PercentField } from "./fields";
import type { SectionProps } from "./types";

export function CommitmentPaymentSection({ service, update, blockers, ctx }: SectionProps) {
  const defaultBps = ctx.creative.defaultCommitmentBps;
  const active = ctx.paymentMethods.filter((m) => m.active);
  const needsMethod = service.commitment.mode !== "NONE";

  return (
    <>
      <Panel
        title="Commitment"
        description="The share of the price the Client pays before you start the Project."
      >
        <RadioGroup
          aria-label="Commitment"
          value={service.commitment.mode}
          onValueChange={(v) =>
            update((s) => ({
              ...s,
              commitment:
                v === "NONE"
                  ? { mode: "NONE" }
                  : v === "CUSTOM"
                    ? { mode: "CUSTOM", bps: defaultBps ?? 5_000 }
                    : { mode: "CREATIVE_DEFAULT", defaultBps: null },
            }))
          }
        >
          <RadioItem
            value="CREATIVE_DEFAULT"
            label={
              defaultBps !== null
                ? `Use my default (${formatPercent(defaultBps)})`
                : "Use my default"
            }
            description={
              defaultBps !== null
                ? "Changes if you update your default in Business Preferences."
                : "You haven't set a default yet."
            }
          />
          <RadioItem value="CUSTOM" label="A different percentage for this Service" />
          <RadioItem
            value="NONE"
            label="No commitment"
            description="Start without a payment first."
          />
        </RadioGroup>
        <BlockerMessage blockers={blockers} code="DEFAULT_COMMITMENT_MISSING">
          Set a default in{" "}
          <TextLink href="/app/creative/settings/business">Business Preferences</TextLink>, or
          choose a different percentage.
        </BlockerMessage>
        {service.commitment.mode === "CUSTOM" && (
          <PercentField
            label="Commitment percentage"
            className="sm:max-w-xs"
            value={service.commitment.bps}
            error={codeError(blockers, "INVALID_COMMITMENT")}
            onChange={(bps) =>
              update((s) => ({ ...s, commitment: { mode: "CUSTOM", bps: bps ?? 0 } }))
            }
          />
        )}
      </Panel>
      <Panel
        title="Payment methods"
        description="Where Clients pay you. Modgeto doesn't collect Client Project payments: Clients pay you directly, and you confirm what arrives."
      >
        {active.length === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-body-sm text-foreground-secondary">
              You haven&apos;t added a payment method yet.
            </p>
            <ButtonLink
              href="/app/creative/settings/payment-methods"
              variant="secondary"
              size="sm"
              className="self-start"
            >
              Add a payment method
            </ButtonLink>
          </div>
        ) : (
          <FormFieldset
            legend="Show these methods to Clients"
            hideLegend
            optional={!needsMethod}
            error={codeError(blockers, "PAYMENT_METHOD_REQUIRED")}
          >
            <div className="flex flex-col gap-3">
              {active.map((m) => (
                <FormField key={m.id} label={m.label} orientation="horizontal">
                  <Checkbox
                    checked={service.paymentMethodIds.includes(m.id)}
                    onCheckedChange={(on) =>
                      update((s) => ({
                        ...s,
                        paymentMethodIds: on
                          ? [...s.paymentMethodIds, m.id]
                          : s.paymentMethodIds.filter((id) => id !== m.id),
                      }))
                    }
                  />
                </FormField>
              ))}
            </div>
          </FormFieldset>
        )}
      </Panel>
    </>
  );
}
