"use server";

/**
 * Real sign-in (Phase 9a), used when DATA_SOURCE=supabase. Supabase Auth with
 * email and password only (AUTH-001); every input is checked again here with
 * the same schemas the forms use. Messages follow docs/09 and never reveal
 * whether an email has an account (D-041).
 */
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/schemas";
import { SITE_URL } from "@/lib/site";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";
import { authGate, type AuthGate } from "./auth-gate";
import { guestId, moveGuestDrafts, rememberPendingSignUp } from "./guest-drafts";
import {
  countryNotSupportedMessage,
  parseCountryCodes,
  fromRecentEmailLink,
  phoneCountryAllowed,
  safeNext,
} from "./policy";

export type AuthActionResult =
  | { ok: true; /** Signed in, but the phone still needs its code (D-053). */ needsPhone?: boolean }
  | { ok: false; message: string; code?: "EMAIL_NOT_CONFIRMED" | "LINK_EXPIRED" }
  /** Run Turnstile with this site key, then send the form again with the token (D-072). */
  | { ok: false; message: string; code: "CHALLENGE"; siteKey: string };

const INVALID = "Check the highlighted details and try again.";
const UNAVAILABLE = "We couldn't reach Modgeto just now. Try again in a moment.";
const RATE_LIMITED = "Too many tries. Wait a few minutes, then try again.";

function notEnabled(): AuthActionResult {
  return { ok: false, message: UNAVAILABLE };
}

const CHECK_NEEDED = "Complete the security check, then try again.";

/** The reply when the checks in front of a form say no (D-072). */
function gateRefusal(gate: Exclude<AuthGate, { ok: true }>): AuthActionResult {
  switch (gate.reason) {
    case "CHALLENGE":
      return { ok: false, code: "CHALLENGE", siteKey: gate.siteKey, message: CHECK_NEEDED };
    case "LIMIT":
      return { ok: false, message: RATE_LIMITED };
    default:
      return { ok: false, message: UNAVAILABLE };
  }
}

/**
 * Where emailed links point. Any production build uses SITE_URL (or its fixed
 * default), never the request's own Origin header (D-072); only local runs
 * follow the page's address.
 */
async function appOrigin(): Promise<string> {
  if (process.env.NODE_ENV === "production") return SITE_URL;
  return (await headers()).get("origin") ?? SITE_URL;
}

/** The link in the email returns here first (`/auth/confirm`), then to `next`. */
async function confirmUrl(next: string | null | undefined): Promise<string> {
  const safe = safeNext(next, "");
  const query = safe ? `?next=${encodeURIComponent(safe)}` : "?next=%2Fapp";
  return `${await appOrigin()}/auth/confirm${query}`;
}

function isRateLimited(code: string | undefined): boolean {
  return code === "over_request_rate_limit" || code === "over_email_send_rate_limit";
}

export async function signUpAction(
  input: unknown,
  next: string | null,
  turnstileToken?: unknown,
): Promise<AuthActionResult> {
  if (!realAuthEnabled()) return notEnabled();
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID };
  const { fullName, email, phone, password } = parsed.data;
  // Only numbers we can reach can be verified (D-053), so say so before the account exists.
  const countries = parseCountryCodes(process.env.PHONE_CODE_COUNTRIES);
  if (!phoneCountryAllowed(phone, countries)) {
    return { ok: false, message: countryNotSupportedMessage(countries) };
  }
  const gate = await authGate("signUp", email, { action: "sign_up", token: turnstileToken });
  if (!gate.ok) return gateRefusal(gate);

  const supabase = await serverClient();
  const guest = await guestId(supabase);
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: await confirmUrl(next),
      // The phone is confirmed by code before it is saved to the profile (Phase 9b).
      data: { full_name: fullName, pending_phone: phone },
    },
  });
  // The new account takes the Guest's drafts now, so they are there whichever
  // browser opens the email link (D-054). A confirmed email returns a user with
  // no identities; a repeated unconfirmed one returns the earlier account, which
  // the database refuses, so another person's email can't receive drafts.
  // The Guest session then ends here.
  if (!error && guest && data.user && (data.user.identities?.length ?? 0) > 0) {
    const moved = await moveGuestDrafts(guest, data.user.id, true);
    // Otherwise the Guest keeps its session and drafts, which move when this
    // browser opens the email link for this address (D-072) or they sign in.
    if (moved && !data.session) await supabase.auth.signOut({ scope: "local" });
    if (!moved) await rememberPendingSignUp(email);
  }
  if (error) {
    if (isRateLimited(error.code)) return { ok: false, message: RATE_LIMITED };
    if (error.code === "weak_password") {
      return { ok: false, message: "Choose a stronger password. Avoid common words and patterns." };
    }
    // An existing email gets the same answer as a new one (no account discovery).
    if (error.code !== "user_already_exists" && error.code !== "email_exists") {
      return { ok: false, message: UNAVAILABLE };
    }
  }
  return { ok: true };
}

export async function signInAction(
  input: unknown,
  turnstileToken?: unknown,
): Promise<AuthActionResult> {
  if (!realAuthEnabled()) return notEnabled();
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID };
  const gate = await authGate("signIn", parsed.data.email, {
    action: "sign_in",
    token: turnstileToken,
  });
  if (!gate.ok) return gateRefusal(gate);

  const supabase = await serverClient();
  const guest = await guestId(supabase);
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (!error) {
    // The Guest's drafts join the account; a Guest draft replaces the account's
    // draft for the same Service (D-054).
    if (guest && data.user) await moveGuestDrafts(guest, data.user.id, false);
    // The new session is already on this client, so row level security returns their own profile.
    const { data: profile } = await supabase
      .from("profiles")
      .select("phone_verified_at")
      .maybeSingle();
    return { ok: true, needsPhone: !profile?.phone_verified_at };
  }
  if (error.code === "email_not_confirmed") {
    return {
      ok: false,
      code: "EMAIL_NOT_CONFIRMED",
      message: "Confirm your email first. Open the link we sent you, or send a new one.",
    };
  }
  if (isRateLimited(error.code)) return { ok: false, message: RATE_LIMITED };
  if (error.code === "invalid_credentials") {
    return {
      ok: false,
      message: "That email and password don't match. Try again or reset your password.",
    };
  }
  // Locked while it is being deleted (D-069).
  if (error.code === "user_banned") {
    return {
      ok: false,
      message: "This account is being deleted. Contact Modgeto support if that's a mistake.",
    };
  }
  return { ok: false, message: UNAVAILABLE };
}

export async function resendVerificationAction(
  email: string,
  next: string | null,
): Promise<AuthActionResult> {
  if (!realAuthEnabled()) return notEnabled();
  const parsed = forgotPasswordSchema.safeParse({ email });
  // Same reply either way, so this can't be used to discover accounts.
  if (!parsed.success) return { ok: true };
  // Limits only: this follows a sign-up or sign-in that already passed the check.
  const gate = await authGate("emailLink", parsed.data.email, null);
  if (!gate.ok) return gateRefusal(gate);
  const supabase = await serverClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: await confirmUrl(next) },
  });
  if (error && isRateLimited(error.code)) return { ok: false, message: RATE_LIMITED };
  return { ok: true };
}

/** AUTH-007: always the same reply, whether or not the email has an account. */
export async function requestPasswordResetAction(
  input: unknown,
  next: string | null,
  turnstileToken?: unknown,
): Promise<AuthActionResult> {
  if (!realAuthEnabled()) return notEnabled();
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID };
  const gate = await authGate("emailLink", parsed.data.email, {
    action: "password_reset",
    token: turnstileToken,
  });
  if (!gate.ok) return gateRefusal(gate);
  const supabase = await serverClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: await confirmUrl(next),
  });
  if (error && isRateLimited(error.code)) return { ok: false, message: RATE_LIMITED };
  return { ok: true };
}

/**
 * Saves a new password for the person who opened a reset link, then signs
 * them out everywhere so they sign in again with it. A session that signed in
 * with a password can't use this: changing a password needs the current one.
 */
export async function resetPasswordAction(input: unknown): Promise<AuthActionResult> {
  if (!realAuthEnabled()) return notEnabled();
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: INVALID };
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  if (
    !data?.claims?.sub ||
    data.claims.is_anonymous === true ||
    !fromRecentEmailLink(data.claims as Record<string, unknown>)
  ) {
    return { ok: false, code: "LINK_EXPIRED", message: "That link has expired." };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return { ok: false, message: "Choose a password you haven't used for this account." };
    }
    if (error.code === "weak_password") {
      return { ok: false, message: "Choose a stronger password. Avoid common words and patterns." };
    }
    return { ok: false, message: UNAVAILABLE };
  }
  await supabase.auth.signOut({ scope: "global" });
  return { ok: true };
}

/** Signs out on this device. Sample-data mode has no session, so it only navigates. */
export async function signOutAction(): Promise<never> {
  if (realAuthEnabled()) {
    const supabase = await serverClient();
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect("/auth/sign-in");
}
