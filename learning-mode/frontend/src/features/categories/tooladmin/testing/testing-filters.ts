/* Testing filter fields of the admin tools list and the request body they become. */

export const TESTING_DEFAULT_FILTERS = {
  subcategorySlug: "ALL",
  automatedStatus: "ALL",
  manualStatus: "ALL",
  overallStatus: "ALL",
  retestRequired: "ALL",
  testedBy: "",
  testedFrom: "",
  testedTo: "",
  issueType: "ALL",
  severity: "ALL",
  hasRemarks: "ALL",
  hasUnresolved: "ALL",
  quickFilter: "ALL",
};
export type TestingFilters = typeof TESTING_DEFAULT_FILTERS;

type ListFilters = TestingFilters & { categorySlug: string; status: string; strategy: string; pageNo: number; pageSize: number };

/** "ALL" and blank mean "no filter"; yes/no filters become booleans. */
export function testingQuery(f: ListFilters, search: string, sort?: { sortBy: string; sortDirection: string }): Record<string, unknown> {
  const pick = (v: string) => (v === "ALL" || v.trim() === "" ? undefined : v.trim());
  const flag = (v: string) => (v === "ALL" ? undefined : v === "YES");
  return {
    search: search || undefined,
    pageNo: f.pageNo,
    pageSize: f.pageSize,
    categorySlug: pick(f.categorySlug),
    subcategorySlug: pick(f.subcategorySlug),
    toolStatus: pick(f.status),
    strategy: pick(f.strategy),
    automatedStatus: pick(f.automatedStatus),
    manualStatus: pick(f.manualStatus),
    overallStatus: pick(f.overallStatus),
    retestRequired: flag(f.retestRequired),
    testedBy: pick(f.testedBy),
    testedFrom: pick(f.testedFrom),
    testedTo: pick(f.testedTo),
    issueType: pick(f.issueType),
    severity: pick(f.severity),
    hasRemarks: flag(f.hasRemarks),
    hasUnresolved: flag(f.hasUnresolved),
    quickFilter: f.quickFilter,
    ...sort,
  };
}
