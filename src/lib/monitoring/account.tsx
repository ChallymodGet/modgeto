"use client";

/**
 * Puts the signed-in account's id on browser error reports while a workspace
 * is open, and removes it when the workspace closes, as on sign-out (D-075).
 * The id is the only thing about the person that Sentry receives.
 */
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export function MonitoringAccount({ id }: { id: string }) {
  useEffect(() => {
    Sentry.setUser({ id });
    return () => {
      Sentry.setUser(null);
    };
  }, [id]);
  return null;
}
