import { productRoutesEnabled } from "@/lib/preview";

/**
 * Supabase settings shared by every client. Real sign-in (Phase 9) runs only
 * with DATA_SOURCE=supabase; sample-data mode keeps the simulated sign-in so
 * the app still demos without a database (owner's choice, Phase 9a).
 */
export function realAuthEnabled(): boolean {
  return process.env.DATA_SOURCE === "supabase";
}

/**
 * Server Actions write real data only once the product is open (D-082). The
 * pages are closed before launch, but an action can still be called directly,
 * so each one checks this first and refuses until launch (or on a protected
 * preview with ENABLE_DEV_ROUTES=true).
 */
export function actionsEnabled(): boolean {
  return realAuthEnabled() && productRoutesEnabled();
}

/**
 * Session cookie settings (9a quality review). The app never reads the session
 * in the browser, so scripts can't read the cookie either (httpOnly), and it is
 * sent only over HTTPS wherever the site is served over HTTPS.
 */
export function sessionCookieOptions(https: boolean) {
  return { httpOnly: true, secure: https, sameSite: "lax" as const, path: "/" };
}

export function supabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "DATA_SOURCE=supabase needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
  return { url, anonKey };
}
