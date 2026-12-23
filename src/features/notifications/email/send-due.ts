/**
 * Sends the emails that are due (Phase 11b, D-064): right after an action,
 * and every few minutes from the schedule for retries and anything missed.
 * Each job is claimed by one sender only (the database leases it), so the two
 * can run at once without sending twice. A failure is recorded on the job and
 * never touches the action that queued it.
 */
import "server-only";
import { after } from "next/server";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/service-client";
import { SITE_URL } from "@/lib/site";
import { deliverEmail, emailDelivery } from "./delivery";
import { renderEmail } from "./templates";

export type SendSummary = { sent: number; retrying: number; failed: number; off?: string };

const BATCH = 20;

export async function sendDueEmails({
  maxBatches = 1,
  deadline = Date.now() + 20_000,
}: { maxBatches?: number; deadline?: number } = {}): Promise<SendSummary> {
  const summary: SendSummary = { sent: 0, retrying: 0, failed: 0 };
  const delivery = emailDelivery();
  // Nothing configured: leave the jobs waiting rather than use up their tries.
  if (delivery.kind === "off") return { ...summary, off: delivery.reason };
  const db = serviceClient();

  for (let batch = 0; batch < maxBatches && Date.now() < deadline; batch++) {
    const { data: jobs, error } = await db.rpc("claim_email_jobs", { p_limit: BATCH });
    if (error) throw new Error(`claim_email_jobs: ${error.message}`);
    if (!jobs?.length) break;

    for (const job of jobs) {
      // Past the deadline: hand the rest back untried rather than risk being
      // stopped mid-send (each send can take up to 10 seconds).
      if (Date.now() >= deadline) {
        await db.rpc("release_email_job", { p_id: job.id });
        continue;
      }
      const email = renderEmail(
        {
          template: job.template,
          firstName: job.first_name,
          payload: (job.payload ?? {}) as Record<string, unknown>,
        },
        SITE_URL,
      );
      const outcome = email
        ? await deliverEmail(delivery, { email: job.to_email, name: job.first_name }, email, job.id)
        : ({ result: "fail", error: "Couldn't write this email" } as const);
      const { data: status } = await db.rpc("finish_email_job", {
        p_id: job.id,
        p_sent: outcome.result === "sent",
        p_error: outcome.result === "sent" ? undefined : outcome.error,
        p_permanent: outcome.result === "fail",
      });
      if (status === "SENT") summary.sent++;
      else if (status === "FAILED") summary.failed++;
      else if (status === "PENDING") summary.retrying++;
    }
    if (jobs.length < BATCH) break;
  }
  return summary;
}

/**
 * After an action responds, send what it queued. Runs once the person already
 * has their answer, and a failure here only leaves the email for the schedule.
 */
export function sendEmailsAfterResponse(): void {
  if (!realAuthEnabled()) return;
  after(async () => {
    try {
      await sendDueEmails();
    } catch (err) {
      console.error(
        "[email] sending after an action failed:",
        err instanceof Error ? err.message : err,
      );
    }
  });
}
