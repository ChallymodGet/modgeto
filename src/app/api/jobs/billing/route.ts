/**
 * The billing schedule (Phase 12b, D-066): every hour Vercel Schedules calls
 * this route to renew subscriptions whose month has ended, retry past-due
 * cards, send reminders and end lapsed paid capacity. Public, so it answers
 * only requests carrying CRON_SECRET; extra calls do no harm, because only
 * work that is due is taken and each charge is made once.
 */
import { NextResponse } from "next/server";
import { noteJobRun } from "@/features/admin/job-runs";
import { scheduleAuthorised } from "@/features/notifications/email/schedule-auth";
import { sendEmailsAfterResponse } from "@/features/notifications/email/send-due";
import { runBilling } from "@/features/subscriptions/billing-run";
import { realAuthEnabled } from "@/lib/supabase/env";

export const maxDuration = 60;

const HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!scheduleAuthorised(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: HEADERS });
  }
  if (!realAuthEnabled()) return NextResponse.json({ skipped: true }, { headers: HEADERS });
  try {
    const summary = await runBilling({ deadline: Date.now() + 40_000 });
    // Past-due and ended notices go out by email straight away.
    sendEmailsAfterResponse();
    await noteJobRun("billing", true);
    return NextResponse.json(summary, { headers: HEADERS });
  } catch (err) {
    console.error("[billing] scheduled run failed:", err instanceof Error ? err.message : err);
    await noteJobRun("billing", false);
    return NextResponse.json({ error: "Billing run failed" }, { status: 500, headers: HEADERS });
  }
}
