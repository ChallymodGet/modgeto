/**
 * Scheduled deletion, hourly (Phase 14a, D-067; hourly since 14b, D-068):
 * phone-code records 30 days after they are made (D-053) and rate-limit
 * records once no limit looks back that far.
 * Both hold network addresses, as do Guest start records, deleted after a
 * day. Guests unused for 30 days go too, with their drafts and files (Phase
 * 14b, D-068). Public, so it answers only requests carrying CRON_SECRET; an
 * extra call only deletes what is already due.
 */
import { NextResponse } from "next/server";
import { deleteExpiredGuests } from "@/features/auth/guest-cleanup";
import { scheduleAuthorised } from "@/features/notifications/email/schedule-auth";
import { filesConfig } from "@/lib/files/storage";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";

export const maxDuration = 60;

const HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!scheduleAuthorised(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: HEADERS });
  }
  if (!realAuthEnabled()) return NextResponse.json({ skipped: true }, { headers: HEADERS });
  const db = serviceClient();
  const { data, error } = await db.rpc("delete_expired_records");
  if (error) {
    console.error("[cleanup] scheduled deletion failed:", error.message);
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500, headers: HEADERS });
  }
  try {
    const guests = await deleteExpiredGuests(db, filesConfig());
    return NextResponse.json({ ...(data as object), guests }, { headers: HEADERS });
  } catch (e) {
    console.error("[cleanup] Guest deletion failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500, headers: HEADERS });
  }
}
