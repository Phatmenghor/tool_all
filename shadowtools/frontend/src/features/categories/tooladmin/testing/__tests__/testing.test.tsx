import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { translator } from "@/i18n";
import { adminToolsReducer, patchToolRow, TOOL_DEFAULT_FILTERS } from "../../store/slice/tooladmin-slices";
import { testingQuery } from "../testing-filters";
import { parseCsv } from "../testing-export";
import { testingColumns } from "../testing-columns";
import { TestingSummary } from "../testing-summary";
import { TestingReviewSheet } from "../testing-review-sheet";
import {
  CHECKLIST_GROUPS,
  ISSUE_TYPES,
  ITEM_VALUES,
  OVERALL_STATUSES,
  QUICK_FILTERS,
  TEST_STATUSES,
  passAllApplicable,
  reviewFromDetail,
  reviewProblem,
  toToolRow,
  type TestingDetail,
  type TestingStats,
} from "../testing.model";

const api = vi.hoisted(() => ({
  fetchTestingDetail: vi.fn(),
  fetchTestingTools: vi.fn(),
  fetchTestingHistory: vi.fn(),
  saveManualReview: vi.fn(),
  uploadTestingAttachment: vi.fn(),
  fetchTestingAttachment: vi.fn(),
}));
vi.mock("../testing.service", () => ({
  ...api,
  isStaleVersion: (e: { response?: { status?: number } }) => e?.response?.status === 409,
}));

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

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchTestingDetail.mockResolvedValue(detail);
  api.saveManualReview.mockResolvedValue({ ...detail, version: 4 });
});

describe("review rules", () => {
  it("starts from stored values and never assumes a pass", () => {
    const review = reviewFromDetail(detail);
    expect(review.checklist).toEqual({ "fn.load": "NOT_TESTED", "fn.output": "NOT_TESTED", "lang.km": "NOT_APPLICABLE" });
    expect(review.confirmedPersonally).toBe(false);
  });

  it("requires remarks, passed items and a personal confirmation", () => {
    const review = reviewFromDetail(detail);
    expect(reviewProblem({ ...review, status: "FAILED", remarks: "no" })).toBe("remarksRequired");
    expect(reviewProblem({ ...review, status: "PASSED", confirmedPersonally: true })).toBe("itemsNotPassed");
    const passed = passAllApplicable(review);
    expect(passed.checklist["lang.km"]).toBe("NOT_APPLICABLE");
    expect(reviewProblem(passed)).toBeNull();
    expect(reviewProblem({ ...passed, confirmedPersonally: false })).toBe("confirmRequired");
    expect(reviewProblem({ ...review, status: "FAILED", draft: true })).toBeNull();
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

  it("parses the server CSV, including quotes and newlines", () => {
    expect(parseCsv('\uFEFFname,remarks\r\n"a, b","said ""no""\nagain"\r\n')).toEqual([
      ["name", "remarks"],
      ["a, b", 'said "no"\nagain'],
    ]);
  });

  it("has both languages for every status, filter and checklist key", () => {
    const keys = [
      ...[...TEST_STATUSES, ...OVERALL_STATUSES].flatMap((s) => [`status.${s}`, `statusHelp.${s}`]),
      ...ITEM_VALUES.map((s) => `status.${s}`),
      ...ISSUE_TYPES.map((s) => `issue.${s}`),
      ...QUICK_FILTERS.map((s) => `quick.${s}`),
      ...CHECKLIST_GROUPS.flatMap((g) => [`group.${g.id}`, ...g.keys.map((k) => `item.${k.replace(".", "_")}`)]),
    ];
    for (const locale of ["en", "kh"] as const) {
      const t = translator(locale);
      for (const key of keys) expect(t(`admin.testing.${key}`), `${locale} ${key}`).not.toBe(`admin.testing.${key}`);
    }
  });
});

describe("table and summary", () => {
  it("renders badges and reports row selection", () => {
    const onSelect = vi.fn();
    const { select, columns } = testingColumns({ t: translator("en"), selected: new Set(), onSelect });
    const row = toToolRow(detail);
    render(
      <div>
        {select.render!(row, 0)}
        {columns.map((c) => (
          <span key={c.key}>{c.render!(row, 0)}</span>
        ))}
      </div>,
    );
    expect(screen.getByText("Manual pending")).toHaveAttribute("data-status", "MANUAL_PENDING");
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Text Cleaner" }));
    expect(onSelect).toHaveBeenCalledWith("t1", true);
  });

  it("filters from a counter and shows three progress bars", () => {
    const onFilter = vi.fn();
    const stats = { total: 6018, manualFailed: 2, automatedPercent: 90, manualPercent: 1, overallPercent: 1 } as TestingStats;
    render(<TestingSummary stats={stats} loading={false} error={null} quickFilter="ALL" onFilter={onFilter} onRetry={vi.fn()} />);
    fireEvent.click(screen.getByTestId("counter-manualFailed"));
    expect(onFilter).toHaveBeenCalledWith({ manualStatus: "FAILED" });
    expect(screen.getAllByRole("progressbar")).toHaveLength(3);
  });
});

describe("review drawer", () => {
  const open = () => {
    const props = { onClose: vi.fn(), onSaved: vi.fn(), onStep: vi.fn() };
    render(<TestingReviewSheet toolId="t1" {...props} />);
    return props;
  };

  it("passes all applicable items only after the explicit confirmation, then saves and moves on", async () => {
    const props = open();
    fireEvent.click(await screen.findByRole("button", { name: "Mark all applicable as passed" }));
    expect(screen.getByTestId("item-fn.load")).toHaveValue("NOT_TESTED");
    fireEvent.click(screen.getByRole("button", { name: "I verified this" }));
    await waitFor(() => expect(screen.getByTestId("item-fn.load")).toHaveValue("PASSED"));
    expect(api.saveManualReview).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(props.onStep).toHaveBeenCalledWith(1));
    expect(api.saveManualReview).toHaveBeenCalledWith(
      "t1",
      expect.objectContaining({ version: 3, status: "PASSED", confirmedPersonally: true, draft: false }),
    );
    expect(props.onSaved).toHaveBeenCalled();
  });

  it("blocks a failure without remarks and reports a stale version", async () => {
    const props = open();
    const sheet = await screen.findByTestId("testing-sheet");
    fireEvent.click(await within(sheet).findByRole("button", { name: "Mark as failed" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Write a reason of at least 5 characters.")).toBeInTheDocument();
    expect(api.saveManualReview).not.toHaveBeenCalled();
    api.saveManualReview.mockRejectedValueOnce({ response: { status: 409 } });
    fireEvent.change(screen.getByLabelText("Remarks"), { target: { value: "Output is wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and next" }));
    expect(await screen.findByText(/Someone else saved this tool first/)).toBeInTheDocument();
    expect(props.onStep).not.toHaveBeenCalled();
  });

  it("asks before Escape throws away unsaved work", async () => {
    const props = open();
    fireEvent.click(await screen.findByRole("button", { name: "Mark as failed" }));
    fireEvent.keyDown(screen.getByTestId("testing-sheet"), { key: "Escape" });
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
  });

  it("closes at once on Escape when nothing changed", async () => {
    const props = open();
    await screen.findByRole("button", { name: "Mark as failed" });
    fireEvent.keyDown(screen.getByTestId("testing-sheet"), { key: "Escape" });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("shows the history timeline", async () => {
    api.fetchTestingHistory.mockResolvedValue([
      { at: "2026-12-29T10:00:00Z", source: "MANUAL", previousStatus: "NOT_TESTED", newStatus: "FAILED", remarks: "Broken copy" },
    ]);
    render(<TestingReviewSheet toolId="t1" initialTab="history" onClose={vi.fn()} onSaved={vi.fn()} onStep={vi.fn()} />);
    expect(await screen.findByTestId("testing-history")).toHaveTextContent("Broken copy");
  });
});
