"use server";

/**
 * Server-side drafts (Phase 9c; D-024, D-049, D-054), used when
 * DATA_SOURCE=supabase. A visitor's first choice starts a Guest session
 * (Supabase anonymous sign-in), so their selection and Brief answers are kept
 * on the server and follow them through sign-up, sign-in and verification.
 * Reads and writes go through the person's own session: row level security
 * limits them to their own drafts, for public Services only.
 */
import { z } from "zod";
import { clientIp } from "@/features/auth/request-ip";
import { turnstileMode, verifyTurnstile } from "@/features/auth/turnstile";
import type { Answers, Selection } from "@/lib/domain";
import { draftSaveSchema } from "@/lib/schemas";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";
import { serviceClient } from "@/lib/supabase/service-client";

export type RemoteDraft = {
  selection: Selection;
  answers: Answers;
  validatedAgainstServiceAt: string;
  /** Names and sizes of the person's own uploaded Brief files, by file id (D-061). */
  files: Record<
    string,
    { name: string; sizeBytes: number; blocked?: "VIRUS" | "UNSCANNABLE" | "OTHER" }
  >;
};

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** File ids among the answers: lists of ids answer file questions. */
function answerFileIds(answers: Answers): string[] {
  return Object.values(answers)
    .flatMap((v) => (Array.isArray(v) ? v : []))
    .filter((v): v is string => typeof v === "string" && FILE_ID.test(v))
    .slice(0, 200);
}

/** `session: false` when the visitor has no session yet, so nothing is stored for them. */
export type DraftLoadResult =
  | { ok: true; session: false }
  | { ok: true; session: true; draft: RemoteDraft | null }
  | { ok: false };

/**
 * CHALLENGE: run Turnstile with this site key, then save again with the token
 * (D-068). NO_GUESTS: Guests can't start now; the choices stay in this browser
 * and are saved once the visitor signs up or signs in.
 */
export type DraftSaveResult =
  | { ok: true }
  | { ok: false; reason: "LIMIT" | "FAILED" | "NO_GUESTS" }
  | { ok: false; reason: "CHALLENGE"; siteKey: string };

const serviceIdSchema = z.guid();

async function sessionId(supabase: Awaited<ReturnType<typeof serverClient>>) {
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ?? null;
}

export async function loadDraftAction(serviceId: string): Promise<DraftLoadResult> {
  if (!realAuthEnabled()) return { ok: true, session: false };
  const id = serviceIdSchema.safeParse(serviceId);
  if (!id.success) return { ok: false };
  const supabase = await serverClient();
  if (!(await sessionId(supabase))) return { ok: true, session: false };
  const { data, error } = await supabase
    .from("draft_configurations")
    .select("selection, answers, validated_against_service_at")
    .eq("service_id", id.data)
    .maybeSingle();
  if (error) return { ok: false };
  if (!data) return { ok: true, session: true, draft: null };
  const answers = data.answers as Answers;
  // Row level security returns only the person's own files.
  const ids = answerFileIds(answers);
  const { data: rows } =
    ids.length > 0
      ? await supabase
          .from("assets")
          .select("id, original_filename, size_bytes, security_status, block_reason")
          .in("id", ids)
      : { data: [] };
  return {
    ok: true,
    session: true,
    draft: {
      selection: data.selection as Selection,
      answers,
      validatedAgainstServiceAt: new Date(data.validated_against_service_at).toISOString(),
      files: Object.fromEntries(
        (rows ?? []).map((r) => [
          r.id,
          {
            name: r.original_filename,
            sizeBytes: Number(r.size_bytes),
            // Blocked by its check (D-062): shown so the person can remove it.
            ...(r.security_status === "BLOCKED"
              ? {
                  blocked:
                    r.block_reason === "VIRUS" || r.block_reason === "UNSCANNABLE"
                      ? r.block_reason
                      : ("OTHER" as const),
                }
              : {}),
          },
        ]),
      ),
    },
  };
}

/**
 * Saves the whole draft. Starts a Guest session first when the visitor has
 * none, after a Turnstile check when it is set up (D-068).
 */
export async function saveDraftAction(
  input: unknown,
  turnstileToken?: unknown,
): Promise<DraftSaveResult> {
  if (!realAuthEnabled()) return { ok: false, reason: "FAILED" };
  const parsed = draftSaveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "FAILED" };
  const { serviceId, selection, answers, validatedAgainstServiceAt } = parsed.data;

  const supabase = await serverClient();
  let userId = await sessionId(supabase);
  if (!userId) {
    const turnstile = turnstileMode();
    if (turnstile.kind === "refuse") return { ok: false, reason: "NO_GUESTS" };
    if (
      turnstile.kind === "on" &&
      !(await verifyTurnstile(turnstile.secret, turnstileToken, await clientIp()))
    ) {
      return { ok: false, reason: "CHALLENGE", siteKey: turnstile.siteKey };
    }
    // The per-network limit is ours: Supabase sees the server's address (D-054).
    const { data: allowed, error } = await serviceClient().rpc("note_guest_start", {
      p_ip: (await clientIp()) as string,
    });
    if (error) return { ok: false, reason: "FAILED" };
    if (!allowed) return { ok: false, reason: "LIMIT" };
    const { data, error: signInError } = await supabase.auth.signInAnonymously();
    if (signInError || !data.user) return { ok: false, reason: "FAILED" };
    userId = data.user.id;
  }

  const values = {
    selection,
    answers,
    validated_against_service_at: validatedAgainstServiceAt,
  };
  const update = () =>
    supabase
      .from("draft_configurations")
      .update(values)
      .eq("client_id", userId)
      .eq("service_id", serviceId)
      .select("id");

  const updated = await update();
  if (updated.error) return { ok: false, reason: "FAILED" };
  if (updated.data.length > 0) return { ok: true };

  const inserted = await supabase
    .from("draft_configurations")
    .insert({ client_id: userId, service_id: serviceId, ...values });
  if (!inserted.error) return { ok: true };
  // Another tab created it a moment ago: save over it.
  if (inserted.error.code === "23505") {
    const retried = await update();
    if (!retried.error && retried.data.length > 0) return { ok: true };
  }
  return { ok: false, reason: "FAILED" };
}

/** Removes the person's draft for a Service, after it is submitted. */
export async function deleteDraftAction(serviceId: string): Promise<void> {
  if (!realAuthEnabled()) return;
  const id = serviceIdSchema.safeParse(serviceId);
  if (!id.success) return;
  const supabase = await serverClient();
  if (!(await sessionId(supabase))) return;
  await supabase.from("draft_configurations").delete().eq("service_id", id.data);
}
