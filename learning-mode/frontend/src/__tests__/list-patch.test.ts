import { describe, expect, it } from "vitest";
import { addToPage, applyListChange, clearPage, emptiesLaterPage, removeFromPage, updateInPage } from "@/lib/list-patch";

interface Row {
  id: string;
  name: string;
  note?: string;
}

const idOf = (r: Row) => r.id;
const page = (content: Row[], pageNo = 1, totalElements = content.length) => ({
  content,
  pageNo,
  pageSize: 2,
  totalElements,
  totalPages: Math.max(1, Math.ceil(totalElements / 2)),
});

describe("list-patch", () => {
  const a = { id: "a", name: "A", note: "keep" };
  const b = { id: "b", name: "B" };

  it("puts a created row first and counts it once", () => {
    const next = addToPage(page([a, b]), { id: "c", name: "C" }, idOf);
    expect(next.content.map(idOf)).toEqual(["c", "a", "b"]);
    expect(next).toMatchObject({ totalElements: 3, totalPages: 2, hasNext: true });
    expect(addToPage(next, { id: "c", name: "C" }, idOf).totalElements).toBe(3);
  });

  it("replaces the matching row and keeps fields that were not sent", () => {
    const next = updateInPage(page([a, b]), { id: "a", name: "A2" }, idOf);
    expect(next.content).toEqual([{ id: "a", name: "A2", note: "keep" }, b]);
    expect(next.totalElements).toBe(2);
  });

  it("removes a row and lowers the totals, never below zero", () => {
    expect(removeFromPage(page([a, b], 1, 3), "a", idOf)).toMatchObject({ totalElements: 2, totalPages: 1, hasNext: false });
    expect(removeFromPage(page([]), "x", idOf).totalElements).toBe(0);
    expect(clearPage(page([a, b], 1, 9))).toMatchObject({ content: [], totalElements: 0, totalPages: 1 });
  });

  it("goes back only when a later page is emptied", () => {
    expect(emptiesLaterPage(1, 2)).toBe(true);
    expect(emptiesLaterPage(1, 1)).toBe(false);
    expect(emptiesLaterPage(2, 3)).toBe(false);
  });

  it("applies saves, removals and reorders to an unpaged list", () => {
    const rows = [
      { id: "1", sortOrder: 1 },
      { id: "2", sortOrder: 2 },
    ];
    const id = (r: { id: string }) => r.id;
    expect(applyListChange(rows, { type: "save", row: { id: "3", sortOrder: 3 } }, id).map(id)).toEqual(["3", "1", "2"]);
    expect(applyListChange(rows, { type: "remove", id: "1" }, id).map(id)).toEqual(["2"]);
    expect(applyListChange(rows, { type: "reorder", ids: ["2", "1"] }, id).map((r) => r.sortOrder)).toEqual([2, 1]);
  });
});
