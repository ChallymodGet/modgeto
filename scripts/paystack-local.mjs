#!/usr/bin/env node
/**
 * A local stand-in for Paystack, for development and end-to-end tests only
 * (Phase 12a, D-065). It plays the parts Modgeto uses: start a payment, a card
 * page with Pay and Decline, ask what happened, and a signed webhook. No
 * money moves and no card details are taken.
 *
 *   PAYSTACK_SECRET_KEY=sk_test_... PAYSTACK_BASE_URL=http://127.0.0.1:54330 (for the app)
 *   pnpm paystack:local
 *
 * Settings: PAYSTACK_SECRET_KEY (a test key, required), PAYSTACK_LOCAL_PORT
 * (54330), PAYSTACK_LOCAL_WEBHOOK_URL (http://127.0.0.1:3000/api/paystack/webhook;
 * "off" sends none, to test the return check alone), PAYSTACK_LOCAL_CHARGE for
 * saved-card renewals: success (default), fail, or pending (answers "ongoing";
 * asking again later says it succeeded).
 */
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";

const KEY = process.env.PAYSTACK_SECRET_KEY ?? "";
if (!/^sk_test_[A-Za-z0-9]+$/.test(KEY)) {
  console.error(
    "paystack-local: set PAYSTACK_SECRET_KEY to a test key (sk_test_...). Live keys are refused.",
  );
  process.exit(1);
}
const PORT = Number(process.env.PAYSTACK_LOCAL_PORT ?? 54330);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const WEBHOOK =
  process.env.PAYSTACK_LOCAL_WEBHOOK_URL ?? "http://127.0.0.1:3000/api/paystack/webhook";
const CHARGE = process.env.PAYSTACK_LOCAL_CHARGE ?? "success";

/** reference -> transaction */
const transactions = new Map();
// Unique across restarts, as Paystack's transaction ids are.
let nextId = Date.now();

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 65536) req.destroy();
    });
    req.on("end", () => resolve(raw));
  });
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

function transactionData(t) {
  return {
    id: t.id,
    reference: t.reference,
    status: t.status,
    amount: t.amount,
    currency: t.currency,
    paid_at: t.paidAt,
    channel: "card",
    metadata: t.metadata,
    customer: { email: t.email, customer_code: t.customerCode },
    authorization:
      t.status === "success"
        ? {
            authorization_code: t.authorizationCode,
            card_type: "visa ",
            brand: "visa",
            last4: "4081",
            exp_month: "12",
            exp_year: "2030",
            reusable: true,
          }
        : null,
  };
}

async function sendWebhook(t) {
  if (WEBHOOK === "off") return;
  const body = JSON.stringify({ event: "charge.success", data: transactionData(t) });
  const signature = createHmac("sha512", KEY).update(body, "utf8").digest("hex");
  try {
    const res = await fetch(WEBHOOK, {
      method: "POST",
      headers: { "content-type": "application/json", "x-paystack-signature": signature },
      body,
    });
    console.log(`paystack-local: webhook ${t.reference} -> ${res.status}`);
  } catch (err) {
    console.log(`paystack-local: webhook ${t.reference} failed: ${err.message}`);
  }
}

function checkoutPage(t) {
  const amount = (t.amount / 100).toLocaleString("en-NG", { minimumFractionDigits: 2 });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Local Paystack</title></head><body style="font-family:system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem">
<h1>Local Paystack (test)</h1><p>No money moves. ${escape(t.email)} pays ${escape(t.currency)} ${escape(amount)}.</p>
<p>Reference: <code>${escape(t.reference)}</code></p>
<form method="post" action="/checkout/${escape(t.reference)}/pay"><button id="pay" type="submit">Pay</button></form>
<form method="post" action="/checkout/${escape(t.reference)}/decline" style="margin-top:1rem"><button id="decline" type="submit">Decline</button></form>
</body></html>`;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", ORIGIN);
  const path = url.pathname;
  const api = path.startsWith("/transaction/");
  if (api && req.headers.authorization !== `Bearer ${KEY}`) {
    return json(res, 401, { status: false, message: "Invalid key" });
  }

  if (req.method === "POST" && path === "/transaction/initialize") {
    let body;
    try {
      body = JSON.parse(await readBody(req));
    } catch {
      return json(res, 400, { status: false, message: "Invalid JSON" });
    }
    const amount = Number(body.amount);
    if (!body.email || !body.reference || !Number.isInteger(amount) || amount <= 0) {
      return json(res, 400, { status: false, message: "email, reference and amount are required" });
    }
    if (transactions.has(body.reference)) {
      return json(res, 400, { status: false, message: "Duplicate Transaction Reference" });
    }
    transactions.set(body.reference, {
      id: nextId++,
      reference: body.reference,
      email: body.email,
      amount,
      currency: body.currency ?? "NGN",
      callbackUrl: body.callback_url,
      metadata: body.metadata ?? {},
      status: "abandoned",
      paidAt: null,
      customerCode: `CUS_${randomBytes(6).toString("hex")}`,
      authorizationCode: `AUTH_${randomBytes(6).toString("hex")}`,
    });
    return json(res, 200, {
      status: true,
      message: "Authorization URL created",
      data: {
        authorization_url: `${ORIGIN}/checkout/${body.reference}`,
        access_code: randomBytes(8).toString("hex"),
        reference: body.reference,
      },
    });
  }

  if (req.method === "POST" && path === "/transaction/charge_authorization") {
    let body;
    try {
      body = JSON.parse(await readBody(req));
    } catch {
      return json(res, 400, { status: false, message: "Invalid JSON" });
    }
    const amount = Number(body.amount);
    if (
      !/^AUTH_/.test(body.authorization_code ?? "") ||
      !body.email ||
      !body.reference ||
      !Number.isInteger(amount)
    ) {
      return json(res, 400, {
        status: false,
        message: "authorization_code, email, reference and amount are required",
      });
    }
    if (transactions.has(body.reference)) {
      return json(res, 400, { status: false, message: "Duplicate Transaction Reference" });
    }
    const t = {
      id: nextId++,
      reference: body.reference,
      email: body.email,
      amount,
      currency: body.currency ?? "NGN",
      metadata: body.metadata ?? {},
      status: CHARGE === "fail" ? "failed" : "success",
      paidAt: CHARGE === "fail" ? null : new Date().toISOString(),
      customerCode: `CUS_${randomBytes(6).toString("hex")}`,
      authorizationCode: body.authorization_code,
    };
    transactions.set(body.reference, t);
    console.log(`paystack-local: charge ${t.reference} -> ${CHARGE}`);
    if (CHARGE === "success") await sendWebhook(t);
    const data = transactionData(t);
    if (CHARGE === "pending") data.status = "ongoing";
    return json(res, 200, { status: true, message: "Charge attempted", data });
  }

  const verify = path.match(/^\/transaction\/verify\/([^/]+)$/);
  if (req.method === "GET" && verify) {
    const t = transactions.get(decodeURIComponent(verify[1]));
    if (!t) return json(res, 400, { status: false, message: "Transaction reference not found" });
    return json(res, 200, {
      status: true,
      message: "Verification successful",
      data: transactionData(t),
    });
  }

  const page = path.match(/^\/checkout\/([^/]+)(\/pay|\/decline)?$/);
  if (page) {
    const t = transactions.get(page[1]);
    if (!t) {
      res.writeHead(404, { "content-type": "text/plain" });
      return res.end("Unknown payment");
    }
    if (req.method === "GET" && !page[2]) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(checkoutPage(t));
    }
    if (req.method === "POST" && page[2]) {
      if (t.status === "abandoned") {
        if (page[2] === "/pay") {
          t.status = "success";
          t.paidAt = new Date().toISOString();
          await sendWebhook(t);
        } else {
          t.status = "failed";
        }
      }
      const back = new URL(t.callbackUrl);
      back.searchParams.set("trxref", t.reference);
      back.searchParams.set("reference", t.reference);
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
  }

  json(res, 404, { status: false, message: "Not found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`paystack-local: listening on ${ORIGIN}, webhooks to ${WEBHOOK}`);
});
