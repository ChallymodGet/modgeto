"use server";

/**
 * Starting a Paystack payment for capacity (Phase 12a, D-065). The Creative
 * comes from the verified session; what they pay for and its price come from
 * the stored subscription and the D-001 table, never from the browser. The
 * database checks both again. Capacity changes only once Paystack confirms
 * the payment (apply-payment.ts).
 */
import { z } from "zod";
import { sessionUserId } from "@/features/auth/session-viewer";
import { repositories } from "@/features/data";
import { safeNext } from "@/features/auth/policy";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";
import { SITE_URL } from "@/lib/site";
import { planChange } from "./plan";
import {
  initializeTransaction,
  newCheckoutReference,
  paystackConfig,
  usdBillingEnabled,
} from "./paystack";

export type CheckoutActionResult = { ok: true; url: string } | { ok: false; message: string };

const FAILED = "We couldn't open Paystack. Nothing was charged. Try again.";
const inputSchema = z.object({
  target: z.number().int().min(2).max(10),
  market: z.enum(["NG", "INTL"]),
  returnTo: z.string().max(300).nullable().optional(),
});

/** Database refusals the Creative can act on. */
const KNOWN = new Set([
  "ACCOUNT_SUSPENDED",
  "MARKET_LOCKED",
  "INVALID_CAPACITY",
  "NOT_A_PAYMENT",
  "PRICE_CHANGED",
  "TOO_MANY_CHECKOUTS",
]);

export async function startCheckoutAction(input: unknown): Promise<CheckoutActionResult> {
  const config = paystackConfig();
  if (!realAuthEnabled() || !config) {
    return { ok: false, message: "Paying for capacity isn't open yet." };
  }
  const me = await sessionUserId();
  if (!me) return { ok: false, message: "Sign in again to continue." };
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose a capacity and try again." };
  const { target, returnTo } = parsed.data;

  const subscription = await repositories.subscriptions.getForCreative(me);
  if (!subscription) return { ok: false, message: "Set up your Creative profile first." };
  // Chosen once at the first upgrade (D-014); International waits for USD (owner's choice).
  const market = subscription.market ?? parsed.data.market;
  if (market === "INTL" && !usdBillingEnabled()) {
    return { ok: false, message: "Billing in US dollars opens soon. Choose Nigeria for now." };
  }

  const services = await repositories.services.listByCreative(me);
  const plan = planChange({
    subscription,
    services: services.map((s) => ({
      id: s.id,
      lifecycle: s.lifecycle,
      publishedAt: s.publishedAt,
    })),
    target,
    market,
  });
  if (plan.kind === "RECOVER_FIRST") {
    return {
      ok: false,
      message: "Pay the overdue amount first. You can change your capacity after that.",
    };
  }
  if (plan.kind !== "PAY") return { ok: false, message: "Choose a larger capacity to pay for." };

  const db = serviceClient();
  const { data: profile } = await db.from("profiles").select("email").eq("id", me).maybeSingle();
  if (!profile?.email) return { ok: false, message: FAILED };

  const reference = newCheckoutReference();
  const { error } = await db.rpc("start_checkout", {
    p_creative: me,
    p_target: plan.target,
    p_market: market,
    // Text keeps every digit; the database reads it as bigint.
    p_amount_minor: plan.price.amountMinor.toString() as never,
    p_reference: reference,
  });
  if (error) {
    return {
      ok: false,
      message: KNOWN.has(error.message) && error.details ? error.details : FAILED,
    };
  }

  // Paystack sends the Creative back here; the server then asks Paystack what happened.
  const back = safeNext(returnTo ?? null, "") || null;
  const callbackUrl = `${SITE_URL.replace(/\/+$/, "")}/api/paystack/callback${back ? `?returnTo=${encodeURIComponent(back)}` : ""}`;
  try {
    const started = await initializeTransaction(config, {
      email: profile.email,
      amountMinor: plan.price.amountMinor,
      currency: plan.price.currency === "USD" ? "USD" : "NGN",
      reference,
      callbackUrl,
      metadata: { purpose: "modgeto_capacity", capacity: plan.target },
    });
    if (started.ok) return { ok: true, url: started.url };
    await db.rpc("fail_checkout", { p_reference: reference, p_problem: started.problem });
  } catch (err) {
    await db.rpc("fail_checkout", {
      p_reference: reference,
      p_problem: err instanceof Error ? err.name : "Error",
    });
  }
  return { ok: false, message: FAILED };
}
