/**
 * External links supplied by users: profile links, work samples and Brief
 * URL answers (security review M4). The one place that decides whether a
 * link is safe to save and to render as an href.
 */

/** ASCII control characters (C0 and DEL). Browsers silently strip tabs and line breaks from URLs. */
const CONTROL = /[\u0000-\u001F\u007F]/;

/**
 * Returns the normalised absolute URL when it is http: or https: with a host,
 * otherwise null. Rejects javascript:, data:, relative and protocol-relative
 * links, and anything containing control characters.
 */
export function safeExternalUrl(input: string | null | undefined): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim();
  if (!value || CONTROL.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname) return null;
  return url.href;
}

export function isSafeExternalUrl(input: string | null | undefined): boolean {
  return safeExternalUrl(input) !== null;
}
