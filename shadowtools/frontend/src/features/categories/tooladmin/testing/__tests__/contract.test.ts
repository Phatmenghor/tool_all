/* The frontend side of the backend contract: contract.json is also checked by ToolTestingContractTest. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { translator } from "@/i18n";
import { TOOL_DEFAULT_FILTERS } from "../../store/slice/tooladmin-slices";
import { testingQuery } from "../testing-filters";
import { downloadTestingExport, parseCsv, statsRows } from "../testing-export";
import * as service from "../testing.service";
import {
  BULK_LIMIT,
  CHECKLIST_GROUPS,
  ISSUE_TYPES,
  ITEM_VALUES,
  MAX_PAGE_SIZE,
  OVERALL_STATUSES,
  QUICK_FILTERS,
  SEVERITIES,
  TEST_STATUSES,
  reviewFromDetail,
  statusChange,
  type HistoryEntry,
  type TestingDetail,
  type TestingRow,
  type TestingStats,
} from "../testing.model";
import contract from "./contract.json";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/utils/axios", async (original) => ({ ...(await original<object>()), axiosClientWithAuth: http }));
const saved = vi.hoisted(() => ({ blob: vi.fn() }));
vi.mock("@/lib/download", async (original) => ({ ...(await original<object>()), saveBlobAs: saved.blob }));

// tsc fails here when an interface gains or loses a field
const ROW: Record<keyof TestingRow, true> = {
  toolId: true, slug: true, name: true, categoryName: true, subcategoryName: true, groupName: true, strategy: true,
  toolStatus: true, createdAt: true, automatedStatus: true, manualStatus: true, overallStatus: true, retestRequired: true,
  retestReason: true, lastTestedAt: true, testedBy: true, issueType: true, severity: true, remarks: true, priority: true,
  version: true,
};
const DETAIL: Record<Exclude<keyof TestingDetail, keyof TestingRow>, true> = {
  toolVersion: true, gitCommit: true, checklist: true, applicable: true, draft: true, expected: true, actual: true,
  suggestions: true, hasAttachment: true, automatedEvidence: true,
};
const HISTORY: Record<keyof HistoryEntry, true> = {
  at: true, source: true, previousStatus: true, newStatus: true, checklist: true, remarks: true, expected: true,
  actual: true, issueType: true, severity: true, testedBy: true, toolVersion: true, gitCommit: true, retestReason: true,
};
const STATS: Record<keyof TestingStats, true> = {
  total: true, automatedPassed: true, automatedFailed: true, manualPassed: true, manualFailed: true, manualPending: true,
  inProgress: true, retestRequired: true, blocked: true, fullyVerified: true, remaining: true, automatedPercent: true,
  manualPercent: true, overallPercent: true,
};
const sorted = (values: readonly string[]) => [...values].sort();
const stats = Object.fromEntries(contract.stats.map((k, i) => [k, i])) as unknown as TestingStats;

const read = (blob: Blob, as: "readAsText" | "readAsArrayBuffer") =>
  new Promise<string | ArrayBuffer>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result!);
    reader[as](blob);
  });

beforeEach(() => vi.clearAllMocks());

describe("tool testing contract", () => {
  it("has the backend's field names", () => {
    expect(sorted(Object.keys(ROW))).toEqual(sorted(contract.row));
    expect(sorted([...Object.keys(ROW), ...Object.keys(DETAIL)])).toEqual(sorted(contract.detail));
    expect(sorted(Object.keys(HISTORY))).toEqual(sorted(contract.history));
    expect(sorted(Object.keys(STATS))).toEqual(sorted(contract.stats));
    const review = reviewFromDetail({ version: 0, manualStatus: "NOT_TESTED", retestRequired: false } as TestingDetail);
    expect(sorted(Object.keys(review))).toEqual(sorted(contract.review));
    const every = Object.fromEntries(Object.entries(TOOL_DEFAULT_FILTERS).map(([k, v]) => [k, typeof v === "string" ? "YES" : v]));
    const query = testingQuery(every as typeof TOOL_DEFAULT_FILTERS, "x", { sortBy: "createdAt", sortDirection: "ASC" });
    for (const key of Object.keys(query)) expect(contract.filter).toContain(key);
  });

  it("has the backend's enums and limits", () => {
    expect([...TEST_STATUSES]).toEqual(contract.testStatuses);
    expect([...OVERALL_STATUSES]).toEqual(contract.overallStatuses);
    expect([...ITEM_VALUES]).toEqual(contract.itemValues);
    expect([...SEVERITIES]).toEqual(contract.severities);
    expect([...ISSUE_TYPES]).toEqual(contract.issueTypes);
    expect([...QUICK_FILTERS]).toEqual(contract.quickFilters);
    expect(CHECKLIST_GROUPS.flatMap((g) => [...g.keys])).toEqual(contract.checklistKeys);
    expect([MAX_PAGE_SIZE, BULK_LIMIT]).toEqual([100, 500]);
  });

  it("calls the backend's endpoints", async () => {
    const reply = { data: { data: { content: [] } } };
    for (const fn of [http.get, http.post, http.put]) fn.mockResolvedValue(reply);
    const api = "/api/v1/admin/tool-testing";
    await service.fetchTestingTools({});
    await service.fetchTestingStats({});
    await service.fetchTestingDetail("t1");
    await service.fetchTestingHistory("t1");
    await service.saveManualReview("t1", { version: 0 } as never);
    await service.uploadTestingAttachment("t1", new File(["x"], "a.png", { type: "image/png" }));
    await service.fetchTestingAttachment("t1");
    await service.bulkTestingAction({ toolIds: ["t1"], action: "RETEST" });
    await service.importTestingEvidence();
    await service.exportTestingCsv({});
    expect(http.get.mock.calls.map((c) => c[0])).toEqual([`${api}/t1`, `${api}/t1/history`, `${api}/t1/attachment`]);
    expect(http.put.mock.calls[0][0]).toBe(`${api}/t1/manual`);
    expect(http.post.mock.calls.map((c) => c[0])).toEqual(
      ["all", "stats", "t1/attachment", "bulk", "import", "export"].map((p) => `${api}/${p}`),
    );
    expect((http.post.mock.calls[2][1] as FormData).has("file")).toBe(true);
  });

  it("clears a pending retest only when a result is chosen", () => {
    expect(statusChange("PASSED", true).retestRequired).toBe(false);
    expect(statusChange("FAILED", true).retestRequired).toBe(false);
    expect(statusChange("IN_PROGRESS", true).retestRequired).toBe(true);
    expect(statusChange("RETEST_REQUIRED", false).retestRequired).toBe(true);
  });

  it("adds completion statistics to the CSV and as a second Excel sheet", async () => {
    const csv = '\uFEFF"Slug","Remarks"\r\n"a","\'=1+1"\r\n';
    const summary = statsRows(stats, translator("en"));
    expect(summary).toHaveLength(contract.stats.length);

    await downloadTestingExport(csv, "csv", summary);
    const rows = parseCsv((await read(saved.blob.mock.calls[0][0], "readAsText")) as string);
    expect(rows.slice(0, 3)).toEqual([["Slug", "Remarks"], ["a", "'=1+1"], [""]]);
    expect(rows.slice(3)).toEqual(summary.map(([label, value]) => [label, String(value)]));

    await downloadTestingExport(csv, "xlsx", summary);
    const ExcelJS = (await import("exceljs")).default;
    const book = new ExcelJS.Workbook();
    await book.xlsx.load((await read(saved.blob.mock.calls[1][0], "readAsArrayBuffer")) as ArrayBuffer);
    expect(book.worksheets.map((w) => w.name)).toEqual(["Tool testing", "Statistics"]);
    expect(book.worksheets[0].rowCount).toBe(2);
    expect(book.worksheets[1].rowCount).toBe(summary.length + 1);
    expect(book.worksheets[1].getRow(2).getCell(2).value).toBe(summary[0][1]);
  });
});
