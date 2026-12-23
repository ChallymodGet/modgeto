import { describe, expect, it } from "vitest";
import { projects, requestDetails } from "@/lib/fixtures";
import type { RequestDetail } from "@/types";
import { fromMinorJson, toMinorJson } from "./json-money";
import {
  type AgreementRow,
  type RequestRow,
  projectFromRows,
  requestFromRows,
  requestRows,
} from "./request-rows";

const same = (id: string) => id;
const ids = { record: same, user: same, service: same, paymentMethod: same };

/** What PostgREST hands back: JSON columns parsed, bigint columns as JSON numbers. */
const JSON_COLUMNS = new Set([
  "service_snapshot",
  "scope_snapshot",
  "brief_snapshot",
  "price_snapshot",
  "terms_snapshot",
  "commitment_snapshot",
  "scope",
  "discount",
  "charges",
  "terms",
]);
function asStored<T>(row: Record<string, unknown>): T {
  return Object.fromEntries(
    Object.entries(row).map(([k, v]) => [
      k,
      typeof v === "bigint"
        ? Number(v)
        : JSON_COLUMNS.has(k) && typeof v === "string"
          ? JSON.parse(v)
          : v,
    ]),
  ) as T;
}

/** Quote validity is stored as a date. */
const withDates = (d: RequestDetail): RequestDetail => ({
  ...d,
  proposals: d.proposals.map((p) => ({ ...p, validUntil: p.validUntil?.slice(0, 10) ?? null })),
});

describe("request rows", () => {
  it("read every sample Request back exactly as it was written", () => {
    for (const detail of requestDetails) {
      const project = projects.find((p) => p.requestId === detail.request.id) ?? null;
      const rows = requestRows(detail, project, ids);
      const stored = <T>(table: keyof typeof rows) =>
        rows[table].map((r) => asStored<T>(r as Record<string, unknown>));
      const back = requestFromRows({
        request: stored<RequestRow>("requests")[0]!,
        projectId: project?.id ?? null,
        proposals: stored("commercial_proposals"),
        agreement: stored<AgreementRow>("commercial_agreements")[0] ?? null,
        termsAcceptances: stored("terms_acceptances"),
        responses: stored("request_responses"),
        attachments: detail.responses.flatMap((x) =>
          x.attachmentIds.map((a) => ({ asset_id: a, request_id: x.requestId, response_id: x.id })),
        ),
        declarations: stored("project_payment_declarations"),
        confirmations: stored("project_payment_confirmations"),
        adjustments: stored("project_payment_adjustments"),
      });
      expect(back, detail.request.reference).toEqual(withDates(detail));

      if (project) {
        const p = projectFromRows(
          stored<Parameters<typeof projectFromRows>[0]>("projects")[0]!,
          stored<RequestRow>("requests")[0]!,
          stored<AgreementRow>("commercial_agreements")[0]!,
        );
        expect(p).toEqual(project);
      }
    }
  });

  it("keep money exact in JSON", () => {
    const big = { amountMinor: 9_007_199_254_740_993n };
    expect(fromMinorJson(JSON.parse(JSON.stringify(toMinorJson(big))))).toEqual(big);
  });
});
