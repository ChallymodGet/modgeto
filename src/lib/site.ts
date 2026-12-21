/**
 * The public site address. Set SITE_URL in Vercel to switch domains without a
 * code change.
 */
export const SITE_URL = process.env.SITE_URL ?? "https://modgeto.vercel.app";

/** A URL without its scheme, for display: "modgeto.vercel.app/charles". */
export const displayUrl = (url: string) => url.replace(/^https?:\/\//, "");
