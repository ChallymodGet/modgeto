/**
 * Hands a rendered email to Brevo (Phase 11b, D-064), to the local Mailpit
 * inbox, or to the server log.
 *
 * Settings:
 * - EMAIL_DELIVERY: "brevo", "mailpit" or "log". Unset means "log" outside
 *   production builds (never on previews either, D-072) and nothing in
 *   production, so a misconfigured site leaves emails waiting instead of
 *   pretending to send them.
 * - BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME: Brevo.
 * - MAILPIT_URL: the local inbox (default http://127.0.0.1:54324, the one
 *   `supabase start` runs).
 */
import "server-only";
import type { RenderedEmail } from "./templates";

export type EmailDelivery =
  | { kind: "brevo"; apiKey: string; sender: { email: string; name: string } }
  | { kind: "mailpit"; url: string; sender: { email: string; name: string } }
  | { kind: "log" }
  | { kind: "off"; reason: string };

/** "sent"; "retry" for errors that may pass; "fail" for ones that won't. */
export type SendOutcome =
  { result: "sent" } | { result: "retry"; error: string } | { result: "fail"; error: string };

const TIMEOUT_MS = 10_000;

export function emailDelivery(env = process.env): EmailDelivery {
  const sender = {
    email: env.BREVO_SENDER_EMAIL || "modgetdesigns@gmail.com",
    name: env.BREVO_SENDER_NAME || "Modgeto",
  };
  const setting = env.EMAIL_DELIVERY;
  if (setting === "brevo") {
    if (!env.BREVO_API_KEY) return { kind: "off", reason: "BREVO_API_KEY is not set" };
    // The Gmail fallback fails DMARC through Brevo and lands in spam (D-082).
    if (env.NODE_ENV === "production" && !env.BREVO_SENDER_EMAIL) {
      return { kind: "off", reason: "BREVO_SENDER_EMAIL is not set" };
    }
    return { kind: "brevo", apiKey: env.BREVO_API_KEY, sender };
  }
  // Log and Mailpit are for a developer's machine only, never a production build (D-072).
  const local = env.NODE_ENV !== "production";
  if (setting === "mailpit" && local) {
    return { kind: "mailpit", url: env.MAILPIT_URL || "http://127.0.0.1:54324", sender };
  }
  if ((setting === "log" || !setting) && local) return { kind: "log" };
  return { kind: "off", reason: "EMAIL_DELIVERY is not set to brevo" };
}

/**
 * Brevo's answer, sorted (developers.brevo.com, POST /v3/smtp/email):
 * 201/202 accepted; 400 a message Brevo will never take (bad address,
 * content); anything else (401/403 key problems, 429 limits, 5xx) may pass
 * later, so it is retried on the schedule.
 */
export function classifyBrevo(status: number, detail: string): SendOutcome {
  if (status === 201 || status === 202 || status === 200) return { result: "sent" };
  const error = `Brevo ${status}${detail ? `: ${detail.slice(0, 300)}` : ""}`;
  return status === 400 ? { result: "fail", error } : { result: "retry", error };
}

async function post(url: string, headers: Record<string, string>, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  return { status: res.status, detail: (await res.text().catch(() => "")).slice(0, 500) };
}

export async function deliverEmail(
  delivery: EmailDelivery,
  to: { email: string; name: string | null },
  email: RenderedEmail,
  jobId: string,
): Promise<SendOutcome> {
  try {
    switch (delivery.kind) {
      case "brevo": {
        const { status, detail } = await post(
          "https://api.brevo.com/v3/smtp/email",
          { "api-key": delivery.apiKey },
          {
            sender: delivery.sender,
            to: [to.name ? { email: to.email, name: to.name } : { email: to.email }],
            subject: email.subject,
            htmlContent: email.html,
            textContent: email.text,
            // Lets a delivery be traced back to its job, without personal data.
            headers: { "X-Modgeto-Job": jobId },
          },
        );
        return classifyBrevo(status, detail);
      }
      case "mailpit": {
        const { status, detail } = await post(
          `${delivery.url}/api/v1/send`,
          {},
          {
            From: { Email: delivery.sender.email, Name: delivery.sender.name },
            To: [{ Email: to.email, Name: to.name ?? "" }],
            Subject: email.subject,
            HTML: email.html,
            Text: email.text,
            Headers: { "X-Modgeto-Job": jobId },
          },
        );
        return status === 200
          ? { result: "sent" }
          : { result: "retry", error: `Mailpit ${status}: ${detail.slice(0, 200)}` };
      }
      case "log":
        // Ids only: never the address or the content.
        console.info(`[email] job ${jobId} logged instead of sent: ${email.subject}`);
        return { result: "sent" };
      case "off":
        return { result: "retry", error: `Email is off: ${delivery.reason}` };
    }
  } catch (err) {
    const name = err instanceof Error ? err.name : "Error";
    return {
      result: "retry",
      error: name === "TimeoutError" ? "Timed out" : `Network error (${name})`,
    };
  }
}
