/**
 * What the server accepts when a Creative finishes onboarding or saves their
 * profile and settings (Phase 8e-2a). Built from the same field schemas the
 * forms use, so a form and its Server Action can never disagree (D-023).
 */
import { z } from "zod";
import { optionalText } from "./common";
import {
  availabilitySchema,
  businessPreferencesSchema,
  creativeLinkSchema,
  creativeProfileSchema,
  paymentMethodSchema,
} from "./forms";

export const disciplineSchema = z.enum(["DESIGN", "DEVELOPMENT", "WRITING", "MOTION_MEDIA"]);

const disciplines = z.array(disciplineSchema).max(4);
const links = z.array(creativeLinkSchema).max(10);

/** Everything onboarding collected, step by step (PROF-001–006). */
export const onboardingSchema = z.object({
  identity: creativeProfileSchema.pick({
    displayName: true,
    username: true,
    professionalTitle: true,
  }),
  profile: z.object({
    introduction: creativeProfileSchema.shape.introduction,
    location: creativeProfileSchema.shape.location,
    disciplines,
    links: z.array(creativeLinkSchema.omit({ label: true })).max(10),
  }),
  business: businessPreferencesSchema,
  paymentMethods: z.array(paymentMethodSchema).max(10).default([]),
});

/** One section of the profile at a time, as the profile and settings screens save it. */
export const creativeProfilePatchSchema = z.discriminatedUnion("section", [
  z.object({
    section: z.literal("info"),
    displayName: creativeProfileSchema.shape.displayName,
    professionalTitle: creativeProfileSchema.shape.professionalTitle,
    introduction: creativeProfileSchema.shape.introduction,
    about: optionalText(600),
    location: creativeProfileSchema.shape.location,
    disciplines,
  }),
  availabilitySchema.extend({ section: z.literal("availability") }),
  z.object({ section: z.literal("links"), links }),
  z.object({
    section: z.literal("defaults"),
    defaultCurrency: businessPreferencesSchema.shape.defaultCurrency,
    defaultCommitmentBps: z.number().int().min(0).max(10_000).nullable(),
  }),
]);

export const paymentMethodListSchema = z
  .array(
    paymentMethodSchema.extend({
      id: z.string().max(100).optional(),
      active: z.boolean().default(true),
    }),
  )
  .max(10);

export type CreativeProfilePatch = z.input<typeof creativeProfilePatchSchema>;
