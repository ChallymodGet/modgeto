/**
 * The checks in front of sign-up, sign-in and emailed links (D-072): a
 * Turnstile check where the form has one, then per-email and per-network
 * limits. Emails are counted by a hash, so the limit table never holds them.
 */
import "server-only";
import { createHash } from "node:crypto";
import { serviceClient } from "@/lib/supabase/service-client";
import { AUTH_LIMITS, type AuthLimitKind } from "./policy";
import { clientIp } from "./request-ip";
import { turnstileMode, verifyTurnstile, type TurnstileAction } from "./turnstile";

export type AuthGate =
  | { ok: true }
  /** Run Turnstile with this site key, then send the form again with the token. */
  | { ok: false; reason: "CHALLENGE"; siteKey: string }
  /** A production build without Turnstile keys refuses these forms. */
  | { ok: false; reason: "REFUSED" }
  | { ok: false; reason: "LIMIT" }
  | { ok: false; reason: "FAILED" };

const BUCKETS: Record<AuthLimitKind, string> = {
  signIn: "auth_sign_in",
  signUp: "auth_sign_up",
  emailLink: "auth_email_link",
};

/** A hash of the email address, so the limit table never stores the address itself. */
export function emailKey(email: string): string {
  return createHash("sha256").update(`email:${email.trim().toLowerCase()}`).digest("hex");
}

/** A hash of the email address on one network (D-082), stored the same way. */
export function emailNetworkKey(email: string, ip: string): string {
  return createHash("sha256").update(`email:${email.trim().toLowerCase()}|ip:${ip}`).digest("hex");
}

type Check = { bucket: string; key: string; limit: number; windowMinutes: number };

/** The limits one attempt counts against, tightest first. */
export function limitChecks(kind: AuthLimitKind, email: string, ip: string | null): Check[] {
  const limits: (typeof AUTH_LIMITS)[AuthLimitKind] = AUTH_LIMITS[kind];
  const network = ip ?? "unknown";
  const checks: Check[] = [];
  if ("perEmailNetwork" in limits) {
    checks.push({
      bucket: `${BUCKETS[kind]}_email_ip`,
      key: emailNetworkKey(email, network),
      ...limits.perEmailNetwork,
    });
  }
  checks.push(
    { bucket: `${BUCKETS[kind]}_email`, key: emailKey(email), ...limits.perEmail },
    { bucket: `${BUCKETS[kind]}_ip`, key: network, ...limits.perNetwork },
  );
  return checks;
}

export async function authGate(
  kind: AuthLimitKind,
  email: string,
  turnstile: { action: TurnstileAction; token: unknown } | null,
): Promise<AuthGate> {
  const ip = await clientIp();
  if (turnstile) {
    const mode = turnstileMode();
    if (mode.kind === "refuse") return { ok: false, reason: "REFUSED" };
    if (
      mode.kind === "on" &&
      !(await verifyTurnstile(mode.secret, turnstile.token, ip, fetch, turnstile.action))
    ) {
      return { ok: false, reason: "CHALLENGE", siteKey: mode.siteKey };
    }
  }
  const db = serviceClient();
  for (const check of limitChecks(kind, email, ip)) {
    const { data: allowed, error } = await db.rpc("note_action_rate", {
      p_bucket: check.bucket,
      p_key: check.key,
      p_limit: check.limit,
      p_window_seconds: check.windowMinutes * 60,
    });
    if (error) return { ok: false, reason: "FAILED" };
    if (!allowed) return { ok: false, reason: "LIMIT" };
  }
  return { ok: true };
}
