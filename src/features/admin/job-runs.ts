/**
 * Notes when a schedule ran, for the Insights health section (D-081). Best
 * effort: a failed note is logged and never fails the job itself.
 */
import "server-only";
import { serviceClient } from "@/lib/supabase/service-client";

export type JobName = "send-emails" | "billing" | "cleanup";

export async function noteJobRun(job: JobName, ok: boolean): Promise<void> {
  try {
    const { error } = await serviceClient().rpc("note_job_run", { p_job: job, p_ok: ok });
    if (error) console.error(`[jobs] could not note the ${job} run:`, error.message);
  } catch (e) {
    console.error(`[jobs] could not note the ${job} run:`, e instanceof Error ? e.message : e);
  }
}
