/* Shared colours for tool feedback status (admin table, modals, dashboard); labels come from i18n. */
import type { FeedbackStatus } from "@/features/feedback/store/models/response/feedback-response";

/** Status shows as coloured text only (same tones as other admin statuses). */
export const FEEDBACK_STATUS_META: Record<FeedbackStatus, { className: string }> = {
  PENDING: { className: "text-amber-700 dark:text-amber-400" },
  APPROVED: { className: "text-blue-700 dark:text-blue-400" },
  REJECTED: { className: "text-destructive" },
  DONE: { className: "text-emerald-700 dark:text-emerald-400" },
};
