/**
 * Paystack's webhook (D-065). Only a body signed with Modgeto's secret key is
 * read; a successful capacity payment is applied once, however often Paystack
 * sends it. Everything else is acknowledged and ignored (renewals and failed
 * charges arrive with Phase 12b).
 */
import { NextResponse } from "next/server";
import { applyPaystackPayment } from "@/features/subscriptions/apply-payment";
import {
  paystackConfig,
  readTransaction,
  validWebhookSignature,
} from "@/features/subscriptions/paystack";

const MAX_BODY = 512 * 1024;

export async function POST(request: Request) {
  const config = paystackConfig();
  if (!config) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) {
    return NextResponse.json({ error: "Too large" }, { status: 413 });
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "Too large" }, { status: 413 });
  if (!validWebhookSignature(raw, request.headers.get("x-paystack-signature"), config.secretKey)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let body: { event?: unknown; data?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }
  if (body.event === "charge.success") {
    const tx = readTransaction(body.data);
    if (tx) {
      try {
        await applyPaystackPayment(tx);
      } catch (err) {
        // Paystack retries a webhook that doesn't succeed.
        console.error("[paystack] webhook apply failed:", err instanceof Error ? err.message : err);
        return NextResponse.json({ error: "Try again" }, { status: 500 });
      }
    }
  }
  return NextResponse.json({ ok: true });
}
