"use client";

/**
 * Chooses how the auth screens talk to accounts. With DATA_SOURCE=supabase the
 * screens use real sign-in (Server Actions); otherwise the sessionStorage
 * simulation, so the app still demos without a database (Phase 9a ruling).
 * Phone codes are real too (Phase 9b): Termii by voice call or text, or the
 * server log on local runs.
 */
import { createContext, useContext, type ReactNode } from "react";
import {
  requestPasswordResetAction,
  resendVerificationAction,
  resetPasswordAction,
  signInAction,
  signUpAction,
  type AuthActionResult,
} from "./actions";
import { sendPhoneCodeAction, verifyPhoneCodeAction } from "./phone-actions";
import type { PhoneSendResult, PhoneVerifyResult } from "./policy";
import * as simulated from "./simulated-auth";
import { turnstileToken, type TurnstileAction } from "./turnstile-client";

/**
 * Sends a form; if the server asks for a Turnstile check (D-072), runs it and
 * sends the form once more with the token.
 */
async function withCheck(
  action: TurnstileAction,
  send: (token?: string) => Promise<AuthActionResult>,
): Promise<AuthActionResult> {
  const first = await send();
  if (first.ok || first.code !== "CHALLENGE") return first;
  const token = await turnstileToken(first.siteKey, action);
  if (!token) return { ok: false, message: first.message };
  const second = await send(token);
  // Never ask twice in a row: a second challenge reads as a plain error.
  return !second.ok && second.code === "CHALLENGE"
    ? { ok: false, message: second.message }
    : second;
}

export type AuthMode = "simulated" | "real";

type SignUpInput = { fullName: string; email: string; phone: string; password: string };

export type AuthBackend = {
  mode: AuthMode;
  signUp(input: SignUpInput, next: string | null): Promise<AuthActionResult>;
  signIn(input: { email: string; password: string }): Promise<AuthActionResult>;
  /** The email and phone just signed up with, for the verify screens to show. */
  pendingAccount(): { email: string; phone: string } | null;
  rememberPending(account: { email: string; phone: string }): void;
  resendVerificationEmail(next: string | null): Promise<AuthActionResult>;
  requestPasswordReset(email: string, next: string | null): Promise<AuthActionResult>;
  resetPassword(input: { password: string; confirm: string }): Promise<AuthActionResult>;
  /** Sends a code to the sign-up number, or to `newPhone` when it is corrected. */
  sendPhoneCode(newPhone?: string): Promise<PhoneSendResult>;
  verifyPhoneCode(code: string): Promise<PhoneVerifyResult>;
};

// Display only: the address just signed up with. Nothing secret is stored.
const PENDING_KEY = "mg-auth-pending";
let pendingCache: { raw: string | null; value: { email: string; phone: string } | null } = {
  raw: null,
  value: null,
};
function readPending(): { email: string; phone: string } | null {
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(PENDING_KEY);
  } catch {
    raw = null;
  }
  if (raw !== pendingCache.raw) {
    let value: { email: string; phone: string } | null = null;
    try {
      value = raw ? (JSON.parse(raw) as { email: string; phone: string }) : null;
    } catch {
      value = null;
    }
    pendingCache = { raw, value };
  }
  return pendingCache.value;
}
function writePending(account: { email: string; phone: string }) {
  try {
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(account));
  } catch {
    // Storage blocked: the verify screens fall back to "your email address".
  }
}

const real: AuthBackend = {
  mode: "real",
  async signUp(input, next) {
    const result = await withCheck("sign_up", (token) => signUpAction(input, next, token));
    if (result.ok) writePending({ email: input.email.trim().toLowerCase(), phone: input.phone });
    return result;
  },
  signIn: (input) => withCheck("sign_in", (token) => signInAction(input, token)),
  pendingAccount: readPending,
  rememberPending: writePending,
  async resendVerificationEmail(next) {
    const email = readPending()?.email;
    if (!email) return { ok: false, message: "Sign in again to get a new link." };
    return resendVerificationAction(email, next);
  },
  requestPasswordReset: (email, next) =>
    withCheck("password_reset", (token) => requestPasswordResetAction({ email }, next, token)),
  resetPassword: (input) => resetPasswordAction(input),
  sendPhoneCode: (newPhone) => sendPhoneCodeAction(newPhone),
  verifyPhoneCode: (code) => verifyPhoneCodeAction(code),
};

const sim: AuthBackend = {
  mode: "simulated",
  signUp: (input) => simulated.signUp(input),
  signIn: (input) => simulated.signIn(input),
  pendingAccount: () => simulated.pendingAccount(),
  rememberPending: () => {},
  resendVerificationEmail: () => simulated.resendVerificationEmail(),
  requestPasswordReset: () => simulated.requestPasswordReset(),
  resetPassword: () => simulated.resetPassword(),
  sendPhoneCode: (newPhone) => simulated.sendPhoneCode(newPhone),
  verifyPhoneCode: (code) => simulated.verifyPhoneCode(code),
};

const AuthBackendContext = createContext<AuthBackend>(sim);

export function AuthBackendProvider({ mode, children }: { mode: AuthMode; children: ReactNode }) {
  return (
    <AuthBackendContext.Provider value={mode === "real" ? real : sim}>
      {children}
    </AuthBackendContext.Provider>
  );
}

export function useAuthBackend(): AuthBackend {
  return useContext(AuthBackendContext);
}
