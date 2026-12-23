"use server";

/**
 * Account writes with real accounts (Phase 8e-2d, D-055): a Client's name,
 * email switches, reading notifications and the Creative's free Service.
 * Each action takes the person from the verified session and writes through
 * that session, so row level security limits every change to their own rows.
 */
import { z } from "zod";
import { activeSessionUserId, sessionUserId } from "@/features/auth/session-viewer";
import { repositories } from "@/features/data";
import { EMAIL_EVENT_IDS } from "@/features/notifications/email-events";
import { consumesCapacity } from "@/lib/domain";
import { accountNameSchema } from "@/lib/schemas";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";

export type SaveResult = { ok: true } | { ok: false; message: string };

const FAILED = "Couldn't save. Check your connection and try again.";
const SIGNED_OUT = "Sign in again to save.";

const emailPreferenceSchema = z.strictObject({
  event: z.string().refine((id) => EMAIL_EVENT_IDS.has(id)),
  on: z.boolean(),
});
/** At most a page of notifications at once. */
const notificationIdsSchema = z.array(z.guid()).min(1).max(200);

async function signedIn(): Promise<string | null> {
  if (!realAuthEnabled()) return null;
  return sessionUserId();
}

/** For changes others see: a suspended account is refused (D-059). */
async function activeUser(): Promise<{ userId: string } | { userId: null; message: string }> {
  if (!realAuthEnabled()) return { userId: null, message: SIGNED_OUT };
  return (await activeSessionUserId()) ?? { userId: null, message: SIGNED_OUT };
}

/** The person's full name, shown to Creatives on their Requests and Projects. */
export async function saveAccountNameAction(input: unknown): Promise<SaveResult> {
  const parsed = accountNameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter your full name." };
  const session = await activeUser();
  if (session.userId === null) return { ok: false, message: session.message };
  const userId = session.userId;
  const { error } = await (
    await serverClient()
  )
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", userId);
  return error ? { ok: false, message: FAILED } : { ok: true };
}

/** Turns email on or off for one kind of update (D-043). In-app stays on. */
export async function saveEmailPreferenceAction(input: unknown): Promise<SaveResult> {
  const parsed = emailPreferenceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: FAILED };
  const userId = await signedIn();
  if (!userId) return { ok: false, message: SIGNED_OUT };
  const { error } = await (await serverClient()).from("notification_email_preferences").upsert({
    user_id: userId,
    event_type: parsed.data.event,
    email_enabled: parsed.data.on,
  });
  return error ? { ok: false, message: FAILED } : { ok: true };
}

/** Marks the person's own notifications read; ones already read keep their time. */
export async function markNotificationsReadAction(ids: unknown): Promise<SaveResult> {
  const parsed = notificationIdsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, message: FAILED };
  const userId = await signedIn();
  if (!userId) return { ok: false, message: SIGNED_OUT };
  const { error } = await (
    await serverClient()
  )
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .in("id", parsed.data)
    .is("read_at", null);
  return error ? { ok: false, message: FAILED } : { ok: true };
}

/** The Service that stays published if paid capacity ends (SUB-003, D-016). */
export async function setFreeServiceAction(serviceId: unknown): Promise<SaveResult> {
  const id = z.guid().safeParse(serviceId);
  if (!id.success) return { ok: false, message: FAILED };
  const session = await activeUser();
  if (session.userId === null) return { ok: false, message: session.message };
  const userId = session.userId;
  // Only one of the Creative's own Services that counts toward capacity.
  const services = await repositories.services.listByCreative(userId);
  const service = services.find((s) => s.id === id.data);
  if (!service || !consumesCapacity(service.lifecycle)) {
    return { ok: false, message: "Choose one of your published Services." };
  }
  const { error } = await (
    await serverClient()
  )
    .from("creative_profiles")
    .update({ selected_free_service_id: id.data })
    .eq("user_id", userId);
  return error ? { ok: false, message: FAILED } : { ok: true };
}
