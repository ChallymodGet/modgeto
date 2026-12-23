/**
 * Modgeto's virus scanner (Phase 10c, D-018, D-062). Runs as a Vercel Daemon
 * next to ClamAV in one container. It never receives traffic: it asks the
 * database for private files waiting for their scan, checks each one again
 * (size, type, first bytes), scans it with ClamAV, and records the result.
 * Blocked files' contents are deleted straight away; the record stays so the
 * people on the Request see the file isn't available. Once an hour it also
 * removes private files nobody used for 7 days (owner's choice).
 *
 * Anything unexpected leaves the file waiting, so it is retried; nothing is
 * ever cleared without a scan. Logs carry file ids only, never names.
 */
import { createServer } from "node:http";
import { AwsClient } from "aws4fetch";
import { ping, scanStream, type ClamdAddress } from "./clamd.ts";
import { SNIFF_BYTES, isPrivateFileType, privateBytesMatchType } from "./file-checks.ts";

type Claimed = {
  id: string;
  bucket: string;
  object_key: string;
  mime_type: string;
  size_bytes: number;
  received: boolean;
  attempts: number;
};
type Result = "CLEAN" | "NOT_AS_NAMED" | "VIRUS" | "UNSCANNABLE" | "MISSING";

const BATCH = 5;
const IDLE_MS = 5_000;
const CLAMD_DOWN_MS = 10_000;
const CLEANUP_EVERY_MS = 60 * 60 * 1000;
/** After this many failed tries a file that can't be scanned is blocked. */
const MAX_ATTEMPTS = 5;

function required(name: string, fallback?: string): string {
  const value = process.env[name] || (fallback ? process.env[fallback] : undefined);
  if (!value) {
    console.error(`Missing ${name}.`);
    process.exit(1);
  }
  return value;
}

const supabaseUrl = required("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL").replace(/\/+$/, "");
const serviceKey = required("SUPABASE_SERVICE_ROLE_KEY");
const endpoint = required("FILES_ENDPOINT").replace(/\/+$/, "");
const privateBucket = required("FILES_PRIVATE_BUCKET");
const storage = new AwsClient({
  accessKeyId: required("FILES_ACCESS_KEY_ID"),
  secretAccessKey: required("FILES_SECRET_ACCESS_KEY"),
  region: process.env.FILES_REGION || "auto",
  service: "s3",
});
const clamd: ClamdAddress = {
  host: process.env.CLAMD_HOST || "127.0.0.1",
  port: Number(process.env.CLAMD_PORT || 3310),
};

const log = (event: string, details: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...details }));

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${name} failed: ${res.status}`);
  return (await res.json()) as T;
}

const objectUrl = (key: string) =>
  `${endpoint}/${privateBucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

async function deleteObject(key: string) {
  const res = await storage.fetch(objectUrl(key), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`delete failed: ${res.status}`);
}

/** Checks one file and returns its result, or null to try again later. */
async function check(file: Claimed): Promise<{ result: Result; signature?: string } | null> {
  const head = await storage.fetch(objectUrl(file.object_key), { method: "HEAD" });
  if (head.status === 404) return { result: "MISSING" };
  if (!head.ok) throw new Error(`head failed: ${head.status}`);

  // The same checks the server makes when an upload finishes, made again here
  // because a browser could skip that step.
  const size = Number(head.headers.get("content-length"));
  const type = head.headers.get("content-type") ?? "";
  if (size !== Number(file.size_bytes) || type !== file.mime_type || !isPrivateFileType(type)) {
    return { result: "NOT_AS_NAMED" };
  }
  const start = await storage.fetch(objectUrl(file.object_key), {
    headers: { Range: `bytes=0-${SNIFF_BYTES - 1}` },
  });
  if (!start.ok) throw new Error(`read failed: ${start.status}`);
  if (!privateBytesMatchType(new Uint8Array(await start.arrayBuffer()), type)) {
    return { result: "NOT_AS_NAMED" };
  }

  const whole = await storage.fetch(objectUrl(file.object_key));
  if (!whole.ok || !whole.body) throw new Error(`read failed: ${whole.status}`);
  const verdict = await scanStream(clamd, whole.body);
  switch (verdict.kind) {
    case "CLEAN":
      return { result: "CLEAN" };
    case "VIRUS":
    case "UNSCANNABLE":
      return { result: verdict.kind, signature: verdict.signature };
    case "ERROR":
      log("scan_error", { asset: file.id, attempt: file.attempts, message: verdict.message });
      return file.attempts >= MAX_ATTEMPTS ? { result: "UNSCANNABLE" } : null;
  }
}

async function scanOne(file: Claimed) {
  if (file.bucket !== privateBucket) {
    log("wrong_bucket", { asset: file.id });
    return;
  }
  let outcome: Awaited<ReturnType<typeof check>>;
  try {
    outcome = await check(file);
  } catch (error) {
    log("check_failed", { asset: file.id, attempt: file.attempts, message: String(error) });
    outcome = file.attempts >= MAX_ATTEMPTS ? { result: "UNSCANNABLE" } : null;
  }
  if (!outcome) return; // the claim lapses and the file is tried again
  await rpc("record_scan", { p_asset: file.id, p_result: outcome.result });
  log("scanned", { asset: file.id, result: outcome.result, signature: outcome.signature });
  if (outcome.result !== "CLEAN") {
    // A blocked file is never served, so its contents go now.
    await deleteObject(file.object_key).catch((error) =>
      log("delete_failed", { asset: file.id, message: String(error) }),
    );
  }
}

async function removeUnusedFiles() {
  const files = await rpc<{ id: string; bucket: string; object_key: string }[]>(
    "unused_private_files",
    { p_limit: 100 },
  );
  for (const file of files) {
    if (stopping) return;
    if (!(await rpc<boolean>("forget_unused_file", { p_asset: file.id }))) continue;
    if (file.bucket === privateBucket) {
      await deleteObject(file.object_key).catch((error) =>
        log("delete_failed", { asset: file.id, message: String(error) }),
      );
    }
    log("removed_unused", { asset: file.id });
  }
}

let stopping = false;
let lastLoopAt = Date.now();
let lastCleanupAt = 0;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function loop() {
  log("started", { clamd: `${clamd.host}:${clamd.port}` });
  while (!stopping) {
    try {
      if (!(await ping(clamd))) {
        log("clamd_unavailable");
        await sleep(CLAMD_DOWN_MS);
        continue;
      }
      lastLoopAt = Date.now();
      if (Date.now() - lastCleanupAt > CLEANUP_EVERY_MS) {
        lastCleanupAt = Date.now();
        await removeUnusedFiles();
      }
      const files = await rpc<Claimed[]>("claim_scan_batch", { p_limit: BATCH });
      for (const file of files) {
        if (stopping) break;
        await scanOne(file);
        lastLoopAt = Date.now();
      }
      if (files.length === 0) await sleep(IDLE_MS);
    } catch (error) {
      log("loop_failed", { message: String(error) });
      await sleep(IDLE_MS);
    }
  }
  log("stopped");
}

// The daemon's liveness check: healthy while the loop keeps turning.
const health = createServer((_req, res) => {
  const ok = Date.now() - lastLoopAt < 3 * 60 * 1000;
  res.writeHead(ok ? 200 : 503, { "Content-Type": "text/plain" }).end(ok ? "ok" : "stalled");
});
health.listen(Number(process.env.HEALTH_PORT || 8080));

process.on("SIGTERM", () => {
  stopping = true;
});
await loop();
health.close();
process.exit(0);
