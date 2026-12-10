/* ONE place for every list filter / select option used by the admin tables and modals.
 * Import from "@/constants" (or "@/constants/filters"). Never define option lists inside a page. */
import { Status } from "../app-resource/status/status";

export interface FilterOption {
  value: string;
  label: string;
}

const ALL = "ALL";
const withAll = (label: string, options: FilterOption[]): FilterOption[] => [{ value: ALL, label }, ...options];
const opts = (values: readonly string[]): FilterOption[] => values.map((v) => ({ value: v, label: v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, " ") }));

/* ── users ── */
export const STATUS_OPTIONS: FilterOption[] = [
  { value: Status.ACTIVE, label: "Active" },
  { value: Status.INACTIVE, label: "Inactive" },
];
export const STATUS_FILTER: FilterOption[] = withAll("All status", STATUS_OPTIONS);

/* ── categories ── */
export const CATEGORY_STATUS_OPTIONS = opts(["ACTIVE", "PLANNED", "DISABLED"]);
export const CATEGORY_STATUS_FILTER = withAll("All status", CATEGORY_STATUS_OPTIONS);

/* ── tools ── */
export const TOOL_STATUS_OPTIONS = opts(["PLANNED", "DESIGNED", "IN_PROGRESS", "IMPLEMENTED", "TESTED", "READY", "BLOCKED"]);
export const TOOL_STATUS_FILTER = withAll("All statuses", TOOL_STATUS_OPTIONS);

export const TOOL_STRATEGY_OPTIONS: FilterOption[] = [
  { value: "FRONTEND", label: "Frontend" },
  { value: "PYTHON", label: "Python" },
  { value: "SPRING", label: "Spring" },
  { value: "HYBRID", label: "Frontend + Python" },
];
export const TOOL_STRATEGY_FILTER = withAll("All runtimes", TOOL_STRATEGY_OPTIONS);

/* ── audit logs ── */
export const AUDIT_ACTION_FILTER = withAll("All actions", opts(["CREATE", "UPDATE", "DELETE", "LOGIN", "RESET_PASSWORD"]));
export const AUDIT_ENTITY_FILTER = withAll("All entities", [
  { value: "USER", label: "User" },
  { value: "ROLE", label: "Role" },
  { value: "TOOL", label: "Tool" },
  { value: "TOOL_CATEGORY", label: "Category" },
  { value: "SETTING", label: "Setting" },
]);

/** Drops the "ALL" placeholder so a filter is only sent to the API when it is really selected. */
export const filterParam = (value?: string | null): string | undefined => (!value || value === ALL ? undefined : value);

/* ── tool feedback ── */
export const FEEDBACK_STATUS_OPTIONS: FilterOption[] = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "DONE", label: "Done" },
];
export const FEEDBACK_STATUS_FILTER = withAll("All status", FEEDBACK_STATUS_OPTIONS);
export const FEEDBACK_READ_FILTER = withAll("Read and unread", [
  { value: "false", label: "Unread" },
  { value: "true", label: "Read" },
]);
export const FEEDBACK_RATING_FILTER = withAll("Any rating", [5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? "s" : ""}` })));
