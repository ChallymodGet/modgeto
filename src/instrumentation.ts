/**
 * Server and edge error monitoring with Sentry (D-075). Errors in Server
 * Components, route handlers and Server Actions reach Sentry through
 * onRequestError. Settings and scrubbing: src/lib/monitoring.
 */
import * as Sentry from "@sentry/nextjs";
import { monitoringOptions } from "@/lib/monitoring/options";
import { missingLaunchSettings } from "@/lib/preview";

export function register() {
  // Names only, never values (D-082). The product itself stays closed while
  // DATA_SOURCE is wrong; this says why in the function logs and Sentry.
  const missing = missingLaunchSettings();
  if (missing.length > 0 && process.env.NEXT_RUNTIME === "nodejs") {
    console.error(`[launch] Required settings are missing or wrong: ${missing.join(", ")}`);
  }
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init({
      ...monitoringOptions,
      // Never send the values of variables in server code (they can hold
      // passwords or payment details). Off by default; kept off on purpose.
      includeLocalVariables: false,
      // Setup checked against the SDK's checklist; stops its setup hints.
      _experiments: { agentSetupComplete: true },
    });
  }
}

export const onRequestError = Sentry.captureRequestError;
