/**
 * Sentry settings shared by the browser, server and edge (D-075): errors only,
 * no tracing, logs, session tracking or session replay. Reports are sent only from production
 * builds that have NEXT_PUBLIC_SENTRY_DSN, so local runs and tests send
 * nothing. The environment (production or preview) comes from Vercel.
 */
import { scrubBreadcrumb, scrubEvent, withoutSessionTracking } from "./scrub";

export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

export const monitoringOptions = {
  dsn: SENTRY_DSN,
  enabled: process.env.NODE_ENV === "production" && Boolean(SENTRY_DSN),
  // No network addresses, cookies or request bodies.
  sendDefaultPii: false,
  beforeSend: scrubEvent,
  beforeBreadcrumb: scrubBreadcrumb,
  // Errors only: no session (page load) tracking.
  integrations: withoutSessionTracking,
};
