"use client";

/**
 * Creative profile fields shared by Onboarding, Public Profile management and
 * Settings (PROF-002–004, PUB-003–004, PAY-002), so each rule and its wording
 * lives in one place.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import {
  type Control,
  type FieldPath,
  type FieldValues,
  Controller,
  useForm,
  useWatch,
} from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ControlledField } from "@/components/ui/controlled-field";
import { FormField, FormFieldset } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PercentInput } from "@/components/ui/percent-input";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { OptionSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Availability, Currency } from "@/lib/domain";
import { CURRENCY_OPTIONS } from "@/lib/format";
import { paymentMethodSchema } from "@/lib/schemas";
import type { CreativeLinkType, PaymentMethodType } from "@/types";

const DISCIPLINES = [
  { id: "DESIGN", label: "Design" },
  { id: "DEVELOPMENT", label: "Development" },
  { id: "WRITING", label: "Writing" },
  { id: "MOTION_MEDIA", label: "Motion and Media" },
];

const LINK_TYPES: { value: CreativeLinkType; label: string }[] = [
  { value: "PORTFOLIO", label: "Portfolio" },
  { value: "BEHANCE", label: "Behance" },
  { value: "DRIBBBLE", label: "Dribbble" },
  { value: "LINKEDIN", label: "LinkedIn" },
  { value: "GITHUB", label: "GitHub" },
  { value: "OTHER", label: "Other" },
];

export const METHOD_TYPES: { value: PaymentMethodType; label: string; hint: string }[] = [
  {
    value: "BANK_TRANSFER",
    label: "Bank transfer",
    hint: "Account name, bank and account number.",
  },
  {
    value: "PAYPAL",
    label: "PayPal",
    hint: "Your PayPal email or link, and anything Clients should add to the note.",
  },
  { value: "MOBILE_MONEY", label: "Mobile money", hint: "Provider, account name and number." },
  { value: "CUSTOM", label: "Other method", hint: "Exactly how Clients should pay you." },
];

/** PUB-004: Limited still accepts Requests; Unavailable pauses new ones only. */
export function AvailabilityRadio({
  value,
  onChange,
  legend = "Are you taking new Projects?",
}: {
  value: Availability;
  onChange: (v: Availability) => void;
  legend?: string;
}) {
  return (
    <FormFieldset legend={legend}>
      <RadioGroup value={value} onValueChange={(v) => onChange(v as Availability)}>
        <RadioItem
          value="AVAILABLE"
          label="Available"
          description="Clients can send you Requests."
        />
        <RadioItem
          value="LIMITED"
          label="Limited availability"
          description="Clients can still send Requests; you can add a note."
        />
        <RadioItem
          value="UNAVAILABLE"
          label="Unavailable"
          description="Your profile stays visible, but new Requests are paused. Existing Requests carry on."
        />
      </RadioGroup>
    </FormFieldset>
  );
}

export function DisciplineCheckboxes({
  value,
  onChange,
}: {
  value: readonly string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <FormFieldset legend="What do you do?" description="Choose all that apply." optional>
      <div className="grid gap-3 sm:grid-cols-2">
        {DISCIPLINES.map((d) => (
          <label key={d.id} className="flex cursor-pointer items-center gap-3">
            <Checkbox
              checked={value.includes(d.id)}
              onCheckedChange={(checked) =>
                onChange(checked ? [...value, d.id] : value.filter((x) => x !== d.id))
              }
            />
            <span className="text-body-sm text-foreground">{d.label}</span>
          </label>
        ))}
      </div>
    </FormFieldset>
  );
}

export function CurrencySelect({
  value,
  onChange,
  description = "Used for new Services.",
}: {
  value: Currency;
  onChange: (v: Currency) => void;
  description?: string;
}) {
  return (
    <FormField label="Default currency" description={description}>
      <OptionSelect
        items={CURRENCY_OPTIONS}
        value={value}
        onValueChange={onChange}
        triggerClassName="sm:max-w-sm"
      />
    </FormField>
  );
}

/** The type of a professional link. Put it inside a FormField for its label. */
export function LinkTypeSelect({
  value,
  onChange,
}: {
  value: CreativeLinkType;
  onChange: (v: CreativeLinkType) => void;
}) {
  return <OptionSelect items={LINK_TYPES} value={value} onValueChange={onChange} />;
}

// ------------------------------------------------------------- profile text fields

/**
 * A profile form field bound by name, so Onboarding and Public Profile share its
 * copy. Accepts forms whose schema transforms values on submit (`TOut`).
 */
type ProfileFieldProps<T extends FieldValues, TOut extends FieldValues> = {
  control: Control<T, unknown, TOut>;
  name: FieldPath<T>;
};

export function ProfessionalTitleField<T extends FieldValues, TOut extends FieldValues>({
  control,
  name,
  maxLength,
}: ProfileFieldProps<T, TOut> & { maxLength?: number }) {
  return (
    <ControlledField
      control={control}
      name={name}
      label="Professional title"
      description="For example: Brand and UI Designer."
      required
    >
      {(field) => <Input {...field} value={field.value ?? ""} maxLength={maxLength} />}
    </ControlledField>
  );
}

export function IntroductionField<T extends FieldValues, TOut extends FieldValues>({
  control,
  name,
}: ProfileFieldProps<T, TOut>) {
  return (
    <ControlledField
      control={control}
      name={name}
      label="Short introduction"
      description="One or two sentences about who you help and how."
      required
    >
      {(field) => (
        <Textarea {...field} value={field.value ?? ""} rows={3} maxLength={160} showCount />
      )}
    </ControlledField>
  );
}

export function LocationField<T extends FieldValues, TOut extends FieldValues>({
  control,
  name,
  inputClassName,
}: ProfileFieldProps<T, TOut> & { inputClassName?: string }) {
  return (
    <ControlledField
      control={control}
      name={name}
      label="Location"
      description="City and country."
      optional
    >
      {(field) => (
        <Input
          {...field}
          value={field.value ?? ""}
          autoComplete="address-level2"
          className={inputClassName}
        />
      )}
    </ControlledField>
  );
}

/** PUB-004: the optional note shown with Limited availability. */
export function AvailabilityNoteField<T extends FieldValues, TOut extends FieldValues>({
  control,
  name,
}: ProfileFieldProps<T, TOut>) {
  return (
    <ControlledField
      control={control}
      name={name}
      label="Note for Clients"
      description="For example: Booking projects that start from December."
      optional
    >
      {(field) => <Input {...field} value={field.value ?? ""} maxLength={120} />}
    </ControlledField>
  );
}

// ------------------------------------------------------------- commitment

type CommitmentValues = { commitment: "NONE" | "PERCENT"; commitmentPercent?: string };

/**
 * PROF-004 default commitment: ask for one or not, and the percentage when
 * asked. The form must use the `commitment` and `commitmentPercent` names.
 */
export function CommitmentFields<
  T extends FieldValues & CommitmentValues,
  TOut extends FieldValues,
>({ control: formControl, legend }: { control: Control<T, unknown, TOut>; legend: string }) {
  const control = formControl as unknown as Control<CommitmentValues>;
  const commitment = useWatch({ control, name: "commitment" });
  return (
    <>
      <Controller
        control={control}
        name="commitment"
        render={({ field }) => (
          <FormFieldset
            legend={legend}
            description="A share of the agreed price that Clients pay you directly before you start. Modgeto does not collect it."
          >
            <RadioGroup value={field.value} onValueChange={(v) => field.onChange(v)}>
              <RadioItem value="PERCENT" label="Ask for a commitment" />
              <RadioItem
                value="NONE"
                label="No commitment"
                description="You can start once terms are agreed."
              />
            </RadioGroup>
          </FormFieldset>
        )}
      />
      {commitment === "PERCENT" && (
        <ControlledField
          control={control}
          name="commitmentPercent"
          label="Commitment percentage"
          required
          className="max-w-48"
        >
          {(field) => <PercentInput {...field} value={field.value ?? ""} />}
        </ControlledField>
      )}
    </>
  );
}

/** A form's Save button, with "Unsaved changes" beside it while edits are pending. */
export function SaveRow({ dirty, children }: { dirty: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit">{children}</Button>
      <span role="status" className="text-body-sm text-foreground-secondary">
        {dirty ? "Unsaved changes" : ""}
      </span>
    </div>
  );
}

type PaymentMethodInput = { type: PaymentMethodType; label: string; instructions: string };

/**
 * Add or edit an external payment method (PAY-002). Until Q7 settles the
 * fields per type, details are free text with a type-specific hint.
 */
export function PaymentMethodForm({
  initial,
  title,
  submitLabel = "Save method",
  onSave,
  onCancel,
}: {
  initial?: PaymentMethodInput;
  title: string;
  submitLabel?: string;
  onSave: (v: PaymentMethodInput) => void;
  onCancel?: () => void;
}) {
  const form = useForm({
    resolver: zodResolver(paymentMethodSchema),
    defaultValues: initial ?? { type: "BANK_TRANSFER" as const, label: "", instructions: "" },
  });
  const type = useWatch({ control: form.control, name: "type" });
  const hint = METHOD_TYPES.find((m) => m.value === type)?.hint;

  return (
    <form
      noValidate
      className="flex flex-col gap-5 rounded-lg border border-border p-4 md:p-5"
      onSubmit={form.handleSubmit((v) => {
        onSave(v);
        form.reset({ type: "BANK_TRANSFER", label: "", instructions: "" });
      })}
    >
      <p className="text-label text-foreground">{title}</p>
      <ControlledField control={form.control} name="type" label="Type">
        {(field) => (
          <OptionSelect items={METHOD_TYPES} value={field.value} onValueChange={field.onChange} />
        )}
      </ControlledField>
      <ControlledField
        control={form.control}
        name="label"
        label="Name Clients see"
        description="For example: Bank transfer (Naira)."
        required
      >
        {(field) => <Input {...field} />}
      </ControlledField>
      <ControlledField
        control={form.control}
        name="instructions"
        label="Payment details"
        description={hint}
        required
      >
        {(field) => <Textarea {...field} rows={4} maxLength={500} />}
      </ControlledField>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" variant="secondary">
          <Check aria-hidden="true" />
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
