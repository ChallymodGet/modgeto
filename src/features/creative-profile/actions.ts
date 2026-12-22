"use server";

/**
 * Creative profile Server Actions. With Supabase the username check asks the
 * database, which also knows about held usernames (D-047), and is limited per
 * network address because it answers anyone (roadmap security gate, D-055).
 */
import { clientIp } from "@/features/auth/request-ip";
import { USERNAME_CHECKS_PER_NETWORK } from "@/features/auth/policy";
import { repositories } from "@/features/data";
import { usernameSchema } from "@/lib/schemas";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";

export type UsernameCheck =
  | { status: "available"; username: string }
  | { status: "taken" | "invalid" | "limited"; username: string; message: string };

const TAKEN = "That username is taken. Try another.";

/** PROF-003: case-insensitive, unique, and not a reserved platform name. */
export async function checkUsername(raw: string): Promise<UsernameCheck> {
  const parsed = usernameSchema.safeParse(raw);
  const username = String(raw).trim().toLowerCase().slice(0, 60);
  if (!parsed.success)
    return { status: "invalid", username, message: parsed.error.issues[0].message };

  if (!realAuthEnabled()) {
    const existing = await repositories.creatives.getByUsername(parsed.data);
    return existing
      ? { status: "taken", username: parsed.data, message: TAKEN }
      : { status: "available", username: parsed.data };
  }

  const db = serviceClient();
  const { data: allowed, error: limitError } = await db.rpc("note_action_rate", {
    p_bucket: "username_check",
    p_key: (await clientIp()) as string,
    p_limit: USERNAME_CHECKS_PER_NETWORK.limit,
    p_window_seconds: USERNAME_CHECKS_PER_NETWORK.windowMinutes * 60,
  });
  if (limitError || !allowed) {
    return {
      status: "limited",
      username: parsed.data,
      message: "Too many checks. Wait a few minutes, then try again.",
    };
  }
  const { data: problem, error } = await db.rpc("username_problem", { candidate: parsed.data });
  if (error) {
    return {
      status: "limited",
      username: parsed.data,
      message: "We couldn't check that just now. Try again in a moment.",
    };
  }
  if (!problem) return { status: "available", username: parsed.data };
  return {
    status: problem === "TAKEN" ? "taken" : "invalid",
    username: parsed.data,
    message: problem === "TAKEN" ? TAKEN : "That username isn't available. Try another.",
  };
}
