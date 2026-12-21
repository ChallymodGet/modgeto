"use client";

/**
 * SIMULATED account writes for the fixture phase: a Client's name and their
 * email switches (D-043). Phase 9 replaces this with Server Actions on the
 * user record; screens keep the same calls. Creative email switches live in
 * the Creative profile store (simulated-profile.ts).
 */
import { createKeyedLocalStore } from "@/lib/local-store";

type AccountStore = {
  fullName?: string;
  /** Email on/off per notification event (D-043). Missing means on. */
  emailPreferences?: Record<string, boolean>;
};

const EMPTY: AccountStore = {};
const accountStore = createKeyedLocalStore<AccountStore>("mg-sim-account");

export function useAccount(userId: string, baseName: string) {
  const store = accountStore(userId);
  const value = store.useValue() ?? EMPTY;
  return {
    fullName: value.fullName ?? baseName,
    emailPreferences: value.emailPreferences ?? {},
    /** Returns false if the browser refused to save. */
    saveName: (fullName: string) => store.patch({ fullName }),
    saveEmailPreference: (event: string, on: boolean) =>
      store.patch({ emailPreferences: { ...(store.read()?.emailPreferences ?? {}), [event]: on } }),
  };
}
