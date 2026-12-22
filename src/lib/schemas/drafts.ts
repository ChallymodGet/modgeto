/**
 * The shape of a saved draft configuration (D-049): the Client's selection
 * and Brief answers, as the Configure and Brief steps store them. The server
 * checks this on every save; the full pricing and Brief rules run again at
 * submission, so this only keeps drafts well-formed and bounded.
 */
import { z } from "zod";

const key = z.string().min(1).max(100);
const count = z.number().int().min(0).max(1_000_000);

export const draftSelectionSchema = z.strictObject({
  packageId: key.optional(),
  quantities: z.record(key, count).optional(),
  addOns: z.record(key, count).optional(),
  options: z.record(key, z.array(key).max(100)).optional(),
  deliveryOptionId: key.optional(),
});

export const draftAnswersSchema = z.record(
  key,
  z
    .union([z.string().max(20_000), z.number().finite(), z.array(z.string().max(1_000)).max(200)])
    .optional(),
);

export const draftSaveSchema = z.object({
  serviceId: z.guid(),
  selection: draftSelectionSchema,
  answers: draftAnswersSchema,
  validatedAgainstServiceAt: z.iso.datetime({ offset: true }),
});

export type DraftSaveInput = z.infer<typeof draftSaveSchema>;
