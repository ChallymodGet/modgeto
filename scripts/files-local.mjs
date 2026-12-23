#!/usr/bin/env node
/**
 * Local file storage for development (Phase 10, D-060): SeaweedFS in Docker,
 * speaking the same S3 API as Cloudflare R2. Production uses R2.
 *
 *   pnpm files:start   start the store and create both buckets
 *   pnpm files:stop    stop it (files are kept in a Docker volume)
 *
 * Reads FILES_* from .env.local. The keys are made up by you and only ever
 * used locally; they are written into the container, never into the repo.
 */
import { execFileSync } from "node:child_process";
import { AwsClient } from "aws4fetch";

const IMAGE = "chrislusf/seaweedfs:4.59";
const CONTAINER = "modgeto_files";
const VOLUME = "modgeto_files_data";

const env = process.env;
const required = [
  "FILES_ENDPOINT",
  "FILES_ACCESS_KEY_ID",
  "FILES_SECRET_ACCESS_KEY",
  "FILES_PUBLIC_BUCKET",
  "FILES_PRIVATE_BUCKET",
  "FILES_PUBLIC_URL",
];
const missing = required.filter((k) => !env[k]);
if (missing.length > 0) {
  console.error(`Set these in .env.local first: ${missing.join(", ")}`);
  process.exit(1);
}
const endpoint = env.FILES_ENDPOINT.replace(/\/+$/, "");
const { port, hostname } = new URL(endpoint);
if (hostname !== "127.0.0.1" && hostname !== "localhost") {
  console.error("FILES_ENDPOINT must point at this computer for local storage.");
  process.exit(1);
}

const docker = (...args) => execFileSync("docker", args, { encoding: "utf8" }).trim();
const running = () => {
  try {
    return docker("inspect", "-f", "{{.State.Running}}", CONTAINER) === "true";
  } catch {
    return null;
  }
};

async function start() {
  const state = running();
  if (state === null) {
    // Anyone may read the public bucket; only the app's key may write.
    const s3Config = JSON.stringify({
      identities: [
        {
          name: "modgeto",
          credentials: [
            { accessKey: env.FILES_ACCESS_KEY_ID, secretKey: env.FILES_SECRET_ACCESS_KEY },
          ],
          actions: ["Admin", "Read", "Write", "List", "Tagging"],
        },
        { name: "anonymous", actions: [`Read:${env.FILES_PUBLIC_BUCKET}`] },
      ],
    });
    docker(
      "run",
      "-d",
      "--name",
      CONTAINER,
      "-p",
      `127.0.0.1:${port || "8333"}:8333`,
      "-v",
      `${VOLUME}:/data`,
      "-e",
      `S3_CONFIG=${s3Config}`,
      "--entrypoint",
      "sh",
      IMAGE,
      "-c",
      'printf "%s" "$S3_CONFIG" > /etc/s3.json && exec weed server -dir=/data -s3 -s3.config=/etc/s3.json -master.volumeSizeLimitMB=1024 -volume.max=0',
    );
  } else if (state === false) {
    docker("start", CONTAINER);
  }

  const aws = new AwsClient({
    accessKeyId: env.FILES_ACCESS_KEY_ID,
    secretAccessKey: env.FILES_SECRET_ACCESS_KEY,
    region: env.FILES_REGION || "auto",
    service: "s3",
  });
  for (let i = 0; ; i++) {
    try {
      const res = await aws.fetch(`${endpoint}/`);
      if (res.ok) break;
    } catch {
      // still starting
    }
    if (i > 60) throw new Error("Local storage didn't start. Check `docker logs modgeto_files`.");
    await new Promise((r) => setTimeout(r, 1000));
  }

  for (const bucket of [env.FILES_PUBLIC_BUCKET, env.FILES_PRIVATE_BUCKET]) {
    const head = await aws.fetch(`${endpoint}/${bucket}`, { method: "HEAD" });
    if (head.status === 404) {
      const made = await aws.fetch(`${endpoint}/${bucket}`, { method: "PUT" });
      if (!made.ok) throw new Error(`Couldn't create ${bucket}: ${made.status}`);
    }
  }
  console.log(`Local storage is running at ${endpoint}.`);
}

function stop() {
  if (running()) docker("stop", CONTAINER);
  console.log("Local storage stopped. Files are kept.");
}

const command = process.argv[2];
if (command === "start") await start();
else if (command === "stop") stop();
else {
  console.error("Usage: files-local.mjs start|stop");
  process.exit(1);
}
