/**
 * Session handling for `src/proxy.ts`: refreshes the Supabase session cookie on
 * every request and makes an optimistic check for protected areas. The real
 * check happens on the server when a page loads its viewer (`features/auth/viewer`),
 * so this is a convenience redirect, not the security boundary.
 */
import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import type { Database } from "@/types/database";
import { sessionCookieOptions, supabaseEnv } from "./env";

/** Areas that need a signed-in, non-Guest account. */
export const PROTECTED_PREFIXES = ["/app", "/admin"] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * The page being opened, for the server to send people back to after verifying
 * their phone (D-053). Always set here, so a value sent by the browser is never used.
 */
export const REQUEST_PATH_HEADER = "x-mg-path";

/**
 * Where a signed-in person who isn't an Admin is sent for /admin: a path no
 * route matches, so Next.js renders the not-found page with a real 404. The
 * Admin layout checks again on the server; this only gets the status right,
 * because a check inside the streamed layout can no longer change it (8e-2e).
 */
export const NOT_FOUND_PATH = "/_/not-found/_/_/_";

export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export async function refreshSession(request: NextRequest): Promise<NextResponse> {
  const { url, anonKey } = supabaseEnv();
  request.headers.delete(REQUEST_PATH_HEADER);
  if (isProtectedPath(request.nextUrl.pathname)) {
    request.headers.set(REQUEST_PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
  }
  let response = NextResponse.next({ request });
  let cacheHeaders: Record<string, string> = {};
  const supabase = createServerClient<Database>(url, anonKey, {
    cookieOptions: sessionCookieOptions(request.nextUrl.protocol === "https:"),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        // Responses that set auth cookies must never be cached and served to someone else.
        cacheHeaders = { ...cacheHeaders, ...headers };
        for (const [key, value] of Object.entries(cacheHeaders)) response.headers.set(key, value);
      },
    },
  });

  // getClaims verifies the token; never trust an unverified session on the server.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const signedIn = Boolean(claims?.sub) && claims?.is_anonymous !== true;

  const { pathname, search } = request.nextUrl;
  if (!signedIn && isProtectedPath(pathname)) {
    const signIn = request.nextUrl.clone();
    signIn.pathname = "/auth/sign-in";
    signIn.search = `?next=${encodeURIComponent(pathname + search)}`;
    const redirect = NextResponse.redirect(signIn);
    // Keep any refreshed cookies and their no-cache headers on the redirect.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    for (const [key, value] of Object.entries(cacheHeaders)) redirect.headers.set(key, value);
    return redirect;
  }
  if (signedIn && isAdminPath(pathname)) {
    const { data: admin } = await supabase.rpc("is_admin");
    if (admin !== true) {
      const rewrite = NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
      for (const cookie of response.cookies.getAll()) rewrite.cookies.set(cookie);
      for (const [key, value] of Object.entries(cacheHeaders)) rewrite.headers.set(key, value);
      return rewrite;
    }
  }
  return response;
}
