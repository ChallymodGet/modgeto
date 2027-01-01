import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

/**
 * Static security headers for every route (security review M2). The CSP here
 * only sets `frame-ancestors`; a script-restricting CSP needs per-request
 * nonces and is a separate, approved change.
 */
const securityHeaders = [
  // Clickjacking: no site may frame Modgeto, including actions like Confirm Amount Received.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  // Never guess a response's type, so an upload can't be run as a script.
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Features Modgeto doesn't use are switched off for the page and anything it embeds.
  // Paystack is a redirect to its own page, so the browser payment feature stays off.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  // HTTPS only, for two years, on every subdomain too (D-082). Vercel's default
  // omits subdomains. Applies only once the site is served over HTTPS.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Don't advertise the framework (security review L1).
  poweredByHeader: false,
  // The dev server would otherwise print Server Action arguments, including
  // passwords typed into sign-in and reset forms (Phase 9a).
  logging: { serverFunctions: false },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

/**
 * Sentry error monitoring (D-075). Source maps are uploaded only when
 * SENTRY_AUTH_TOKEN (with SENTRY_ORG and SENTRY_PROJECT) is set, and are
 * removed from the build afterwards, so they are never served. Without the
 * token, builds skip the upload. No build data is sent to Sentry otherwise.
 */
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  telemetry: false,
  silent: !process.env.CI,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN, delete: true },
});
