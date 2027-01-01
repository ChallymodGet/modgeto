/**
 * Pure helpers for `pnpm files:backup` (D-080): reading S3 listings, deciding
 * what to copy, when to prune, and where each object goes on disk.
 */
import { join, resolve, sep } from "node:path";

/** Kept in the copy this long after a file disappears from storage (privacy notice). */
export const PRUNE_AFTER_DAYS = 90;

/** Temporary uploads, deleted from storage after a day (D-060): not backed up. */
export const SKIPPED_PREFIXES = ["incoming/"];

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => {
    if (e[0] === "#") {
      const code =
        e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return ENTITIES[e.toLowerCase()];
  });
}
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : null;
};

/** One page of a ListObjectsV2 answer. */
export function parseListing(xml) {
  const objects = [];
  for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const key = tag(m[1], "Key");
    if (key === null) continue;
    objects.push({
      key,
      size: Number(tag(m[1], "Size") ?? 0),
      etag: (tag(m[1], "ETag") ?? "").replaceAll('"', ""),
    });
  }
  return {
    objects,
    truncated: tag(xml, "IsTruncated") === "true",
    nextToken: tag(xml, "NextContinuationToken"),
  };
}

/**
 * Where an object is stored in the copy, or null when its key could leave the
 * backup folder (absolute, `..`, backslashes, drive letters) and is skipped.
 */
export function localPath(root, bucket, key) {
  const parts = key.split("/");
  if (
    !key ||
    key.startsWith("/") ||
    key.includes("\\") ||
    key.includes(":") ||
    key.includes("\0") ||
    parts.some((p) => p === "" || p === "." || p === "..")
  ) {
    return null;
  }
  const base = resolve(root, bucket);
  const full = resolve(join(base, ...parts));
  return full.startsWith(base + sep) ? full : null;
}

/**
 * Updates the index with one run's complete listing of `buckets`; entries of
 * other buckets are left alone. Returns the objects to download
 * (new or changed) and the entries to prune (gone for PRUNE_AFTER_DAYS).
 * The index maps "bucket/key" to { size, etag, lastSeen, missingSince }.
 */
export function plan(index, listed, buckets, now) {
  const at = now.toISOString();
  const seen = new Set();
  const download = [];
  for (const o of listed) {
    if (SKIPPED_PREFIXES.some((p) => o.key.startsWith(p))) continue;
    const id = `${o.bucket}/${o.key}`;
    seen.add(id);
    const known = index[id];
    if (!known || known.size !== o.size || known.etag !== o.etag) download.push(o);
    index[id] = {
      ...(known ?? {}),
      size: known?.size ?? -1,
      etag: known?.etag ?? "",
      lastSeen: at,
      missingSince: null,
    };
  }
  const prune = [];
  const cutoff = now.getTime() - PRUNE_AFTER_DAYS * 86_400_000;
  for (const [id, entry] of Object.entries(index)) {
    if (seen.has(id) || !buckets.includes(id.slice(0, id.indexOf("/")))) continue;
    if (!entry.missingSince) entry.missingSince = at;
    else if (Date.parse(entry.missingSince) < cutoff) prune.push(id);
  }
  return { download, prune };
}

/** Records a finished download in the index. */
export function recordCopy(index, o) {
  const id = `${o.bucket}/${o.key}`;
  index[id] = { ...index[id], size: o.size, etag: o.etag };
}
