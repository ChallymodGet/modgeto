/**
 * Daily deletion (Phase 14a, D-067): phone-code records 30 days after they
 * are made (D-053) and rate-limit records once no limit looks back that far.
 * Both hold network addresses. Public, so it answers only requests carrying
 * CRON_SECRET; an extra call only deletes what is already due.
 */
import { NextResponse } from "next/server";
import { scheduleAuthorised } from "@/features/notifications/email/schedule-auth";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";

export const maxDuration = 60;

const HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!scheduleAuthorised(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: HEADERS });
  }
  if (!realAuthEnabled()) return NextResponse.json({ skipped: true }, { headers: HEADERS });
  const { data, error } = await serviceClient().rpc("delete_expired_records");
  if (error) {
    console.error("[cleanup] scheduled deletion failed:", error.message);
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500, headers: HEADERS });
  }
  return NextResponse.json(data, { headers: HEADERS });
}
