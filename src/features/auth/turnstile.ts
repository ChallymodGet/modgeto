/**
 * Cloudflare Turnstile on Guest starts (D-054, D-068). A visitor's first
 * saved choice starts a Guest session on the server; with Turnstile set up,
 * the server first checks a Turnstile token with Cloudflare.
 *
 * Without the keys, local runs and Preview start Guests as before. Production
 * without the keys starts no Guests (owner's choice): the visitor's choices
 * stay in their browser and are saved once they sign up or sign in.
 *
 * Local testing can use Cloudflare's published test keys, which always pass:
 * https://developers.cloudflare.com/turnstile/troubleshooting/testing/
 */
import "server-only";
import { previewRoutesEnabled } from "@/lib/preview";

export type TurnstileMode =
  { kind: "on"; siteKey: string; secret: string } | { kind: "off" } | { kind: "refuse" };

export const TURNSTILE_ACTION = "guest_start";
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 10_000;

export function turnstileMode(
  env: NodeJS.ProcessEnv = process.env,
  preview = previewRoutesEnabled(),
): TurnstileMode {
  const siteKey = env.TURNSTILE_SITE_KEY?.trim();
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (siteKey && secret) return { kind: "on", siteKey, secret };
  return env.NODE_ENV !== "production" || preview ? { kind: "off" } : { kind: "refuse" };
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
    if (typeof data.action === "string" && data.action && data.action !== TURNSTILE_ACTION) {
      return false;
    }
    return data.success === true;
  } catch {
    return false;
  }
}
