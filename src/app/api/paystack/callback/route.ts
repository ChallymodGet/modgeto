/**
 * Where Paystack sends a Creative back after paying for capacity (D-065). The
 * browser's return proves nothing, so the server asks Paystack's API what
 * happened and applies a successful payment (once; the webhook may have
 * already). Then it shows the Subscription page with the outcome.
 */
import { safeNext } from "@/features/auth/policy";
import { applyPaystackPayment, checkoutStatus } from "@/features/subscriptions/apply-payment";
import {
  CHECKOUT_REFERENCE,
  paystackConfig,
  verifyTransaction,
} from "@/features/subscriptions/paystack";

const SUBSCRIPTION = "/app/creative/subscription";

/**
 * A relative redirect: the browser stays on the address it came back to, where
 * its session cookie lives (an absolute URL built here can name another host).
 */
function backTo(params: URLSearchParams): Response {
  const query = params.toString();
  return new Response(null, {
    status: 303,
    headers: {
      location: query ? `${SUBSCRIPTION}?${query}` : SUBSCRIPTION,
      "cache-control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") ?? url.searchParams.get("trxref") ?? "";
  const back = safeNext(url.searchParams.get("returnTo"), "") || null;
  const to = new URLSearchParams();
  if (back) to.set("returnTo", back);

  const config = paystackConfig();
  if (!config || !CHECKOUT_REFERENCE.test(reference)) {
    return backTo(to);
  }
  to.set("checkout", reference);

  // Only checkouts that exist and aren't settled are worth asking Paystack about.
  const status = await checkoutStatus(reference);
  if (status === "PENDING" || status === "SUPERSEDED") {
    try {
      const tx = await verifyTransaction(config, reference);
      if (tx && tx.reference === reference) {
        const result = await applyPaystackPayment(tx);
        if (result === "NOT_PAID" && ["failed", "abandoned", "reversed"].includes(tx.status)) {
          to.set("paid", "0");
        }
      }
    } catch (err) {
      // The webhook still applies it; the page waits for it.
      console.error(
        "[paystack] verify on return failed:",
        err instanceof Error ? err.message : err,
      );
    }
  }
  return backTo(to);
}
