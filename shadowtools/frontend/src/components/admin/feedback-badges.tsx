/* Small presentational pieces for tool feedback: status text (condition colour), star rating. */
"use client";

import { useOptionalI18n } from "@/context/i18n-provider";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { FEEDBACK_STATUS_META } from "@/lib/feedback";
import type { FeedbackStatus } from "@/features/feedback/store/models/response/feedback-response";

/** Status text in its condition colour. */
export function FeedbackStatusBadge({ status, className }: { status: FeedbackStatus; className?: string }) {
  const { t } = useOptionalI18n();
  return (
    <span className={cn("text-sm font-medium", FEEDBACK_STATUS_META[status].className, className)}>
      {t(`admin.feedback.status.${status}`)}
    </span>
  );
}

/** Five-star rating, or a muted "No rating". */
export function StarRating({ value, size = "sm" }: { value?: number | null; size?: "sm" | "md" }) {
  const { t } = useOptionalI18n();
  if (!value) return <span className="text-xs text-muted-foreground">{t("admin.feedback.noRating")}</span>;
  const cls = size === "md" ? "h-[18px] w-[18px]" : "h-3.5 w-3.5";
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={t("admin.feedback.starsOf", { value })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn(cls, n <= value ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30")} aria-hidden="true" />
      ))}
    </span>
  );
}
