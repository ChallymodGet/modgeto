"use server";

/**
 * Service writes with Supabase (Phase 8e-2b, D-055, D-056). The Builder saves
 * a private working copy in any state; publishing checks it with the same
 * publish rules the Builder shows, then writes it into the Service tables
 * through server-only database functions. The Creative is always the person
 * in the verified session; row level security and the functions' own owner
 * checks keep every change to their Services.
 */
import { z } from "zod";
import { SUSPENDED_MESSAGE, loadSessionViewer } from "@/features/auth/session-viewer";
import { repositories } from "@/features/data";
import {
  type Row,
  SERVICE_CHILD_TABLES,
  serviceChildRows,
  serviceContentRow,
} from "@/lib/db/service-rows";
import { realAuthEnabled } from "@/lib/supabase/env";
import { serverClient } from "@/lib/supabase/server-client";
import { serviceClient } from "@/lib/supabase/service-client";
import type { CreativeProfile, Service } from "@/types";
import { blockersFor, duplicateService, newServiceDraft } from "./builder-model";
import {
  encodeServiceDoc,
  serviceDocSchema,
  withImageAddresses,
  serviceIdsFor,
  withFreshChildIds,
} from "./service-doc";

export type ServiceActionResult = { ok: true; id?: string } | { ok: false; message: string };

const FAILED = "Couldn't save. Check your connection and try again.";
const SIGNED_OUT = "Sign in again to save.";
const NOT_FOUND = "We can't find this Service. Refresh the page and try again.";
const NO_CAPACITY = "All published-Service slots are in use. Increase capacity to publish.";
const BLOCKED = "Fix the highlighted sections before publishing.";
const MODERATED =
  "Modgeto has disabled this Service. Check your email for the reason, or contact support.";
const MAX_DOC_BYTES = 900_000;

const serviceIdSchema = z.guid();

/** The signed-in Creative, or why they can't save. */
async function owner(): Promise<CreativeProfile | string> {
  if (!realAuthEnabled()) return SIGNED_OUT;
  const viewer = await loadSessionViewer();
  // Suspended accounts can look but not change anything (D-059).
  if (viewer?.user.accountStatus === "SUSPENDED") return SUSPENDED_MESSAGE;
  return viewer?.creative ?? SIGNED_OUT;
}

/** A working copy sent by the Builder, or null when it isn't one. */
function parseDoc(input: unknown): Service | null {
  if (!serviceDocSchema.safeParse(input).success) return null;
  const doc = encodeServiceDoc(input as Service);
  if (JSON.stringify(doc).length > MAX_DOC_BYTES) return null;
  return withImageAddresses(input as Service);
}

/** Rows for the database functions; money goes as text so no precision is lost. */
function rowsFor(service: Service, creativeId: string) {
  const ids = serviceIdsFor(service.id, creativeId);
  const plain = (row: Row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : v]),
    );
  const children = serviceChildRows(service, ids);
  return {
    service: plain(serviceContentRow(service, ids)),
    ...Object.fromEntries(SERVICE_CHILD_TABLES.map((t) => [t, children[t].map(plain)])),
  };
}

async function saveCopy(serviceId: string, doc: Service) {
  const { error } = await (
    await serverClient()
  ).rpc("save_service_working_copy", {
    p_service: serviceId,
    p_document: encodeServiceDoc(doc) as never,
    p_name: doc.name,
    p_slug: doc.slug,
  });
  return !error;
}

/** Creates the Draft; on failure, what to tell the Creative. */
async function createDraft(
  creative: CreativeProfile,
  service: Service,
  displayOrder: number,
): Promise<string | null> {
  const db = await serverClient();
  const { error } = await db.rpc("create_service_draft", {
    p_id: service.id,
    p_currency: service.currency,
    p_display_order: displayOrder,
    p_document: encodeServiceDoc(service) as never,
  });
  // At most 20 new Services a day (D-067).
  if (error) return error.message === "TOO_MANY_DRAFTS" && error.details ? error.details : FAILED;
  // The record takes the copy's name and link address when they are valid.
  return (await saveCopy(service.id, service)) ? null : FAILED;
}

/** Create Service: a blank Draft (SRV-002; Drafts need no capacity). */
export async function createServiceAction(): Promise<ServiceActionResult> {
  const creative = await owner();
  if (typeof creative === "string") return { ok: false, message: creative };
  const existing = await repositories.services.listByCreative(creative.userId);
  const draft = newServiceDraft({
    id: crypto.randomUUID(),
    creative,
    now: new Date().toISOString(),
    displayOrder: existing.length,
  });
  const problem = await createDraft(creative, draft, existing.length);
  return problem ? { ok: false, message: problem } : { ok: true, id: draft.id };
}

/** Duplicate: a new Draft with the same content and new ids; no Clients or history. */
export async function duplicateServiceAction(serviceId: unknown): Promise<ServiceActionResult> {
  const creative = await owner();
  if (typeof creative === "string") return { ok: false, message: creative };
  const id = serviceIdSchema.safeParse(serviceId);
  if (!id.success) return { ok: false, message: NOT_FOUND };
  const [found, existing] = await Promise.all([
    repositories.services.getForBuilder(creative.userId, id.data),
    repositories.services.listByCreative(creative.userId),
  ]);
  if (!found) return { ok: false, message: NOT_FOUND };
  const copy = duplicateService(withFreshChildIds(found.workingCopy ?? found.live), {
    id: crypto.randomUUID(),
    now: new Date().toISOString(),
    takenSlugs: existing.map((s) => s.slug),
  });
  const problem = await createDraft(creative, copy, existing.length);
  return problem ? { ok: false, message: problem } : { ok: true, id: copy.id };
}

/** Builder autosave (SRV-002): the working copy, in any state. */
export async function saveWorkingCopyAction(
  serviceId: unknown,
  input: unknown,
): Promise<ServiceActionResult> {
  const creative = await owner();
  if (typeof creative === "string") return { ok: false, message: creative };
  const id = serviceIdSchema.safeParse(serviceId);
  const doc = parseDoc(input);
  if (!id.success || !doc) return { ok: false, message: FAILED };
  return (await saveCopy(id.data, { ...doc, id: id.data }))
    ? { ok: true }
    : { ok: false, message: FAILED };
}

/** Discard changes to a live Service: its working copy goes, the live version stays. */
export async function discardChangesAction(serviceId: unknown): Promise<ServiceActionResult> {
  const creative = await owner();
  if (typeof creative === "string") return { ok: false, message: creative };
  const id = serviceIdSchema.safeParse(serviceId);
  if (!id.success) return { ok: false, message: NOT_FOUND };
  const db = await serverClient();
  const { data: row } = await db
    .from("services")
    .select("lifecycle")
    .eq("id", id.data)
    .eq("creative_id", creative.userId)
    .maybeSingle();
  if (!row) return { ok: false, message: NOT_FOUND };
  // A Draft's working copy is the Draft itself; there is nothing to fall back to.
  if (row.lifecycle === "DRAFT") return { ok: true };
  const { error } = await db.from("service_pending_changes").delete().eq("service_id", id.data);
  return error ? { ok: false, message: FAILED } : { ok: true };
}

/**
 * Publish (SRV-009) or Publish changes (D-042): saves the working copy, checks
 * it with the publish rules, then writes it into the Service tables.
 */
async function publishWith(
  fn: "publish_service" | "apply_service_changes",
  serviceId: unknown,
  input: unknown,
): Promise<ServiceActionResult> {
  const creative = await owner();
  if (typeof creative === "string") return { ok: false, message: creative };
  const id = serviceIdSchema.safeParse(serviceId);
  const parsed = parseDoc(input);
  if (!id.success || !parsed) return { ok: false, message: FAILED };
  const doc = { ...parsed, id: id.data, creativeId: creative.userId };
  if (!(await saveCopy(id.data, doc))) return { ok: false, message: FAILED };

  const methods = await repositories.creatives.listPaymentMethods(creative.userId);
  const offered = methods.filter((m) => m.active).map((m) => m.id);
  if (blockersFor(doc, creative, offered).length > 0) return { ok: false, message: BLOCKED };

  let rows: ReturnType<typeof rowsFor>;
  try {
    rows = rowsFor(doc, creative.userId);
  } catch {
    return { ok: false, message: BLOCKED };
  }
  const { data: outcome, error } = await serviceClient().rpc(fn, {
    p_user: creative.userId,
    p_service: id.data,
    p_rows: rows as never,
  });
  if (error || !outcome) return { ok: false, message: FAILED };
  switch (outcome) {
    case "PUBLISHED":
    case "APPLIED":
      return { ok: true };
    case "NO_CAPACITY":
      return { ok: false, message: NO_CAPACITY };
    case "SUSPENDED":
      return { ok: false, message: SUSPENDED_MESSAGE };
    case "FILE_NOT_USABLE":
      return {
        ok: false,
        message: "One of this Service's images can't be used. Upload it again, then publish.",
      };
    case "SLUG_TAKEN":
      return {
        ok: false,
        message:
          "Another of your Services uses this link, or used it recently. Change it in Basics.",
      };
    case "NOT_DRAFT":
    case "NOT_LIVE":
      return {
        ok: false,
        message: "This Service changed elsewhere. Refresh the page and try again.",
      };
    case "MODERATED":
      return { ok: false, message: MODERATED };
    case "NOT_FOUND":
      return { ok: false, message: NOT_FOUND };
    default:
      return { ok: false, message: BLOCKED };
  }
}

export async function publishServiceAction(serviceId: unknown, input: unknown) {
  return publishWith("publish_service", serviceId, input);
}

export async function publishChangesAction(serviceId: unknown, input: unknown) {
  return publishWith("apply_service_changes", serviceId, input);
}

const lifecycleActionSchema = z.enum([
  "UNPUBLISH",
  "MAKE_UNAVAILABLE",
  "RESTORE_AVAILABILITY",
  "REACTIVATE",
  "ARCHIVE",
  "RESTORE_TO_DRAFT",
]);
export type ServiceLifecycleAction = z.infer<typeof lifecycleActionSchema>;

/** Unpublish, pause, resume, archive and restore (docs/03 §72, D-005). */
export async function setServiceLifecycleAction(
  serviceId: unknown,
  action: unknown,
): Promise<ServiceActionResult> {
  const creative = await owner();
  if (typeof creative === "string") return { ok: false, message: creative };
  const id = serviceIdSchema.safeParse(serviceId);
  const act = lifecycleActionSchema.safeParse(action);
  if (!id.success || !act.success) return { ok: false, message: FAILED };
  const { data: outcome, error } = await serviceClient().rpc("set_service_lifecycle", {
    p_user: creative.userId,
    p_service: id.data,
    p_action: act.data,
  });
  if (error || !outcome) return { ok: false, message: FAILED };
  switch (outcome) {
    case "DONE":
      return { ok: true };
    case "NO_CAPACITY":
      return { ok: false, message: NO_CAPACITY };
    case "MODERATED":
      return { ok: false, message: MODERATED };
    case "NOT_FOUND":
      return { ok: false, message: NOT_FOUND };
    default:
      return {
        ok: false,
        message: "This Service changed elsewhere. Refresh the page and try again.",
      };
  }
}

/** Profile order of Published Services (SRV-014). */
export async function reorderServicesAction(ids: unknown): Promise<ServiceActionResult> {
  const creative = await owner();
  if (typeof creative === "string") return { ok: false, message: creative };
  const parsed = z.array(z.guid()).max(100).safeParse(ids);
  if (!parsed.success) return { ok: false, message: FAILED };
  const { error } = await (await serverClient()).rpc("set_service_order", { p_ids: parsed.data });
  return error ? { ok: false, message: FAILED } : { ok: true };
}
