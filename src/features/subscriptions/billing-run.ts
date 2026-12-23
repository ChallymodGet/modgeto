/**
 * The billing schedule (Phase 12b, D-066). The database decides what is due
 * (`claim_billing_work`): it ends cancelled and expired paid capacity, applies
 * scheduled lower capacities, sends past-due reminders, and hands back the
 * card charges to make and the ones to check. This module talks to Paystack
 * and records each outcome. A charge is never made twice: each has its own
 * reference, Paystack refuses a reference it has seen, and the database keeps
 * one automatic charge in flight per subscription.
 */
import "server-only";
import { serviceClient } from "@/lib/supabase/service-client";
import { applyPaystackPayment } from "./apply-payment";
import {
  CHECKOUT_REFERENCE,
  type PaystackConfig,
  type PaystackTransaction,
  chargeAuthorization,
  paystackConfig,
  verifyTransaction,
} from "./paystack";

type Work = {
  kind: "CHARGE" | "VERIFY";
  reference: string;
  authorization_code: string | null;
  email: string | null;
  amount_minor: number | string;
  currency: string;
};

export type BillingSummary = {
  skipped?: boolean;
  charged: number;
  failed: number;
  waiting: number;
};

/** Paystack's last word on a charge: settled, declined, or not known yet. */
type Outcome = "charged" | "failed" | "waiting";

async function settle(tx: PaystackTransaction | null, reference: string): Promise<Outcome> {
  if (!tx || tx.reference !== reference) return "waiting";
  if (tx.status === "success") {
    await applyPaystackPayment(tx);
    return "charged";
  }
  if (tx.status === "failed" || tx.status === "reversed") {
    const { error } = await serviceClient().rpc("renewal_failed", {
      p_reference: reference,
      p_problem: `Paystack: ${tx.status}`,
    });
    if (error) throw new Error(`renewal_failed: ${error.message}`);
    return "failed";
  }
  return "waiting";
}

async function charge(config: PaystackConfig, w: Work): Promise<Outcome> {
  if (!w.authorization_code || !w.email) {
    const { error } = await serviceClient().rpc("renewal_failed", {
      p_reference: w.reference,
      p_problem: "No saved card",
    });
    if (error) throw new Error(`renewal_failed: ${error.message}`);
    return "failed";
  }
  const { transaction } = await chargeAuthorization(config, {
    authorizationCode: w.authorization_code,
    email: w.email,
    amountMinor: BigInt(w.amount_minor),
    currency: w.currency,
    reference: w.reference,
  });
  return settle(transaction, w.reference);
}

export async function runBilling({ deadline }: { deadline: number }): Promise<BillingSummary> {
  const summary: BillingSummary = { charged: 0, failed: 0, waiting: 0 };
  const config = paystackConfig();
  if (!config) return { ...summary, skipped: true };

  const { data, error } = await serviceClient().rpc("claim_billing_work", { p_limit: 25 });
  if (error) throw new Error(`claim_billing_work: ${error.message}`);

  for (const w of (data ?? []) as Work[]) {
    // Anything not reached stays pending and is checked with Paystack on a later run.
    if (Date.now() > deadline || !CHECKOUT_REFERENCE.test(w.reference)) {
      summary.waiting++;
      continue;
    }
    try {
      let outcome: Outcome;
      if (w.kind === "CHARGE") {
        outcome = await charge(config, w);
      } else {
        const tx = await verifyTransaction(config, w.reference);
        // Paystack has no record of it: the charge never went out, so make it now.
        outcome = tx ? await settle(tx, w.reference) : await charge(config, w);
      }
      summary[outcome] += 1;
    } catch (err) {
      // Left pending: a later run asks Paystack what happened.
      console.error("[billing] charge not settled:", err instanceof Error ? err.message : err);
      summary.waiting++;
    }
  }
  return summary;
}
