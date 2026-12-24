"use server";

/**
 * Submit Request with real accounts (Phase 8e-2c-1, docs/06 §42, CFG-006).
 *
 * Nothing the browser computed is trusted. The server reloads the live
 * Service and Creative, checks the Service still takes Requests and the
 * Client's account is verified, prices the selection again and builds every
 * snapshot itself, then stores the Request in one database step. The same
 * idempotency key always returns the same Request, so double taps, retries
 * and refreshes never create a second one.
 */
import { z } from "zod";
import { sessionUserId } from "@/features/auth/session-viewer";
import { loadPublicCreative, requestBlockFor } from "@/features/creative-profile/queries";
import { repositories } from "@/features/data";
import { isPubliclyVisible } from "@/features/services/model";
import { toMinorJson } from "@/lib/db/json-money";
import type { Answers, Selection } from "@/lib/domain";
import { draftAnswersSchema, draftSelectionSchema } from "@/lib/schemas";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";
import { serviceClient } from "@/lib/supabase/service-client";
import { sendEmailsAfterResponse } from "@/features/notifications/email/send-due";
import { filesEnabled } from "@/lib/files/storage";
import {
  briefFileIds,
  onlyBriefAnswers,
  withFileQuestionsDeferred,
  withoutFileAnswers,
} from "./file-questions";
import { REVIEW_CHANGED_MESSAGE, reviewedFrom, reviewedSchema, sameAsReviewed } from "./reviewed";
import { buildRequestSnapshot } from "./snapshot";

export type SubmitRequestResult =
  | { ok: true; reference: string }
  | {
      ok: false;
      reason: "SIGNED_OUT" | "VERIFY" | "UNAVAILABLE" | "INCOMPLETE" | "CHANGED" | "FAILED";
      message: string;
    };

const inputSchema = z.object({
  username: z.string().min(1).max(64),
  slug: z.string().min(1).max(100),
  idempotencyKey: z.guid(),
  selection: draftSelectionSchema,
  answers: draftAnswersSchema,
  /** The price, commitment and terms version the Client saw on Review. */
  reviewed: reviewedSchema,
});

const FAILED = "We couldn't submit your Request. Check your connection and try again.";
const UNAVAILABLE = "This Service isn't taking new Requests right now.";

const fail = (reason: Exclude<SubmitRequestResult, { ok: true }>["reason"], message: string) =>
  ({ ok: false, reason, message }) as const;

export async function submitRequestAction(input: unknown): Promise<SubmitRequestResult> {
  if (!realAuthEnabled()) return fail("FAILED", FAILED);
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return fail("INCOMPLETE", "Some of your choices need another look.");
  const { username, slug, idempotencyKey } = parsed.data;

  // The Client: a signed-in account (not a Guest) with email and phone verified.
  const clientId = await sessionUserId();
  if (!clientId) return fail("SIGNED_OUT", "Sign in to submit your Request.");
  const { data: profile } = await (
    await serverClient()
  )
    .from("profiles")
    .select("email_verified_at, phone_verified_at, account_status")
    .eq("id", clientId)
    .maybeSingle();
  if (!profile) return fail("SIGNED_OUT", "Sign in to submit your Request.");
  if (!profile.email_verified_at || !profile.phone_verified_at) {
    return fail("VERIFY", "Verify your email and phone number to submit.");
  }
  if (profile.account_status !== "ACTIVE") return fail("UNAVAILABLE", FAILED);

  // The live Service, checked the same way the Service page checks it.
  const found = await loadPublicCreative(username);
  if (!found) return fail("UNAVAILABLE", UNAVAILABLE);
  const live = await repositories.services.getBySlug(found.creative.userId, slug);
  if (!live || !isPubliclyVisible(live) || requestBlockFor(found, live)) {
    return fail("UNAVAILABLE", UNAVAILABLE);
  }
  if (live.creativeId === clientId) {
    return fail("UNAVAILABLE", "You can't send a Request to your own Service.");
  }

  // With file storage, file answers are file ids (D-061); without it, file
  // questions wait (D-057): optional, and no file answers kept.
  const storage = filesEnabled();
  const service = storage ? live : withFileQuestionsDeferred(live);
  const sent = parsed.data.answers as Answers;
  const answers = storage
    ? onlyBriefAnswers(service.brief, sent)
    : withoutFileAnswers(service.brief, sent);
  const built = buildRequestSnapshot(
    service,
    found.creative,
    parsed.data.selection as Selection,
    answers,
  );
  if (!built.ok) {
    return fail(
      "INCOMPLETE",
      built.error.code === "BRIEF_INCOMPLETE"
        ? "Complete the required Brief questions."
        : "Some of your choices need another look.",
    );
  }
  const snapshot = built.value;
  // The Creative may have changed the Service since Review loaded (PRD §29, D-070).
  if (!sameAsReviewed(parsed.data.reviewed, reviewedFrom(snapshot.price, snapshot.terms.version))) {
    return fail("CHANGED", REVIEW_CHANGED_MESSAGE);
  }
  const briefFiles = briefFileIds(
    snapshot.brief.brief,
    snapshot.brief.answers,
    snapshot.brief.visibleQuestionIds,
  );
  if (!briefFiles) return fail("INCOMPLETE", "Upload your Brief files again, then submit.");

  // Sends the Creative's email once the Client has their answer (D-064).
  sendEmailsAfterResponse();
  const db = serviceClient();
  const { data: requestId, error } = await db.rpc("submit_request", {
    p_client: clientId,
    p_service: service.id,
    p_idempotency_key: idempotencyKey,
    p_title: service.name.slice(0, 120),
    p_price_state: snapshot.price.priceState,
    p_currency: service.currency,
    // Text keeps every digit; the database reads it as bigint.
    p_total_minor: (snapshot.price.total?.amountMinor.toString() ?? null) as never,
    p_commitment_bps: snapshot.commitment.bps as never,
    p_service_snapshot: toMinorJson(snapshot.service) as never,
    p_scope_snapshot: toMinorJson(snapshot.scope) as never,
    p_brief_snapshot: toMinorJson(snapshot.brief) as never,
    p_price_snapshot: toMinorJson(snapshot.price) as never,
    p_terms_snapshot: toMinorJson(snapshot.terms) as never,
    p_commitment_snapshot: toMinorJson(snapshot.commitment) as never,
    p_brief_assets: briefFiles,
  });
  if (error || !requestId) {
    // The database re-checks availability and the account (it may have changed since).
    if (error?.message === "SERVICE_UNAVAILABLE") return fail("UNAVAILABLE", UNAVAILABLE);
    if (error?.message === "ASSET_NOT_USABLE") {
      // The scanner may have blocked a file after it was added (D-062).
      return fail(
        "INCOMPLETE",
        error.details?.startsWith("One of your files didn't pass")
          ? "One of your Brief files didn't pass its check. Remove it from the Brief, then submit."
          : "Upload your Brief files again, then submit.",
      );
    }
    // At most 10 Requests an hour (D-067); the same submission again isn't counted.
    if (error?.message === "TOO_MANY_REQUESTS" && error.details)
      return fail("FAILED", error.details);
    if (error?.message === "ACCOUNT_NOT_ACTIVE") {
      return fail("VERIFY", "Verify your email and phone number to submit.");
    }
    return fail("FAILED", FAILED);
  }
  const { data: row } = await db
    .from("requests")
    .select("reference")
    .eq("id", requestId)
    .eq("client_id", clientId)
    .maybeSingle();
  return row ? { ok: true, reference: row.reference } : fail("FAILED", FAILED);
}
