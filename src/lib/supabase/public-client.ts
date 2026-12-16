/**
 * Supabase client for public reads (Phase 8e-1). It uses the publishable anon
 * key with no session, so row level security limits it to what any visitor may
 * see. Signed-in reads and Server Actions get their own clients with sign-in
 * (Phase 9, 8e-2).
 */
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type PublicClient = SupabaseClient<Database>;

let client: PublicClient | null = null;

export function publicClient(): PublicClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "DATA_SOURCE=supabase needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
  client = createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
