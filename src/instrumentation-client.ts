/**
 * Browser error monitoring with Sentry (D-075): errors only, no tracing or
 * session replay. Settings and scrubbing: src/lib/monitoring.
 */
import * as Sentry from "@sentry/nextjs";
import { monitoringOptions } from "@/lib/monitoring/options";

Sentry.init(monitoringOptions);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
