/**
 * A Service in the domain shape as table rows: the `services` content columns
 * and every child table, in an order that satisfies foreign keys.
 *
 * Shared by the seed generator (fixture ids become fixed UUIDs) and the
 * publish Server Actions (Phase 8e-2b), which write a checked working copy
 * into the tables. Ids are mapped by the caller, so the same Service always
 * produces the same rows.
 */
import type { Service } from "@/types";
import { modifierColumns, revisionColumns } from "./codecs";

export type RowValue = string | number | bigint | boolean | null | undefined;
export type Row = Record<string, RowValue>;

export type ServiceIds = {
  service: string;
  creative: string;
  /** An id that is only unique inside this Service (package, question, choice…). */
  child: (...keys: string[]) => string;
  category: (id: string) => string;
  paymentMethod: (id: string) => string;
};

/** Child tables in insert order (parents first). */
export const SERVICE_CHILD_TABLES = [
  "service_packages",
  "service_addons",
  "service_package_addons",
  "service_deliverables",
  "service_option_groups",
  "service_options",
  "service_quantity_rules",
  "service_dependencies",
  "service_delivery_options",
  "service_charges",
  "service_payment_methods",
  "service_work_samples",
  "brief_sections",
  "brief_questions",
  "brief_question_choices",
  "brief_visual_examples",
] as const;

export type ServiceChildTable = (typeof SERVICE_CHILD_TABLES)[number];

/** The `services` columns that hold content (not lifecycle, moderation or timestamps). */
export function serviceContentRow(s: Service, ids: ServiceIds): Row {
  return {
    category_id: s.categoryId === null ? null : ids.category(s.categoryId),
    name: s.name,
    slug: s.slug,
    short_description: s.shortDescription,
    detailed_description: s.detailedDescription,
    currency: s.currency,
    pricing_mode: s.pricingMode,
    base_amount_minor: s.baseAmountMinor,
    ...revisionColumns(s.revisions.policy),
    additional_revision_amount_minor: s.revisions.additionalRevisionAmountMinor,
    commitment_mode: s.commitment.mode,
    commitment_bps: s.commitment.mode === "CUSTOM" ? s.commitment.bps : null,
    terms_content: s.terms.content,
    brief_intro: s.brief.intro ?? null,
    cover_asset_id: s.cover?.assetId ?? null,
  };
}

export function serviceChildRows(s: Service, ids: ServiceIds): Record<ServiceChildTable, Row[]> {
  const k = ids.child;
  const sid = ids.service;
  const questions = s.brief.sections.flatMap((sec) => sec.questions);
  return {
    service_packages: s.packages.map((p) => ({
      id: k(p.id),
      service_id: sid,
      name: p.name,
      description: p.description,
      amount_minor: p.amountMinor,
      recommended: p.recommended,
      turnaround_value: p.turnaround.value,
      turnaround_unit: p.turnaround.unit,
      ...revisionColumns(p.revisions),
      limits_addons: p.eligibleAddOnIds !== undefined,
      display_order: p.displayOrder,
    })),
    service_addons: s.addOns.map((a) => ({
      id: k(a.id),
      service_id: sid,
      name: a.name,
      description: a.description,
      amount_minor: a.amountMinor,
      allows_quantity: a.allowsQuantity,
      minimum_quantity: a.minimumQuantity,
      maximum_quantity: a.maximumQuantity,
      active: a.active,
      display_order: a.displayOrder,
    })),
    service_package_addons: s.packages.flatMap((p) =>
      (p.eligibleAddOnIds ?? []).map((a) => ({
        service_id: sid,
        package_id: k(p.id),
        addon_id: k(a),
      })),
    ),
    service_deliverables: s.deliverables.map((d) => ({
      id: k(d.id),
      service_id: sid,
      package_id: d.packageId === null ? null : k(d.packageId),
      name: d.name,
      description: d.description,
      display_order: d.displayOrder,
    })),
    service_option_groups: s.optionGroups.map((g, i) => ({
      id: k(g.id),
      service_id: sid,
      label: g.label,
      selection_mode: g.selectionMode,
      required: g.required,
      display_order: i,
    })),
    service_options: s.optionGroups.flatMap((g) =>
      g.options.map((o, i) => ({
        id: k(o.id),
        service_id: sid,
        option_group_id: k(g.id),
        label: o.label,
        price_modifier_minor: o.priceModifierMinor,
        display_order: i,
      })),
    ),
    service_quantity_rules: s.quantityRules.map((q, i) => ({
      id: k(q.id),
      service_id: sid,
      unit_name: q.unitName,
      unit_amount_minor: q.unitAmountMinor,
      minimum: q.minimum,
      maximum: q.maximum,
      default_quantity: q.defaultQuantity,
      display_order: i,
    })),
    service_dependencies: s.dependencies.map((d) => ({
      service_id: sid,
      prerequisite_type: d.prerequisite.type,
      prerequisite_id: k(d.prerequisite.id),
      dependent_type: d.dependent.type,
      dependent_id: k(d.dependent.id),
    })),
    service_delivery_options: s.deliveryOptions.map((d, i) => ({
      id: k(d.id),
      service_id: sid,
      label: d.label,
      is_standard: d.isStandard,
      ...modifierColumns(d.modifier),
      turnaround_value: d.turnaround.value,
      turnaround_unit: d.turnaround.unit,
      display_order: i,
    })),
    service_charges: s.charges.map((c, i) => ({
      id: k(c.id),
      service_id: sid,
      label: c.label,
      ...modifierColumns(c.modifier),
      display_order: i,
    })),
    service_payment_methods: s.paymentMethodIds.map((m) => ({
      service_id: sid,
      creative_id: ids.creative,
      payment_method_id: ids.paymentMethod(m),
    })),
    service_work_samples: s.workSamples.map((w) => ({
      id: k(w.id),
      service_id: sid,
      title: w.title,
      description: w.description,
      image_asset_id: w.image?.assetId ?? null,
      external_url: w.externalUrl,
      display_order: w.displayOrder,
    })),
    // Brief: sections, then questions (conditions point at earlier questions), then choices.
    brief_sections: s.brief.sections.map((sec, i) => ({
      id: k(sec.id),
      service_id: sid,
      title: sec.title,
      intro: sec.intro ?? null,
      display_order: i,
    })),
    brief_questions: s.brief.sections.flatMap((sec) =>
      sec.questions.map((q, i) => ({
        id: k(q.id),
        service_id: sid,
        section_id: k(sec.id),
        type: q.type,
        label: q.label,
        description: q.description ?? null,
        guidance: q.guidance ?? null,
        required: q.required,
        allow_multiple: q.allowMultiple ?? false,
        condition_source_question_id: q.condition ? k(q.condition.sourceQuestionId) : null,
        condition_equals: q.condition ? k(q.condition.sourceQuestionId, q.condition.equals) : null,
        display_order: i,
      })),
    ),
    brief_question_choices: questions.flatMap((q) =>
      (q.choices ?? []).map((c, i) => ({
        id: k(q.id, c.id),
        service_id: sid,
        question_id: k(q.id),
        label: c.label,
        display_order: i,
      })),
    ),
    brief_visual_examples: questions.flatMap((q) =>
      (q.visualExamples ?? []).map((v, i) => ({
        id: k(q.id, v.id),
        service_id: sid,
        question_id: k(q.id),
        label: v.label,
        image_asset_id: v.image?.assetId ?? null,
        display_order: i,
      })),
    ),
  };
}
