import { describe, expect, it } from "vitest";
import {
  accountNameSchema,
  creativeLinkSchema,
  creativeProfileSchema,
  draftSaveSchema,
  emailSchema,
  moneyInput,
  paymentDeclarationSchema,
  percentInput,
  phoneSchema,
  proposalSchema,
  signUpSchema,
  usernameSchema,
} from "./index";

const firstError = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? null : result.error!.issues[0].message;

describe("field schemas", () => {
  it("normalises email and checks its shape", () => {
    expect(emailSchema.parse("  Ada@Example.com ")).toBe("ada@example.com");
    expect(firstError(emailSchema.safeParse("ada@"))).toMatch(/email address/);
  });

  it("accepts E.164 phones, stripping spaces and dashes (AUTH-004)", () => {
    expect(phoneSchema.parse("+234 803-123-4567")).toBe("+2348031234567");
    expect(firstError(phoneSchema.safeParse("08031234567"))).toMatch(/country code/);
  });

  it("applies the domain username rules with friendly messages", () => {
    expect(usernameSchema.parse("Ada-Okafor")).toBe("ada-okafor");
    expect(firstError(usernameSchema.safeParse("admin"))).toBe(
      "That username isn't available. Try another.",
    );
    expect(firstError(usernameSchema.safeParse("ab"))).toBe("Use 3 to 30 characters.");
  });

  it("parses money to minor units without floats", () => {
    expect(moneyInput("NGN").parse("150,000.50")).toBe(15_000_050n);
    expect(firstError(moneyInput("NGN").safeParse("0"))).toBe("Enter an amount above zero.");
    expect(moneyInput("NGN", { allowZero: true }).parse("0")).toBe(0n);
    expect(firstError(moneyInput("USD").safeParse("12.345"))).toMatch(/Enter an amount/);
  });

  it("parses percentages to basis points", () => {
    expect(percentInput().parse("12.5")).toBe(1_250);
    expect(firstError(percentInput({ min: 100 }).safeParse("0.5"))).toMatch(/from 1 to 100/);
  });
});

describe("form schemas", () => {
  it("validates sign up", () => {
    const ok = signUpSchema.safeParse({
      fullName: "Kemi Adeyemi",
      email: "kemi@example.com",
      phone: "+2348021112233",
      password: "correct-horse",
    });
    expect(ok.success).toBe(true);
    expect(
      firstError(
        signUpSchema.safeParse({
          fullName: " ",
          email: "x@example.com",
          phone: "+2348021112233",
          password: "longenough",
        }),
      ),
    ).toBe("Enter your full name.");
    expect(
      firstError(
        signUpSchema.safeParse({
          fullName: "A",
          email: "x@example.com",
          phone: "+2348021112233",
          password: "short",
        }),
      ),
    ).toBe("Use at least 8 characters.");
  });

  it("validates the Creative profile (PROF-002)", () => {
    const parsed = creativeProfileSchema.parse({
      displayName: "Ada Okafor",
      username: "Ada",
      professionalTitle: "Brand designer",
      introduction: "I design brands.",
      location: "",
    });
    expect(parsed).toMatchObject({ username: "ada", location: null });
  });

  it("requires a note for Request Changes (D-008)", () => {
    const base = {
      price: "520000",
      discount: null,
      commitmentPercent: "50",
      turnaround: { value: "3", unit: "WEEKS" },
      note: "",
      validUntil: null,
    };
    const changes = proposalSchema("NGN").safeParse({ ...base, kind: "CHANGES" });
    expect(changes.success).toBe(false);
    expect(changes.error!.issues[0].path).toEqual(["note"]);

    const quote = proposalSchema("NGN").parse({ ...base, kind: "QUOTE" });
    expect(quote).toMatchObject({
      price: 52_000_000n,
      commitmentPercent: 5_000,
      turnaround: { value: 3 },
    });
  });

  it("parses a percentage discount on a proposal", () => {
    const parsed = proposalSchema("NGN").parse({
      kind: "QUOTE",
      price: "520000",
      discount: { kind: "PERCENT", label: "Returning Client", percent: "5" },
      commitmentPercent: null,
      turnaround: { value: 2, unit: "WEEKS" },
      note: "Renewed.",
      validUntil: "2026-11-20",
    });
    expect(parsed.discount).toEqual({ kind: "PERCENT", label: "Returning Client", percent: 500 });
  });

  it("validates a payment declaration (PAY-004)", () => {
    const parsed = paymentDeclarationSchema("NGN").parse({
      paymentMethodId: "pm-ada-bank",
      amount: "190,000",
      paidOn: "2026-11-09",
      reference: "TRF-88213",
    });
    expect(parsed.amount).toBe(19_000_000n);
    expect(
      firstError(
        paymentDeclarationSchema("NGN").safeParse({
          paymentMethodId: "",
          amount: "1",
          paidOn: "2026-11-09",
          reference: "",
        }),
      ),
    ).toBe("Choose how you paid.");
  });
});

describe("profile links (security review M4)", () => {
  const link = (url: string) => creativeLinkSchema.safeParse({ type: "PORTFOLIO", url, label: "" });

  it("accepts http and https links", () => {
    expect(link("https://behance.net/ada").success).toBe(true);
    expect(link(" http://example.com ").success).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "//evil.example",
    "/relative",
    "example.com",
  ])("rejects %j with the usual message", (url) => {
    const result = link(url);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("Enter a full link starting with https://.");
  });
});

describe("accountNameSchema (AUTH-005)", () => {
  it("trims and requires a name", () => {
    expect(accountNameSchema.parse({ fullName: "  Kemi Adeyemi " })).toEqual({
      fullName: "Kemi Adeyemi",
    });
    expect(accountNameSchema.safeParse({ fullName: "   " }).success).toBe(false);
    expect(accountNameSchema.safeParse({ fullName: "a".repeat(101) }).success).toBe(false);
  });
});

describe("draft saves (D-049, D-054)", () => {
  const base = {
    serviceId: "00000000-0000-0000-0000-000000005001",
    selection: { packageId: "pkg-1", addOns: { "add-1": 2 }, options: { g1: ["o1"] } },
    answers: { q1: "Bloom & Co", q2: 3, q3: ["a", "b"] },
    validatedAgainstServiceAt: "2026-12-01T10:00:00.000Z",
  };

  it("accepts a well-formed draft", () => {
    expect(draftSaveSchema.safeParse(base).success).toBe(true);
  });

  it("refuses unknown selection fields and odd values", () => {
    expect(draftSaveSchema.safeParse({ ...base, selection: { price: 1 } }).success).toBe(false);
    expect(draftSaveSchema.safeParse({ ...base, selection: { addOns: { a: -1 } } }).success).toBe(
      false,
    );
    expect(draftSaveSchema.safeParse({ ...base, answers: { q1: { nested: true } } }).success).toBe(
      false,
    );
    expect(draftSaveSchema.safeParse({ ...base, serviceId: "svc-1" }).success).toBe(false);
  });

  it("keeps answers bounded", () => {
    expect(
      draftSaveSchema.safeParse({ ...base, answers: { q1: "x".repeat(20_001) } }).success,
    ).toBe(false);
  });
});

describe("Request command schemas (8e-2c-2)", () => {
  it("accepts well-formed commands", async () => {
    const { creativeCommandSchema, clientCommandSchema } = await import("./index");
    expect(creativeCommandSchema.safeParse({ type: "ACCEPT" }).success).toBe(true);
    expect(
      creativeCommandSchema.safeParse({ type: "ADJUST", amountMinor: -500n, reason: "Reversed" })
        .success,
    ).toBe(true);
    expect(
      clientCommandSchema.safeParse({
        type: "DECLARE_PAYMENT",
        method: { id: "m1", type: "PAYPAL", label: "PayPal" },
        amountMinor: 100n,
        paidOn: "2026-12-23",
        reference: null,
      }).success,
    ).toBe(true);
  });

  it("refuses odd amounts, unknown fields and empty messages", async () => {
    const { creativeCommandSchema, clientCommandSchema } = await import("./index");
    expect(
      creativeCommandSchema.safeParse({ type: "ADJUST", amountMinor: 500n, reason: "x" }).success,
    ).toBe(false);
    expect(
      creativeCommandSchema.safeParse({
        type: "CONFIRM_PAYMENT",
        declarationId: "d",
        amountMinor: 1.5,
      }).success,
    ).toBe(false);
    expect(creativeCommandSchema.safeParse({ type: "START", projectId: "x" }).success).toBe(false);
    expect(clientCommandSchema.safeParse({ type: "REPLY", message: "   " }).success).toBe(false);
    expect(creativeCommandSchema.safeParse({ type: "TAKE_OVER" }).success).toBe(false);
  });
});
