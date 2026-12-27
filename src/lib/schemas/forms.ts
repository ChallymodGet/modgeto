/** Form schemas for the V1 flows. Server Actions re-validate with the same schema. */
import { z } from "zod";
import { CURRENCIES, type Currency } from "@/lib/domain";
import {
  emailSchema,
  httpUrlSchema,
  isoDateSchema,
  moneyInput,
  optionalText,
  passwordSchema,
  percentInput,
  phoneSchema,
  requiredText,
  usernameSchema,
} from "./common";

// ---------------------------------------------------------------- Auth (AUTH-002, AUTH-005)

export const signUpSchema = z.object({
  fullName: requiredText("your full name", 100),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
});

/** Client Account Profile (AUTH-005): the name Creatives see on Requests. */
export const accountNameSchema = signUpSchema.pick({ fullName: true });

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: "Enter your password." }),
});

/** AUTH-007: the same reply whether or not the email has an account (no enumeration). */
export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "The passwords don't match.",
  });

// ---------------------------------------------------------------- Creative profile (PROF-002)

export const creativeProfileSchema = z.object({
  displayName: requiredText("your display name", 60),
  username: usernameSchema,
  professionalTitle: requiredText("your professional title", 80),
  introduction: requiredText("a short introduction", 160),
  location: optionalText(80),
});

export const creativeLinkSchema = z.object({
  type: z.enum(["PORTFOLIO", "LINKEDIN", "BEHANCE", "DRIBBBLE", "GITHUB", "OTHER"]),
  url: httpUrlSchema,
  label: optionalText(40),
});

/** PUB-004: whether the Creative is taking new Projects, with an optional note. */
export const availabilitySchema = z.object({
  availability: z.enum(["AVAILABLE", "LIMITED", "UNAVAILABLE"]),
  availabilityNote: optionalText(120),
});

/** Default currency and default commitment for new Services. */
const businessDefaultsShape = {
  defaultCurrency: z.enum(CURRENCIES),
  commitment: z.enum(["NONE", "PERCENT"]),
  commitmentPercent: z.string().optional(),
};

/** The percentage is only checked when the Creative asks for a commitment. */
function refineCommitment(
  value: { commitment: "NONE" | "PERCENT"; commitmentPercent?: string },
  ctx: z.RefinementCtx,
) {
  if (value.commitment !== "PERCENT") return;
  const parsed = percentInput({ min: 1 }).safeParse(value.commitmentPercent ?? "");
  if (!parsed.success) {
    ctx.addIssue({
      code: "custom",
      path: ["commitmentPercent"],
      message: parsed.error.issues[0].message,
    });
  }
}

/** PROF-004 in Settings: default currency and default commitment. */
export const businessDefaultsSchema = z.object(businessDefaultsShape).superRefine(refineCommitment);

/** PROF-004 in Onboarding: availability, default currency and default commitment. */
export const businessPreferencesSchema = availabilitySchema
  .extend(businessDefaultsShape)
  .superRefine(refineCommitment);

/**
 * PAY-002 external payment method: a label plus free-text payment details for
 * every type (D-073, resolves roadmap Q7), so any bank, mobile money provider
 * or PayPal address works.
 */
export const paymentMethodSchema = z.object({
  type: z.enum(["BANK_TRANSFER", "PAYPAL", "MOBILE_MONEY", "CUSTOM"]),
  label: requiredText("a name for this method", 40),
  instructions: requiredText("the payment details", 500),
});

// ---------------------------------------------------------------- Negotiation (D-008, QTE-001)

const turnaroundSchema = z.object({
  value: z.coerce
    .number()
    .int({ error: "Use a whole number." })
    .min(1, { error: "Enter at least 1." }),
  unit: z.enum(["BUSINESS_DAYS", "CALENDAR_DAYS", "WEEKS"]),
});

export const proposalSchema = (currency: Currency) =>
  z
    .object({
      kind: z.enum(["CHANGES", "QUOTE"]),
      price: moneyInput(currency),
      discount: z
        .discriminatedUnion("kind", [
          z.object({
            kind: z.literal("FIXED"),
            label: requiredText("a discount label", 60),
            amount: moneyInput(currency),
          }),
          z.object({
            kind: z.literal("PERCENT"),
            label: requiredText("a discount label", 60),
            percent: percentInput({ min: 1 }),
          }),
        ])
        .nullable(),
      commitmentPercent: percentInput({ min: 1 }).nullable(),
      turnaround: turnaroundSchema,
      note: optionalText(2_000),
      validUntil: isoDateSchema.nullable(),
    })
    .superRefine((value, ctx) => {
      // "Request Changes" always carries a Creative note (D-008).
      if (value.kind === "CHANGES" && !value.note) {
        ctx.addIssue({ code: "custom", path: ["note"], message: "Explain what changed and why." });
      }
    });

/** Narrow clarification during negotiation only (docs/03 §43). */
export const clarificationSchema = z.object({
  message: requiredText("your message", 2_000),
});

export const closureReasonSchema = z.object({
  reason: optionalText(500),
});

// ---------------------------------------------------------------- External payment (PAY-004, PAY-005, D-028)

export const paymentDeclarationSchema = (currency: Currency) =>
  z.object({
    paymentMethodId: z.string().min(1, { error: "Choose how you paid." }),
    amount: moneyInput(currency),
    paidOn: isoDateSchema,
    reference: optionalText(100),
  });

export const paymentConfirmationSchema = (currency: Currency) =>
  z.object({
    amountReceived: moneyInput(currency),
  });

export const notReceivedSchema = z.object({
  note: requiredText("a short note for the Client", 500),
});

export const paymentAdjustmentSchema = (currency: Currency) =>
  z.object({
    amount: moneyInput(currency),
    reason: requiredText("the reason for this correction", 500),
  });
