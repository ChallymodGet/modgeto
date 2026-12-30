"use client";

/**
 * Reports one view of a public profile or Service page once it has loaded
 * (D-079). Sends only which page it was; failures are ignored.
 */
import { useEffect, useRef } from "react";

export function ViewBeacon({ kind, id }: { kind: "profile" | "service"; id: string }) {
  // Once per page shown, even when React runs the effect twice in development.
  const sent = useRef<string | null>(null);
  useEffect(() => {
    const key = `${kind}:${id}`;
    if (sent.current === key) return;
    sent.current = key;
    fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id }),
      keepalive: true,
    }).catch(() => {});
  }, [kind, id]);
  return null;
}
