/**
 * What the Client saw on Review, sent with Submit so the server can refuse a
 * submission when the price, commitment or terms changed in between (PRD §29,
 * D-070). The Client acknowledges terms at submission, so that acknowledgement
 * must cover the terms they actually read.
 */
import { z } from "zod";
import type { PriceBreakdown } from "@/lib/domain";

const minor = z
  .string()
  .regex(/^\d{1,18}$/)
  .nullable();

export const reviewedSchema = z.strictObject({
  priceState: z.string().min(1).max(40),
  totalMinor: minor,
  commitmentMinor: minor,
  termsVersion: z.number().int().min(1).max(1_000_000),
});

export type Reviewed = z.infer<typeof reviewedSchema>;

export function reviewedFrom(price: PriceBreakdown, termsVersion: number): Reviewed {
  return {
    priceState: price.priceState,
    totalMinor: price.total ? price.total.amountMinor.toString() : null,
    commitmentMinor: price.commitment ? price.commitment.amountMinor.toString() : null,
    termsVersion,
  };
}

export function sameAsReviewed(seen: Reviewed, now: Reviewed): boolean {
  return (
    seen.priceState === now.priceState &&
    seen.totalMinor === now.totalMinor &&
    seen.commitmentMinor === now.commitmentMinor &&
    seen.termsVersion === now.termsVersion
  );
}

export const REVIEW_CHANGED_MESSAGE =
  "The price or terms changed since you opened this page. Check them again, then submit.";
