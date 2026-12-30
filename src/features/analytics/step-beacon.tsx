"use client";

/** Reports a funnel step once the screen has opened (D-079). */
import { useEffect, useRef } from "react";
import { type FunnelStep, noteFunnelStepAction } from "./actions";

export function StepBeacon({ step }: { step: FunnelStep }) {
  const key = JSON.stringify(step);
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (sent.current === key) return;
    sent.current = key;
    void noteFunnelStepAction(JSON.parse(key) as FunnelStep).catch(() => {});
  }, [key]);
  return null;
}
