/**
 * Downloads a private file (Phase 10b, D-018, D-061). The file record is read
 * through the person's own session, so row level security decides who may
 * have it: its owner, the Creative and Client of the Request it belongs to,
 * and Admins. Only a file that passed the virus scan is given out, as a link
 * that works for five minutes and always downloads rather than opening here.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { filesConfig, publicImage, signedDownloadUrl } from "@/lib/files/storage";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";

const HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

const say = (status: number, text: string) =>
  new NextResponse(text, {
    status,
    headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" },
  });

export async function GET(_request: Request, ctx: RouteContext<"/api/files/[assetId]">) {
  const config = filesConfig();
  if (!realAuthEnabled() || !config) return say(404, "File not found.");
  const id = z.guid().safeParse((await ctx.params).assetId);
  if (!id.success) return say(404, "File not found.");

  const db = await serverClient();
  const { data: claims } = await db.auth.getClaims();
  if (!claims?.claims?.sub) return say(401, "Sign in to download this file.");
  const { data: file } = await db
    .from("assets")
    .select("bucket, object_key, original_filename, security_status, visibility")
    .eq("id", id.data)
    .maybeSingle();
  if (!file) return say(404, "File not found.");

  if (file.visibility === "PUBLIC") {
    const image = publicImage(id.data);
    return image?.url
      ? NextResponse.redirect(image.url, { status: 302, headers: HEADERS })
      : say(404, "File not found.");
  }
  if (file.security_status === "BLOCKED") return say(410, "This file isn't available.");
  if (file.security_status !== "CLEAN") {
    return say(409, "This file is still being checked. Try again in a few minutes.");
  }
  if (file.bucket !== config.privateBucket) return say(404, "File not found.");
  const url = await signedDownloadUrl(
    config,
    config.privateBucket,
    file.object_key,
    file.original_filename,
  );
  return NextResponse.redirect(url, { status: 302, headers: HEADERS });
}
