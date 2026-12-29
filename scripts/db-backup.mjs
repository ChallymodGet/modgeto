#!/usr/bin/env node
/**
 * Backs up the database to files (D-076, runbook: docs/runbooks/backups.md).
 *
 *   pnpm db:backup            the hosted project, from SUPABASE_DB_URL in .env.local
 *   pnpm db:backup --local    the local Supabase database (for testing the steps)
 *
 * Writes backups/<time>-<source>/ with:
 *   roles.sql, schema.sql, data.sql   Supabase's documented dump (CLI)
 *   platform-triggers.sql             our triggers on auth tables, which the schema dump leaves out
 *   privileges.sql                    exact permissions, which the schema dump can't restore
 *   migration-history-*.sql           which migrations have run
 *   manifest.json                     row counts, a security fingerprint and file checksums,
 *                                     checked by `pnpm db:restore-check`
 *
 * data.sql holds personal data (accounts, Requests, payment instructions):
 * keep backups encrypted and off this computer, and delete local copies.
 * The database URL holds the password: it is read from the environment and
 * passed to Docker through the environment, never printed.
 * Needs Docker (the Supabase CLI runs pg_dump in a container).
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { comparableCounts, countCopyRows, platformTriggers } from "./lib/backup-files.mjs";
import { FINGERPRINT_SQL, PRIVILEGES_SQL } from "./lib/backup-sql.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const local = process.argv.includes("--local");
const LOCAL_DB = "supabase_db_modgeto";

function fail(message) {
  console.error(`Backup failed: ${message}`);
  process.exit(1);
}

const dbUrl = process.env.SUPABASE_DB_URL;
if (!local && !dbUrl) {
  fail(
    "set SUPABASE_DB_URL in .env.local (Supabase dashboard, Connect, session pooler string), or pass --local.",
  );
}

/** The Supabase Postgres image: the local stack's, so psql matches the server. */
function postgresImage() {
  const image = process.env.SUPABASE_POSTGRES_IMAGE ?? localImage();
  if (!image) fail("start local Supabase (pnpm db:start) or set SUPABASE_POSTGRES_IMAGE.");
  return image;
}

function localImage() {
  try {
    return execFileSync("docker", ["inspect", LOCAL_DB, "--format", "{{.Config.Image}}"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

/** Runs SQL against the source database and returns its rows as lines. */
function query(sql) {
  const args = local
    ? [
        "exec",
        "-i",
        LOCAL_DB,
        "psql",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-At",
        "-v",
        "ON_ERROR_STOP=1",
      ]
    : [
        "run",
        "--rm",
        "-i",
        "-e",
        "PGURL",
        postgresImage(),
        "sh",
        "-c",
        'exec psql "$PGURL" -At -v ON_ERROR_STOP=1',
      ];
  const out = execFileSync("docker", args, {
    input: sql,
    encoding: "utf8",
    env: local ? process.env : { ...process.env, PGURL: dbUrl },
    stdio: ["pipe", "pipe", "inherit"],
    maxBuffer: 64 * 1024 * 1024,
  });
  return out.split(/\r?\n/).filter(Boolean);
}

const SUPABASE_CLI = join(root, "node_modules", "supabase", "dist", "supabase.js");

/**
 * `supabase db dump` with the source selected, writing to `file`. Run with
 * Node directly, never through a shell, so the URL's characters stay literal.
 */
function dump(file, ...flags) {
  const target = local ? [] : [`--remote=${dbUrl}`];
  execFileSync(process.execPath, [SUPABASE_CLI, "db", "dump", ...target, "-f", file, ...flags], {
    cwd: root,
    stdio: ["ignore", "ignore", "pipe"],
  });
}

/** An error's first line, with the database URL (which holds the password) masked. */
function safeMessage(error) {
  const text = error instanceof Error ? `${error.message}\n${error.stderr ?? ""}` : String(error);
  const masked = dbUrl ? text.split(dbUrl).join("[database URL]") : text;
  return masked
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("Command failed"))
    .slice(0, 3)
    .join(" ");
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dir = join(root, "backups", `${stamp}-${local ? "local" : "hosted"}`);
mkdirSync(dir, { recursive: true });
const path = (name) => join(dir, name);

try {
  console.log(`Backing up the ${local ? "local" : "hosted"} database to ${dir}`);
  dump(path("roles.sql"), "--role-only");
  dump(path("schema.sql"));
  // Supabase's guide leaves these storage tables out; Modgeto keeps files in R2.
  dump(
    path("data.sql"),
    "--data-only",
    "--use-copy",
    "-x",
    "storage.buckets_vectors",
    "-x",
    "storage.vector_indexes",
  );

  // Which migrations have run, so a restored project doesn't run them again.
  dump(path("migration-history-schema.sql"), "-s", "supabase_migrations");
  dump(
    path("migration-history-data.sql"),
    "--data-only",
    "--use-copy",
    "-s",
    "supabase_migrations",
  );

  dump(path("platform-schema.tmp.sql"), "-s", "auth");
  const triggers = platformTriggers(readFileSync(path("platform-schema.tmp.sql"), "utf8"));
  rmSync(path("platform-schema.tmp.sql"));
  writeFileSync(path("platform-triggers.sql"), triggers.join("\n") + "\n");

  writeFileSync(path("privileges.sql"), query(PRIVILEGES_SQL).join("\n") + "\n");

  const files = [
    "roles.sql",
    "schema.sql",
    "data.sql",
    "privileges.sql",
    "platform-triggers.sql",
    "migration-history-schema.sql",
    "migration-history-data.sql",
  ];
  const rowCounts = comparableCounts({
    ...countCopyRows(readFileSync(path("data.sql"), "utf8")),
    ...countCopyRows(readFileSync(path("migration-history-data.sql"), "utf8")),
  });
  const manifest = {
    createdAt: new Date().toISOString(),
    source: local ? "local" : "hosted",
    postgres: query("show server_version;")[0],
    // The image to restore with (runbook step 3), when local Supabase is running.
    image: process.env.SUPABASE_POSTGRES_IMAGE ?? localImage(),
    rowCounts,
    fingerprint: query(FINGERPRINT_SQL),
    sha256: Object.fromEntries(
      files.map((f) => [
        f,
        createHash("sha256")
          .update(readFileSync(path(f)))
          .digest("hex"),
      ]),
    ),
  };
  writeFileSync(path("manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  const rows = Object.values(rowCounts).reduce((a, b) => a + b, 0);
  console.log(
    `Done: ${Object.keys(rowCounts).length} tables, ${rows} rows, ${triggers.length} auth trigger(s), ` +
      `${manifest.fingerprint.length} security facts recorded.`,
  );
  console.log(`Next: pnpm db:restore-check "${dir}"`);
} catch (error) {
  rmSync(dir, { recursive: true, force: true });
  fail(safeMessage(error));
}
