"use client";

/**
 * Last-resort error page, used when the root layout itself fails. It replaces
 * the whole document, so it brings its own html, body, styles and font.
 * Errors are reported to Sentry (D-075); the page never shows raw error text.
 */
import * as Sentry from "@sentry/nextjs";
import { Inter } from "next/font/google";
import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh">
        <main className="mx-auto w-full max-w-xl px-4 py-12 md:py-20">
          <ErrorState
            headingLevel="h1"
            title="Something went wrong"
            description="Modgeto didn't load. Try again, and if it keeps happening, contact support."
            onRetry={reset}
          />
        </main>
      </body>
    </html>
  );
}
