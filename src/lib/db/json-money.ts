/**
 * Money is bigint in the domain. JSON stored in the database (working copies,
 * Request snapshots, proposal scope and charges) keeps it as {"$minor": "123"}
 * so no amount ever passes through a floating-point number.
 */

/** A JSON-safe copy of a value, with every bigint as {"$minor": "<digits>"}. */
export function toMinorJson(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, (_, v) => (typeof v === "bigint" ? { $minor: v.toString() } : v)),
  );
}

/** Reverses `toMinorJson`: every {"$minor": "<digits>"} becomes a bigint again. */
export function fromMinorJson<T>(json: unknown): T {
  return JSON.parse(JSON.stringify(json ?? null), (_, v) =>
    v && typeof v === "object" && !Array.isArray(v) && typeof v.$minor === "string"
      ? BigInt(v.$minor)
      : v,
  ) as T;
}
