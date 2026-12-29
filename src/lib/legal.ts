import type { Metadata } from "next";

/**
 * Privacy notice, terms and refund policy (D-074). Public before and after
 * launch, so Paystack and visitors can read them.
 *
 * LEGAL_DRAFT keeps the visible draft notice and noindex until the owner (or a
 * lawyer) approves the text and fills in every [bracketed placeholder]. Set it
 * to false and update LEGAL_UPDATED when they are final.
 */
export const LEGAL_DRAFT = true;

/** Shown as "Last updated" on every legal page. */
export const LEGAL_UPDATED = "27 December 2026";

/** Where people write about privacy, refunds and the terms. */
export const LEGAL_CONTACT_EMAIL = "modgetdesigns@gmail.com";

export const LEGAL_PAGES = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/refunds", label: "Refunds" },
] as const;

/** Page metadata for a legal page: noindex while the text is a draft. */
export function legalMetadata(title: string, description: string): Metadata {
  return {
    title,
    description,
    ...(LEGAL_DRAFT ? { robots: { index: false, follow: true } } : {}),
  };
}
