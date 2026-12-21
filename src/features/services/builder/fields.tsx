"use client";

/**
 * Small editors shared by the Service Builder sections: money, percentage,
 * price modifiers, turnaround, revisions, images and external links.
 */
import { ImagePlus } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { OptionSelect } from "@/components/ui/select";
import {
  type BasisPoints,
  type Currency,
  type Modifier,
  type RevisionPolicy,
  MINOR_DIGITS,
  isSafeExternalUrl,
  money,
  parseMoney,
  percentToBps,
  toDecimalString,
} from "@/lib/domain";
import { TURNAROUND_UNIT_OPTIONS } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Turnaround } from "@/types";

const SYMBOL: Record<Currency, string> = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };

/** 25000000n NGN → "250,000"; keeps kobo/cents only when present. */
function toAmountInput(minor: bigint | null | undefined, currency: Currency): string {
  if (minor === null || minor === undefined) return "";
  const [whole, fraction] = toDecimalString(money(minor, currency)).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return /^0+$/.test(fraction ?? "") ? grouped : `${grouped}.${fraction}`;
}

function bpsToInput(bps: BasisPoints | null | undefined): string {
  if (bps === null || bps === undefined) return "";
  const whole = Math.trunc(bps / 100);
  const rest = bps % 100;
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, "0").replace(/0$/, "")}`;
}

/**
 * Money input. Keeps the typed text while it's being edited and reports a
 * bigint only when the text parses, so there's no float anywhere (CLAUDE.md §4).
 */
export function MoneyField({
  label,
  description,
  value,
  currency,
  onChange,
  error,
  optional,
  hideLabel,
  className,
}: {
  label: string;
  description?: ReactNode;
  value: bigint | null | undefined;
  currency: Currency;
  onChange: (minor: bigint | null) => void;
  error?: string | null;
  optional?: boolean;
  hideLabel?: boolean;
  className?: string;
}) {
  const [text, setText] = useState(() => toAmountInput(value, currency));
  const [invalid, setInvalid] = useState(false);

  // Follow outside changes (e.g. Discard changes) without fighting the typist:
  // adjust during render when the stored value differs from what the text means.
  const [seen, setSeen] = useState(value ?? null);
  if ((value ?? null) !== seen) {
    setSeen(value ?? null);
    if ((parseMoney(text, currency)?.amountMinor ?? null) !== (value ?? null)) {
      setText(toAmountInput(value, currency));
      setInvalid(false);
    }
  }

  return (
    <FormField
      label={label}
      description={description}
      optional={optional}
      hideLabel={hideLabel}
      className={className}
      error={
        invalid
          ? `Enter an amount, like 150,000${MINOR_DIGITS[currency] ? " or 150,000.50" : ""}.`
          : error
      }
    >
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-body text-foreground-muted"
        >
          {SYMBOL[currency]}
        </span>
        <Input
          inputMode="decimal"
          autoComplete="off"
          value={text}
          className="pl-8 tabular-nums"
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            if (!next.trim()) {
              setInvalid(false);
              onChange(null);
              return;
            }
            const parsed = parseMoney(next, currency);
            setInvalid(parsed === null);
            if (parsed) onChange(parsed.amountMinor);
          }}
          onBlur={() => {
            const parsed = parseMoney(text, currency);
            if (parsed) setText(toAmountInput(parsed.amountMinor, currency));
          }}
        />
      </div>
    </FormField>
  );
}

/** Percentage input in basis points (12.5% → 1250). */
export function PercentField({
  label,
  description,
  value,
  onChange,
  error,
  className,
}: {
  label: string;
  description?: ReactNode;
  value: BasisPoints | null | undefined;
  onChange: (bps: BasisPoints | null) => void;
  error?: string | null;
  className?: string;
}) {
  const [text, setText] = useState(() => bpsToInput(value));
  const [invalid, setInvalid] = useState(false);
  return (
    <FormField
      label={label}
      description={description}
      className={className}
      error={invalid ? "Enter a percentage from 0 to 100, like 50 or 12.5." : error}
    >
      <div className="relative">
        <Input
          inputMode="decimal"
          autoComplete="off"
          value={text}
          className="pr-8 tabular-nums"
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            if (!next.trim()) {
              setInvalid(false);
              onChange(null);
              return;
            }
            const bps = percentToBps(next);
            setInvalid(bps === null);
            if (bps !== null) onChange(bps);
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body text-foreground-muted"
        >
          %
        </span>
      </div>
    </FormField>
  );
}

const MODIFIER_KINDS = [
  { value: "FIXED", label: "Fixed amount" },
  { value: "PERCENT", label: "Percentage of the price" },
] as const;

/** A price change that is either a fixed amount or a percentage (D-010). */
export function ModifierField({
  label,
  value,
  currency,
  onChange,
  error,
}: {
  label: string;
  value: Modifier | null;
  currency: Currency;
  onChange: (modifier: Modifier | null) => void;
  error?: string | null;
}) {
  const kind = value?.kind ?? "FIXED";
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <FormField label={`${label} type`}>
        <OptionSelect
          items={MODIFIER_KINDS}
          value={kind}
          onValueChange={(v) =>
            onChange(
              v === "PERCENT" ? { kind: "PERCENT", bps: 0 } : { kind: "FIXED", amountMinor: 0n },
            )
          }
        />
      </FormField>
      {kind === "PERCENT" ? (
        <PercentField
          key="percent"
          label={label}
          value={value?.kind === "PERCENT" ? value.bps : null}
          onChange={(bps) => onChange(bps === null ? null : { kind: "PERCENT", bps })}
          error={error}
        />
      ) : (
        <MoneyField
          key="fixed"
          label={label}
          currency={currency}
          value={value?.kind === "FIXED" ? value.amountMinor : null}
          onChange={(minor) =>
            onChange(minor === null ? null : { kind: "FIXED", amountMinor: minor })
          }
          error={error}
        />
      )}
    </div>
  );
}

export function TurnaroundField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: Turnaround;
  onChange: (t: Turnaround) => void;
  error?: string | null;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 sm:max-w-md">
      <FormField label={label} error={error}>
        <NumberInput
          min={0}
          max={365}
          value={value.value || null}
          onValueChange={(v) => onChange({ ...value, value: v ?? 0 })}
          unitLabel={value.unit === "WEEKS" ? "weeks" : "days"}
        />
      </FormField>
      <FormField label="Unit">
        <OptionSelect
          items={TURNAROUND_UNIT_OPTIONS}
          value={value.unit}
          onValueChange={(unit) => onChange({ ...value, unit })}
        />
      </FormField>
    </div>
  );
}

const REVISION_KINDS = [
  { value: "NONE", label: "No revisions" },
  { value: "FIXED", label: "A set number" },
  { value: "UNLIMITED", label: "Unlimited" },
] as const;

export function RevisionsField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: RevisionPolicy;
  onChange: (p: RevisionPolicy) => void;
  error?: string | null;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 sm:max-w-md">
      <FormField label={label}>
        <OptionSelect
          items={REVISION_KINDS}
          value={value.kind}
          onValueChange={(v) => onChange(v === "FIXED" ? { kind: "FIXED", count: 2 } : { kind: v })}
        />
      </FormField>
      {value.kind === "FIXED" && (
        <FormField label="Revision rounds" error={error}>
          <NumberInput
            min={1}
            max={20}
            value={value.count || null}
            onValueChange={(v) => onChange({ kind: "FIXED", count: v ?? 0 })}
            unitLabel="rounds"
          />
        </FormField>
      )}
    </div>
  );
}

/** Simulated image upload: stored as a small data URL until R2 arrives (Phase 10). */
export function CoverField({
  value,
  onChange,
  label = "Cover image",
  description = "A wide image of your work, at least 1600 × 1000 pixels. JPG, PNG or WebP.",
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  label?: string;
  description?: string;
}) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  return (
    <FormField label={label} optional description={description} error={error}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-lg bg-surface-subtle sm:w-56">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview; R2 images get next/image in Phase 10
            <img src={value} alt={`${label} preview`} className="size-full object-cover" />
          ) : (
            <ImagePlus aria-hidden="true" className="size-8 text-foreground-disabled" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <label
            htmlFor={id}
            className={cn(
              buttonVariants({ variant: "secondary", size: "sm" }),
              "cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
            )}
          >
            {value ? "Replace image" : "Choose image"}
            <input
              id={id}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
                  setError("Choose a JPG, PNG or WebP image.");
                  return;
                }
                if (file.size > 2 * 1024 * 1024) {
                  setError("For now, choose an image under 2 MB.");
                  return;
                }
                setError(null);
                const reader = new FileReader();
                reader.onload = () => onChange(String(reader.result));
                reader.readAsDataURL(file);
              }}
            />
          </label>
          {value && (
            <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
              Remove image
            </Button>
          )}
        </div>
      </div>
    </FormField>
  );
}

/**
 * A user-supplied external link (security review M4). The text is kept while
 * typing, but only an empty value or a safe http(s) link is ever saved, so an
 * invalid or unsafe link never reaches the Service.
 */
export function ExternalLinkField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const [text, setText] = useState(value ?? "");
  // Follow outside changes (e.g. Discard changes) without fighting the typist.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if ((value ?? "") !== text.trim()) setText(value ?? "");
  }
  const invalid = text.trim() !== "" && !isSafeExternalUrl(text);
  return (
    <FormField
      label={label}
      optional
      error={invalid ? "Enter a full link starting with https://." : null}
    >
      <Input
        type="url"
        inputMode="url"
        value={text}
        placeholder="https://"
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          const trimmed = next.trim();
          if (!trimmed) onChange(null);
          else if (isSafeExternalUrl(trimmed)) onChange(trimmed);
        }}
      />
    </FormField>
  );
}
