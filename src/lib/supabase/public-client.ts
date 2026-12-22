/**
 * Supabase client for public reads (Phase 8e-1). It uses the publishable anon
 * key with no session, so row level security limits it to what any visitor may
 * see. Signed-in reads and Server Actions use `serverClient()` (Phase 9).
 */
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { supabaseEnv } from "./env";

export type PublicClient = SupabaseClient<Database>;

let client: PublicClient | null = null;

export function publicClient(): PublicClient {
  if (client) return client;
  const { url, anonKey } = supabaseEnv();
  client = createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
