/* Filter and select option lists for the admin tables and modals; labels are translated through the `t` you pass.
 * Import from "@/constants/filters". Never define option lists inside a page. */
import { Status } from "../app-resource/status/status";

/** One select option: stored value plus the text shown to the user. */
export interface FilterOption {
  value: string;
  label: string;
}

/** Translate function shape (matches useOptionalI18n().t). */
export type Translate = (key: string, vars?: Record<string, string | number>) => string;

const ALL = "ALL";

/** Prepends the "ALL" choice to a list. */
const withAll = (label: string, options: FilterOption[]): FilterOption[] => [{ value: ALL, label }, ...options];

/** Builds options whose labels are the keys `<prefix>.<VALUE>`. */
const keyed = (t: Translate, prefix: string, values: readonly string[]): FilterOption[] =>
  values.map((v) => ({ value: v, label: t(`${prefix}.${v}`) }));

/** Drops the "ALL" placeholder so a filter is only sent to the API when it is really selected. */
export const filterParam = (value?: string | null): string | undefined => (!value || value === ALL ? undefined : value);

/* users */

/** Active / inactive choices for a user form. */
export const getStatusOptions = (t: Translate): FilterOption[] => keyed(t, "filters.status", [Status.ACTIVE, Status.INACTIVE]);

/** Status filter with an "All status" entry. */
export const getStatusFilter = (t: Translate): FilterOption[] => withAll(t("filters.allStatus"), getStatusOptions(t));

/* categories */

/** Category status choices. */
export const getCategoryStatusOptions = (t: Translate): FilterOption[] => keyed(t, "filters.status", ["ACTIVE", "PLANNED", "DISABLED"]);

/** Category status filter with an "All status" entry. */
export const getCategoryStatusFilter = (t: Translate): FilterOption[] => withAll(t("filters.allStatus"), getCategoryStatusOptions(t));

/* tools */

/** Tool build-status choices. */
export const getToolStatusOptions = (t: Translate): FilterOption[] =>
  keyed(t, "filters.status", ["PLANNED", "DESIGNED", "IN_PROGRESS", "IMPLEMENTED", "TESTED", "READY", "BLOCKED"]);

/** Tool status filter with an "All statuses" entry. */
export const getToolStatusFilter = (t: Translate): FilterOption[] => withAll(t("filters.allStatuses"), getToolStatusOptions(t));

/** Tool runtime choices (browser or server). */
export const getToolStrategyOptions = (t: Translate): FilterOption[] => keyed(t, "filters.strategy", ["FRONTEND", "SERVER_API"]);

/** Tool runtime filter with an "All runtimes" entry. */
export const getToolStrategyFilter = (t: Translate): FilterOption[] => withAll(t("filters.allRuntimes"), getToolStrategyOptions(t));

/* tool feedback */

/** Feedback review status choices (reuses the admin feedback status labels). */
export const getFeedbackStatusOptions = (t: Translate): FilterOption[] =>
  keyed(t, "admin.feedback.status", ["PENDING", "APPROVED", "REJECTED", "DONE"]);

/** Feedback status filter with an "All status" entry. */
export const getFeedbackStatusFilter = (t: Translate): FilterOption[] => withAll(t("filters.allStatus"), getFeedbackStatusOptions(t));

/** Read / unread filter for the feedback inbox. */
export const getFeedbackReadFilter = (t: Translate): FilterOption[] =>
  withAll(t("filters.readAndUnread"), [
    { value: "false", label: t("admin.feedback.unreadState") },
    { value: "true", label: t("admin.feedback.readState") },
  ]);

/** Star-rating filter (5 down to 1) for the feedback inbox. */
export const getFeedbackRatingFilter = (t: Translate): FilterOption[] =>
  withAll(
    t("filters.anyRating"),
    [5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: t(n > 1 ? "filters.starsCount" : "filters.starCount", { count: n }) })),
  );
