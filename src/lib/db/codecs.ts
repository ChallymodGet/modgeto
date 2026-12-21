/**
 * Domain value ⇄ database column codecs. The seed builder writes with the
 * `…Columns` functions and the Supabase repositories read back with `decode…`,
 * so both directions of each mapping live together.
 */
import type { Modifier, RevisionPolicy } from "@/lib/domain";
import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];

/** A price modifier as `{prefix}_kind`, `{prefix}_amount_minor` and `{prefix}_bps`. */
export function modifierColumns(m: Modifier | null, prefix = "modifier") {
  return {
    [`${prefix}_kind`]: m?.kind ?? null,
    [`${prefix}_amount_minor`]: m?.kind === "FIXED" ? m.amountMinor : null,
    [`${prefix}_bps`]: m?.kind === "PERCENT" ? m.bps : null,
  };
}

export function decodeModifier(
  kind: Tables["service_charges"]["Row"]["modifier_kind"] | null,
  amount: number | null,
  bps: number | null,
): Modifier | null {
  if (kind === "FIXED" && amount !== null) return { kind: "FIXED", amountMinor: BigInt(amount) };
  if (kind === "PERCENT" && bps !== null) return { kind: "PERCENT", bps };
  return null;
}

export function revisionColumns(p: RevisionPolicy) {
  return { revision_kind: p.kind, revision_count: p.kind === "FIXED" ? p.count : null };
}

export function decodeRevisionPolicy(
  kind: Tables["services"]["Row"]["revision_kind"],
  count: number | null,
): RevisionPolicy {
  if (kind === "FIXED") return { kind: "FIXED", count: count ?? 0 };
  if (kind === "UNLIMITED") return { kind: "UNLIMITED" };
  return { kind: "NONE" };
}
