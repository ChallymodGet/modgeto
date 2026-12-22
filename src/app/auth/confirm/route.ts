/**
 * Emailed links land here (Phase 9a). The token is checked on the server, so
 * the link works in any browser, once, within 24 hours (D-041). New accounts
 * continue to phone verification; password resets continue to the new-password
 * screen. Expired or used links show the matching "expired" state.
 */
import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext, withNext } from "@/features/auth/policy";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";

const SIGN_UP_TYPES: readonly EmailOtpType[] = ["signup", "email"];

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(url.searchParams.get("next"));
  // A relative redirect keeps the browser on the address it used, so the
  // session cookie set here is sent with the next page.
  const to = (path: string): never => redirect(path);

  if (!realAuthEnabled()) return to("/auth/sign-in");
  const recovery = type === "recovery";
  const expired = recovery
    ? `${withNext("/auth/reset-password", next)}${next ? "&" : "?"}status=expired`
    : `${withNext("/auth/verify-email", next)}${next ? "&" : "?"}status=expired`;
  if (!tokenHash || !type || (!recovery && !SIGN_UP_TYPES.includes(type))) return to(expired);

  const supabase = await serverClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return to(expired);
  return to(
    recovery ? withNext("/auth/reset-password", next) : withNext("/auth/verify-phone", next),
  );
}
