/* One newest-first feed of what just happened: tools opened and feedback received. */
"use client";

import { Eye, MessageSquareText } from "lucide-react";
import { AppLink } from "@/components/custom";
import { ChartCard } from "@/components/admin/charts";
import { FeedbackStatusBadge } from "@/components/admin/feedback-badges";
import { VisitorCell } from "@/components/tables/tool-usage-table";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { FeedbackStats } from "@/features/feedback/store/models/response/feedback-response";
import type { ToolUsageStats } from "@/features/tool-usage/store/models/response/tool-usage-response";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { PanelBody } from "./panel-body";

const LIMIT = 8;
const LINK = "inline-flex min-h-[var(--control-sm)] items-center text-xs text-primary hover:underline coarse:min-h-[var(--touch-target)]";

export function RecentActivity({
  stats,
  feedback,
  statsError,
  feedbackError,
}: {
  stats: ToolUsageStats | null;
  feedback: FeedbackStats | null;
  statsError: string | null;
  feedbackError: string | null;
}) {
  const { t } = useOptionalI18n();
  // either source alone is still worth showing; the other one's error is printed above it
  const events =
    stats || feedback
      ? [
          ...(stats?.recent ?? []).map((r) => ({ at: r.occurredAt, usage: r, message: null })),
          ...(feedback?.recent ?? []).map((f) => ({ at: f.createdAt, usage: null, message: f })),
        ]
          .sort((a, b) => b.at.localeCompare(a.at))
          .slice(0, LIMIT)
      : null;

  return (
    <ChartCard
      className="lg:col-span-2 xl:col-span-1"
      title={t("admin.dashboard.recent")}
      action={
        <span className="flex flex-wrap gap-x-3">
          <AppLink href={ROUTES.DASHBOARD.TOOL_USAGE} className={LINK}>
            {t("admin.dashboard.usageLogs")}
          </AppLink>
          <AppLink href={ROUTES.DASHBOARD.FEEDBACK} className={LINK}>
            {t("admin.dashboard.allFeedback")}
          </AppLink>
        </span>
      }
    >
      <PanelBody data={events} error={statsError ?? feedbackError} className="h-72">
        {(list) =>
          !list.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("admin.dashboard.noRecent")}</p>
          ) : (
            <ul className="divide-y divide-border" data-testid="recent-activity">
              {list.map(({ at, usage, message }) => (
                <li key={usage?.id ?? message!.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                  {usage ? (
                    <Eye className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-label={t("admin.dashboard.opened")} />
                  ) : (
                    <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-label={t("admin.dashboard.metric.feedback")} />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{usage?.toolName ?? message!.toolName}</p>
                    {usage ? (
                      <div className="text-xs text-muted-foreground">
                        <VisitorCell row={usage} t={t} />
                      </div>
                    ) : (
                      <>
                        <p className="line-clamp-2 break-words text-sm text-muted-foreground">{message!.message}</p>
                        <FeedbackStatusBadge status={message!.status} className="text-xs" />
                      </>
                    )}
                  </div>
                  <span className="shrink-0 text-right text-xs text-muted-foreground">{dateTimeFormat(at)}</span>
                </li>
              ))}
            </ul>
          )
        }
      </PanelBody>
    </ChartCard>
  );
}
