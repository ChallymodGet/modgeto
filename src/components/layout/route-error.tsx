"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

/**
 * Error boundary content for a route segment. Shows a friendly message and a
 * retry, never raw error text (Brand Guidelines).
 */
export function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Errors from the server carry a digest and were already reported there
    // (onRequestError); only errors that happened in this browser are sent (D-075).
    if (!error.digest) Sentry.captureException(error);
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12 md:py-20">
      <ErrorState
        headingLevel="h1"
        title="Something went wrong"
        description="This page didn't load. Try again, and if it keeps happening, contact support."
        onRetry={reset}
      />
    </div>
  );
}
