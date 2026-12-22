/**
 * Runs before matching requests (Next 16 Proxy). With real sign-in
 * (DATA_SOURCE=supabase) it refreshes the session and sends signed-out
 * visitors of /app and /admin to sign in, returning them afterwards.
 * Sample-data mode passes every request straight through.
 */
import { type NextRequest, NextResponse } from "next/server";
import { realAuthEnabled } from "@/lib/supabase/env";
import { refreshSession } from "@/lib/supabase/session-proxy";

export async function proxy(request: NextRequest) {
  if (!realAuthEnabled()) return NextResponse.next();
  return refreshSession(request);
}

export const config = {
  // Everything except static files and images.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
