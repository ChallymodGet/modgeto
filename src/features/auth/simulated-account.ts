"use client";

/**
 * SIMULATED account writes for the fixture phase: a Client's name and their
 * email switches (D-043). Phase 9 replaces this with Server Actions on the
 * user record; screens keep the same calls. Creative email switches live in
 * the Creative profile store (simulated-profile.ts).
 */
import { createLocalStore } from "@/lib/local-store";

type AccountStore = {
  fullName?: string;
  /** Email on/off per notification event (D-043). Missing means on. */
  emailPreferences?: Record<string, boolean>;
};

const EMPTY: AccountStore = {};
const stores = new Map<string, ReturnType<typeof createLocalStore<AccountStore>>>();

function accountStore(userId: string) {
  const key = `mg-sim-account:${userId}`;
  let store = stores.get(key);
  if (!store) {
    store = createLocalStore<AccountStore>(key);
    stores.set(key, store);
  }
  return store;
}

export function useAccount(userId: string, baseName: string) {
  const store = accountStore(userId);
  const value = store.useValue() ?? EMPTY;
  const patch = (next: Partial<AccountStore>) => store.write({ ...(store.read() ?? {}), ...next });
  return {
    fullName: value.fullName ?? baseName,
    emailPreferences: value.emailPreferences ?? {},
    /** Returns false if the browser refused to save. */
    saveName: (fullName: string) => patch({ fullName }),
    saveEmailPreference: (event: string, on: boolean) =>
      patch({ emailPreferences: { ...(store.read()?.emailPreferences ?? {}), [event]: on } }),
  };
}
