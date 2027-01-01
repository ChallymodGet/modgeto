/**
 * The public site address. Set SITE_URL in Vercel to switch domains without a
 * code change.
 */
export function siteUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.SITE_URL) return env.SITE_URL;
  // A Preview without SITE_URL links to itself, never to production (D-082).
  const preview =
    env.VERCEL_ENV === "preview" ? (env.VERCEL_BRANCH_URL ?? env.VERCEL_URL) : undefined;
  return preview ? `https://${preview}` : "https://modgeto.vercel.app";
}

export const SITE_URL = siteUrl();

/** A URL without its scheme, for display: "modgeto.vercel.app/charles". */
export const displayUrl = (url: string) => url.replace(/^https?:\/\//, "");
