"use client";

/**
 * SIMULATED Admin writes for sample-data mode: account status changes and
 * the audit events they create. With real accounts (8e-2e) Server Actions
 * save them (admin-actions.ts), and these hooks return the server's data
 * unchanged. The commands themselves are real (model.ts).
 */
import { useMemo } from "react";
import { useRealData } from "@/features/data/data-mode";
import { createLocalStore } from "@/lib/local-store";
import type { AccountStatus, ModerationStatus } from "@/lib/domain";
import type { AuditEvent, Service, ServiceCategory, User } from "@/types";
import type { AccountResult } from "./model";

type AdminStore = {
  accounts?: Record<string, AccountStatus>;
  moderation?: Record<string, ModerationStatus>;
  /** The full list once an Admin has changed it in this browser. */
  categories?: ServiceCategory[];
  audit?: AuditEvent[];
};

const EMPTY: AdminStore = {};
const store = createLocalStore<AdminStore>("mg-sim-admin");

function useAdminStore() {
  const value = store.useValue() ?? EMPTY;
  // With real accounts nothing from this browser is applied.
  return useRealData() ? EMPTY : value;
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

/** Services with this browser's moderation changes applied. */
export function useModeratedServices(base: Service[]): Service[] {
  const { moderation } = useAdminStore();
  return useMemo(
    () => base.map((s) => (moderation?.[s.id] ? { ...s, moderation: moderation[s.id] } : s)),
    [base, moderation],
  );
}

/** Saves the new moderation state and its audit event together. */
export function saveModerationResult(result: { service: Service; audit: AuditEvent }): boolean {
  const current = store.read() ?? {};
  return store.write({
    ...current,
    moderation: { ...current.moderation, [result.service.id]: result.service.moderation },
    audit: [...(current.audit ?? []), result.audit],
  });
}

export function useCategories(base: ServiceCategory[]): ServiceCategory[] {
  return useAdminStore().categories ?? base;
}

export function saveCategories(list: ServiceCategory[]): boolean {
  const current = store.read() ?? {};
  return store.write({ ...current, categories: list });
}
