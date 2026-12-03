"use client";

/**
 * SIMULATED notification storage for the fixture phase: notifications created
 * by Request commands in this browser, and which ones have been read. Phase 8
 * replaces it with the notifications table (owner-only access, docs/03).
 */
import { useMemo } from "react";
import { createLocalStore } from "@/lib/local-store";
import type { Notification } from "@/types";
import { type Workspace, forWorkspace } from "./model";

type Store = {
  created?: Notification[];
  /** Notification id → when it was read here. */
  read?: Record<string, string>;
};

const EMPTY: Store = {};
const store = createLocalStore<Store>("mg-sim-notifications");

/** Repository notifications plus ones created here, with read state applied, newest first. */
export function mergeNotifications(
  base: Notification[],
  value: Store,
  userId: string,
): Notification[] {
  const created = (value.created ?? []).filter(
    (n) => n.userId === userId && !base.some((b) => b.id === n.id),
  );
  return [...base, ...created]
    .map((n) => (n.readAt === null && value.read?.[n.id] ? { ...n, readAt: value.read[n.id] } : n))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function useNotifications(base: Notification[], userId: string, workspace: Workspace) {
  const value = store.useValue() ?? EMPTY;
  return useMemo(
    () => forWorkspace(mergeNotifications(base, value, userId), workspace),
    [base, value, userId, workspace],
  );
}

/** Unread count for the header badge: server-known unread ids, less any read here, plus new ones. */
export function useUnreadCount(unreadIds: string[], userId: string, workspace: Workspace): number {
  const value = store.useValue() ?? EMPTY;
  const stillUnread = unreadIds.filter((id) => !value.read?.[id]).length;
  const created = forWorkspace(
    (value.created ?? []).filter((n) => n.userId === userId && !value.read?.[n.id]),
    workspace,
  ).length;
  return stillUnread + created;
}

export function markRead(ids: string[], at = new Date().toISOString()): boolean {
  if (ids.length === 0) return true;
  const current = store.read() ?? {};
  const read = { ...current.read };
  for (const id of ids) read[id] ??= at;
  return store.write({ ...current, read });
}

export function addNotifications(list: Notification[]): boolean {
  if (list.length === 0) return true;
  const current = store.read() ?? {};
  return store.write({ ...current, created: [...(current.created ?? []), ...list] });
}
