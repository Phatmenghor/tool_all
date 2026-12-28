/* Admin dashboard: KPI tiles, then charts for tools, users and feedback. Data is kept in Redux, so coming back shows it at once. */
"use client";

import { useEffect, useMemo } from "react";
import { ArrowRight, MessageSquareText, RefreshCw, Users, Wrench } from "lucide-react";
import { AppButton, AppGridSkeleton, AppLink, StatCard } from "@/components/custom";
import { AreaChart, BarList, ChartCard, SegmentedBar, VIZ, shortDate } from "@/components/admin/charts";
import { ToolUsageDashboard } from "@/components/admin/tool-usage-dashboard";
import { FeedbackStatusBadge, StarRating } from "@/components/admin/feedback-badges";
import { useOptionalI18n } from "@/context/i18n-provider";
import { ROUTES } from "@/constants/app-routes/routes";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { fetchAdminDashboardService } from "@/features/categories/admin/store/thunks/admin-thunks";
import { fetchFeedbackStatsService } from "@/features/feedback/store/thunks/feedback-thunks";
import { FEEDBACK_STATUSES } from "@/features/feedback/store/models/response/feedback-response";
import { dateTimeFormat } from "@/utils/date/date-time-format";

const LIVE = ["IMPLEMENTED", "TESTED", "READY"];
const BUILDING = ["DESIGNED", "IN_PROGRESS"];

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** The dashboard screen (rendered by its route). */
export function DashboardScreen() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const { dashboard: d, isDashboardLoading, error } = useAppSelector((s) => s.admin);
  const fb = useAppSelector((s) => s.feedback.stats);

  const refresh = () => {
    dispatch(fetchAdminDashboardService());
    dispatch(fetchFeedbackStatsService());
  };
  useEffect(refresh, [dispatch]);

  const m = useMemo(() => {
    if (!d) return null;
    const count = (keys: string[]) => sum(keys.map((k) => d.toolsByStatus[k] ?? 0));
    return {
      live: count(LIVE),
      building: count(BUILDING),
      planned: d.toolsByStatus.PLANNED ?? 0,
      blocked: d.toolsByStatus.BLOCKED ?? 0,
      signups30: sum(d.signupsDaily30d.map((x) => x.count)),
      feedback30: sum(d.feedbackDaily30d.map((x) => x.count)),
    };
  }, [d]);

  if (!d || !m) {
    if (error && !isDashboardLoading) {
      return (
        <div className="flex flex-1 flex-col items-start gap-3 px-2">
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
          <AppButton type="button" variant="outline" size="sm" onClick={refresh} leftIcon={<RefreshCw aria-hidden="true" />}>
            {t("site.retry")}
          </AppButton>
        </div>
      );
    }
    return (
      <div className="flex flex-1 flex-col gap-4 px-2">
        <AppGridSkeleton count={6} itemClassName="h-24" />
        <AppGridSkeleton count={2} itemClassName="h-72" />
      </div>
    );
  }

  const ratingRows = [5, 4, 3, 2, 1].map((n) => ({ n, c: fb?.ratingDistribution[String(n)] ?? 0 }));

  return (
    <div className="flex flex-1 flex-col gap-4 px-2 pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="title-page">{t("admin.dashboard.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("admin.dashboard.subtitle")}</p>
        </div>
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={isDashboardLoading}
          leftIcon={<RefreshCw className={cn("h-4 w-4", isDashboardLoading && "animate-spin")} aria-hidden="true" />}
        >
          {t("admin.dashboard.refresh")}
        </AppButton>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}

      <ToolUsageDashboard />

      {/* KPI tiles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={Users}
          label={t("admin.dashboard.users")}
          value={d.users.toLocaleString()}
          hint={t("admin.dashboard.usersHint", { count: d.usersLast30d.toLocaleString() })}
          href={ROUTES.DASHBOARD.USERS}
        />
        <StatCard
          icon={Wrench}
          label={t("admin.dashboard.liveTools")}
          value={m.live.toLocaleString()}
          hint={t("admin.dashboard.liveHint", { building: m.building.toLocaleString(), planned: m.planned.toLocaleString() })}
          href={ROUTES.DASHBOARD.TOOLS}
        />
        <StatCard
          icon={MessageSquareText}
          label={t("admin.dashboard.unreadFeedback")}
          value={d.feedback.unread.toLocaleString()}
          hint={t("admin.dashboard.pendingHint", { count: d.feedback.pending.toLocaleString() })}
          href={ROUTES.DASHBOARD.FEEDBACK}
        />
      </div>

      {/* Users & feedback over time */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title={t("admin.dashboard.newUsers")}
          subtitle={t("admin.dashboard.signupsSub", { count: m.signups30.toLocaleString() })}
          table={{
            columns: [t("admin.dashboard.day"), t("admin.dashboard.signups")],
            rows: d.signupsDaily30d.map((x) => [shortDate(x.date), x.count]),
          }}
        >
          <AreaChart
            data={d.signupsDaily30d}
            label={t("admin.dashboard.signups")}
            color={VIZ[0]}
            emptyText={t("admin.dashboard.signupsEmpty")}
          />
        </ChartCard>
        <ChartCard
          title={t("admin.dashboard.feedbackReceived")}
          subtitle={t("admin.dashboard.feedbackSub", { count: m.feedback30.toLocaleString() })}
          table={{
            columns: [t("admin.dashboard.day"), t("admin.dashboard.messages")],
            rows: d.feedbackDaily30d.map((x) => [shortDate(x.date), x.count]),
          }}
        >
          <AreaChart
            data={d.feedbackDaily30d}
            label={t("admin.dashboard.messages")}
            color={VIZ[0]}
            emptyText={t("admin.dashboard.feedbackEmpty30")}
          />
        </ChartCard>
      </div>

      {/* Category, feedback review and ratings */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard
          title={t("admin.dashboard.toolCategory")}
          subtitle={t("admin.dashboard.activeTools", { count: (m.live + m.building + m.planned + m.blocked).toLocaleString() })}
        >
          <SegmentedBar
            segments={[
              { key: "live", label: t("admin.dashboard.live"), value: m.live, color: VIZ[0] },
              { key: "building", label: t("admin.dashboard.inProgress"), value: m.building, color: VIZ[1] },
              { key: "planned", label: t("admin.dashboard.planned"), value: m.planned, color: VIZ[2] },
              { key: "blocked", label: t("admin.dashboard.blocked"), value: m.blocked, color: VIZ[3] },
            ]}
          />
          <AppLink href={ROUTES.DASHBOARD.TOOLS} className="mt-4 inline-flex items-center gap-1 text-sm text-primary hover:underline">
            {t("admin.dashboard.openCategory")} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </AppLink>
        </ChartCard>

        <ChartCard
          title={t("admin.dashboard.feedbackReview")}
          subtitle={t("admin.dashboard.totalMessages", { count: (fb?.total ?? d.feedback.total).toLocaleString() })}
        >
          <SegmentedBar
            emptyText={t("admin.dashboard.noFeedback")}
            segments={FEEDBACK_STATUSES.map((s, i) => ({
              key: s,
              label: t(`admin.feedback.status.${s}`),
              value: fb?.byStatus[s] ?? 0,
              color: VIZ[i],
            }))}
          />
          <AppLink href={ROUTES.DASHBOARD.FEEDBACK} className="mt-4 inline-flex items-center gap-1 text-sm text-primary hover:underline">
            {t("admin.dashboard.reviewFeedback")} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </AppLink>
        </ChartCard>

        <ChartCard
          className="lg:col-span-2 xl:col-span-1"
          title={t("admin.dashboard.ratings")}
          subtitle={
            fb?.avgRating != null
              ? t("admin.dashboard.ratingsSub", { avg: fb.avgRating.toFixed(1), count: fb.ratingCount })
              : t("admin.dashboard.noRatings")
          }
          table={{ columns: [t("admin.dashboard.stars"), t("admin.dashboard.ratingsCol")], rows: ratingRows.map((r) => [`${r.n} ★`, r.c]) }}
        >
          <BarList
            emptyText={t("admin.dashboard.noRatings")}
            max={Math.max(1, ...ratingRows.map((r) => r.c))}
            items={ratingRows.map((r) => ({
              key: String(r.n),
              label: <StarRating value={r.n} />,
              title: t("admin.dashboard.starsTitle", { n: r.n }),
              value: r.c,
            }))}
          />
        </ChartCard>
      </div>

      {/* Feedback lists */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title={t("admin.dashboard.latestFeedback")}
          subtitle={t("admin.dashboard.latestSub")}
          action={
            <AppLink href={ROUTES.DASHBOARD.FEEDBACK} className="text-xs text-primary hover:underline">
              {t("admin.dashboard.viewAll")}
            </AppLink>
          }
        >
          {!fb?.recent.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("admin.dashboard.noFeedbackHint")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {fb.recent.map((f) => (
                <li key={f.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("truncate text-sm", !f.isRead && "font-medium")}>{f.toolName}</span>
                    <FeedbackStatusBadge status={f.status} />
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{f.message}</p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    {f.rating ? <StarRating value={f.rating} /> : null}
                    <span>{dateTimeFormat(f.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
        <ChartCard
          title={t("admin.dashboard.topTools")}
          subtitle={t("admin.dashboard.topSub")}
          table={
            fb
              ? {
                  columns: [t("admin.dashboard.tool"), t("admin.dashboard.messages"), t("admin.dashboard.avgRating")],
                  rows: fb.topTools.map((x) => [x.toolName, x.count, x.avgRating ?? "—"]),
                }
              : undefined
          }
        >
          <BarList
            emptyText={t("admin.dashboard.noFeedback")}
            items={(fb?.topTools ?? []).map((x) => ({
              key: x.toolSlug,
              label: x.toolName,
              value: x.count,
              display: x.avgRating != null ? `${x.count} · ${x.avgRating.toFixed(1)}★` : String(x.count),
            }))}
          />
        </ChartCard>
      </div>
    </div>
  );
}
