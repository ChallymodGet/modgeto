/**
 * Supabase client with the service role, for the few server steps a signed-in
 * person must not be able to call directly (Phase 9b: issuing and checking
 * phone codes, which only the service role may execute). It bypasses row level
 * security, so it is server-only, takes the user id from a verified session,
 * and is used for nothing else.
 */
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { supabaseEnv } from "./env";

let client: SupabaseClient<Database> | null = null;

export function serviceClient(): SupabaseClient<Database> {
  if (client) return client;
  const { url } = supabaseEnv();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Phone verification needs SUPABASE_SERVICE_ROLE_KEY.");
  client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
