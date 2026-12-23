import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  CHECKOUT_REFERENCE,
  newCheckoutReference,
  paystackConfig,
  readTransaction,
  usdBillingEnabled,
  validWebhookSignature,
} from "./paystack";

// Made-up test-shaped values: never real keys.
const TEST_KEY = "sk_test_unit1";
const LIVE_KEY = "sk_live_unit1";
const env = (over: Record<string, string | undefined>) => over as NodeJS.ProcessEnv;

describe("paystackConfig", () => {
  it("is off without a key, or with a key of the wrong shape", () => {
    expect(paystackConfig(env({}))).toBeNull();
    expect(paystackConfig(env({ PAYSTACK_SECRET_KEY: "pk_test_abc" }))).toBeNull();
    expect(paystackConfig(env({ PAYSTACK_SECRET_KEY: "sk_test_" }))).toBeNull();
  });

  it("uses Paystack's API by default, with test and live keys", () => {
    expect(paystackConfig(env({ PAYSTACK_SECRET_KEY: TEST_KEY }))).toEqual({
      secretKey: TEST_KEY,
      baseUrl: "https://api.paystack.co",
    });
    expect(paystackConfig(env({ PAYSTACK_SECRET_KEY: LIVE_KEY }))?.baseUrl).toBe(
      "https://api.paystack.co",
    );
  });

  it("sends only a test key anywhere but Paystack", () => {
    const local = "http://127.0.0.1:54330/";
    expect(
      paystackConfig(env({ PAYSTACK_SECRET_KEY: TEST_KEY, PAYSTACK_BASE_URL: local }))?.baseUrl,
    ).toBe("http://127.0.0.1:54330");
    expect(
      paystackConfig(env({ PAYSTACK_SECRET_KEY: LIVE_KEY, PAYSTACK_BASE_URL: local })),
    ).toBeNull();
  });
});

describe("usdBillingEnabled", () => {
  it("is on only when set to true", () => {
    expect(usdBillingEnabled(env({}))).toBe(false);
    expect(usdBillingEnabled(env({ SUBSCRIPTION_USD_ENABLED: "1" }))).toBe(false);
    expect(usdBillingEnabled(env({ SUBSCRIPTION_USD_ENABLED: "true" }))).toBe(true);
  });
});

describe("checkout references", () => {
  it("are new each time and match the shape the database accepts", () => {
    const a = newCheckoutReference();
    expect(a).toMatch(CHECKOUT_REFERENCE);
    expect(newCheckoutReference()).not.toBe(a);
  });
});

describe("validWebhookSignature", () => {
  const body = JSON.stringify({ event: "charge.success", data: { reference: "mgs_x" } });
  const sign = (text: string, key = TEST_KEY) =>
    createHmac("sha512", key).update(text, "utf8").digest("hex");

  it("accepts Paystack's signature of the exact body", () => {
    expect(validWebhookSignature(body, sign(body), TEST_KEY)).toBe(true);
  });

  it("refuses a missing, malformed, other-key or changed-body signature", () => {
    expect(validWebhookSignature(body, null, TEST_KEY)).toBe(false);
    expect(validWebhookSignature(body, "abc", TEST_KEY)).toBe(false);
    expect(validWebhookSignature(body, sign(body, LIVE_KEY), TEST_KEY)).toBe(false);
    expect(validWebhookSignature(`${body} `, sign(body), TEST_KEY)).toBe(false);
    expect(validWebhookSignature(body, sign(body).toUpperCase(), TEST_KEY)).toBe(false);
  });
});

describe("readTransaction", () => {
  const data = {
    id: 4099260516,
    reference: "mgs_0123456789abcdef0123456789abcdef",
    status: "success",
    amount: 1250000,
    currency: "NGN",
    paid_at: "2026-12-23T10:00:00.000Z",
    customer: { customer_code: "CUS_abc123" },
    authorization: {
      authorization_code: "AUTH_abc123",
      brand: "visa",
      last4: "4081",
      exp_month: "12",
      exp_year: "2030",
      reusable: true,
    },
  };

  it("reads the parts the database needs, keeping amounts exact", () => {
    const tx = readTransaction(data);
    expect(tx).toMatchObject({
      id: "4099260516",
      reference: data.reference,
      status: "success",
      amountMinor: 1250000n,
      currency: "NGN",
      customerCode: "CUS_abc123",
      authorization: { authorization_code: "AUTH_abc123", last4: "4081", reusable: true },
    });
  });

  it("refuses data without a reference or a whole-number amount", () => {
    expect(readTransaction(null)).toBeNull();
    expect(readTransaction({ ...data, reference: undefined })).toBeNull();
    expect(readTransaction({ ...data, amount: 12.5 })).toBeNull();
    expect(readTransaction({ ...data, amount: "-5" })).toBeNull();
  });

  it("treats a card that can't be charged again as not reusable", () => {
    const tx = readTransaction({
      ...data,
      authorization: { ...data.authorization, reusable: "yes" },
    });
    expect(tx?.authorization?.reusable).toBe(false);
    expect(readTransaction({ ...data, authorization: null })?.authorization).toBeNull();
  });
});
