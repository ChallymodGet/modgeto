/**
 * Cloudflare Turnstile on Guest starts (D-054, D-068) and on sign-up, sign-in
 * and password reset requests (D-072). With Turnstile set up, the server checks
 * a Turnstile token with Cloudflare first; each form has its own action name,
 * so a token made for one can't be used for another.
 *
 * Without the keys, local runs skip the check. A production build without the
 * keys (Preview included) starts no Guests and refuses those forms: the
 * visitor's choices stay in their browser until the site is set up.
 *
 * Local testing can use Cloudflare's published test keys, which always pass:
 * https://developers.cloudflare.com/turnstile/troubleshooting/testing/
 */
import "server-only";

export type TurnstileMode =
  { kind: "on"; siteKey: string; secret: string } | { kind: "off" } | { kind: "refuse" };

/** One name per protected step, matching the browser's widget (Cloudflare: up to 32 of a-z, 0-9, - and _). */
export type TurnstileAction = "guest_start" | "sign_up" | "sign_in" | "password_reset";
export const TURNSTILE_ACTION: TurnstileAction = "guest_start";
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 10_000;

export function turnstileMode(env: NodeJS.ProcessEnv = process.env): TurnstileMode {
  const siteKey = env.TURNSTILE_SITE_KEY?.trim();
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (siteKey && secret) return { kind: "on", siteKey, secret };
  // Off only on a developer's machine; a production build without keys refuses (D-072).
  return env.NODE_ENV !== "production" ? { kind: "off" } : { kind: "refuse" };
}

/** Turnstile tokens are at most 2048 characters. */
export function plausibleToken(token: unknown): token is string {
  return typeof token === "string" && token.length > 0 && token.length <= 2048;
}

/**
 * True when Cloudflare accepts the token. Each token works once. Any failure
 * to reach Cloudflare counts as not accepted: the visitor's choices stay in
 * their browser, so nothing is lost.
 */
export async function verifyTurnstile(
  secret: string,
  token: unknown,
  ip: string | null,
  fetcher: typeof fetch = fetch,
  action: TurnstileAction = TURNSTILE_ACTION,
): Promise<boolean> {
  if (!plausibleToken(token)) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetcher(VERIFY_URL, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: unknown; action?: unknown };
    // A token made for another action on this site key isn't accepted.
    if (typeof data.action === "string" && data.action && data.action !== action) {
      return false;
    }
    return data.success === true;
  } catch {
    return false;
  }
}
