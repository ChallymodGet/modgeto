"use client";

/**
 * Whether the workspaces save to Supabase (DATA_SOURCE=supabase) or run the
 * browser simulation over sample data. Set once by the /app and /admin layouts; screens
 * that still simulate some of their saves ask here which to use (D-055).
 */
import { createContext, useContext, type ReactNode } from "react";

const RealData = createContext(false);

export function DataModeProvider({ real, children }: { real: boolean; children: ReactNode }) {
  return <RealData.Provider value={real}>{children}</RealData.Provider>;
}

/** True when saves go to Supabase through Server Actions. */
export function useRealData(): boolean {
  return useContext(RealData);
}
