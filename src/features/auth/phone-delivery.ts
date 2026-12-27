/**
 * Delivers phone verification codes (Phase 9b, D-053) through Termii, by voice
 * call or text, or to the server log on local runs.
 *
 * By voice, Termii makes the code, reads it out and later checks it (Voice
 * Token and Verify Token, as Termii set up for the account); we keep its pin
 * id. By text or log, the server makes the code and keeps its hash.
 *
 * Settings:
 * - PHONE_CODE_DELIVERY: "termii" or "log". Unset means "log" outside
 *   production builds (never on previews either, D-072) and nothing in
 *   production, so a misconfigured site fails closed instead of guessing.
 * - PHONE_CODE_CHANNEL: "voice" (default; no Sender ID or CAC needed) or "sms".
 * - TERMII_BASE_URL, TERMII_API_KEY: from the Termii dashboard.
 * - TERMII_SENDER_ID and TERMII_SMS_ROUTE ("dnd", default, or "generic"): SMS only.
 *
 * A failed delivery never verifies anything: the caller marks the code unusable.
 */
import "server-only";
import { OTP_EXPIRY_MINUTES, OTP_LENGTH, OTP_MAX_ATTEMPTS, type PhoneCodeChannel } from "./policy";

export type Delivery =
  | { kind: "termii"; channel: PhoneCodeChannel }
  | { kind: "log"; channel: PhoneCodeChannel }
  | { kind: "off"; channel: PhoneCodeChannel };

export function phoneCodeChannel(env = process.env): PhoneCodeChannel {
  return env.PHONE_CODE_CHANNEL === "sms" ? "sms" : "voice";
}

/** True when Termii makes and checks the code (voice), so the server never sees it. */
export function providerMakesCode(delivery: Delivery): boolean {
  return delivery.kind === "termii" && delivery.channel === "voice";
}

/**
 * Codes are written to the log only on a developer's machine. A production
 * build never logs them, even with ENABLE_DEV_ROUTES (D-072): without Termii it
 * sends nothing.
 */
export function phoneCodeDelivery(env = process.env): Delivery {
  const channel = phoneCodeChannel(env);
  const setting = env.PHONE_CODE_DELIVERY;
  if (setting === "termii") return { kind: "termii", channel };
  const logAllowed = env.NODE_ENV !== "production";
  if ((setting === "log" || !setting) && logAllowed) return { kind: "log", channel };
  return { kind: "off", channel };
}

/** The text read out or sent. Matches the sample message submitted to Termii. */
export function codeMessage(code: string): string {
  return `Your Modgeto verification code is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes. Do not share it with anyone.`;
}

/** Shows only the first digits and last three in logs. */
function mask(phone: string): string {
  return `${phone.slice(0, 4)}…${phone.slice(-3)}`;
}

const TIMEOUT_MS = 10_000;

type TermiiSettings = { base: string; apiKey: string };

function termiiSettings(env: NodeJS.ProcessEnv): TermiiSettings | null {
  const base = env.TERMII_BASE_URL?.replace(/\/+$/, "");
  const apiKey = env.TERMII_API_KEY;
  if (!base?.startsWith("https://") || !apiKey) {
    console.error("Termii is not configured: set TERMII_BASE_URL (https) and TERMII_API_KEY.");
    return null;
  }
  return { base, apiKey };
}

/** POSTs to Termii. Returns the JSON reply (even for error statuses), or null when unreachable. */
async function termiiPost(
  url: string,
  body: Record<string, unknown>,
  what: string,
  phone: string,
): Promise<{ status: number; json: Record<string, unknown> | null } | null> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { status: res.status, json };
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    console.error(`Termii ${what} for ${mask(phone)} failed: ${name}`);
    return null;
  }
}

function logRefusal(
  what: string,
  phone: string,
  reply: { status: number; json: Record<string, unknown> | null },
) {
  const message = typeof reply.json?.message === "string" ? reply.json.message.slice(0, 200) : "";
  console.error(`Termii ${what} for ${mask(phone)} failed: ${reply.status} ${message}`);
}

export type DeliveryResult =
  /** `ref` is Termii's pin id when Termii made the code. */
  { ok: true; ref: string | null } | { ok: false };

/**
 * Sends a code. `code` is the server's code, or null when Termii makes it
 * (providerMakesCode). Never throws.
 */
export async function deliverPhoneCode(
  phone: string,
  code: string | null,
  env = process.env,
  delivery = phoneCodeDelivery(env),
): Promise<DeliveryResult> {
  if (delivery.kind === "off") {
    console.error("Phone codes are switched off: set PHONE_CODE_DELIVERY.");
    return { ok: false };
  }
  if (delivery.kind === "log") {
    if (!code) return { ok: false };
    // Local runs only (see phoneCodeDelivery): stands in for the call or text.
    console.info(`[phone code] ${delivery.channel} to ${phone}: ${code}`);
    return { ok: true, ref: null };
  }

  const termii = termiiSettings(env);
  if (!termii) return { ok: false };
  // Termii wants international numbers without the "+".
  const digits = phone.slice(1);

  if (delivery.channel === "voice") {
    // Termii Voice Token: Termii makes the code and calls to read it out. Its
    // own expiry and tries match ours (D-041); ours are checked first anyway.
    const reply = await termiiPost(
      `${termii.base}/api/sms/otp/send/voice`,
      {
        api_key: termii.apiKey,
        phone_number: digits,
        pin_attempts: OTP_MAX_ATTEMPTS,
        pin_time_to_live: OTP_EXPIRY_MINUTES,
        pin_length: OTP_LENGTH,
      },
      "voice call",
      phone,
    );
    if (!reply) return { ok: false };
    const pinId = reply.json?.pinId ?? reply.json?.pin_id;
    if (reply.status >= 200 && reply.status < 300 && typeof pinId === "string" && pinId) {
      return { ok: true, ref: pinId.slice(0, 100) };
    }
    logRefusal("voice call", phone, reply);
    return { ok: false };
  }

  const from = env.TERMII_SENDER_ID;
  if (!from || !code) {
    console.error("Termii SMS needs TERMII_SENDER_ID.");
    return { ok: false };
  }
  const reply = await termiiPost(
    `${termii.base}/api/sms/send`,
    {
      api_key: termii.apiKey,
      to: digits,
      from,
      sms: codeMessage(code),
      type: "plain",
      // DND reaches numbers that block promotional texts (Termii's advice for codes).
      channel: env.TERMII_SMS_ROUTE === "generic" ? "generic" : "dnd",
    },
    "text",
    phone,
  );
  if (!reply) return { ok: false };
  if (reply.status >= 200 && reply.status < 300 && reply.json?.code === "ok") {
    return { ok: true, ref: null };
  }
  logRefusal("text", phone, reply);
  return { ok: false };
}

/**
 * Asks Termii whether `code` is right for a code Termii made (Verify Token).
 * Returns true or false for Termii's verdict, or null when Termii couldn't be
 * asked or didn't give one (the try isn't counted then).
 */
export async function checkProviderCode(
  pinId: string,
  code: string,
  phone: string,
  env = process.env,
): Promise<boolean | null> {
  const termii = termiiSettings(env);
  if (!termii) return null;
  const reply = await termiiPost(
    `${termii.base}/api/sms/otp/verify`,
    { api_key: termii.apiKey, pin_id: pinId, pin: code },
    "code check",
    phone,
  );
  if (!reply) return null;
  const verified = reply.json?.verified;
  if (verified === true || verified === "True" || verified === "true") return true;
  if (verified === false || verified === "False" || verified === "false") return false;
  // A wrong or used-up code can come back as 400 or 422 without a verdict. Other
  // statuses (a bad key, rate limits, outages) are our problem, not a wrong guess.
  if (reply.status === 400 || reply.status === 422) return false;
  logRefusal("code check", phone, reply);
  return null;
}
