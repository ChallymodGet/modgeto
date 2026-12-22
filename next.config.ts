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
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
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

export default nextConfig;
