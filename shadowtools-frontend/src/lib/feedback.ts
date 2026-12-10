/* Shared labels and colours for tool feedback (admin table, modals, dashboard). */
import type { FeedbackStatus } from "@/redux/features/feedback/store/models/response/feedback-response";

/** Status shows as coloured text only (same tones as other admin statuses). */
export const FEEDBACK_STATUS_META: Record<FeedbackStatus, { label: string; className: string }> = {
  PENDING: { label: "Pending", className: "text-amber-700 dark:text-amber-400" },
  APPROVED: { label: "Approved", className: "text-blue-700 dark:text-blue-400" },
  REJECTED: { label: "Rejected", className: "text-destructive" },
  DONE: { label: "Done", className: "text-emerald-700 dark:text-emerald-400" },
};
