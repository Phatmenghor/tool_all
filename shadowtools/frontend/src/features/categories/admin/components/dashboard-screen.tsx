/* Admin monitoring dashboard: live numbers, what needs attention, system health, activity and recent events.
 * One refresh reads everything; it also runs by itself while the tab is visible. Data is kept in Redux, so coming back shows it at once. */
"use client";

import { useCallback } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { fetchFeedbackStatsService } from "@/features/feedback/store/thunks/feedback-thunks";
import { setUsageDays, setUsageIncludeTest } from "@/features/tool-usage/store/slice/tool-usage-slice";
import { fetchToolUsageStatsService } from "@/features/tool-usage/store/thunks/tool-usage-thunks";
import { useAutoRefresh } from "../hooks/use-auto-refresh";
import { fetchAdminDashboardService, fetchSystemHealthService } from "../store/thunks/admin-thunks";
import { ActivityChart } from "./dashboard/activity-chart";
import { AttentionPanel } from "./dashboard/attention-panel";
import { HealthPanel } from "./dashboard/health-panel";
import { KpiRow } from "./dashboard/kpi-row";
import { RecentActivity } from "./dashboard/recent-activity";
import { DashboardToolbar } from "./dashboard/toolbar";
import { ToolRankings } from "./dashboard/tool-rankings";

export const DASHBOARD_REFRESH_MS = 30_000;

/** The dashboard screen (rendered by its route). */
export function DashboardScreen() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const { dashboard, dashboardError, health, healthError } = useAppSelector((s) => s.admin);
  const { stats, statsError, days, includeTest } = useAppSelector((s) => s.toolUsage);
  const feedback = useAppSelector((s) => s.feedback.stats);
  const feedbackError = useAppSelector((s) => s.feedback.statsError);

  const load = useCallback(async () => {
    const results: unknown[] = await Promise.all([
      dispatch(fetchAdminDashboardService()),
      dispatch(fetchToolUsageStatsService({ days, includeTest, limit: 8 })),
      dispatch(fetchFeedbackStatsService()),
      dispatch(fetchSystemHealthService()),
    ]);
    return results.some((r) => !(r as { type?: string } | undefined)?.type?.endsWith("/rejected"));
  }, [dispatch, days, includeTest]);
  const { refresh, busy, updatedAt, paused, setPaused } = useAutoRefresh(load, DASHBOARD_REFRESH_MS);

  // figures of the previous window stay on screen (dimmed, with their own day count) until the new ones arrive
  const outdated = !!stats && (stats.days !== days || stats.includeTest !== includeTest);

  return (
    <div className="flex flex-1 flex-col gap-4 px-2 pb-6">
      <DashboardToolbar
        days={days}
        onDaysChange={(d) => dispatch(setUsageDays(d))}
        includeTest={includeTest}
        onIncludeTestChange={(v) => dispatch(setUsageIncludeTest(v))}
        paused={paused}
        onPausedChange={setPaused}
        busy={busy}
        updatedAt={updatedAt}
        onRefresh={refresh}
      />
      <div className={outdated ? "flex flex-col gap-4 opacity-70" : "flex flex-col gap-4"} aria-busy={outdated}>
        <KpiRow dashboard={dashboard} stats={stats} days={days} dashboardFailed={!!dashboardError} statsFailed={!!statsError} />
        <section aria-label={t("admin.dashboard.status")} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AttentionPanel dashboard={dashboard} health={health} error={dashboardError} />
          <HealthPanel health={health} error={healthError} />
        </section>
        <ActivityChart days={days} dashboard={dashboard} stats={stats} dashboardError={dashboardError} statsError={statsError} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          <ToolRankings stats={stats} error={statsError} />
          <RecentActivity stats={stats} feedback={feedback} statsError={statsError} feedbackError={feedbackError} />
        </div>
      </div>
    </div>
  );
}
