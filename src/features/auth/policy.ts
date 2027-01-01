/**
 * Authentication limits and safe return paths (AUTH-004, docs/05 §36).
 * OTP values are D-041 (approved 19 November 2026).
 */

export const OTP_LENGTH = 6;
/** A code stops working after this long. */
export const OTP_EXPIRY_MINUTES = 10;
/** Wrong guesses allowed per code before a new one is needed. */
export const OTP_MAX_ATTEMPTS = 5;
/** Wait before another code can be sent. */
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
/** Email verification and password reset links. */
export const EMAIL_LINK_EXPIRY_HOURS = 24;

/**
 * Phone code send limits (D-053). Each code costs money, so these cap cost and
 * abuse. Mirrored in the `issue_phone_code` database function (checked by a test).
 */
export const PHONE_SEND_LIMITS = {
  perPhoneHour: 5,
  perPhoneDay: 10,
  perAccountDay: 10,
  perIpHour: 20,
} as const;

/** "Is this username free?" checks per network address (roadmap security gate, D-055). */
export const USERNAME_CHECKS_PER_NETWORK = { limit: 60, windowMinutes: 10 } as const;

/** Current-password checks when changing a password, per account (owner-approved, 8e-2a). */
export const PASSWORD_CHECKS_PER_ACCOUNT = { limit: 5, windowMinutes: 15 } as const;

/**
 * Sign-in, sign-up and emailed-link limits (D-072). Supabase only sees the
 * server's address, so these are ours. Network limits stay loose because many
 * phones share one address on mobile networks; email limits are tight. Windows
 * stay under a day, when old counts are cleared.
 */
export const AUTH_LIMITS = {
  /**
   * The tight limit counts one email from one network, so someone elsewhere
   * can't lock a person out by guessing at their email (D-082). The wider
   * per-email ceiling still stops guessing spread across many networks.
   */
  signIn: {
    perEmailNetwork: { limit: 10, windowMinutes: 15 },
    perEmail: { limit: 50, windowMinutes: 15 },
    perNetwork: { limit: 60, windowMinutes: 15 },
  },
  signUp: {
    perEmail: { limit: 5, windowMinutes: 60 },
    perNetwork: { limit: 20, windowMinutes: 60 },
  },
  /** Password reset and "send a new link" emails. */
  emailLink: {
    perEmail: { limit: 5, windowMinutes: 60 },
    perNetwork: { limit: 30, windowMinutes: 60 },
  },
} as const;

export type AuthLimitKind = keyof typeof AUTH_LIMITS;

/** How recent a reset-link session must be to set a new password (D-072). */
export const RESET_SESSION_MINUTES = 60;

/**
 * True when a session came from an emailed link (a reset link signs in with a
 * one-time code) within RESET_SESSION_MINUTES, not from a password sign-in
 * (D-072). Supabase keeps the original method and time when it refreshes a
 * session, so a refreshed old session doesn't count as recent.
 */
export function fromRecentEmailLink(
  claims: Record<string, unknown>,
  nowSeconds = Date.now() / 1000,
): boolean {
  const amr = Array.isArray(claims.amr) ? claims.amr : [];
  return amr.some((entry) => {
    if (typeof entry !== "object" || entry === null) return false;
    const { method, timestamp } = entry as { method?: unknown; timestamp?: unknown };
    return (
      (method === "otp" || method === "recovery") &&
      typeof timestamp === "number" &&
      nowSeconds - timestamp >= 0 &&
      nowSeconds - timestamp <= RESET_SESSION_MINUTES * 60
    );
  });
}

/** Guest sessions one network address may start in an hour (D-054). */
export const GUEST_STARTS_PER_NETWORK_HOUR = 30;

/** How a phone code reaches the person (D-053): read out in a call, or texted. */
export type PhoneCodeChannel = "voice" | "sms";

export type PhoneSendResult =
  | {
      ok: true;
      phone: string;
      channel: PhoneCodeChannel;
      /** Seconds until another code can be sent. */
      retryAfter: number;
      /** True when no call or text is made and the code is in the server log (local runs). */
      logged: boolean;
    }
  | {
      ok: false;
      reason: "COOLDOWN";
      phone: string;
      channel: PhoneCodeChannel;
      retryAfter: number;
      logged: boolean;
    }
  | { ok: false; reason: "LIMIT"; retryAfter: number }
  | { ok: false; reason: "ALREADY_VERIFIED" | "SIGNED_OUT" | "NO_PHONE" | "SEND_FAILED" }
  | { ok: false; reason: "INVALID_PHONE" | "COUNTRY"; message: string };

export type PhoneVerifyResult =
  | { ok: true }
  | { ok: false; reason: "WRONG_CODE"; attemptsLeft: number }
  | { ok: false; reason: "EXPIRED" | "TOO_MANY_ATTEMPTS" | "NO_CODE" | "SIGNED_OUT" | "FAILED" };

/**
 * Country calling codes we can reach, from a setting like "234" or "234,233"
 * (D-053). Empty means every country.
 */
export function parseCountryCodes(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((c) => c.trim().replace(/^\+/, ""))
    .filter((c) => /^[1-9]\d{0,2}$/.test(c));
}

/** Whether an E.164 number is in one of the allowed countries. */
export function phoneCountryAllowed(phone: string, codes: readonly string[]): boolean {
  return codes.length === 0 || codes.some((c) => phone.startsWith(`+${c}`));
}

/** "We can only reach numbers starting with +234 for now." */
export function countryNotSupportedMessage(codes: readonly string[]): string {
  const list = codes.map((c) => `+${c}`);
  const joined = list.length > 1 ? `${list.slice(0, -1).join(", ")} or ${list.at(-1)}` : list[0];
  return `We can't send codes to numbers in this country yet. Use a number starting with ${joined}.`;
}

/** "about 45 minutes", "about 3 hours": how long until codes can be sent again. */
export function describeWait(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes < 90) return minutes === 1 ? "about a minute" : `about ${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  return `about ${hours} hours`;
}

/** Any origin works: it only proves the path can't resolve to another site. */
const PROBE_ORIGIN = "https://modgeto.invalid";
/** Raw whitespace, control characters and backslashes. Browsers drop tabs and line breaks and read "\" as "/". */
const RAW_UNSAFE = /[\s\u0000-\u001F\u007F\\]/;
/** Percent-encoded control characters, anywhere. */
const ENCODED_CONTROL = /%(?:[01][0-9a-f]|7f)/i;
/** Percent-encoded "/" or "\" in the path, which some routers decode into a second slash. */
const ENCODED_SLASH = /%(?:2f|5c)/i;

/**
 * Where to send someone after authentication. Only same-site paths are
 * allowed, so a crafted link can't bounce users to another site (security
 * review M1): the path must pass every bypass check and still resolve to the
 * same origin. Returns the normalised path, or the fallback.
 */
export function safeNext(next: string | null | undefined, fallback = "/app"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  if (RAW_UNSAFE.test(next) || ENCODED_CONTROL.test(next)) return fallback;
  const path = next.split(/[?#]/, 1)[0];
  if (ENCODED_SLASH.test(path)) return fallback;
  let url: URL;
  try {
    url = new URL(next, PROBE_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== PROBE_ORIGIN) return fallback;
  // Never loop back into the auth flow itself.
  if (url.pathname.startsWith("/auth")) return fallback;
  return url.pathname + url.search + url.hash;
}

/** Keeps `next` on links between auth screens. */
export function withNext(path: string, next: string | null | undefined): string {
  const safe = next ? safeNext(next, "") : "";
  return safe ? `${path}?next=${encodeURIComponent(safe)}` : path;
}

/** "Submitting a Request" when returning to Review, so the screens can explain why. */
export function authContext(next: string | null | undefined): "SUBMIT_REQUEST" | "GENERAL" {
  return safeNext(next, "").endsWith("/review") ? "SUBMIT_REQUEST" : "GENERAL";
}
