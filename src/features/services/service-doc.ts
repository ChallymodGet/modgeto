/**
 * Service working copies (D-042, D-056) on the server: storing them as JSON,
 * a shape check for copies sent by the browser, and the ids a Service's
 * rows get when it is written to the tables.
 */
import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { fromMinorJson, toMinorJson } from "@/lib/db/json-money";
import type { ServiceIds } from "@/lib/db/service-rows";
import { publicImage } from "@/lib/files/storage";
import type { Service } from "@/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (id: string) => UUID.test(id);

/** Money is bigint in the domain; JSON keeps it as {"$minor": "123"}. */
export const encodeServiceDoc = (service: Service): unknown => toMinorJson(service);

export const decodeServiceDoc = (doc: unknown): Service =>
  withImageAddresses(fromMinorJson<Service>(doc));

/**
 * The Service's images rebuilt from their file ids (D-060): addresses come
 * from the server, never from a stored or sent copy, and anything that isn't
 * a file id is dropped. Copies saved before file storage had `coverImageUrl`
 * and `imageUrl`; those go too.
 */
export function withImageAddresses(s: Service): Service {
  const service: Service & { coverImageUrl?: unknown } = { ...s };
  delete service.coverImageUrl;
  return {
    ...service,
    cover: publicImage(s.cover?.assetId),
    workSamples: (s.workSamples ?? []).map((w) => {
      const sample: typeof w & { imageUrl?: unknown } = { ...w };
      delete sample.imageUrl;
      return { ...sample, image: publicImage(w.image?.assetId) };
    }),
    brief: {
      ...s.brief,
      sections: (s.brief?.sections ?? []).map((sec) => ({
        ...sec,
        questions: sec.questions.map((q) =>
          q.visualExamples
            ? {
                ...q,
                visualExamples: q.visualExamples.map(({ image, ...v }) => {
                  const checked = publicImage(image?.assetId);
                  return checked ? { ...v, image: checked } : v;
                }),
              }
            : q,
        ),
      })),
    },
  };
}

const list = z.array(z.unknown()).max(200);

/**
 * A working copy from the browser: the top-level shape the Builder and the
 * row mapping rely on. Everything else is checked by the publish rules and the
 * database when it is published.
 */
export const serviceDocSchema = z
  .object({
    name: z.string().max(200),
    slug: z.string().max(100),
    shortDescription: z.string().max(1000),
    currency: z.string(),
    pricingMode: z.string(),
    packages: list,
    deliverables: list,
    quantityRules: list,
    addOns: list,
    optionGroups: list,
    deliveryOptions: list,
    dependencies: list,
    charges: list,
    paymentMethodIds: z.array(z.string().max(100)).max(20),
    workSamples: list,
    revisions: z.object({ policy: z.object({ kind: z.string() }).loose() }).loose(),
    terms: z.object({ content: z.string().max(20000) }).loose(),
    brief: z.object({ sections: list }).loose(),
    commitment: z.object({ mode: z.string() }).loose(),
  })
  .loose();

/** A fixed UUID for an id that is only unique inside one Service. */
function scopedUuid(serviceId: string, keys: string[]): string {
  const h = createHash("sha1")
    .update(`modgeto-service:${serviceId}/${keys.join("/")}`)
    .digest("hex");
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Row ids for a Service. Ids already in the tables (UUIDs) are kept, so
 * publishing changes keeps packages, add-ons and questions the same; ids made
 * in the Builder ("pkg-…") get a fixed UUID scoped to the Service.
 */
export function serviceIdsFor(serviceId: string, creativeId: string): ServiceIds {
  return {
    service: serviceId,
    creative: creativeId,
    child: (...keys) => {
      const last = keys[keys.length - 1]!;
      return isUuid(last) ? last : scopedUuid(serviceId, keys);
    },
    category: (id) => id,
    paymentMethod: (id) => id,
  };
}

/** Every id that belongs to the Service itself (not categories or payment methods). */
function childIds(s: Service): string[] {
  const questions = s.brief.sections.flatMap((sec) => sec.questions);
  return [
    ...s.packages.map((x) => x.id),
    ...s.deliverables.map((x) => x.id),
    ...s.quantityRules.map((x) => x.id),
    ...s.addOns.map((x) => x.id),
    ...s.optionGroups.flatMap((g) => [g.id, ...g.options.map((o) => o.id)]),
    ...s.deliveryOptions.map((x) => x.id),
    ...s.charges.map((x) => x.id),
    ...s.workSamples.map((x) => x.id),
    ...s.brief.sections.map((x) => x.id),
    ...questions.flatMap((q) => [
      q.id,
      ...(q.choices ?? []).map((c) => c.id),
      ...(q.visualExamples ?? []).map((v) => v.id),
    ]),
  ];
}

/**
 * A copy whose packages, questions and the rest get new ids, so a duplicated
 * Service never shares rows with its original. References between them
 * (eligible add-ons, dependencies, conditions) follow.
 */
export function withFreshChildIds(s: Service): Service {
  const fresh = new Map(
    childIds(s)
      .filter(isUuid)
      .map((id) => [id, crypto.randomUUID()]),
  );
  if (fresh.size === 0) return s;
  return decodeServiceDoc(
    JSON.parse(
      JSON.stringify(encodeServiceDoc(s), (_, v) =>
        typeof v === "string" && fresh.has(v) ? fresh.get(v) : v,
      ),
    ),
  );
}
