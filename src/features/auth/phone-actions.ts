"use server";

/**
 * Real phone verification (Phase 9b, AUTH-004, D-041, D-053), used when
 * DATA_SOURCE=supabase. The person must be signed in. By voice, Termii makes
 * the code, calls to read it out and checks it; otherwise the server makes it
 * and keeps only its hash. Either way the database applies the expiry, tries,
 * cooldown and send limits. The number is saved to the profile only when its
 * code is checked, and a delivery failure never verifies anything.
 */
import { createHash, randomInt } from "node:crypto";
import { headers } from "next/headers";
import { phoneSchema } from "@/lib/schemas";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";
import { serviceClient } from "@/lib/supabase/service-client";
import {
  checkProviderCode,
  deliverPhoneCode,
  phoneCodeDelivery,
  providerMakesCode,
} from "./phone-delivery";
import {
  OTP_LENGTH,
  OTP_RESEND_COOLDOWN_SECONDS,
  countryNotSupportedMessage,
  parseCountryCodes,
  phoneCountryAllowed,
  type PhoneSendResult,
  type PhoneVerifyResult,
} from "./policy";
import { sessionUserId } from "./session-viewer";

/** sha256 of "<user id>:<code>": the only form of the code the database sees. */
function hashCode(userId: string, code: string): string {
  return createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

/** The visitor's address, for the per-network limit. Vercel sets x-forwarded-for. */
async function clientIp(): Promise<string | null> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || h.get("x-real-ip")?.trim();
  return ip ? ip.slice(0, 64) : null;
}

/**
 * Sends a new code to the number given at sign-up, or to `newPhone` when the
 * person corrects it. Counts toward the send limits either way.
 */
export async function sendPhoneCodeAction(newPhone?: unknown): Promise<PhoneSendResult> {
  if (!realAuthEnabled()) return { ok: false, reason: "SEND_FAILED" };
  const supabase = await serverClient();
  // getUser checks the session with Supabase Auth and returns the pending number.
  const { data, error } = await supabase.auth.getUser();
  const user = data?.user;
  if (error || !user || user.is_anonymous) return { ok: false, reason: "SIGNED_OUT" };

  // Sign-up metadata is untrusted: it is only the number the person asked us to call.
  const pending = phoneSchema.safeParse(user.user_metadata?.pending_phone);
  let phone: string;
  if (newPhone !== undefined) {
    const parsed = phoneSchema.safeParse(newPhone);
    if (!parsed.success) {
      return {
        ok: false,
        reason: "INVALID_PHONE",
        message: parsed.error.issues[0]?.message ?? "Check the number and try again.",
      };
    }
    phone = parsed.data;
  } else if (pending.success) {
    phone = pending.data;
  } else {
    return { ok: false, reason: "NO_PHONE" };
  }

  const countries = parseCountryCodes(process.env.PHONE_CODE_COUNTRIES);
  if (!phoneCountryAllowed(phone, countries)) {
    return { ok: false, reason: "COUNTRY", message: countryNotSupportedMessage(countries) };
  }

  const delivery = phoneCodeDelivery();
  // Termii makes voice codes itself; otherwise the server makes one here.
  const code = providerMakesCode(delivery)
    ? null
    : String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, "0");
  const db = serviceClient();
  const { data: rows, error: issueError } = await db.rpc("issue_phone_code", {
    p_user: user.id,
    p_phone: phone,
    // Null for Termii-made codes and unknown addresses (the generated types say string).
    p_code_hash: (code && hashCode(user.id, code)) as string,
    p_ip: (await clientIp()) as string,
  });
  const row = rows?.[0];
  if (issueError || !row) return { ok: false, reason: "SEND_FAILED" };

  const shown = { channel: delivery.channel, logged: delivery.kind === "log" };
  switch (row.outcome) {
    case "VERIFIED":
      return { ok: false, reason: "ALREADY_VERIFIED" };
    case "NO_ACCOUNT":
      return { ok: false, reason: "SIGNED_OUT" };
    case "COOLDOWN":
      return {
        ok: false,
        reason: "COOLDOWN",
        phone: pending.success ? pending.data : phone,
        retryAfter: row.retry_after_seconds ?? OTP_RESEND_COOLDOWN_SECONDS,
        ...shown,
      };
    case "LIMIT":
      return { ok: false, reason: "LIMIT", retryAfter: row.retry_after_seconds ?? 3600 };
    case "ISSUED":
      break;
    default:
      return { ok: false, reason: "SEND_FAILED" };
  }

  const delivered = await deliverPhoneCode(phone, code, process.env, delivery);
  if (!delivered.ok) {
    await db.rpc("fail_phone_code", { p_id: row.verification_id });
    return { ok: false, reason: "SEND_FAILED" };
  }
  if (delivered.ref) {
    await db.rpc("attach_phone_code", { p_id: row.verification_id, p_provider_ref: delivered.ref });
  }
  // Remember a corrected number, so a reload or a later sign-in uses it.
  if (!pending.success || pending.data !== phone) {
    await supabase.auth.updateUser({ data: { pending_phone: phone } });
  }
  return { ok: true, phone, retryAfter: OTP_RESEND_COOLDOWN_SECONDS, ...shown };
}

export async function verifyPhoneCodeAction(code: unknown): Promise<PhoneVerifyResult> {
  if (!realAuthEnabled()) return { ok: false, reason: "FAILED" };
  if (typeof code !== "string" || !new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code)) {
    return { ok: false, reason: "FAILED" };
  }
  const userId = await sessionUserId();
  if (!userId) return { ok: false, reason: "SIGNED_OUT" };

  const db = serviceClient();
  const { data: opened, error: openError } = await db.rpc("open_phone_code", { p_user: userId });
  const open = opened?.[0];
  if (openError || !open) return { ok: false, reason: "FAILED" };
  switch (open.outcome) {
    case "OPEN":
      break;
    case "VERIFIED":
      return { ok: true };
    case "TOO_MANY_ATTEMPTS":
    case "EXPIRED":
    case "NO_CODE":
      return { ok: false, reason: open.outcome };
    default:
      return { ok: false, reason: "FAILED" };
  }

  // Termii-made codes are checked by Termii; its verdict is recorded as a try.
  let providerOk: boolean | null = null;
  if (open.provider_ref) {
    providerOk = await checkProviderCode(open.provider_ref, code, open.phone);
    if (providerOk === null) return { ok: false, reason: "FAILED" };
  }

  const { data: rows, error } = await db.rpc("answer_phone_code", {
    p_user: userId,
    p_id: open.verification_id,
    p_code_hash: hashCode(userId, code),
    p_provider_ok: providerOk as boolean,
  });
  const row = rows?.[0];
  if (error || !row) return { ok: false, reason: "FAILED" };
  switch (row.outcome) {
    case "VERIFIED":
      return { ok: true };
    case "WRONG_CODE":
      return { ok: false, reason: "WRONG_CODE", attemptsLeft: row.attempts_left ?? 0 };
    case "TOO_MANY_ATTEMPTS":
    case "EXPIRED":
    case "NO_CODE":
      return { ok: false, reason: row.outcome };
    default:
      return { ok: false, reason: "FAILED" };
  }
}
