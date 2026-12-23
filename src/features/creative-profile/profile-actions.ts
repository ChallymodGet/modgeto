"use server";

/**
 * Creative profile writes with Supabase (Phase 8e-2a, D-055). Each action
 * checks the input with the forms' own schemas, takes the person from their
 * verified session, and writes through that session, so row level security
 * limits every change to their own records. Becoming a Creative creates
 * several rows at once and runs as one server-only database function.
 */
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { PASSWORD_CHECKS_PER_ACCOUNT } from "@/features/auth/policy";
import { activeSessionUserId, sessionUserId } from "@/features/auth/session-viewer";
import { percentToBps } from "@/lib/domain";
import {
  creativeProfilePatchSchema,
  onboardingSchema,
  paymentMethodListSchema,
  resetPasswordSchema,
} from "@/lib/schemas";
import { realAuthEnabled, supabaseEnv } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";
import { serviceClient } from "@/lib/supabase/service-client";
import type { Database } from "@/types/database";

export type SaveResult = { ok: true } | { ok: false; message: string };
export type OnboardingResult =
  { ok: true } | { ok: false; field?: "username"; message: string; signedOut?: boolean };

const FAILED = "Couldn't save. Check your connection and try again.";
const INVALID = "Check the highlighted details and try again.";

const USERNAME_TAKEN = "That username is taken. Try another.";

/** Finishes onboarding: the Creative profile, defaults, links and payment methods at once. */
export async function completeOnboardingAction(input: unknown): Promise<OnboardingResult> {
  if (!realAuthEnabled()) return { ok: false, message: FAILED };
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID };
  const userId = await sessionUserId();
  if (!userId) return { ok: false, signedOut: true, message: "Sign in again to finish." };

  const { identity, profile, business, paymentMethods } = parsed.data;
  const commitmentBps =
    business.commitment === "PERCENT" ? percentToBps(business.commitmentPercent ?? "") : null;
  const { data: outcome, error } = await serviceClient().rpc("become_creative", {
    p_user: userId,
    p_username: identity.username,
    p_display_name: identity.displayName,
    p_professional_title: identity.professionalTitle,
    p_introduction: profile.introduction,
    p_location: profile.location ?? "",
    p_disciplines: profile.disciplines,
    p_links: profile.links,
    p_availability: business.availability,
    p_availability_note: business.availabilityNote ?? "",
    p_default_currency: business.defaultCurrency,
    p_default_commitment_bps: commitmentBps as number,
    p_payment_methods: paymentMethods,
  });
  if (error || !outcome) return { ok: false, message: FAILED };
  switch (outcome) {
    case "CREATED":
    case "ALREADY_CREATIVE":
      return { ok: true };
    case "NOT_ACTIVE":
      return { ok: false, message: "Verify your email and phone first, then finish here." };
    case "NO_ACCOUNT":
      return { ok: false, signedOut: true, message: "Sign in again to finish." };
    default:
      return {
        ok: false,
        field: "username",
        message: outcome === "USERNAME:TAKEN" ? USERNAME_TAKEN : "Choose another username.",
      };
  }
}

/**
 * Sets or removes the Creative's profile image (D-060). The database accepts
 * only an image they uploaded for this purpose that passed its check.
 */
export async function setProfileImageAction(assetId: unknown): Promise<SaveResult> {
  if (!realAuthEnabled()) return { ok: false, message: FAILED };
  const parsed = z.guid().nullable().safeParse(assetId);
  if (!parsed.success) return { ok: false, message: FAILED };
  const session = await activeSessionUserId();
  if (!session) return { ok: false, message: "Sign in again to save." };
  if (session.userId === null) return { ok: false, message: session.message };
  const { error } = await (
    await serverClient()
  )
    .from("creative_profiles")
    .update({ avatar_asset_id: parsed.data })
    .eq("user_id", session.userId);
  if (!error) return { ok: true };
  return {
    ok: false,
    message: error.message === "ASSET_NOT_USABLE" ? "Upload the image again, then save." : FAILED,
  };
}

/** Saves one section of the Creative's profile (public information, availability, links, defaults). */
export async function saveCreativeProfileAction(input: unknown): Promise<SaveResult> {
  if (!realAuthEnabled()) return { ok: false, message: FAILED };
  const parsed = creativeProfilePatchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID };
  const session = await activeSessionUserId();
  if (!session) return { ok: false, message: "Sign in again to save." };
  if (session.userId === null) return { ok: false, message: session.message };
  const userId = session.userId;
  const db = await serverClient();
  const patch = parsed.data;

  switch (patch.section) {
    case "info": {
      const { error } = await db
        .from("creative_profiles")
        .update({
          display_name: patch.displayName,
          professional_title: patch.professionalTitle,
          introduction: patch.introduction,
          about: patch.about,
          location: patch.location,
        })
        .eq("user_id", userId);
      if (error) return { ok: false, message: FAILED };
      const { error: listError } = await db.rpc("set_creative_disciplines", {
        p_disciplines: patch.disciplines,
      });
      return listError ? { ok: false, message: FAILED } : { ok: true };
    }
    case "availability": {
      const { error } = await db
        .from("creative_profiles")
        .update({
          availability: patch.availability,
          availability_note: patch.availability === "LIMITED" ? patch.availabilityNote : null,
        })
        .eq("user_id", userId);
      return error ? { ok: false, message: FAILED } : { ok: true };
    }
    case "links": {
      const { error } = await db.rpc("set_creative_links", { p_links: patch.links });
      return error ? { ok: false, message: FAILED } : { ok: true };
    }
    case "defaults": {
      const { error } = await db.from("creative_commercial_defaults").upsert({
        creative_id: userId,
        default_currency: patch.defaultCurrency,
        default_commitment_bps: patch.defaultCommitmentBps,
      });
      return error ? { ok: false, message: FAILED } : { ok: true };
    }
  }
}

/** Saves the whole list of payment methods: edits, additions, pauses and removals. */
export async function savePaymentMethodsAction(input: unknown): Promise<SaveResult> {
  if (!realAuthEnabled()) return { ok: false, message: FAILED };
  const parsed = paymentMethodListSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID };
  const session = await activeSessionUserId();
  if (!session) return { ok: false, message: "Sign in again to save." };
  if (session.userId === null) return { ok: false, message: session.message };
  const db = await serverClient();
  const { error } = await db.rpc("set_creative_payment_methods", { p_methods: parsed.data });
  return error ? { ok: false, message: FAILED } : { ok: true };
}

/**
 * AUTH-007 change password: the current password is checked first, then the
 * new one is saved and other devices are signed out.
 */
export async function changePasswordAction(
  input: unknown,
): Promise<SaveResult | { ok: false; message: string; field: "current" | "password" }> {
  if (!realAuthEnabled()) return { ok: false, message: FAILED };
  const current = (input as { current?: unknown } | null)?.current;
  const parsed = resetPasswordSchema.safeParse(input);
  if (typeof current !== "string" || !current || !parsed.success) {
    return { ok: false, message: INVALID };
  }
  const db = await serverClient();
  const { data } = await db.auth.getUser();
  const user = data.user;
  const email = user?.email;
  if (!user || !email || user.is_anonymous) return { ok: false, message: "Sign in again to save." };

  // Each check is a sign-in from this server, so guesses are limited per account.
  const { data: allowed, error: limitError } = await serviceClient().rpc("note_action_rate", {
    p_bucket: "password_check",
    p_key: user.id,
    p_limit: PASSWORD_CHECKS_PER_ACCOUNT.limit,
    p_window_seconds: PASSWORD_CHECKS_PER_ACCOUNT.windowMinutes * 60,
  });
  if (limitError) return { ok: false, message: FAILED };
  if (!allowed) {
    return {
      ok: false,
      message: `Too many tries. Wait ${PASSWORD_CHECKS_PER_ACCOUNT.windowMinutes} minutes, then try again.`,
      field: "current",
    };
  }

  // Checked with a separate client, so this session and its cookies stay as they are.
  const { url, anonKey } = supabaseEnv();
  const checker = createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: wrong } = await checker.auth.signInWithPassword({ email, password: current });
  await checker.auth.signOut({ scope: "local" });
  if (wrong) {
    return wrong.code === "invalid_credentials"
      ? { ok: false, message: "Your current password isn't right. Try again.", field: "current" }
      : { ok: false, message: FAILED };
  }

  const { error } = await db.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return {
        ok: false,
        message: "Choose a password you haven't used for this account.",
        field: "password",
      };
    }
    if (error.code === "weak_password") {
      return {
        ok: false,
        message: "Choose a stronger password. Avoid common words and patterns.",
        field: "password",
      };
    }
    return { ok: false, message: FAILED };
  }
  await db.auth.signOut({ scope: "others" });
  return { ok: true };
}
