/** Small list and text helpers shared by screens and repositories. Pure, no React. */

/** Sort comparator for anything with a `displayOrder`. */
export const byDisplayOrder = (a: { displayOrder: number }, b: { displayOrder: number }) =>
  a.displayOrder - b.displayOrder;

/** Moves an item one place up or down; out-of-range moves return the list unchanged. */
export function moveItem<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const next = [...list];
  const target = index + delta;
  if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Renumbers `displayOrder` from 1 to match the list order. */
export const renumber = <T extends { displayOrder: number }>(list: readonly T[]): T[] =>
  list.map((item, i) => ({ ...item, displayOrder: i + 1 }));

/** True when the trimmed, case-insensitive query appears in any field. An empty query matches everything. */
export function matchesQuery(
  query: string,
  fields: readonly (string | null | undefined)[],
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => f?.toLowerCase().includes(q));
}
