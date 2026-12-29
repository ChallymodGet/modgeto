#!/usr/bin/env node
/**
 * Proves a backup restores (D-076, runbook: docs/runbooks/backups.md).
 *
 *   pnpm db:restore-check                    the newest folder in backups/
 *   pnpm db:restore-check backups/<folder>   a given backup
 *
 * Starts a throwaway Supabase Postgres container (never a real project),
 * prepares it like a new Supabase project (Supabase's own auth and storage
 * tables, copied from the local stack), restores the backup the way the
 * runbook does, then checks that every public and auth table has the same
 * number of rows and that permissions, row level security, policies,
 * functions and triggers match the source exactly. The container is removed
 * afterwards. Needs local Supabase running (pnpm db:start).
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { comparableCounts, countCopyRows, differences } from "./lib/backup-files.mjs";
import { FINGERPRINT_SQL, ROW_COUNTS_SQL } from "./lib/backup-sql.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const LOCAL_DB = "supabase_db_modgeto";
const CHECK_DB = "modgeto_restore_check";
const RESTORE_FILES = [
  "roles.sql",
  "schema.sql",
  "data.sql",
  "privileges.sql",
  "platform-triggers.sql",
  "migration-history-schema.sql",
  "migration-history-data.sql",
];

function fail(message) {
  console.error(`Restore check failed: ${message}`);
  process.exit(1);
}

const docker = (args, options = {}) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });

function backupDir() {
  const given = process.argv[2];
  if (given) return resolve(given);
  const all = existsSync(join(root, "backups")) ? readdirSync(join(root, "backups")).sort() : [];
  if (all.length === 0) fail("no backups yet. Run pnpm db:backup first.");
  return join(root, "backups", all[all.length - 1]);
}

const dir = backupDir();
for (const f of [...RESTORE_FILES, "manifest.json"]) {
  if (!existsSync(join(dir, f))) fail(`${f} is missing from ${dir}.`);
}
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));

let image;
try {
  image = docker(["inspect", LOCAL_DB, "--format", "{{.Config.Image}}"]).trim();
} catch {
  fail("start local Supabase first (pnpm db:start); its image and auth tables are used.");
}

/** psql in the throwaway container, as `user`, reading SQL from stdin. */
const psql = (sql, user = "postgres", extra = []) =>
  docker(
    [
      "exec",
      "-i",
      CHECK_DB,
      "psql",
      "-U",
      user,
      "-h",
      "localhost",
      "-d",
      "postgres",
      "-At",
      "-v",
      "ON_ERROR_STOP=1",
      ...extra,
    ],
    { input: sql },
  );

function removeContainer() {
  try {
    docker(["rm", "-f", CHECK_DB]);
  } catch {
    // Not running.
  }
}

try {
  console.log(`Checking ${dir} (made ${manifest.createdAt} from the ${manifest.source} database)`);
  removeContainer();
  docker(
    [
      "run",
      "-d",
      "--name",
      CHECK_DB,
      "-e",
      "POSTGRES_PASSWORD",
      "-e",
      "JWT_SECRET",
      "-e",
      "JWT_EXP=3600",
      image,
    ],
    {
      env: {
        ...process.env,
        POSTGRES_PASSWORD: randomBytes(16).toString("hex"),
        JWT_SECRET: randomBytes(32).toString("hex"),
      },
    },
  );
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    try {
      psql("select 1;");
      ready = true;
    } catch {
      execFileSync(process.execPath, ["-e", "setTimeout(() => {}, 2000)"]);
    }
  }
  if (!ready) throw new Error("the throwaway database didn't start.");

  // A new Supabase project: its auth and storage services have created their
  // tables (taken from the local stack), and none of our objects exist yet.
  psql(
    `drop schema if exists auth cascade; drop schema if exists storage cascade;
     drop schema if exists supabase_functions cascade;
     do $$ begin create role supabase_functions_admin noinherit createrole login noreplication;
     exception when duplicate_object then null; end $$;`,
    "supabase_admin",
  );
  const platform = docker([
    "exec",
    LOCAL_DB,
    "pg_dump",
    "-U",
    "supabase_admin",
    "-d",
    "postgres",
    "--schema-only",
    "-n",
    "auth",
    "-n",
    "storage",
    "-n",
    "supabase_functions",
  ])
    .split("\n")
    .filter((line) => !/^CREATE TRIGGER .* EXECUTE FUNCTION public\./.test(line))
    .join("\n");
  psql(platform, "supabase_admin", ["-q"]);

  // The restore, as in the runbook: one transaction, triggers off while data loads.
  for (const f of RESTORE_FILES) docker(["cp", join(dir, f), `${CHECK_DB}:/tmp/${f}`]);
  psql("", "postgres", [
    "-q",
    "--single-transaction",
    "-f",
    "/tmp/roles.sql",
    "-f",
    "/tmp/schema.sql",
    "-c",
    "SET session_replication_role = replica",
    "-f",
    "/tmp/data.sql",
    "-f",
    "/tmp/privileges.sql",
    "-f",
    "/tmp/platform-triggers.sql",
    "-f",
    "/tmp/migration-history-schema.sql",
    "-f",
    "/tmp/migration-history-data.sql",
  ]);

  const actualCounts = Object.fromEntries(
    psql(ROW_COUNTS_SQL)
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const i = line.lastIndexOf(" ");
        return [line.slice(0, i), Number(line.slice(i + 1))];
      }),
  );
  const expectedCounts = comparableCounts({
    ...countCopyRows(readFileSync(join(dir, "data.sql"), "utf8")),
    ...countCopyRows(readFileSync(join(dir, "migration-history-data.sql"), "utf8")),
  });
  const countProblems = differences(expectedCounts, actualCounts);

  const restored = new Set(psql(FINGERPRINT_SQL).split("\n").filter(Boolean));
  const source = new Set(manifest.fingerprint);
  const missing = [...source].filter((l) => !restored.has(l));
  const extra = [...restored].filter((l) => !source.has(l));

  const tables = Object.keys(expectedCounts).length;
  const rows = Object.values(expectedCounts).reduce((a, b) => a + b, 0);
  if (countProblems.length || missing.length || extra.length) {
    for (const p of countProblems) console.error(`  rows ${p}`);
    for (const l of missing) console.error(`  missing after restore: ${l}`);
    for (const l of extra) console.error(`  not in the source: ${l}`);
    throw new Error(
      `${countProblems.length} row count(s) and ${missing.length + extra.length} security fact(s) differ.`,
    );
  }
  console.log(
    `PASS: ${tables} tables and ${rows} rows restored; ${source.size} security facts ` +
      `(permissions, row level security, policies, functions, triggers) match the source.`,
  );
} catch (error) {
  const text = error instanceof Error ? `${error.message}\n${error.stderr ?? ""}` : String(error);
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("Command failed"));
  removeContainer();
  fail(lines.slice(0, 4).join(" "));
}
removeContainer();
