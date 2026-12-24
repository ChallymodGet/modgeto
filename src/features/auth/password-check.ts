/**
 * Checks a signed-in person's current password before a sensitive change
 * (change password, AUTH-007; delete account, D-069). Each check is a sign-in
 * from this server, so guesses are limited per account.
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { PASSWORD_CHECKS_PER_ACCOUNT } from "@/features/auth/policy";
import { supabaseEnv } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";
import type { Database } from "@/types/database";

export type PasswordCheck = "OK" | "WRONG" | "LIMIT" | "FAILED";

export const PASSWORD_LIMIT_MESSAGE = `Too many tries. Wait ${PASSWORD_CHECKS_PER_ACCOUNT.windowMinutes} minutes, then try again.`;

export async function checkCurrentPassword(
  userId: string,
  email: string,
  password: string,
): Promise<PasswordCheck> {
  const { data: allowed, error: limitError } = await serviceClient().rpc("note_action_rate", {
    p_bucket: "password_check",
    p_key: userId,
    p_limit: PASSWORD_CHECKS_PER_ACCOUNT.limit,
    p_window_seconds: PASSWORD_CHECKS_PER_ACCOUNT.windowMinutes * 60,
  });
  if (limitError) return "FAILED";
  if (!allowed) return "LIMIT";

  // Checked with a separate client, so the person's session and cookies stay as they are.
  const { url, anonKey } = supabaseEnv();
  const checker = createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await checker.auth.signInWithPassword({ email, password });
  await checker.auth.signOut({ scope: "local" });
  if (!error) return "OK";
  return error.code === "invalid_credentials" ? "WRONG" : "FAILED";
}
