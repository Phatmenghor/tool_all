// @vitest-environment jsdom
/* Row actions, retest, bulk, import and counters of test management, through the real hook. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { TOOL_DEFAULT_FILTERS } from "../../store/slice/tooladmin-slices";
import { useTestingTools } from "../use-testing-tools";
import { COUNTERS, TestingSummary } from "../testing-summary";
import { QUICK_FILTERS, toToolRow, type TestingDetail, type TestingStats } from "../testing.model";

const api = vi.hoisted(() => ({
  fetchTestingDetail: vi.fn(),
  fetchTestingStats: vi.fn(),
  fetchTestingTools: vi.fn(),
  saveManualReview: vi.fn(),
  bulkTestingAction: vi.fn(),
  importTestingEvidence: vi.fn(),
}));
vi.mock("../testing.service", () => ({ ...api, isStaleVersion: () => false }));
const toast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() }));
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: toast }));
vi.mock("@/redux/store", async (original) => ({ ...(await original<object>()), useAppDispatch: () => vi.fn() }));
vi.mock("@/hooks/use-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const detail = {
  toolId: "t1",
  slug: "text-cleaner",
  name: "Text Cleaner",
  toolStatus: "TESTED",
  manualStatus: "NOT_TESTED",
  overallStatus: "PENDING",
  retestRequired: true,
  version: 3,
  applicable: ["fn.load", "lang.km"],
  checklist: {},
} as unknown as TestingDetail;
const row = toToolRow(detail);

const reload = vi.fn();
const hook = () =>
  renderHook(() =>
    useTestingTools({
      filters: { ...TOOL_DEFAULT_FILTERS },
      search: "",
      content: [row],
      totalPages: 1,
      loading: false,
      reload,
    }),
  ).result;
const confirm = (reason = "", priority = "MEDIUM") => ({ reason, priority });

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchTestingStats.mockResolvedValue({});
  api.fetchTestingDetail.mockResolvedValue(detail);
  api.saveManualReview.mockResolvedValue({ ...detail, version: 4 });
  api.bulkTestingAction.mockResolvedValue({ processed: 1, skipped: 0 });
});

describe("row actions", () => {
  it.each([
    ["failed", "FAILED"],
    ["partial", "PARTIAL"],
  ] as const)("saves %s on the stored version, only after the dialog is confirmed", async (action, status) => {
    const result = hook();
    await act(() => result.current.onAction(action, row));
    expect(api.saveManualReview).not.toHaveBeenCalled();
    await act(() => result.current.quick!.run(confirm("Output is wrong")));
    expect(api.saveManualReview).toHaveBeenCalledWith(
      "t1",
      expect.objectContaining({ version: 3, status, remarks: "Output is wrong", retestRequired: false, confirmedPersonally: false }),
    );
  });

  it("passes everything only after the personal confirmation", async () => {
    const result = hook();
    await act(() => result.current.onAction("passed", row));
    expect(api.saveManualReview).not.toHaveBeenCalled();
    await act(() => result.current.quick!.run(confirm()));
    expect(api.saveManualReview).toHaveBeenCalledWith(
      "t1",
      expect.objectContaining({ status: "PASSED", confirmedPersonally: true, checklist: { "fn.load": "PASSED", "lang.km": "PASSED" } }),
    );
  });

  it("opens the review instead of passing over a recorded failure", async () => {
    api.fetchTestingDetail.mockResolvedValue({ ...detail, checklist: { "fn.load": "FAILED" } });
    const result = hook();
    await act(() => result.current.onAction("passed", row));
    expect(result.current.quick).toBeNull();
    expect(result.current.sheet).toEqual({ id: "t1", tab: "review" });
  });

  it("asks for a retest with its reason and reads the row again", async () => {
    const result = hook();
    await act(() => result.current.onAction("retest", row));
    expect(result.current.quick).toMatchObject({ reason: "required", reasonMax: 500 });
    await act(() => result.current.quick!.run(confirm("Fixed, check again")));
    expect(api.bulkTestingAction).toHaveBeenCalledWith({ toolIds: ["t1"], action: "RETEST", reason: "Fixed, check again" });
    expect(api.fetchTestingDetail).toHaveBeenCalledWith("t1");
  });

  it("opens the history tab and queues an automated run", async () => {
    const result = hook();
    await act(() => result.current.onAction("history", row));
    expect(result.current.sheet).toEqual({ id: "t1", tab: "history" });
    await act(() => result.current.onAction("run", row));
    expect(api.bulkTestingAction).toHaveBeenCalledWith({ toolIds: ["t1"], action: "RUN_AUTOMATED" });
  });
});

describe("bulk and import", () => {
  it("splits a retest of many tools into batches the server accepts", async () => {
    const result = hook();
    const ids = Array.from({ length: 1001 }, (_, i) => `id${i}`);
    act(() => result.current.select(ids, true));
    act(() => result.current.onBulk("RETEST"));
    await act(() => result.current.quick!.run(confirm("release check")));
    expect(api.bulkTestingAction.mock.calls.map(([b]) => [b.toolIds.length, b.action, b.reason])).toEqual([
      [500, "RETEST", "release check"],
      [500, "RETEST", "release check"],
      [1, "RETEST", "release check"],
    ]);
    expect(reload).toHaveBeenCalled();
  });

  it("imports only after confirmation and reports the counts", async () => {
    api.importTestingEvidence.mockResolvedValue({ imported: 2, unchanged: 3, unknownSlugs: ["x"], retestFlagged: 1 });
    const result = hook();
    act(() => result.current.onImport());
    expect(api.importTestingEvidence).not.toHaveBeenCalled();
    await act(() => result.current.quick!.run(confirm()));
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/2.*3.*1.*1/));
    expect(reload).toHaveBeenCalled();
  });
});

/* ToolTestingManagementTest proves on the server that each counter equals the list under these same filters. */
describe("counters and quick filters", () => {
  it("each counter and quick filter sends its own filter", () => {
    expect(COUNTERS).toEqual([
      ["total", { quickFilter: "ALL" }],
      ["automatedPassed", { automatedStatus: "PASSED" }],
      ["automatedFailed", { automatedStatus: "FAILED" }],
      ["manualPassed", { manualStatus: "PASSED" }],
      ["manualFailed", { manualStatus: "FAILED" }],
      ["manualPending", { manualStatus: "NOT_TESTED" }],
      ["inProgress", { manualStatus: "IN_PROGRESS" }],
      ["retestRequired", { quickFilter: "RETEST_REQUIRED" }],
      ["blocked", { quickFilter: "BLOCKED" }],
      ["fullyVerified", { quickFilter: "FULLY_VERIFIED" }],
      ["remaining", { quickFilter: "NEED_MY_REVIEW" }],
    ]);
    const onFilter = vi.fn();
    const stats = Object.fromEntries(COUNTERS.map(([k], i) => [k, 100 + i])) as unknown as TestingStats;
    render(<TestingSummary stats={stats} loading={false} error={null} quickFilter="ALL" onFilter={onFilter} onRetry={vi.fn()} />);
    COUNTERS.forEach(([key, filter], i) => {
      expect(screen.getByTestId(`counter-${key}`)).toHaveTextContent(String(100 + i));
      fireEvent.click(screen.getByTestId(`counter-${key}`));
      expect(onFilter).toHaveBeenLastCalledWith(filter);
    });
    const buttons = Array.from(screen.getByRole("group", { name: "Quick filters" }).querySelectorAll("button"));
    expect(buttons).toHaveLength(QUICK_FILTERS.length);
    buttons.forEach((button, i) => {
      fireEvent.click(button);
      expect(onFilter).toHaveBeenLastCalledWith({ quickFilter: QUICK_FILTERS[i] });
    });
  });
});
