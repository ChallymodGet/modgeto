#!/usr/bin/env node
/**
 * The virus scanner for local development (Phase 10c, D-062): builds the same
 * image production runs as a Vercel Daemon and runs it in Docker against the
 * local database and local file storage.
 *
 *   pnpm scanner:start   build and start it (needs `pnpm db:start` and `pnpm files:start`)
 *   pnpm scanner:stop    stop and remove it
 *   docker logs -f modgeto_scanner   follow what it scans
 *
 * Reads FILES_* from .env.local and the local database's address and service
 * key from `supabase status`; both must be on this computer, so it never
 * touches a real project.
 * Secrets are handed to Docker through the environment, never the command line.
 */
import { execFileSync, execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const IMAGE = "modgeto-scanner:local";
const CONTAINER = "modgeto_scanner";
const root = fileURLToPath(new URL("..", import.meta.url));

const docker = (args, env = process.env) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    env,
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();

function supabaseStatus() {
  try {
    const out = execSync("pnpm exec supabase status -o env", {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return Object.fromEntries(
      out
        .split(/\r?\n/)
        .map((line) => /^([A-Z_]+)="?(.*?)"?$/.exec(line))
        .filter(Boolean)
        .map((m) => [m[1], m[2]]),
    );
  } catch {
    return {};
  }
}

/** The container reaches this computer as host.docker.internal. */
const fromContainer = (url) =>
  url.replace(/\/\/(127\.0\.0\.1|localhost)(?=[:/]|$)/, "//host.docker.internal");

function start() {
  const env = process.env;
  const status = supabaseStatus();
  const supabaseUrl = status.API_URL;
  const serviceKey = status.SERVICE_ROLE_KEY;
  const needed = [
    "FILES_ENDPOINT",
    "FILES_ACCESS_KEY_ID",
    "FILES_SECRET_ACCESS_KEY",
    "FILES_PRIVATE_BUCKET",
  ];
  const missing = needed.filter((k) => !env[k]);
  if (!supabaseUrl || !serviceKey) missing.push("local Supabase (run pnpm db:start)");
  if (missing.length > 0) {
    console.error(`Missing: ${missing.join(", ")}`);
    process.exit(1);
  }
  const local = (url) => ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  if (!local(supabaseUrl) || !local(env.FILES_ENDPOINT)) {
    console.error("The local scanner only runs against the local database and local file storage.");
    process.exit(1);
  }
  try {
    docker(["rm", "-f", CONTAINER]);
  } catch {
    // not running
  }
  console.log("Building the scanner image (the first build downloads ClamAV's signatures)…");
  execFileSync("docker", ["build", "-t", IMAGE, "workers/scanner"], {
    cwd: root,
    stdio: "inherit",
  });
  const childEnv = {
    ...env,
    SUPABASE_URL: fromContainer(supabaseUrl),
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    FILES_ENDPOINT: fromContainer(env.FILES_ENDPOINT),
    FILES_REGION: env.FILES_REGION || "auto",
  };
  const pass = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "FILES_ENDPOINT",
    "FILES_ACCESS_KEY_ID",
    "FILES_SECRET_ACCESS_KEY",
    "FILES_REGION",
    "FILES_PRIVATE_BUCKET",
  ].flatMap((name) => ["-e", name]);
  docker(
    [
      "run",
      "-d",
      "--name",
      CONTAINER,
      "--add-host",
      "host.docker.internal:host-gateway",
      ...pass,
      IMAGE,
    ],
    childEnv,
  );
  console.log(
    `Scanner started. ClamAV takes about a minute to load; follow it with: docker logs -f ${CONTAINER}`,
  );
}

function stop() {
  try {
    docker(["rm", "-f", CONTAINER]);
    console.log("Scanner stopped.");
  } catch {
    console.log("The scanner wasn't running.");
  }
}

const command = process.argv[2];
if (command === "start") start();
else if (command === "stop") stop();
else {
  console.error("Use: scanner-local.mjs start | stop");
  process.exit(1);
}
