"use client";

/**
 * SIMULATED Admin writes for the fixture phase: account status changes and
 * the audit events they create. Phase 8 replaces this with Server Actions
 * that check `admin_users` (D-019) and write the audit row in the same
 * transaction. The commands themselves are real (model.ts).
 */
import { useMemo } from "react";
import { createLocalStore } from "@/lib/local-store";
import type { AccountStatus } from "@/lib/domain";
import type { AuditEvent, User } from "@/types";
import type { AccountResult } from "./model";

type AdminStore = {
  accounts?: Record<string, AccountStatus>;
  audit?: AuditEvent[];
};

const EMPTY: AdminStore = {};
const store = createLocalStore<AdminStore>("mg-sim-admin");

export function useAdminStore() {
  return store.useValue() ?? EMPTY;
}

/** Users with this browser's status changes applied. */
export function useMergedUsers(base: User[]): User[] {
  const { accounts } = useAdminStore();
  return useMemo(
    () => base.map((u) => (accounts?.[u.id] ? { ...u, accountStatus: accounts[u.id] } : u)),
    [base, accounts],
  );
}

export function useMergedUser(base: User): User {
  const status = useAdminStore().accounts?.[base.id];
  return status ? { ...base, accountStatus: status } : base;
}

/** Repository audit events plus this browser's, newest first. */
export function useMergedAudit(base: AuditEvent[]): AuditEvent[] {
  const { audit } = useAdminStore();
  return useMemo(
    () =>
      [...base, ...(audit ?? []).filter((a) => !base.some((b) => b.id === a.id))].sort((a, b) =>
        b.occurredAt.localeCompare(a.occurredAt),
      ),
    [base, audit],
  );
}

/** Saves the new status and its audit event together. Returns false if the browser refused. */
export function saveAccountResult(result: AccountResult): boolean {
  const current = store.read() ?? {};
  return store.write({
    ...current,
    accounts: { ...current.accounts, [result.user.id]: result.user.accountStatus },
    audit: [...(current.audit ?? []), result.audit],
  });
}
