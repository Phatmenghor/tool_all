/* The frontend side of the backend contract: contract.json is also checked by ToolTestingContractTest. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TOOL_DEFAULT_FILTERS } from "../../store/slice/tooladmin-slices";
import { testingQuery } from "../testing-filters";
import * as service from "../testing.service";
import {
  CHECKLIST_GROUPS,
  ISSUE_TYPES,
  ITEM_VALUES,
  OVERALL_STATUSES,
  QUICK_FILTERS,
  SEVERITIES,
  TEST_STATUSES,
  reviewFromDetail,
  type TestingDetail,
  type TestingRow,
} from "../testing.model";
import contract from "./contract.json";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/utils/axios", async (original) => ({ ...(await original<object>()), axiosClientWithAuth: http }));
// tsc fails here when an interface gains or loses a field
const ROW: Record<keyof TestingRow, true> = {
  toolId: true,
  slug: true,
  name: true,
  categoryName: true,
  subcategoryName: true,
  groupName: true,
  strategy: true,
  toolStatus: true,
  createdAt: true,
  automatedStatus: true,
  manualStatus: true,
  overallStatus: true,
  retestRequired: true,
  retestReason: true,
  lastTestedAt: true,
  testedBy: true,
  issueType: true,
  severity: true,
  remarks: true,
  priority: true,
  version: true,
};
const DETAIL: Record<Exclude<keyof TestingDetail, keyof TestingRow>, true> = {
  toolVersion: true,
  gitCommit: true,
  checklist: true,
  applicable: true,
  draft: true,
  expected: true,
  actual: true,
  suggestions: true,
  automatedEvidence: true,
};
const sorted = (values: readonly string[]) => [...values].sort();
beforeEach(() => vi.clearAllMocks());

describe("tool testing contract", () => {
  it("has the backend's field names", () => {
    expect(sorted(Object.keys(ROW))).toEqual(sorted(contract.row));
    expect(sorted([...Object.keys(ROW), ...Object.keys(DETAIL)])).toEqual(sorted(contract.detail));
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
  });

  it("calls the backend's endpoints", async () => {
    const reply = { data: { data: { content: [] } } };
    for (const fn of [http.get, http.post, http.put]) fn.mockResolvedValue(reply);
    const api = "/api/v1/admin/tool-testing";
    await service.fetchTestingTools({});
    await service.fetchTestingDetail("t1");
    await service.saveManualReview("t1", { version: 0 } as never);
    await service.bulkTestingAction({ toolIds: ["t1"], action: "RETEST" });
    expect(http.get.mock.calls.map((c) => c[0])).toEqual([`${api}/t1`]);
    expect(http.put.mock.calls[0][0]).toBe(`${api}/t1/manual`);
    expect(http.post.mock.calls.map((c) => c[0])).toEqual([`${api}/all`, `${api}/bulk`]);
  });
});
