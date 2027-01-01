/**
 * The email schedule (Phase 11b, D-064): every 15 minutes (the Hobby plan's
 * shortest, as its jitter window is 15 minutes) Vercel Schedules
 * calls this route to send emails that are due, including retries and any an
 * action didn't get to. The route is public, so it answers only requests
 * carrying CRON_SECRET (Vercel sends it as a Bearer token). Sending only ever
 * takes jobs that are due, so an extra call does no harm.
 */
import { NextResponse } from "next/server";
import { noteJobRun } from "@/features/admin/job-runs";
import { scheduleAuthorised } from "@/features/notifications/email/schedule-auth";
import { sendDueEmails } from "@/features/notifications/email/send-due";
import { realAuthEnabled } from "@/lib/supabase/env";

export const maxDuration = 60;

const HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!scheduleAuthorised(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: HEADERS });
  }
  if (!realAuthEnabled()) return NextResponse.json({ skipped: true }, { headers: HEADERS });
  try {
    const summary = await sendDueEmails({ maxBatches: 10, deadline: Date.now() + 40_000 });
    await noteJobRun("send-emails", true);
    return NextResponse.json(summary, { headers: HEADERS });
  } catch (err) {
    console.error("[email] scheduled send failed:", err instanceof Error ? err.message : err);
    await noteJobRun("send-emails", false);
    return NextResponse.json({ error: "Send failed" }, { status: 500, headers: HEADERS });
  }
}
