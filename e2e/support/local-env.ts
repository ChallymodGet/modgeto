/**
 * Settings for the local release journeys. The Supabase keys are the local
 * stack's own, read from `supabase status` each run; nothing is stored.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

export const E2E_PORT = 3100;
export const OUTPUT_DIR = path.resolve(__dirname, "../.output");
export const SERVER_LOG = path.join(OUTPUT_DIR, "server.log");
export const CRON_SECRET = "e2e-local-cron-secret-0001";
/** Seeded accounts get this password for the journeys. */
export const PASSWORD = "local-test-pw-1";
export const MAILPIT = "http://127.0.0.1:54324/api/v1";
export const DB_CONTAINER = "supabase_db_modgeto";

export function localSupabaseEnv(): Record<string, string> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const out = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], {
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const values: Record<string, string> = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) values[m[1]] = m[2];
  }
  const url = values.API_URL;
  if (!url || !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
    throw new Error("Start the local Supabase stack first (pnpm db:start).");
  }
  return {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: values.ANON_KEY ?? "",
    SUPABASE_SERVICE_ROLE_KEY: values.SERVICE_ROLE_KEY ?? "",
  };
}
