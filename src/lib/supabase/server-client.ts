/**
 * Supabase client for Server Components, Server Actions and Route Handlers,
 * acting as the signed-in person. The session lives in cookies (@supabase/ssr),
 * so row level security sees `auth.uid()`.
 */
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import type { Database } from "@/types/database";
import { sessionCookieOptions, supabaseEnv } from "./env";

export async function serverClient() {
  const { url, anonKey } = supabaseEnv();
  // Signed-in reads are always per request: never prerender them (the client
  // checks token expiry against the current time).
  await connection();
  const cookieStore = await cookies();
  const https = (await headers()).get("x-forwarded-proto") === "https";
  return createServerClient<Database>(url, anonKey, {
    cookieOptions: sessionCookieOptions(https),
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components can't set cookies. The proxy refreshes the session
          // on every request, so nothing is lost.
        }
      },
    },
  });
}
