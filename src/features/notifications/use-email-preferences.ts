"use client";

import { useState } from "react";
import { saveEmailPreferenceAction } from "@/features/auth/account-actions";

/**
 * Email switches saved on the server. The switch moves at once and moves
 * back if the save fails.
 */
export function useServerEmailPreferences(initial: Record<string, boolean>) {
  const [preferences, setPreferences] = useState(initial);
  const save = async (event: string, on: boolean): Promise<boolean> => {
    setPreferences((p) => ({ ...p, [event]: on }));
    const saved = await saveEmailPreferenceAction({ event, on }).catch(() => ({ ok: false }));
    if (!saved.ok) setPreferences((p) => ({ ...p, [event]: !on }));
    return saved.ok;
  };
  return { preferences, save };
}
