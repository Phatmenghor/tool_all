/** Feedback table component (tables area). */
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { FeedbackStatusBadge, StarRating } from "@/components/admin/feedback-badges";
import { cn } from "@/lib/utils";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { TableColumn } from "@/components/shared/common/data-table";
import type { FeedbackResponseModel } from "@/features/feedback/store/models/response/feedback-response";

/* The table adds "#" and the eye (view details) itself, like every other admin table. */
export const feedbackTableColumns = (h: {
  onReview: (f: FeedbackResponseModel) => void;
  onDelete: (f: FeedbackResponseModel) => void;
}): TableColumn<FeedbackResponseModel>[] => [
  {
    key: "toolSlug",
    label: "Tool",
    sortable: true,
    render: (f) => (
      <div className="flex items-center gap-2">
        <span
          className={cn("h-2 w-2 shrink-0 rounded-full", f.isRead ? "bg-transparent" : "bg-primary")}
          title={f.isRead ? "Read" : "Unread"}
          aria-label={f.isRead ? "Read" : "Unread"}
        />
        <span className={cn("text-sm", !f.isRead && "font-semibold")}>{f.toolName}</span>
      </div>
    ),
  },
  { key: "rating", label: "Rating", sortable: true, render: (f) => <StarRating value={f.rating} /> },
  {
    key: "message",
    label: "Message",
    truncate: true,
    maxWidth: "320px",
    render: (f) => (
      <span className={cn("text-sm", f.isRead ? "text-muted-foreground" : "text-foreground")} title={f.message}>
        {f.message}
      </span>
    ),
  },
  { key: "status", label: "Status", sortable: true, render: (f) => <FeedbackStatusBadge status={f.status} /> },
  {
    key: "createdAt",
    label: "Received",
    sortable: true,
    render: (f) => <span className="whitespace-nowrap text-sm text-muted-foreground">{dateTimeFormat(f.createdAt)}</span>,
  },
  {
    key: "actions",
    label: "Actions",
    render: (f) => (
      <div className="flex items-center gap-2">
        <ActionButton icon={<Edit className="h-4 w-4" />} tooltip="Review feedback" onClick={() => h.onReview(f)} />
        <ActionButton icon={<Trash className="h-4 w-4" />} tooltip="Delete feedback" variant="destructive" onClick={() => h.onDelete(f)} />
      </div>
    ),
  },
];
