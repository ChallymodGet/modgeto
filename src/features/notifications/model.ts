/**
 * Notification read model and event mapping (PRD NOT-001/002, docs/03 §62–64,
 * D-028, Brand Guidelines §26). Pure, so recipients and wording are tested,
 * and the database (Phase 11a, D-063) raises the same notifications.
 */
import { type Participant, type RequestEvent } from "@/lib/domain";
import { formatAmount } from "@/lib/format";
import type { Notification, RequestDetail } from "@/types";

export type Workspace = Participant;

/** Every notification links into one workspace (D-039); that link decides where it shows. */
export function workspaceOf(n: Pick<Notification, "href">): Workspace {
  return n.href.startsWith("/app/client") ? "CLIENT" : "CREATIVE";
}

export function forWorkspace<T extends Pick<Notification, "href">>(
  list: T[],
  workspace: Workspace,
): T[] {
  return list.filter((n) => workspaceOf(n) === workspace);
}

export type DayGroup = { label: "Today" | "Yesterday" | "Earlier"; items: Notification[] };

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Newest first, grouped by day so the list can be scanned (empty groups are left out). */
export function groupByDay(list: Notification[], now: Date): DayGroup[] {
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups: DayGroup[] = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Earlier", items: [] },
  ];
  for (const n of [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const key = dayKey(new Date(n.createdAt));
    groups[key === today ? 0 : key === yesterday ? 1 : 2].items.push(n);
  }
  return groups.filter((g) => g.items.length > 0);
}

type Names = { creative: string; client: string };

/**
 * The in-app notifications a Request command sends (NOT-002). The person who
 * acted sees an on-screen confirmation instead, so only the other side, or
 * both for Ready to Start, is notified. Copy is one short, actionable line.
 */
export function notificationsForEvents({
  events,
  detail,
  actor,
  names,
  now,
  newId,
}: {
  events: RequestEvent[];
  /** The Request after the command. */
  detail: RequestDetail;
  actor: Workspace;
  names: Names;
  now: string;
  newId: () => string;
}): Notification[] {
  const r = detail.request;
  const first = (name: string) => name.split(" ")[0];
  const creativeHref = `/app/creative/requests/${r.id}`;
  const clientHref = `/app/client/requests/${r.id}`;
  const out: Notification[] = [];
  const to = (
    who: Workspace,
    type: RequestEvent,
    title: string,
    body: string,
    href = who === "CREATIVE" ? creativeHref : clientHref,
  ) =>
    out.push({
      id: newId(),
      userId: who === "CREATIVE" ? r.creativeId : r.clientId,
      type,
      entityType: "REQUEST",
      entityId: r.id,
      title,
      body,
      href,
      readAt: null,
      createdAt: now,
    });
  const fmt = (minor: bigint) => formatAmount(minor, r.snapshot.service.currency);
  const latestProposal = [...detail.proposals].sort((a, b) => b.version - a.version)[0];
  // Matches the database wording: "Quote accepted" for a quote, otherwise "Proposal".
  const what = latestProposal?.kind === "QUOTE" ? "quote" : "proposal";
  const capitalize = (word: string) => word[0].toUpperCase() + word.slice(1);
  const latestConfirmation = detail.confirmations.at(-1);
  const latestDeclaration = [...detail.declarations]
    .sort((a, b) => a.declaredAt.localeCompare(b.declaredAt))
    .at(-1);

  for (const event of events) {
    switch (event) {
      case "CommercialProposalCreated":
        to(
          "CLIENT",
          event,
          latestProposal?.kind === "QUOTE"
            ? `${first(names.creative)} sent you a quote`
            : `${first(names.creative)} suggested changes`,
          `Review the scope and price for ${r.title}.`,
        );
        break;
      case "RequestResponseCreated":
        if (actor === "CREATIVE") {
          to("CLIENT", event, `${first(names.creative)} sent you a message`, `About ${r.title}.`);
        } else {
          to("CREATIVE", event, "Client responded", `${names.client} replied about ${r.title}.`);
        }
        break;
      case "RequestAccepted":
        to(
          "CLIENT",
          event,
          "Request accepted",
          `${names.creative} accepted ${r.title}. See what happens next.`,
        );
        break;
      case "RequestDeclined":
        to("CLIENT", event, "Request declined", `${names.creative} declined ${r.title}.`);
        break;
      case "CommercialProposalAccepted":
        to(
          "CREATIVE",
          event,
          `${capitalize(what)} accepted`,
          `${names.client} accepted your ${what} for ${r.title}.`,
        );
        break;
      case "CommercialProposalRejected":
        to(
          "CREATIVE",
          event,
          `${capitalize(what)} declined`,
          `${names.client} declined your ${what} for ${r.title}.`,
        );
        break;
      case "RequestWithdrawn":
        to("CREATIVE", event, "Request withdrawn", `${names.client} withdrew ${r.title}.`);
        break;
      case "PaymentDeclared":
        to(
          "CREATIVE",
          event,
          "Payment declared",
          latestDeclaration
            ? `${names.client} says they sent ${fmt(latestDeclaration.declaredAmountMinor)}. Check your account, then confirm what you received.`
            : `${names.client} says they've made a payment for ${r.title}.`,
        );
        break;
      case "PaymentConfirmed":
        to(
          "CLIENT",
          event,
          "Payment confirmed",
          latestConfirmation
            ? `${names.creative} confirmed receiving ${fmt(latestConfirmation.confirmedAmountMinor)}.`
            : `${names.creative} confirmed your payment for ${r.title}.`,
        );
        break;
      case "PaymentNotReceived":
        to(
          "CLIENT",
          event,
          "Payment not received yet",
          `${first(names.creative)} hasn't received your payment for ${r.title} yet. Check the details.`,
        );
        break;
      case "RequestReadyToStart":
        to(
          "CREATIVE",
          event,
          "Ready to Start",
          `${r.title} has everything it needs. Start the Project when you're ready.`,
        );
        to(
          "CLIENT",
          event,
          "Ready to Start",
          `Everything required for your Project with ${names.creative} is complete.`,
        );
        break;
      case "ProjectStarted":
        // Opens the new Project itself (docs/05 §24: View Active Project).
        to(
          "CLIENT",
          event,
          "Project started",
          `${names.creative} started ${r.title}.`,
          r.projectId ? `/app/client/projects/${r.projectId}` : clientHref,
        );
        break;
      default:
        // RequestChangesRequested travels with CommercialProposalCreated; the
        // rest (terms, commitment, adjustments) have no notification in NOT-002.
        break;
    }
  }
  return out;
}
