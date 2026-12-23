/**
 * File storage on Cloudflare R2 (Phase 10, D-060), through its S3-compatible
 * API. Locally the same code talks to SeaweedFS in Docker. Server only: the
 * keys never reach the browser, which gets short-lived upload links instead.
 *
 * Two buckets. Private: every upload lands here first, and Client files stay
 * here (Phase 10b). Public: images shown on storefronts, copied in only after
 * the server has checked them, and served from their own address so nothing
 * uploaded runs on the site's origin.
 */
import "server-only";
import { AwsClient } from "aws4fetch";
import type { StoredImage } from "@/lib/domain";
import { attachmentDisposition, publicImageKey } from "./rules";

export type FilesConfig = {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  publicBucket: string;
  privateBucket: string;
  /** Where public files are served from, without a trailing slash. */
  publicUrl: string;
};

/** The storage settings, or null when file storage isn't set up (uploads stay off). */
export function filesConfig(): FilesConfig | null {
  const e = process.env;
  const endpoint = e.FILES_ENDPOINT;
  const accessKeyId = e.FILES_ACCESS_KEY_ID;
  const secretAccessKey = e.FILES_SECRET_ACCESS_KEY;
  const publicBucket = e.FILES_PUBLIC_BUCKET;
  const privateBucket = e.FILES_PRIVATE_BUCKET;
  const publicUrl = e.FILES_PUBLIC_URL;
  if (!endpoint || !accessKeyId || !secretAccessKey || !publicBucket || !privateBucket) return null;
  if (!publicUrl) return null;
  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    accessKeyId,
    secretAccessKey,
    region: e.FILES_REGION || "auto",
    publicBucket,
    privateBucket,
    publicUrl: publicUrl.replace(/\/+$/, ""),
  };
}

export function filesEnabled(): boolean {
  return filesConfig() !== null;
}

function client(config: FilesConfig) {
  return new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    region: config.region,
    service: "s3",
  });
}

function objectUrl(config: FilesConfig, bucket: string, key: string): string {
  const path = key.split("/").map(encodeURIComponent).join("/");
  return `${config.endpoint}/${bucket}/${path}`;
}

/**
 * A link the browser can upload one file to, for `seconds`. The content type
 * and exact size are part of the signature, so storage refuses anything else.
 */
export async function signedUploadUrl(
  config: FilesConfig,
  bucket: string,
  key: string,
  contentType: string,
  contentLength: number,
  seconds = 600,
): Promise<string> {
  const url = new URL(objectUrl(config, bucket, key));
  url.searchParams.set("X-Amz-Expires", String(seconds));
  const signed = await client(config).sign(
    new Request(url, {
      method: "PUT",
      headers: { "Content-Type": contentType, "Content-Length": String(contentLength) },
    }),
    { aws: { signQuery: true, allHeaders: true } },
  );
  return signed.url;
}

/** Copies a stored file, e.g. a checked upload into the public bucket. */
export async function copyObject(
  config: FilesConfig,
  from: { bucket: string; key: string },
  to: { bucket: string; key: string },
) {
  const source = `/${from.bucket}/${from.key.split("/").map(encodeURIComponent).join("/")}`;
  const res = await client(config).fetch(objectUrl(config, to.bucket, to.key), {
    method: "PUT",
    headers: { "x-amz-copy-source": source },
  });
  // S3 can report a failed copy inside a 200 response.
  const body = await res.text();
  if (!res.ok || body.includes("<Error>")) throw new Error(`Storage copy failed: ${res.status}`);
}

/**
 * A link to download a private file for `seconds` (Phase 10b). Storage sends
 * it as a download under its original name, never shown in the browser.
 */
export async function signedDownloadUrl(
  config: FilesConfig,
  bucket: string,
  key: string,
  filename: string,
  seconds = 300,
): Promise<string> {
  const url = new URL(objectUrl(config, bucket, key));
  url.searchParams.set("X-Amz-Expires", String(seconds));
  url.searchParams.set("response-content-disposition", attachmentDisposition(filename));
  url.searchParams.set("response-cache-control", "private, no-store");
  const signed = await client(config).sign(new Request(url, { method: "GET" }), {
    aws: { signQuery: true },
  });
  return signed.url;
}

export type StoredObject = { size: number; contentType: string | null };

/** What storage holds at `key`, or null when nothing was uploaded. */
export async function headObject(
  config: FilesConfig,
  bucket: string,
  key: string,
): Promise<StoredObject | null> {
  const res = await client(config).fetch(objectUrl(config, bucket, key), { method: "HEAD" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Storage HEAD failed: ${res.status}`);
  return {
    size: Number(res.headers.get("content-length") ?? "0"),
    contentType: res.headers.get("content-type"),
  };
}

/** The first `length` bytes of a stored file, to check what it really is. */
export async function readStart(
  config: FilesConfig,
  bucket: string,
  key: string,
  length = 32,
): Promise<Uint8Array> {
  const res = await client(config).fetch(objectUrl(config, bucket, key), {
    headers: { Range: `bytes=0-${length - 1}` },
  });
  if (!res.ok) throw new Error(`Storage read failed: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function deleteObject(config: FilesConfig, bucket: string, key: string) {
  const res = await client(config).fetch(objectUrl(config, bucket, key), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`Storage delete failed: ${res.status}`);
}

/** The address a public file is served from. */
export function publicFileUrl(config: FilesConfig, key: string): string {
  return `${config.publicUrl}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A Creative's public image by file id, or null when it isn't one. Addresses
 * are always made here from the id, never taken from the browser. Without
 * FILES_PUBLIC_URL the address is empty and nothing shows, but the id is kept,
 * so saving a Service never drops its images.
 */
export function publicImage(assetId: unknown): StoredImage | null {
  if (typeof assetId !== "string" || !FILE_ID.test(assetId)) return null;
  const base = process.env.FILES_PUBLIC_URL?.replace(/\/+$/, "");
  return { assetId, url: base ? `${base}/${publicImageKey(assetId)}` : "" };
}
