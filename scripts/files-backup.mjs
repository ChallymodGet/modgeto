#!/usr/bin/env node
/**
 * Copies the stored files to a backup folder (D-080, runbook:
 * docs/runbooks/backups.md). Run it weekly with `pnpm db:backup`.
 *
 *   pnpm files:backup           Cloudflare R2, from the R2_BACKUP_* values in .env.local
 *   pnpm files:backup --local   the local SeaweedFS storage (FILES_* values), for testing
 *
 * Only reads from storage: it lists and downloads, never deletes or writes
 * there, and the R2 token it uses should be read-only. Each run downloads
 * new or changed files only. A file that has disappeared from storage stays
 * in the copy for 90 days, then is removed, as the privacy notice says.
 * Temporary uploads (incoming/) are skipped.
 *
 * The copy holds personal files (Brief uploads, attachments, payment
 * evidence): keep it encrypted and off this computer, like the database
 * backups. The destination is FILES_BACKUP_DIR, or backups/files-<source>/.
 * Keys are read from the environment and never printed.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AwsClient } from "aws4fetch";
import { localPath, parseListing, plan, recordCopy } from "./lib/files-backup.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const local = process.argv.includes("--local");
const env = process.env;

function fail(message) {
  console.error(`Files backup failed: ${message}`);
  process.exit(1);
}

const source = local
  ? {
      endpoint: env.FILES_ENDPOINT,
      accessKeyId: env.FILES_ACCESS_KEY_ID,
      secretAccessKey: env.FILES_SECRET_ACCESS_KEY,
      region: env.FILES_REGION || "auto",
      buckets: [env.FILES_PUBLIC_BUCKET, env.FILES_PRIVATE_BUCKET].filter(Boolean),
    }
  : {
      endpoint: env.R2_BACKUP_ENDPOINT,
      accessKeyId: env.R2_BACKUP_ACCESS_KEY_ID,
      secretAccessKey: env.R2_BACKUP_SECRET_ACCESS_KEY,
      region: "auto",
      buckets: (env.R2_BACKUP_BUCKETS ?? "")
        .split(",")
        .map((b) => b.trim())
        .filter(Boolean),
    };
if (!source.endpoint || !source.accessKeyId || !source.secretAccessKey || !source.buckets.length) {
  fail(
    local
      ? "set the FILES_* values in .env.local and start storage (pnpm files:start)."
      : "set R2_BACKUP_ENDPOINT, R2_BACKUP_ACCESS_KEY_ID, R2_BACKUP_SECRET_ACCESS_KEY and R2_BACKUP_BUCKETS in .env.local (a read-only R2 token).",
  );
}

const dest = resolve(
  env.FILES_BACKUP_DIR || join(root, "backups", local ? "files-local" : "files-r2"),
);
const indexFile = join(dest, "index.json");
const s3 = new AwsClient({
  accessKeyId: source.accessKeyId,
  secretAccessKey: source.secretAccessKey,
  region: source.region,
  service: "s3",
});
const endpoint = source.endpoint.replace(/\/+$/, "");
const objectUrl = (bucket, key) =>
  `${endpoint}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

async function get(url) {
  const res = await s3.fetch(url, { method: "GET" });
  if (!res.ok) throw new Error(`storage answered ${res.status}`);
  return res;
}

async function listBucket(bucket) {
  const objects = [];
  let token = null;
  do {
    const query = new URLSearchParams({ "list-type": "2", "max-keys": "1000" });
    if (token) query.set("continuation-token", token);
    const page = parseListing(await (await get(`${endpoint}/${bucket}?${query}`)).text());
    for (const o of page.objects) objects.push({ ...o, bucket });
    token = page.truncated ? page.nextToken : null;
  } while (token);
  return objects;
}

function writeIndex(index) {
  const tmp = `${indexFile}.tmp`;
  writeFileSync(tmp, JSON.stringify({ version: 1, objects: index }, null, 1));
  renameSync(tmp, indexFile);
}

mkdirSync(dest, { recursive: true });
let index = {};
if (existsSync(indexFile)) {
  // A damaged index would forget which copied files have left storage, so
  // they would never be pruned: stop rather than start a new one.
  try {
    const saved = JSON.parse(readFileSync(indexFile, "utf8"));
    if (saved?.version !== 1 || typeof saved.objects !== "object" || saved.objects === null) {
      throw new Error("unexpected shape");
    }
    index = saved.objects;
  } catch {
    fail(
      `${indexFile} is damaged. Restore it from the encrypted copy, or move the folder aside to start a new copy.`,
    );
  }
}

let listed = [];
try {
  for (const bucket of source.buckets) listed = listed.concat(await listBucket(bucket));
} catch (e) {
  // Without a complete listing nothing is marked missing or pruned.
  fail(`listing storage: ${e instanceof Error ? e.message : "unknown error"}`);
}

const { download, prune } = plan(index, listed, source.buckets, new Date());
let copied = 0;
let failed = 0;
let skipped = 0;
for (const o of download) {
  const path = localPath(dest, o.bucket, o.key);
  if (!path) {
    skipped++;
    continue;
  }
  try {
    const body = new Uint8Array(await (await get(objectUrl(o.bucket, o.key))).arrayBuffer());
    if (body.byteLength !== o.size) throw new Error("size changed while copying");
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.part`, body);
    renameSync(`${path}.part`, path);
    recordCopy(index, o);
    copied++;
  } catch {
    failed++; // Tried again on the next run.
  }
  if ((copied + failed) % 200 === 0) writeIndex(index);
}

for (const id of prune) {
  const slash = id.indexOf("/");
  const path = localPath(dest, id.slice(0, slash), id.slice(slash + 1));
  if (path) rmSync(path, { force: true });
  delete index[id];
}
writeIndex(index);

const kept = Object.keys(index).length;
console.log(
  `Files backup ${failed ? "finished with errors" : "done"}: ${listed.length} files in storage, ` +
    `${copied} copied, ${failed} failed, ${skipped} skipped (unsafe names), ${prune.length} removed ` +
    `after 90 days gone, ${kept} in the copy.\nCopy: ${dest}`,
);
if (failed) process.exit(1);
