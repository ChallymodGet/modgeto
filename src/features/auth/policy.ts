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
