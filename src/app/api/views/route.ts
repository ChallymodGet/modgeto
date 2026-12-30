/**
 * Counts one view of a public profile or Service page (D-079). The pages are
 * cached, so the browser reports the view after the page loads. Only daily
 * totals are kept, nothing about the visitor. Bots, prefetches, the
 * Creative's own views and more than 120 views an hour from one network are
 * not counted. The answer is always 204, so it says nothing about the page.
 */
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { clientIp } from "@/features/auth/request-ip";
import { sessionUserId } from "@/features/auth/session-viewer";
import {
  VIEW_BODY_LIMIT,
  VIEW_LIMIT,
  notAView,
  viewReportSchema,
} from "@/features/analytics/views";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";

const done = () =>
  new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!realAuthEnabled() || notAView(request.headers)) return done();
  if (Number(request.headers.get("content-length") ?? 0) > VIEW_BODY_LIMIT) return done();
  const text = await request.text().catch(() => "");
  if (text.length === 0 || text.length > VIEW_BODY_LIMIT) return done();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return done();
  }
  const report = viewReportSchema.safeParse(body);
  if (!report.success) return done();

  const db = serviceClient();
  // The limit's key is a hash of the network address, deleted after a day
  // with every rate-limit record (D-067).
  const ip = (await clientIp()) ?? "unknown";
  const { data: allowed, error: limitError } = await db.rpc("note_action_rate", {
    p_bucket: "page_view_ip",
    p_key: createHash("sha256").update(`view:${ip}`).digest("hex"),
    p_limit: VIEW_LIMIT.limit,
    p_window_seconds: VIEW_LIMIT.windowSeconds,
  });
  if (limitError || !allowed) return done();

  const { error } = await db.rpc("record_page_view", {
    p_kind: report.data.kind,
    p_target: report.data.id,
    // The Creative's own views aren't counted.
    p_viewer: (await sessionUserId()) as string,
  });
  if (error) console.error("[views] counting a view failed:", error.message);
  return done();
}
