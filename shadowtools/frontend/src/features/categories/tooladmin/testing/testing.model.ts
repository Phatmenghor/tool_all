/* Types and fixed lists of tool test management (mirrors the /api/v1/admin/tool-testing contract). */
import type { ToolSummary } from "@/features/categories";

export const TEST_STATUSES = [
  "NOT_TESTED",
  "IN_PROGRESS",
  "PASSED",
  "FAILED",
  "PARTIAL",
  "BLOCKED",
  "RETEST_REQUIRED",
  "NOT_APPLICABLE",
] as const;
export type TestStatus = (typeof TEST_STATUSES)[number];

export const OVERALL_STATUSES = ["FULLY_VERIFIED", "MANUAL_PENDING", "FAILED", "PARTIAL", "PENDING", "RETEST_REQUIRED", "BLOCKED"] as const;
export type OverallStatus = (typeof OVERALL_STATUSES)[number];

export const ITEM_VALUES = ["NOT_TESTED", "PASSED", "FAILED", "PARTIAL", "NOT_APPLICABLE"] as const;
export type ItemValue = (typeof ITEM_VALUES)[number];

export const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const ISSUE_TYPES = [
  "FUNCTIONALITY",
  "INCORRECT_OUTPUT",
  "UI_UX",
  "TRANSLATION",
  "RESPONSIVE",
  "PERFORMANCE",
  "VALIDATION",
  "SECURITY",
  "OTHER",
] as const;

export const QUICK_FILTERS = [
  "ALL",
  "NEED_MY_REVIEW",
  "PASSED",
  "FAILED",
  "PARTIAL",
  "NEVER_TESTED",
  "RETEST_REQUIRED",
  "BLOCKED",
  "FULLY_VERIFIED",
  "AUTO_PASSED_MANUAL_PENDING",
  "AUTO_PASSED_MANUAL_FAILED",
  "RECENTLY_UPDATED",
] as const;

/** Checklist sections, in display order; each key is `<prefix>.<item>`. */
export const CHECKLIST_GROUPS = [
  {
    id: "functionality",
    keys: [
      "fn.load",
      "fn.defaults",
      "fn.valid",
      "fn.invalid",
      "fn.empty",
      "fn.output",
      "fn.sample",
      "fn.copy",
      "fn.paste",
      "fn.clear",
      "fn.reset",
      "fn.upload",
      "fn.download",
      "fn.import",
      "fn.export",
      "fn.errors",
    ],
  },
  {
    id: "ui",
    keys: [
      "ui.appearance",
      "ui.fonts",
      "ui.readability",
      "ui.colors",
      "ui.icons",
      "ui.buttons",
      "ui.borders",
      "ui.spacing",
      "ui.panels",
      "ui.responsive",
      "ui.overflow",
    ],
  },
  { id: "themes", keys: ["theme.light", "theme.dark"] },
  { id: "languages", keys: ["lang.en", "lang.km"] },
  { id: "devices", keys: ["device.desktop", "device.laptop", "device.tablet", "device.mobile"] },
  { id: "performance", keys: ["perf.load", "perf.process", "perf.large", "perf.repeat"] },
] as const;

/** One row of the testing listing. */
export interface TestingRow {
  toolId: string;
  slug: string;
  name: string;
  categoryName: string;
  subcategoryName?: string | null;
  groupName?: string | null;
  strategy?: string;
  toolStatus: ToolSummary["status"];
  createdAt?: string;
  automatedStatus: TestStatus;
  manualStatus: TestStatus;
  overallStatus: OverallStatus;
  retestRequired: boolean;
  retestReason?: string | null;
  lastTestedAt?: string | null;
  testedBy?: string | null;
  issueType?: string | null;
  severity?: string | null;
  remarks?: string | null;
  priority?: string | null;
  version: number;
}

/** A listing row in the shape the admin tools table already uses (id, status). */
export type ToolRow = ToolSummary & TestingRow;

export function toToolRow(row: TestingRow): ToolRow {
  return { ...row, id: row.toolId, status: row.toolStatus, code: "", categorySlug: "", usable: true };
}

export interface TestingDetail extends TestingRow {
  toolVersion?: string | null;
  gitCommit?: string | null;
  checklist?: Record<string, ItemValue> | null;
  applicable?: string[] | null;
  draft?: boolean | null;
  expected?: string | null;
  actual?: string | null;
  suggestions?: string | null;
  hasAttachment?: boolean;
  automatedEvidence?: {
    status: TestStatus;
    source?: string | null;
    note?: string | null;
    testedAt?: string | null;
    gitCommit?: string | null;
  } | null;
}

export interface HistoryEntry {
  at: string;
  source: "MANUAL" | "AUTOMATED" | "SYSTEM";
  previousStatus?: TestStatus | null;
  newStatus?: TestStatus | null;
  checklist?: Record<string, ItemValue> | null;
  remarks?: string | null;
  expected?: string | null;
  actual?: string | null;
  issueType?: string | null;
  severity?: string | null;
  testedBy?: string | null;
  toolVersion?: string | null;
  gitCommit?: string | null;
  retestReason?: string | null;
}

export interface ManualReview {
  version: number;
  status: TestStatus;
  draft: boolean;
  checklist: Record<string, ItemValue>;
  issueType: string | null;
  severity: string | null;
  expected: string;
  actual: string;
  remarks: string;
  suggestions: string;
  retestRequired: boolean;
  confirmedPersonally: boolean;
}

export interface TestingStats {
  total: number;
  automatedPassed: number;
  automatedFailed: number;
  manualPassed: number;
  manualFailed: number;
  manualPending: number;
  inProgress: number;
  retestRequired: number;
  blocked: number;
  fullyVerified: number;
  remaining: number;
  automatedPercent: number;
  manualPercent: number;
  overallPercent: number;
}

export type BulkAction = "ASSIGN_REVIEW" | "RETEST" | "RUN_AUTOMATED" | "SET_PRIORITY";
export const BULK_LIMIT = 500;
/** Largest page the list endpoint returns. */
export const MAX_PAGE_SIZE = 100;
/** Longest retest reason the server accepts. */
export const RETEST_REASON_MAX = 500;

const RESULTS: TestStatus[] = ["PASSED", "FAILED", "PARTIAL", "BLOCKED", "NOT_APPLICABLE"];
/** Choosing a result completes a pending retest (the server keeps the flag if it is sent back set). */
export function statusChange(status: TestStatus, retestRequired: boolean): Pick<ManualReview, "status" | "retestRequired"> {
  return { status, retestRequired: status === "RETEST_REQUIRED" || (retestRequired && !RESULTS.includes(status)) };
}

/** Applicable checklist keys of a tool (the server derives them from the tool's metadata). */
export function applicableKeys(detail: Pick<TestingDetail, "applicable">): string[] {
  return detail.applicable ?? CHECKLIST_GROUPS.flatMap((g) => [...g.keys]);
}

/** The form a review starts from: what the server has stored, never anything assumed passed. */
export function reviewFromDetail(d: TestingDetail): ManualReview {
  const checklist: Record<string, ItemValue> = {};
  for (const key of applicableKeys(d)) checklist[key] = d.checklist?.[key] ?? "NOT_TESTED";
  return {
    version: d.version,
    status: d.manualStatus,
    draft: false,
    checklist,
    issueType: d.issueType ?? null,
    severity: d.severity ?? null,
    expected: d.expected ?? "",
    actual: d.actual ?? "",
    remarks: d.remarks ?? "",
    suggestions: d.suggestions ?? "",
    retestRequired: d.retestRequired,
    confirmedPersonally: false,
  };
}

/** Passes every applicable item; items already marked not applicable stay so. Only call after an explicit confirmation. */
export function passAllApplicable(review: ManualReview): ManualReview {
  const checklist = Object.fromEntries(
    Object.entries(review.checklist).map(([k, v]) => [k, v === "NOT_APPLICABLE" ? v : ("PASSED" as ItemValue)]),
  );
  return { ...review, checklist, status: "PASSED", retestRequired: false, confirmedPersonally: true };
}

export const hasFailedItem = (checklist: Record<string, ItemValue>) =>
  Object.values(checklist).some((v) => v === "FAILED" || v === "PARTIAL");

/** Why the review cannot be saved yet: an i18n key under admin.testing.errors, or null. Drafts are not checked. */
export function reviewProblem(review: ManualReview): string | null {
  if (review.draft) return null;
  if (["FAILED", "BLOCKED", "NOT_APPLICABLE"].includes(review.status) && review.remarks.trim().length < 5) return "remarksRequired";
  if (review.status === "PASSED") {
    if (Object.values(review.checklist).some((v) => v !== "PASSED" && v !== "NOT_APPLICABLE")) return "itemsNotPassed";
    if (!review.confirmedPersonally) return "confirmRequired";
  }
  return null;
}
