"use server";

/**
 * Funnel steps the screens report (D-079): Brief completed (a Client or
 * Guest reaches Review), Creative reviewed (a Creative opens a Request) and
 * First link shared (a Creative copies or shares a link). The database checks
 * each against the person's own records and records it once; nothing here
 * changes what the person sees.
 */
import { z } from "zod";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";
import { serviceClient } from "@/lib/supabase/service-client";

const stepSchema = z.discriminatedUnion("step", [
  z.object({ step: z.literal("brief_completed"), id: z.guid() }),
  z.object({ step: z.literal("creative_reviewed"), id: z.guid() }),
  z.object({ step: z.literal("first_link_shared") }),
]);
export type FunnelStep = z.input<typeof stepSchema>;

export async function noteFunnelStepAction(input: FunnelStep): Promise<void> {
  if (!realAuthEnabled()) return;
  const parsed = stepSchema.safeParse(input);
  if (!parsed.success) return;
  try {
    // Guests count too: their drafts belong to their Guest session.
    const { data } = await (await serverClient()).auth.getClaims();
    const user = data?.claims?.sub;
    if (!user) return;
    const { error } = await serviceClient().rpc("note_funnel_step", {
      p_user: user,
      p_step: parsed.data.step,
      p_id: ("id" in parsed.data ? parsed.data.id : null) as string,
    });
    if (error) console.error("[analytics] recording a funnel step failed:", error.message);
  } catch (e) {
    console.error(
      "[analytics] recording a funnel step failed:",
      e instanceof Error ? e.message : e,
    );
  }
}
