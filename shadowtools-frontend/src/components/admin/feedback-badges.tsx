/* Small presentational pieces for tool feedback: status text (condition colour), star rating. */
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { FEEDBACK_STATUS_META } from "@/lib/feedback";
import type { FeedbackStatus } from "@/redux/features/feedback/store/models/response/feedback-response";

export function FeedbackStatusBadge({ status, className }: { status: FeedbackStatus; className?: string }) {
  const m = FEEDBACK_STATUS_META[status];
  return <span className={cn("text-sm font-medium", m.className, className)}>{m.label}</span>;
}

export function StarRating({ value, size = "sm" }: { value?: number | null; size?: "sm" | "md" }) {
  if (!value) return <span className="text-xs text-muted-foreground">No rating</span>;
  const cls = size === "md" ? "h-[18px] w-[18px]" : "h-3.5 w-3.5";
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn(cls, n <= value ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30")} aria-hidden="true" />
      ))}
    </span>
  );
}
