/**
 * The email switches (D-043, PRD NOT-002). In-app notifications are always on;
 * each switch turns email on or off for one kind of update. The ids are the
 * keys stored in `notification_email_preferences`, and the server accepts no
 * others. The database raises each domain event under one of these switches
 * (D-063).
 */
export type EmailEvent = { id: string; label: string };

/** What reaches a Creative by email as well as in-app. */
export const CREATIVE_EMAIL_EVENTS = [
  { id: "RequestSubmitted", label: "A Client submits a Request" },
  { id: "ClientResponded", label: "A Client replies or answers a question" },
  { id: "ProposalAccepted", label: "A Client accepts your quote or proposal" },
  { id: "RequestWithdrawn", label: "A Client withdraws a Request" },
  { id: "PaymentDeclared", label: "A Client says they've paid" },
  { id: "CreativeReadyToStart", label: "A Request is Ready to Start" },
  { id: "SubscriptionAction", label: "Your subscription needs attention" },
] as const satisfies readonly EmailEvent[];

/** What reaches a Client by email as well as in-app. */
export const CLIENT_EMAIL_EVENTS = [
  { id: "ProposalReceived", label: "A Creative sends a quote or suggests changes" },
  { id: "RequestAccepted", label: "A Creative accepts your Request" },
  { id: "RequestDeclined", label: "A Creative declines your Request" },
  { id: "CreativeAsked", label: "A Creative asks a question or replies" },
  { id: "PaymentConfirmed", label: "A Creative confirms or queries a payment you made" },
  { id: "ClientReadyToStart", label: "A Request is Ready to Start" },
  { id: "ProjectStarted", label: "A Creative starts your Project" },
  { id: "ProjectCompleted", label: "A Creative closes your Project" },
] as const satisfies readonly EmailEvent[];

export type EmailEventId =
  (typeof CREATIVE_EMAIL_EVENTS)[number]["id"] | (typeof CLIENT_EMAIL_EVENTS)[number]["id"];

export const EMAIL_EVENT_IDS: ReadonlySet<string> = new Set(
  [...CREATIVE_EMAIL_EVENTS, ...CLIENT_EMAIL_EVENTS].map((e) => e.id),
);
