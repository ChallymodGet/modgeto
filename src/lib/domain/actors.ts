/** Who is attempting an action. SYSTEM covers verified webhooks and scheduled jobs. */
export type Actor = "CREATIVE" | "CLIENT" | "ADMIN" | "SYSTEM";

/** The two people on either side of a Request or Project. */
export type Participant = Extract<Actor, "CREATIVE" | "CLIENT">;
