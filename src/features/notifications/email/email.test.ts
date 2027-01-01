import { describe, expect, it } from "vitest";
import { classifyBrevo, emailDelivery } from "./delivery";
import { scheduleAuthorised } from "./schedule-auth";
import { escapeHtml, renderEmail, safePath, settingsPath } from "./templates";

const SITE = "https://modgeto.example/";
const job = (over: Partial<Parameters<typeof renderEmail>[0]> = {}) => ({
  template: "RequestSubmitted",
  firstName: "Ada",
  payload: {
    title: "New Project Request",
    body: "Kemi Adeyemi sent a Request for Bloom & Co. Review the Brief, then reply.",
    href: "/app/creative/requests/7b0b7c43-37f4-4a76-9b8e-2d3a0c9f2f11",
    switch: "RequestSubmitted",
  },
  ...over,
});

describe("email templates (D-064, Brand Guidelines §27)", () => {
  it("greets, says what happened, and gives one action", () => {
    const e = renderEmail(job(), SITE)!;
    expect(e.subject).toBe("New Project Request");
    expect(e.text).toContain("Hi Ada,");
    expect(e.text).toContain(
      "Review Request: https://modgeto.example/app/creative/requests/7b0b7c43-37f4-4a76-9b8e-2d3a0c9f2f11",
    );
    expect(e.text).toContain("\nModgeto\n");
    expect(e.html).toContain(">Review Request</a>");
    expect(e.html).toContain("Bloom &amp; Co.");
  });

  it("says why it came and links to that workspace's email settings", () => {
    const e = renderEmail(job(), SITE)!;
    expect(e.text).toContain('email is on for "A Client submits a Request"');
    expect(e.text).toContain("https://modgeto.example/app/creative/settings/notifications");
    expect(settingsPath("/app/client/requests/x")).toBe("/app/client/account/notifications");
  });

  it("reminds people Modgeto doesn't collect Project payments, on payment emails only", () => {
    const pay = renderEmail(
      job({
        template: "PaymentConfirmed",
        payload: { ...job().payload, href: "/app/client/requests/abc" },
      }),
      SITE,
    )!;
    expect(pay.text).toContain("Modgeto doesn't collect Client Project payments.");
    expect(renderEmail(job(), SITE)!.text).not.toContain("doesn't collect");
  });

  it("escapes everything people typed", () => {
    const e = renderEmail(
      job({
        firstName: "<b>Ada</b>",
        payload: { ...job().payload, body: 'Kemi "<script>alert(1)</script>" sent a Request.' },
      }),
      SITE,
    )!;
    expect(e.html).not.toContain("<script>");
    expect(e.html).not.toContain("<b>Ada");
    expect(e.html).toContain("&lt;script&gt;");
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });

  it("keeps the subject on one line", () => {
    const e = renderEmail(job({ payload: { ...job().payload, title: "Hi\r\nBcc: x@y.z" } }), SITE)!;
    expect(e.subject).toBe("Hi Bcc: x@y.z");
  });

  it("links only inside the app", () => {
    expect(safePath("/app/client/projects/abc-123")).toBe("/app/client/projects/abc-123");
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/app/client/../x?y",
      "/\\evil",
      "/admin",
    ]) {
      expect(safePath(bad)).toBeNull();
    }
    expect(
      renderEmail(job({ payload: { ...job().payload, href: "//evil.example" } }), SITE),
    ).toBeNull();
  });

  it("works without a first name or a known switch", () => {
    const e = renderEmail(
      job({ firstName: null, payload: { ...job().payload, switch: "" } }),
      SITE,
    )!;
    expect(e.text.startsWith("Hi,\n")).toBe(true);
    expect(e.text).toContain("activity on your Modgeto account");
  });
});

describe("email delivery settings", () => {
  it("never pretends to send in production without Brevo", () => {
    expect(emailDelivery({ NODE_ENV: "production" } as NodeJS.ProcessEnv).kind).toBe("off");
    expect(
      emailDelivery({ NODE_ENV: "production", EMAIL_DELIVERY: "log" } as NodeJS.ProcessEnv).kind,
    ).toBe("off");
    expect(
      emailDelivery({ NODE_ENV: "production", EMAIL_DELIVERY: "brevo" } as NodeJS.ProcessEnv).kind,
    ).toBe("off");
    expect(
      emailDelivery({
        NODE_ENV: "production",
        EMAIL_DELIVERY: "brevo",
        BREVO_API_KEY: "k",
        BREVO_SENDER_EMAIL: "hello@modgeto.com",
      } as NodeJS.ProcessEnv),
    ).toMatchObject({ kind: "brevo", sender: { email: "hello@modgeto.com" } });
  });

  it("holds emails in production until the domain sender is set (D-082)", () => {
    expect(
      emailDelivery({
        NODE_ENV: "production",
        EMAIL_DELIVERY: "brevo",
        BREVO_API_KEY: "k",
      } as NodeJS.ProcessEnv),
    ).toEqual({ kind: "off", reason: "BREVO_SENDER_EMAIL is not set" });
  });

  it("never logs or uses the local inbox in a production build, even a preview (D-072)", () => {
    const preview = { NODE_ENV: "production", ENABLE_DEV_ROUTES: "true" };
    expect(emailDelivery(preview as unknown as NodeJS.ProcessEnv).kind).toBe("off");
    expect(
      emailDelivery({ ...preview, EMAIL_DELIVERY: "mailpit" } as unknown as NodeJS.ProcessEnv).kind,
    ).toBe("off");
  });

  it("logs locally by default and can use the local inbox", () => {
    expect(emailDelivery({ NODE_ENV: "development" } as NodeJS.ProcessEnv).kind).toBe("log");
    const m = emailDelivery({
      NODE_ENV: "development",
      EMAIL_DELIVERY: "mailpit",
    } as NodeJS.ProcessEnv);
    expect(m).toMatchObject({ kind: "mailpit", url: "http://127.0.0.1:54324" });
  });

  it("retries what may pass and gives up on what won't", () => {
    expect(classifyBrevo(201, "").result).toBe("sent");
    expect(classifyBrevo(400, "invalid email").result).toBe("fail");
    for (const status of [401, 403, 429, 500, 503])
      expect(classifyBrevo(status, "").result).toBe("retry");
  });
});

describe("the email schedule's secret", () => {
  const secret = "0123456789abcdef0123";
  it("accepts only the exact Bearer secret", () => {
    expect(scheduleAuthorised(`Bearer ${secret}`, secret)).toBe(true);
    expect(scheduleAuthorised(`Bearer ${secret}x`, secret)).toBe(false);
    expect(scheduleAuthorised(secret, secret)).toBe(false);
    expect(scheduleAuthorised(null, secret)).toBe(false);
  });
  it("refuses everything when the secret is missing or short", () => {
    expect(scheduleAuthorised("Bearer ", undefined)).toBe(false);
    expect(scheduleAuthorised("Bearer short", "short")).toBe(false);
  });
});
