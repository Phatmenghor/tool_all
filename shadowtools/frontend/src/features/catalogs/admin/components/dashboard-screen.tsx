/* Admin dashboard: KPI tiles, then charts for tools, users and feedback. Data is kept in Redux, so coming back shows it at once. */
"use client";

import { useEffect, useMemo } from "react";
import { ArrowRight, MessageSquareText, RefreshCw, Users, Wrench } from "lucide-react";
import { AppGridSkeleton, AppLink, StatCard } from "@/components/custom";
import { AreaChart, BarList, ChartCard, SegmentedBar, VIZ, shortDate } from "@/components/admin/charts";
import { ToolUsageDashboard } from "@/components/admin/tool-usage-dashboard";
import { FeedbackStatusBadge, StarRating } from "@/components/admin/feedback-badges";
import { ROUTES } from "@/constants/app-routes/routes";
import { FEEDBACK_STATUS_META } from "@/lib/feedback";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { fetchAdminDashboardService } from "@/features/catalogs/admin/store/thunks/admin-thunks";
import { fetchFeedbackStatsService } from "@/features/feedback/store/thunks/feedback-thunks";
import { FEEDBACK_STATUSES } from "@/features/feedback/store/models/response/feedback-response";
import { dateTimeFormat } from "@/utils/date/date-time-format";

const LIVE = ["IMPLEMENTED", "TESTED", "READY"];
const BUILDING = ["DESIGNED", "IN_PROGRESS"];

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** The dashboard screen (rendered by its route). */
export function DashboardScreen() {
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
    return (
      <div className="flex flex-1 flex-col gap-4 px-2">
        {error && <p className="text-sm text-destructive">{error}</p>}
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
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Dashboard</h1>
          <p className="text-sm text-muted-foreground">How the tools, users and feedback are doing.</p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={isDashboardLoading}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60"
        >
          <RefreshCw className={cn("h-4 w-4", isDashboardLoading && "animate-spin")} aria-hidden="true" />
          Refresh
        </button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}

      <ToolUsageDashboard />

      {/* KPI tiles */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={Users}
          label="Users"
          value={d.users.toLocaleString()}
          hint={`+${d.usersLast30d.toLocaleString()} in 30 days`}
          href={ROUTES.DASHBOARD.USERS}
        />
        <StatCard
          icon={Wrench}
          label="Live tools"
          value={m.live.toLocaleString()}
          hint={`${m.building.toLocaleString()} in progress · ${m.planned.toLocaleString()} planned`}
          href={ROUTES.DASHBOARD.TOOLS}
        />
        <StatCard
          icon={MessageSquareText}
          label="Unread feedback"
          value={d.feedback.unread.toLocaleString()}
          hint={`${d.feedback.pending.toLocaleString()} pending review`}
          href={ROUTES.DASHBOARD.FEEDBACK}
        />
      </div>

      {/* Users & feedback over time */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="New users"
          subtitle={`Last 30 days · ${m.signups30.toLocaleString()} sign-ups`}
          table={{ columns: ["Day", "Sign-ups"], rows: d.signupsDaily30d.map((x) => [shortDate(x.date), x.count]) }}
        >
          <AreaChart data={d.signupsDaily30d} label="Sign-ups" color={VIZ[0]} emptyText="No sign-ups in the last 30 days" />
        </ChartCard>
        <ChartCard
          title="Feedback received"
          subtitle={`Last 30 days · ${m.feedback30.toLocaleString()} messages`}
          table={{ columns: ["Day", "Messages"], rows: d.feedbackDaily30d.map((x) => [shortDate(x.date), x.count]) }}
        >
          <AreaChart data={d.feedbackDaily30d} label="Messages" color={VIZ[0]} emptyText="No feedback in the last 30 days" />
        </ChartCard>
      </div>

      {/* Catalog, feedback review and ratings */}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard title="Tool catalog" subtitle={`${(m.live + m.building + m.planned + m.blocked).toLocaleString()} active tools`}>
          <SegmentedBar
            segments={[
              { key: "live", label: "Live", value: m.live, color: VIZ[0] },
              { key: "building", label: "In progress", value: m.building, color: VIZ[1] },
              { key: "planned", label: "Planned", value: m.planned, color: VIZ[2] },
              { key: "blocked", label: "Blocked", value: m.blocked, color: VIZ[3] },
            ]}
          />
          <AppLink href={ROUTES.DASHBOARD.TOOLS} className="mt-4 inline-flex items-center gap-1 text-sm text-primary hover:underline">
            Open the tool catalog <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </AppLink>
        </ChartCard>

        <ChartCard title="Feedback review" subtitle={`${(fb?.total ?? d.feedback.total).toLocaleString()} messages in total`}>
          <SegmentedBar
            emptyText="No feedback yet"
            segments={FEEDBACK_STATUSES.map((s, i) => ({
              key: s,
              label: FEEDBACK_STATUS_META[s].label,
              value: fb?.byStatus[s] ?? 0,
              color: VIZ[i],
            }))}
          />
          <AppLink href={ROUTES.DASHBOARD.FEEDBACK} className="mt-4 inline-flex items-center gap-1 text-sm text-primary hover:underline">
            Review feedback <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </AppLink>
        </ChartCard>

        <ChartCard
          className="lg:col-span-2 xl:col-span-1"
          title="Ratings"
          subtitle={fb?.avgRating != null ? `Average ${fb.avgRating.toFixed(1)} of 5 from ${fb.ratingCount} ratings` : "No ratings yet"}
          table={{ columns: ["Stars", "Ratings"], rows: ratingRows.map((r) => [`${r.n} ★`, r.c]) }}
        >
          <BarList
            emptyText="No ratings yet"
            max={Math.max(1, ...ratingRows.map((r) => r.c))}
            items={ratingRows.map((r) => ({ key: String(r.n), label: <StarRating value={r.n} />, title: `${r.n} stars`, value: r.c }))}
          />
        </ChartCard>
      </div>

      {/* Feedback lists */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Latest feedback"
          subtitle="The five newest messages"
          action={
            <AppLink href={ROUTES.DASHBOARD.FEEDBACK} className="text-xs text-primary hover:underline">
              View all
            </AppLink>
          }
        >
          {!fb?.recent.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No feedback yet. It appears here when visitors send it from a tool page.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {fb.recent.map((f) => (
                <li key={f.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("truncate text-sm", !f.isRead && "font-semibold")}>{f.toolName}</span>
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
          title="Tools with the most feedback"
          subtitle="All time, with average rating"
          table={
            fb
              ? { columns: ["Tool", "Messages", "Avg rating"], rows: fb.topTools.map((t) => [t.toolName, t.count, t.avgRating ?? "—"]) }
              : undefined
          }
        >
          <BarList
            emptyText="No feedback yet"
            items={(fb?.topTools ?? []).map((t) => ({
              key: t.toolSlug,
              label: t.toolName,
              value: t.count,
              display: t.avgRating != null ? `${t.count} · ${t.avgRating.toFixed(1)}★` : String(t.count),
            }))}
          />
        </ChartCard>
      </div>
    </div>
  );
}
