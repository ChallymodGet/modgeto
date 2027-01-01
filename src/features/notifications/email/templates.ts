/**
 * Transactional emails (Phase 11b, D-064, Brand Guidelines §27–28): human,
 * short, actionable. Each one is the notification the person also sees in-app
 * (D-063), with a greeting, one action and a footer that says why it came and
 * where to turn it off. Plain HTML that reads well without images or styles,
 * plus a text version. Pure, so wording and escaping are tested.
 */
import { CLIENT_EMAIL_EVENTS, CREATIVE_EMAIL_EVENTS } from "../email-events";

export type EmailJob = {
  template: string;
  firstName: string | null;
  payload: Record<string, unknown>;
};

export type RenderedEmail = { subject: string; html: string; text: string };

/** The button for each notification type; the link is the notification's own. */
const ACTIONS: Record<string, string> = {
  RequestSubmitted: "Review Request",
  RequestResponseCreated: "Open Request",
  CommercialProposalCreated: "Review proposal",
  CommercialProposalAccepted: "Open Request",
  CommercialProposalRejected: "Open Request",
  RequestAccepted: "See next steps",
  RequestDeclined: "Open Request",
  RequestWithdrawn: "Open Request",
  PaymentDeclared: "Confirm Amount Received",
  PaymentConfirmed: "Open Request",
  PaymentNotReceived: "Check payment details",
  RequestReadyToStart: "Open Request",
  ProjectStarted: "Open Project",
  ProjectCompleted: "Open Project",
  SubscriptionPastDue: "Pay now",
  SubscriptionGraceEnding: "Pay now",
  SubscriptionExpired: "Open Subscription",
  SubscriptionEnded: "Open Subscription",
  SubscriptionReduced: "Open Subscription",
};

/** Client Project payments happen outside Modgeto (CLAUDE.md §12). */
const PAYMENT_TYPES = new Set(["PaymentDeclared", "PaymentConfirmed", "PaymentNotReceived"]);
const PAYMENT_NOTE =
  "Modgeto doesn't collect Client Project payments. Payments go directly between the Client and the Creative.";

const SWITCH_LABELS = new Map<string, string>(
  [...CREATIVE_EMAIL_EVENTS, ...CLIENT_EMAIL_EVENTS].map((e) => [e.id, e.label]),
);

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Only paths inside the app become links, so a stored value can't point elsewhere. */
export function safePath(href: string): string | null {
  return /^\/app\/(creative|client)\/[A-Za-z0-9/_-]*$/.test(href) ? href : null;
}

export function settingsPath(href: string): string {
  return href.startsWith("/app/client")
    ? "/app/client/account/notifications"
    : "/app/creative/settings/notifications";
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** One line only: a subject can't carry new lines into the mail headers. */
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, " ").trim();

/** The email for a queued job, or null when it can't be written safely. */
export function renderEmail(job: EmailJob, siteUrl: string): RenderedEmail | null {
  const title = oneLine(str(job.payload.title)).slice(0, 200);
  const body = oneLine(str(job.payload.body)).slice(0, 1000);
  const path = safePath(str(job.payload.href));
  if (!title || !body || !path) return null;

  const base = siteUrl.replace(/\/+$/, "");
  const link = base + path;
  const settings = base + settingsPath(path);
  const action = ACTIONS[job.template] ?? "Open in Modgeto";
  const greeting = job.firstName ? `Hi ${oneLine(job.firstName).slice(0, 80)},` : "Hi,";
  const reason = SWITCH_LABELS.get(str(job.payload.switch));
  const why = reason
    ? `You're getting this email because email is on for "${reason}".`
    : "You're getting this email because of activity on your Modgeto account.";
  const paymentNote = PAYMENT_TYPES.has(job.template) ? PAYMENT_NOTE : null;

  const text = [
    greeting,
    "",
    body,
    "",
    `${action}: ${link}`,
    ...(paymentNote ? ["", paymentNote] : []),
    "",
    "Modgeto",
    "",
    "--",
    why,
    `Choose which emails you get: ${settings}`,
  ].join("\n");

  const e = escapeHtml;
  const p = (content: string, style = "") =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:#0F172A;${style}">${content}</p>`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${e(title)}</title>
</head>
<body style="margin:0;padding:0;background:#F8FAFC;font-family:Inter,Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;">
<tr><td align="center" style="padding:24px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;">
<tr><td style="padding:32px 24px;">
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;font-weight:600;color:#0F172A;">${e(title)}</h1>
${p(e(greeting))}
${p(e(body))}
<p style="margin:24px 0;"><a href="${e(link)}" style="display:inline-block;background:#635BFF;color:#FFFFFF;font-size:16px;font-weight:600;line-height:24px;text-decoration:none;padding:12px 20px;border-radius:8px;">${e(action)}</a></p>
${paymentNote ? p(e(paymentNote), "font-size:14px;line-height:20px;color:#475569;") : ""}
${p("Modgeto", "margin:0;")}
</td></tr>
</table>
<p style="max-width:560px;margin:16px auto 0;font-size:13px;line-height:20px;color:#64748B;">${e(why)} <a href="${e(settings)}" style="color:#4238BF;">Choose which emails you get</a>.</p>
</td></tr>
</table>
</body>
</html>`;

  return { subject: title, html, text };
}
