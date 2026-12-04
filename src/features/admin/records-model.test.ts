import { describe, expect, it } from "vitest";
import { REQUEST_STATUSES } from "@/lib/domain";
import { projects, requestDetails } from "@/lib/fixtures";
import {
  inProjectGroup,
  inRequestGroup,
  requestGroup,
  searchAdminProjects,
  searchRequests,
} from "./records-model";

const requests = requestDetails.map((d) => d.request);
const names: Record<string, string> = { "u-ada": "Ada Okafor", "u-kemi": "Kemi Adeyemi" };

describe("Admin Request groups (docs/04 §29)", () => {
  it("puts every status in exactly one group", () => {
    for (const status of REQUEST_STATUSES) {
      const groups = (["NEGOTIATING", "PAYMENT", "READY", "CLOSED"] as const).filter((g) =>
        inRequestGroup({ status }, g),
      );
      expect(groups).toHaveLength(1);
      expect(inRequestGroup({ status }, "ALL")).toBe(true);
    }
    expect(requestGroup({ status: "AWAITING_TERMS" })).toBe("NEGOTIATING");
    expect(requestGroup({ status: "PARTIALLY_CONFIRMED" })).toBe("PAYMENT");
    expect(requestGroup({ status: "CONVERTED_TO_PROJECT" })).toBe("CLOSED");
  });
});

describe("Admin Request search", () => {
  it("matches reference, title and either person", () => {
    const r = requests[0];
    expect(searchRequests(requests, r.reference.toLowerCase(), names)).toContain(r);
    expect(searchRequests(requests, "  ", names)).toHaveLength(requests.length);
    const byClient = searchRequests(requests, "kemi", names);
    expect(byClient.length).toBeGreaterThan(0);
    expect(byClient.every((x) => x.clientId === "u-kemi" || x.creativeId === "u-kemi")).toBe(true);
    expect(searchRequests(requests, "zzzz-nothing", names)).toEqual([]);
  });
});

describe("Admin Project groups and search", () => {
  it("splits Active and Completed and searches by person", () => {
    const active = projects.filter((p) => inProjectGroup(p, "ACTIVE"));
    const done = projects.filter((p) => inProjectGroup(p, "COMPLETED"));
    expect(active.length + done.length).toBe(projects.length);
    expect(active.every((p) => p.status === "ACTIVE")).toBe(true);
    expect(searchAdminProjects(projects, "ada", names).length).toBeGreaterThan(0);
    expect(searchAdminProjects(projects, "zzzz-nothing", names)).toEqual([]);
  });
});
