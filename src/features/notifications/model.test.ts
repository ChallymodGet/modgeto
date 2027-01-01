import { describe, expect, it } from "vitest";
import { applyClientCommand, applyCreativeCommand } from "@/features/requests/request-actions";
import { notifications, requestDetails } from "@/lib/fixtures";
import type { RequestDetail } from "@/types";
import { forWorkspace, groupByDay, notificationsForEvents, workspaceOf } from "./model";

const get = (id: string): RequestDetail =>
  structuredClone(requestDetails.find((d) => d.request.id === id)!);
let n = 0;
const ctx = (userId: string) => ({
  now: "2026-12-03T10:00:00.000Z",
  userId,
  newId: (p: string) => `${p}-${++n}`,
});
const names = { creative: "Ada Okafor", client: "Kemi Adeyemi" };
const notify = (
  detail: RequestDetail,
  events: Parameters<typeof notificationsForEvents>[0]["events"],
  actor: "CREATIVE" | "CLIENT",
) =>
  notificationsForEvents({
    events,
    detail,
    actor,
    names,
    now: "2026-12-03T10:00:00.000Z",
    newId: () => `n-${++n}`,
  });

describe("workspace and grouping", () => {
  it("shows each notification in the workspace it links into", () => {
    expect(workspaceOf({ href: "/app/client/requests/x" })).toBe("CLIENT");
    expect(workspaceOf({ href: "/app/creative/requests/x" })).toBe("CREATIVE");
    const ada = notifications.filter((x) => x.userId === "u-ada");
    expect(forWorkspace(ada, "CREATIVE")).toHaveLength(ada.length);
    expect(forWorkspace(ada, "CLIENT")).toHaveLength(0);
  });

  it("groups newest first into Today, Yesterday and Earlier", () => {
    const now = new Date("2026-12-03T15:00:00");
    const at = (iso: string, id: string) => ({
      ...notifications[0],
      id,
      createdAt: new Date(iso).toISOString(),
    });
    const groups = groupByDay(
      [
        at("2026-11-20T09:00:00", "old"),
        at("2026-12-03T09:00:00", "a"),
        at("2026-12-02T09:00:00", "y"),
        at("2026-12-03T12:00:00", "b"),
      ],
      now,
    );
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ["Today", ["b", "a"]],
      ["Yesterday", ["y"]],
      ["Earlier", ["old"]],
    ]);
  });
});

describe("notifications for Request events (NOT-002)", () => {
  it("tells the Client about a proposal, not the Creative who sent it", () => {
    const d = get("req-bloom");
    const r = applyCreativeCommand(
      d,
      {
        type: "PROPOSE",
        proposal: {
          kind: "CHANGES",
          scope: d.request.snapshot.scope,
          subtotalMinor: 50_000_000n,
          discount: null,
          charges: [],
          commitmentBps: 5_000,
          turnaround: { value: 3, unit: "WEEKS" },
          note: "Adding a launch kit.",
          validUntil: null,
        },
      },
      ctx("u-ada"),
    );
    if (!r.ok) throw new Error(r.error.code);
    const out = notify(r.value.detail, r.value.events, "CREATIVE");
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      userId: d.request.clientId,
      title: "Ada suggested changes",
      href: `/app/client/requests/${d.request.id}`,
      readAt: null,
    });
  });

  it("tells both sides when a Request is Ready to Start", () => {
    const d = get("req-lumen");
    const decl = d.declarations.find((x) => x.resolution === "PENDING")!;
    const r = applyCreativeCommand(
      d,
      {
        type: "CONFIRM_PAYMENT",
        declarationId: decl.id,
        amountMinor: d.request.requiredCommitmentMinor!,
      },
      ctx("u-ada"),
    );
    if (!r.ok) throw new Error(r.error.code);
    const out = notify(r.value.detail, r.value.events, "CREATIVE");
    expect(out.map((x) => [x.userId, x.title])).toEqual([
      [d.request.clientId, "Payment confirmed"],
      [d.request.creativeId, "Ready to Start"],
      [d.request.clientId, "Ready to Start"],
    ]);
    expect(out[0].body).toBe("Ada Okafor confirmed receiving ₦190,000.");
  });

  it("tells the Creative when the Client declares a payment", () => {
    const d = get("req-harbor");
    const r = applyClientCommand(
      d,
      {
        type: "DECLARE_PAYMENT",
        method: { id: "pm-ada-bank", type: "BANK_TRANSFER", label: "Bank transfer" },
        amountMinor: 15_000_000n,
        paidOn: "2026-12-02",
        reference: null,
      },
      ctx(d.request.clientId),
    );
    if (!r.ok) throw new Error(r.error.code);
    const [only] = notify(r.value.detail, r.value.events, "CLIENT");
    expect(only).toMatchObject({ userId: d.request.creativeId, title: "Payment declared" });
    expect(only.body).toBe(
      "Kemi Adeyemi says they sent ₦150,000. Check your account, then confirm what you received.",
    );
  });

  it("opens the new Project when the Creative starts it (docs/05 §24)", () => {
    const d = get("req-tidewater");
    const r = applyCreativeCommand(d, { type: "START" }, ctx(d.request.creativeId));
    if (!r.ok) throw new Error(r.error.code);
    const [only] = notify(r.value.detail, r.value.events, "CREATIVE");
    expect(only).toMatchObject({ userId: d.request.clientId, title: "Project started" });
    expect(only.href).toBe(`/app/client/projects/${r.value.project!.id}`);
  });

  it("never uses banned terminology (CLAUDE.md §12)", () => {
    const d = get("req-bloom");
    const all = notify(
      d,
      [
        "CommercialProposalCreated",
        "RequestResponseCreated",
        "RequestAccepted",
        "RequestDeclined",
        "CommercialProposalAccepted",
        "CommercialProposalRejected",
        "RequestWithdrawn",
        "PaymentDeclared",
        "PaymentConfirmed",
        "PaymentNotReceived",
        "RequestReadyToStart",
        "ProjectStarted",
      ],
      "CREATIVE",
    );
    for (const x of all) {
      expect(`${x.title} ${x.body}`).not.toMatch(
        /\b(gig|order|checkout|paid|job|payment successful)\b/i,
      );
    }
  });
});
