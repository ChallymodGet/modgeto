/**
 * Paystack for Modgeto's own subscription billing (Phase 12, D-065). Never
 * used for Client Project payments (CLAUDE.md §4).
 *
 * Settings:
 * - PAYSTACK_SECRET_KEY: from the Paystack dashboard. Server only.
 * - PAYSTACK_BASE_URL: Paystack's API (default https://api.paystack.co). The
 *   local stand-in (`pnpm paystack:start`) is used only with a test key, so a
 *   live key is never sent anywhere but Paystack.
 * - SUBSCRIPTION_USD_ENABLED: "true" once Paystack takes USD for this
 *   business; until then only the Nigeria market can pay (owner's choice).
 */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const PAYSTACK = "https://api.paystack.co";
const TIMEOUT_MS = 15_000;

export type PaystackConfig = { secretKey: string; baseUrl: string };

export function paystackConfig(env = process.env): PaystackConfig | null {
  const secretKey = env.PAYSTACK_SECRET_KEY;
  if (!secretKey || !/^sk_(test|live)_[A-Za-z0-9]+$/.test(secretKey)) return null;
  const baseUrl = (env.PAYSTACK_BASE_URL || PAYSTACK).replace(/\/+$/, "");
  // Anything but Paystack itself gets a test key only.
  if (baseUrl !== PAYSTACK && !secretKey.startsWith("sk_test_")) return null;
  return { secretKey, baseUrl };
}

export function usdBillingEnabled(env = process.env): boolean {
  return env.SUBSCRIPTION_USD_ENABLED === "true";
}

/** A new checkout reference: ours, unguessable, and the shape the database accepts. */
export function newCheckoutReference(): string {
  return `mgs_${crypto.randomUUID().replace(/-/g, "")}`;
}

export const CHECKOUT_REFERENCE = /^mgs_[0-9a-f]{32}$/;

/** Paystack signs each webhook body with the secret key (HMAC SHA-512, hex). */
export function validWebhookSignature(
  rawBody: string,
  signature: string | null,
  secretKey: string,
): boolean {
  if (!signature || !/^[0-9a-f]{128}$/.test(signature)) return false;
  const expected = createHmac("sha512", secretKey).update(rawBody, "utf8").digest();
  return timingSafeEqual(Buffer.from(signature, "hex"), expected);
}

/** The parts of a Paystack transaction the database needs. */
export type PaystackTransaction = {
  id: string;
  reference: string;
  status: string;
  amountMinor: bigint;
  currency: string;
  paidAt: string;
  customerCode: string | null;
  authorization: {
    authorization_code: string;
    brand: string | null;
    last4: string | null;
    exp_month: string | null;
    exp_year: string | null;
    reusable: boolean;
  } | null;
};

const s = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : null);

/** Reads a transaction from a verify answer or a charge.success webhook. */
export function readTransaction(data: unknown): PaystackTransaction | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const reference = s(d.reference);
  const amount = d.amount;
  if (!reference || (typeof amount !== "number" && typeof amount !== "string")) return null;
  if (!/^\d{1,15}$/.test(String(amount))) return null;
  const customer = (d.customer ?? {}) as Record<string, unknown>;
  const auth = d.authorization as Record<string, unknown> | null | undefined;
  const code = auth ? s(auth.authorization_code) : null;
  return {
    id: s(d.id) ?? "",
    reference,
    status: s(d.status) ?? "",
    amountMinor: BigInt(String(amount)),
    currency: s(d.currency) ?? "",
    paidAt: s(d.paid_at) ?? s(d.paidAt) ?? new Date().toISOString(),
    customerCode: s(customer.customer_code),
    authorization:
      auth && code
        ? {
            authorization_code: code,
            brand: s(auth.brand) ?? s(auth.card_type),
            last4: s(auth.last4),
            exp_month: s(auth.exp_month),
            exp_year: s(auth.exp_year),
            reusable: auth.reusable === true,
          }
        : null,
  };
}

async function call(
  config: PaystackConfig,
  path: string,
  init: { method: "GET" | "POST"; body?: unknown },
): Promise<{ ok: boolean; status: number; data: unknown; message: string }> {
  const res = await fetch(`${config.baseUrl}${path}`, {
    method: init.method,
    headers: {
      authorization: `Bearer ${config.secretKey}`,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as {
    status?: boolean;
    message?: string;
    data?: unknown;
  } | null;
  return {
    ok: res.ok && json?.status === true,
    status: res.status,
    data: json?.data ?? null,
    message: (json?.message ?? "").slice(0, 200),
  };
}

/** Starts Paystack's card payment page for a checkout. */
export async function initializeTransaction(
  config: PaystackConfig,
  input: {
    email: string;
    amountMinor: bigint;
    currency: "NGN" | "USD";
    reference: string;
    callbackUrl: string;
    metadata: Record<string, string | number>;
  },
): Promise<{ ok: true; url: string } | { ok: false; problem: string }> {
  const r = await call(config, "/transaction/initialize", {
    method: "POST",
    body: {
      email: input.email,
      amount: input.amountMinor.toString(),
      currency: input.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
      // A card can be charged again for renewals; other channels can't (D-065).
      channels: ["card"],
      metadata: { ...input.metadata, cancel_action: input.callbackUrl },
    },
  });
  const url = r.ok ? s((r.data as Record<string, unknown> | null)?.authorization_url) : null;
  if (!url || !/^https?:\/\//.test(url)) {
    return { ok: false, problem: `Paystack ${r.status}: ${r.message || "no payment page"}` };
  }
  return { ok: true, url };
}

/** Asks Paystack what happened to a payment. */
export async function verifyTransaction(
  config: PaystackConfig,
  reference: string,
): Promise<PaystackTransaction | null> {
  const r = await call(config, `/transaction/verify/${encodeURIComponent(reference)}`, {
    method: "GET",
  });
  return r.ok ? readTransaction(r.data) : null;
}

/**
 * Charges the saved card for a monthly renewal (Phase 12b, D-066). Paystack
 * refuses a reference it has seen, so retrying with the same reference never
 * charges twice. Returns null when Paystack gave no usable answer.
 */
export async function chargeAuthorization(
  config: PaystackConfig,
  input: {
    authorizationCode: string;
    email: string;
    amountMinor: bigint;
    currency: string;
    reference: string;
  },
): Promise<{ transaction: PaystackTransaction | null; message: string }> {
  const r = await call(config, "/transaction/charge_authorization", {
    method: "POST",
    body: {
      authorization_code: input.authorizationCode,
      email: input.email,
      amount: input.amountMinor.toString(),
      currency: input.currency,
      reference: input.reference,
      metadata: { purpose: "modgeto_capacity_renewal" },
    },
  });
  return { transaction: readTransaction(r.data), message: r.message };
}
