/**
 * What error reports may carry to Sentry (D-075). Errors only, with the
 * account id as the one thing about the person: no email, phone, name, network
 * address, cookies, headers, form contents or query strings (which can hold
 * sign-in and verification tokens). Console messages are dropped, since they
 * can repeat anything the app logs. Pure functions, shared by the browser,
 * server and edge settings, and unit-tested.
 */
import type { BrowserOptions } from "@sentry/nextjs";

type BeforeSend = NonNullable<BrowserOptions["beforeSend"]>;
type BeforeBreadcrumb = NonNullable<BrowserOptions["beforeBreadcrumb"]>;
export type ReportEvent = Parameters<BeforeSend>[0];
export type ReportBreadcrumb = Parameters<BeforeBreadcrumb>[0];

/** A URL without its query string or fragment; relative URLs stay relative. */
export function withoutQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

const URL_KEYS = ["url", "from", "to"] as const;

export function scrubBreadcrumb(crumb: ReportBreadcrumb): ReportBreadcrumb | null {
  if (crumb.category === "console") return null;
  if (!crumb.data) return crumb;
  const data: Record<string, unknown> = { ...crumb.data };
  for (const key of URL_KEYS) {
    if (typeof data[key] === "string") data[key] = withoutQuery(data[key]);
  }
  // Fetch and request breadcrumbs also keep the query and fragment on their own.
  delete data["http.query"];
  delete data["http.fragment"];
  return { ...crumb, data };
}

/**
 * Integrations left out: session tracking reports every page load, not only
 * errors, and the browser's version asks Sentry to store the network address.
 */
const LEFT_OUT = new Set(["BrowserSession", "ProcessSession"]);

export function withoutSessionTracking<I extends { name: string }>(integrations: I[]): I[] {
  return integrations.filter((i) => !LEFT_OUT.has(i.name));
}

export function scrubEvent<E extends ReportEvent>(event: E): E {
  const next: E = { ...event };
  if (next.request) {
    next.request = {
      url: next.request.url ? withoutQuery(next.request.url) : undefined,
      method: next.request.method,
    };
  }
  // Next.js adds the requested path, query string included.
  const nextjs = next.contexts?.nextjs;
  if (nextjs && typeof nextjs.request_path === "string") {
    next.contexts = {
      ...next.contexts,
      nextjs: { ...nextjs, request_path: withoutQuery(nextjs.request_path) },
    };
  }
  const id = next.user?.id;
  next.user = id === undefined ? undefined : { id };
  if (next.breadcrumbs) {
    next.breadcrumbs = next.breadcrumbs
      .map(scrubBreadcrumb)
      .filter((b): b is ReportBreadcrumb => b !== null);
  }
  return next;
}
