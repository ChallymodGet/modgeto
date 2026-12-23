/**
 * Applies a Paystack payment Modgeto has confirmed with Paystack itself: from
 * the signed webhook, or from the server asking Paystack's API when the
 * Creative returns (D-065). Never from what the browser says. The database
 * applies each payment once and checks the amount and currency.
 */
import "server-only";
import { serviceClient } from "@/lib/supabase/service-client";
import { CHECKOUT_REFERENCE, type PaystackTransaction } from "./paystack";

export type ApplyResult = "APPLIED" | "ALREADY" | "MISMATCH" | "UNKNOWN" | "NOT_PAID";

export async function applyPaystackPayment(tx: PaystackTransaction): Promise<ApplyResult> {
  if (!CHECKOUT_REFERENCE.test(tx.reference)) return "UNKNOWN";
  if (tx.status !== "success") return "NOT_PAID";
  const { data, error } = await serviceClient().rpc("complete_checkout", {
    p_reference: tx.reference,
    // Text keeps every digit; the database reads it as bigint.
    p_amount_minor: tx.amountMinor.toString() as never,
    p_currency: tx.currency,
    p_paid_at: tx.paidAt,
    p_paystack_event_id: tx.id ? `trx_${tx.id}` : undefined,
    p_customer_code: tx.customerCode ?? undefined,
    p_authorization: (tx.authorization ?? undefined) as never,
  });
  if (error) throw new Error(`complete_checkout: ${error.message}`);
  return data as ApplyResult;
}

/** The checkout's state, for deciding whether asking Paystack is worthwhile. */
export async function checkoutStatus(reference: string): Promise<string | null> {
  if (!CHECKOUT_REFERENCE.test(reference)) return null;
  const { data } = await serviceClient()
    .from("subscription_checkouts")
    .select("status")
    .eq("reference", reference)
    .maybeSingle();
  return data?.status ?? null;
}
