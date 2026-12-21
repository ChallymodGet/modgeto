import { describe, expect, it } from "vitest";
import { byDisplayOrder, matchesQuery, moveItem, renumber } from "./collections";

describe("collections", () => {
  it("moves items without drag-and-drop (BRF-009)", () => {
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
  });

  it("renumbers display order and sorts by it", () => {
    const list = renumber([{ displayOrder: 9 }, { displayOrder: 3 }]);
    expect(list.map((x) => x.displayOrder)).toEqual([1, 2]);
    expect([{ displayOrder: 2 }, { displayOrder: 1 }].sort(byDisplayOrder)[0].displayOrder).toBe(1);
  });

  it("matches a trimmed, case-insensitive query in any field", () => {
    expect(matchesQuery("  ", ["x"])).toBe(true);
    expect(matchesQuery("ADA", [null, "Ada Obi"])).toBe(true);
    expect(matchesQuery("zed", ["Ada", undefined])).toBe(false);
  });
});
