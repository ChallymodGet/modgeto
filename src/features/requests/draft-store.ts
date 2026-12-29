"use client";

/**
 * The Client's draft configuration and Brief answers while they move between
 * Configure, Brief and Review.
 *
 * This browser keeps a working copy in localStorage, so every step reads it at
 * once. With DATA_SOURCE=supabase the server holds the real draft (Phase 9c;
 * D-024, D-049, D-054): each change is saved a moment later, the first one
 * starting a Guest session, and opening a step takes the server's copy, so a
 * draft follows the person through sign-up, sign-in and verification, on any
 * device. Uploaded file names stay in this browser until file storage
 * (Phase 10). Selections hold only ids and whole numbers, so they serialise
 * as JSON.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { Answers, Selection } from "@/lib/domain";
import type { Service } from "@/types";
import { initialSelection } from "./configuration-steps";
import { deleteDraftAction, loadDraftAction, saveDraftAction } from "./draft-actions";
import { turnstileToken } from "@/features/auth/turnstile-client";

export type Draft = {
  selection: Selection;
  answers: Answers;
  /** Names and sizes of uploaded files by asset id, so they show again on return. */
  files?: Record<
    string,
    { name: string; sizeBytes: number; blocked?: "VIRUS" | "UNSCANNABLE" | "OTHER" }
  >;
  /** One key per draft, so repeated submits create one Request (CFG-006). */
  idempotencyKey?: string;
  /** Service.updatedAt the Client last reviewed, to detect changes (CFG-007). */
  validatedAgainstServiceAt: string;
  /** Changed here and not yet confirmed saved on the server (DATA_SOURCE=supabase). */
  unsaved?: boolean;
  updatedAt: string;
};

const key = (serviceId: string) => `mg-draft:${serviceId}`;
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: Draft | null }>();

function read(serviceId: string): Draft | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key(serviceId));
  } catch {
    // Storage can be blocked (private mode); the draft then lives only in memory.
    raw = memory.get(serviceId) ?? null;
  }
  const cached = cache.get(serviceId);
  if (cached && cached.raw === raw) return cached.value;
  let value: Draft | null = null;
  if (raw) {
    try {
      value = JSON.parse(raw) as Draft;
    } catch {
      value = null;
    }
  }
  cache.set(serviceId, { raw, value });
  return value;
}

const memory = new Map<string, string>();

function writeLocal(serviceId: string, draft: Omit<Draft, "updatedAt">) {
  const raw = JSON.stringify({ ...draft, updatedAt: new Date().toISOString() });
  try {
    window.localStorage.setItem(key(serviceId), raw);
  } catch {
    memory.set(serviceId, raw);
  }
  listeners.forEach((l) => l());
}

function removeLocal(serviceId: string) {
  try {
    window.localStorage.removeItem(key(serviceId));
  } catch {
    // Storage blocked: only the in-memory copy exists.
  }
  memory.delete(serviceId);
  listeners.forEach((l) => l());
}

export function saveDraft(serviceId: string, draft: Omit<Draft, "updatedAt">) {
  writeLocal(serviceId, { ...draft, unsaved: syncing || undefined });
  scheduleSave(serviceId);
}

/**
 * Saves part of the draft, keeping its other parts, or the Service's starting
 * selection when there is no draft yet. The idempotency key is kept only when
 * the patch carries it: a changed draft gets a fresh key at submission.
 */
export function patchDraft(service: Service, patch: Partial<Omit<Draft, "updatedAt">>) {
  const current = read(service.id);
  saveDraft(service.id, {
    selection: current?.selection ?? initialSelection(service),
    answers: current?.answers ?? {},
    files: current?.files,
    validatedAgainstServiceAt: current?.validatedAgainstServiceAt ?? service.updatedAt,
    ...patch,
  });
}

export function clearDraft(serviceId: string) {
  removeLocal(serviceId);
  if (!syncing) return;
  const timer = timers.get(serviceId);
  if (timer) clearTimeout(timer);
  timers.delete(serviceId);
  dirty.delete(serviceId);
  void deleteDraftAction(serviceId).catch(() => undefined);
}

/** Browser copies removed on sign-out: Request drafts and Creative onboarding drafts. */
const SIGN_OUT_PREFIXES = ["mg-draft:", "mg-onboarding:"];

/**
 * Removes every draft copy from this browser, on sign-out, so the next person
 * on a shared device never sees them. Server drafts stay with their owner.
 */
export function clearLocalDrafts() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && SIGN_OUT_PREFIXES.some((p) => k.startsWith(p))) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Storage blocked: only in-memory copies exist.
  }
  memory.clear();
  // The next person's drafts are loaded fresh.
  loaded.clear();
  listeners.forEach((l) => l());
}

// ---------------------------------------------------------------------------
// Server sync (DATA_SOURCE=supabase)
// ---------------------------------------------------------------------------

let syncing = false;
const SAVE_DELAY_MS = 500;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const inFlight = new Set<string>();
const dirty = new Set<string>();
const seen = new Set<string>();
const loaded = new Set<string>();

function scheduleSave(serviceId: string) {
  if (!syncing) return;
  const timer = timers.get(serviceId);
  if (timer) clearTimeout(timer);
  timers.set(
    serviceId,
    setTimeout(() => flush(serviceId), SAVE_DELAY_MS),
  );
}

/** Sends the current copy; one save per Service at a time, the latest copy last. */
function flush(serviceId: string) {
  timers.delete(serviceId);
  if (inFlight.has(serviceId)) {
    dirty.add(serviceId);
    return;
  }
  const draft = read(serviceId);
  if (!draft) return;
  inFlight.add(serviceId);
  const input = {
    serviceId,
    selection: draft.selection,
    answers: draft.answers,
    validatedAgainstServiceAt: draft.validatedAgainstServiceAt,
  };
  saveDraftAction(input)
    // Starting a Guest may need a Turnstile check first (D-068): run it, then
    // save once more. If it can't finish, the copy here stays unsaved and is
    // sent again later, or after sign-in.
    .then(async (first) => {
      if (first.ok || first.reason !== "CHALLENGE") return first;
      const token = await turnstileToken(first.siteKey);
      return token ? saveDraftAction(input, token) : first;
    })
    .then((result) => {
      // Saved, and nothing changed meanwhile: this copy now matches the server.
      if (result.ok && !dirty.has(serviceId) && !timers.has(serviceId)) {
        const current = read(serviceId);
        if (current?.unsaved) writeLocal(serviceId, { ...current, unsaved: undefined });
      }
    })
    .catch(() => undefined)
    .finally(() => {
      inFlight.delete(serviceId);
      if (dirty.delete(serviceId)) flush(serviceId);
    });
}

function flushAll() {
  for (const serviceId of [...timers.keys()]) {
    clearTimeout(timers.get(serviceId));
    flush(serviceId);
  }
}

/**
 * Takes the server's copy when a step opens. The server wins unless a change
 * made here hasn't been saved yet, which is sent again instead. With a session
 * but no server draft, the copy here is someone else's leftover and is removed.
 */
async function load(serviceId: string) {
  if (!syncing || loaded.has(serviceId)) return;
  loaded.add(serviceId);
  const result = await loadDraftAction(serviceId).catch(() => ({ ok: false }) as const);
  if (!result.ok || !result.session) return;
  if (timers.has(serviceId) || inFlight.has(serviceId)) return;
  const local = read(serviceId);
  // A change that never reached the server is kept and sent again.
  if (local?.unsaved) {
    scheduleSave(serviceId);
    return;
  }
  if (!result.draft) {
    if (local) removeLocal(serviceId);
    return;
  }
  writeLocal(serviceId, {
    ...result.draft,
    files: { ...local?.files, ...result.draft.files },
    idempotencyKey: local?.idempotencyKey,
  });
}

function setDraftSync(enabled: boolean) {
  if (syncing === enabled) return;
  syncing = enabled;
  if (enabled) seen.forEach((serviceId) => void load(serviceId));
}

/**
 * Turns on server drafts for the Configure, Brief and Review steps. Rendered
 * once by their layout; `enabled` is true only with DATA_SOURCE=supabase.
 */
export function DraftSync({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    setDraftSync(enabled);
    if (!enabled) return;
    const onHide = () => {
      if (document.visibilityState === "hidden") flushAll();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [enabled]);
  return null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = () => listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The saved draft for a Service, or null. Null during server render. */
export function useDraft(serviceId: string): Draft | null {
  useEffect(() => {
    seen.add(serviceId);
    void load(serviceId);
  }, [serviceId]);
  return useSyncExternalStore(
    subscribe,
    () => read(serviceId),
    () => null,
  );
}
