/** Feedback table component (tables area). */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { FeedbackStatusBadge, StarRating } from "@/components/admin/feedback-badges";
import { cn } from "@/lib/utils";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import type { FeedbackResponseModel } from "@/features/feedback/store/models/response/feedback-response";

/* The table adds "#" and the eye (view details) itself, like every other admin table. */
/** Translator passed in by the screen (column factories are not components). */
type T = (key: string) => string;

export const feedbackTableColumns = (h: {
  t: T;
  onReview: (f: FeedbackResponseModel) => void;
  onDelete: (f: FeedbackResponseModel) => void;
}): TableColumn<FeedbackResponseModel>[] => [
  {
    key: "toolSlug",
    label: h.t("admin.feedback.tool"),
    sortable: true,
    render: (f) => (
      <div className="flex items-center gap-2">
        <span
          className={cn("h-2 w-2 shrink-0 rounded-full", f.isRead ? "bg-transparent" : "bg-primary")}
          title={f.isRead ? h.t("admin.feedback.readState") : h.t("admin.feedback.unreadState")}
          aria-label={f.isRead ? h.t("admin.feedback.readState") : h.t("admin.feedback.unreadState")}
        />
        <span className={cn("text-sm", !f.isRead && "font-semibold")}>{f.toolName}</span>
      </div>
    ),
  },
  { key: "rating", label: h.t("admin.feedback.rating"), sortable: true, render: (f) => <StarRating value={f.rating} /> },
  {
    key: "message",
    label: h.t("admin.feedback.message"),
    truncate: true,
    maxWidth: "320px",
    render: (f) => (
      <span className={cn("text-sm", f.isRead ? "text-muted-foreground" : "text-foreground")} title={f.message}>
        {f.message}
      </span>
    ),
  },
  { key: "status", label: h.t("admin.common.status"), sortable: true, render: (f) => <FeedbackStatusBadge status={f.status} /> },
  {
    key: "createdAt",
    label: h.t("admin.feedback.received"),
    sortable: true,
    render: (f) => <span className="whitespace-nowrap text-sm text-muted-foreground">{dateTimeFormat(f.createdAt)}</span>,
  },
  {
    key: "actions",
    label: h.t("admin.common.actions"),
    render: (f) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip={h.t("admin.feedback.review")} onClick={() => h.onReview(f)} />
        <ActionButton
          icon={<Trash className="h-4 w-4" />}
          tooltip={h.t("admin.feedback.delete")}
          variant="destructive"
          onClick={() => h.onDelete(f)}
        />
      </div>
    ),
  },
];
