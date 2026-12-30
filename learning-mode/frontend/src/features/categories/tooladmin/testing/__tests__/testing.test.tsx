import { describe, expect, it } from "vitest";
import { adminToolsReducer, patchToolRow, TOOL_DEFAULT_FILTERS } from "../../store/slice/tooladmin-slices";
import { testingQuery } from "../testing-filters";
import { passAllApplicable, reviewFromDetail, toToolRow, type TestingDetail } from "../testing.model";

const detail: TestingDetail = {
  toolId: "t1",
  slug: "text-cleaner",
  name: "Text Cleaner",
  categoryName: "Text",
  toolStatus: "TESTED",
  automatedStatus: "PASSED",
  manualStatus: "NOT_TESTED",
  overallStatus: "MANUAL_PENDING",
  retestRequired: false,
  version: 3,
  applicable: ["fn.load", "fn.output", "lang.km"],
  checklist: { "lang.km": "NOT_APPLICABLE" },
};

describe("review rules", () => {
  it("starts from stored values and never assumes a pass", () => {
    const review = reviewFromDetail(detail);
    expect(review.checklist).toEqual({ "fn.load": "NOT_TESTED", "fn.output": "NOT_TESTED", "lang.km": "NOT_APPLICABLE" });
    expect(review.confirmedPersonally).toBe(false);
  });

  it("passes every applicable item and keeps the ones marked not applicable", () => {
    const passed = passAllApplicable(reviewFromDetail(detail));
    expect(passed.checklist).toEqual({ "fn.load": "PASSED", "fn.output": "PASSED", "lang.km": "NOT_APPLICABLE" });
    expect(passed).toMatchObject({ status: "PASSED", confirmedPersonally: true });
  });
});

describe("list plumbing", () => {
  it("sends only the filters that are set", () => {
    const body = testingQuery({ ...TOOL_DEFAULT_FILTERS, retestRequired: "YES", manualStatus: "FAILED", testedBy: " ann " }, "");
    expect(body).toMatchObject({ retestRequired: true, manualStatus: "FAILED", testedBy: "ann", quickFilter: "ALL", pageNo: 1 });
    expect(body.categorySlug).toBeUndefined();
    expect(body.hasRemarks).toBeUndefined();
  });

  it("patches one row without reloading the list", () => {
    const row = toToolRow(detail);
    const start = adminToolsReducer(undefined, { type: "init" });
    const loaded = { ...start, isLoading: false, data: { content: [row] } as unknown as NonNullable<typeof start.data> };
    const next = adminToolsReducer(loaded, patchToolRow({ id: "t1", manualStatus: "FAILED" }));
    expect(next.data!.content[0]).toMatchObject({ manualStatus: "FAILED", name: "Text Cleaner" });
    expect(next.isLoading).toBe(false);
  });
});
