import { describe, expect, it } from "vitest";
import {
  scrubBreadcrumb,
  scrubEvent,
  withoutQuery,
  withoutSessionTracking,
  type ReportEvent,
} from "./scrub";

describe("withoutQuery", () => {
  it("drops query strings and fragments, keeping the path", () => {
    expect(withoutQuery("https://modgeto.com/auth/confirm?token_hash=abc&type=email")).toBe(
      "https://modgeto.com/auth/confirm",
    );
    expect(withoutQuery("/app/onboarding?step=payment#top")).toBe("/app/onboarding");
    expect(withoutQuery("/ada")).toBe("/ada");
  });
});

describe("scrubEvent", () => {
  const event = {
    type: undefined,
    message: "Boom",
    request: {
      url: "https://modgeto.com/auth/reset?code=secret",
      method: "POST",
      query_string: "code=secret",
      cookies: { "sb-access-token": "x" },
      headers: { cookie: "sb=x", "user-agent": "phone" },
      data: { password: "hunter2" },
    },
    user: { id: "user-1", email: "a@example.com", ip_address: "1.2.3.4", username: "ada" },
    breadcrumbs: [
      { category: "console", message: "Bank 0123456789" },
      { category: "navigation", data: { from: "/a?x=1", to: "/b?token=2" } },
      {
        category: "fetch",
        data: { url: "/api/files/1?sig=abc", method: "GET", "http.query": "?sig=abc" },
      },
    ],
  } as ReportEvent;

  it("keeps only the account id about the person", () => {
    expect(scrubEvent(event).user).toEqual({ id: "user-1" });
    expect(scrubEvent({ ...event, user: { email: "a@example.com" } }).user).toBeUndefined();
  });

  it("keeps the page and method, never cookies, headers, bodies or queries", () => {
    expect(scrubEvent(event).request).toEqual({
      url: "https://modgeto.com/auth/reset",
      method: "POST",
    });
  });

  it("strips the query from the path Next.js records", () => {
    const withPath = {
      ...event,
      contexts: { nextjs: { request_path: "/auth/confirm?token_hash=abc", route_type: "render" } },
    } as ReportEvent;
    expect(scrubEvent(withPath).contexts?.nextjs).toEqual({
      request_path: "/auth/confirm",
      route_type: "render",
    });
  });

  it("drops console breadcrumbs and strips queries from the rest", () => {
    expect(scrubEvent(event).breadcrumbs).toEqual([
      { category: "navigation", data: { from: "/a", to: "/b" } },
      { category: "fetch", data: { url: "/api/files/1", method: "GET" } },
    ]);
  });

  it("leaves the original event untouched", () => {
    scrubEvent(event);
    expect(event.user?.email).toBe("a@example.com");
  });
});

describe("scrubBreadcrumb", () => {
  it("passes breadcrumbs without data through", () => {
    const crumb = { category: "ui.click", message: "button.primary" };
    expect(scrubBreadcrumb(crumb)).toBe(crumb);
  });
});

describe("withoutSessionTracking", () => {
  it("leaves out browser and server session tracking only", () => {
    const names = ["Dedupe", "BrowserSession", "ProcessSession", "LinkedErrors"];
    expect(withoutSessionTracking(names.map((name) => ({ name }))).map((i) => i.name)).toEqual([
      "Dedupe",
      "LinkedErrors",
    ]);
  });
});
