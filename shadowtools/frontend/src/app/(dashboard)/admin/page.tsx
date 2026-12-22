/* Admin dashboard: KPI tiles, then charts for jobs, tools, users and feedback. Data is kept in Redux, so coming back shows it at once. */
"use client";

import { useEffect, useMemo } from "react";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  ListChecks,
  MessageSquareText,
  RefreshCw,
  ServerCrash,
  Users,
} from "lucide-react";
import { AppGridSkeleton, AppLink, StatCard } from "@/components/custom";
import { AreaChart, BarList, ChartCard, SegmentedBar, StackedBarChart, VIZ, shortDate } from "@/components/admin/charts";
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

const JOB_SERIES = [
  { key: "completed", label: "Completed", color: VIZ[0] },
  { key: "failed", label: "Failed", color: VIZ[1] },
  { key: "other", label: "Queued / running", color: VIZ[2] },
];

function duration(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${(ms / 60_000).toFixed(1)} min`;
}

function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 10 ? 0 : 1)} ${u[i]}`;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export default function DashboardPage() {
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
    // EXPIRED jobs finished fine; only their result file was cleaned up afterwards
    const completed7 = (d.jobsByStatus7d.COMPLETED ?? 0) + (d.jobsByStatus7d.EXPIRED ?? 0);
    const failed7 = d.jobsByStatus7d.FAILED ?? 0;
    const jobs7 = sum(Object.values(d.jobsByStatus7d));
    const count = (keys: string[]) => sum(keys.map((k) => d.toolsByStatus[k] ?? 0));
    return {
      jobs7,
      failed7,
      successRate: completed7 + failed7 > 0 ? (completed7 / (completed7 + failed7)) * 100 : null,
      live: count(LIVE),
      building: count(BUILDING),
      planned: d.toolsByStatus.PLANNED ?? 0,
      blocked: d.toolsByStatus.BLOCKED ?? 0,
      jobs14: sum(d.jobsDaily14d.map((x) => x.completed + x.failed + x.other)),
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard icon={Users} label="Users" value={d.users.toLocaleString()} hint={`+${d.usersLast30d.toLocaleString()} in 30 days`} href={ROUTES.DASHBOARD.USERS} />
        <StatCard icon={ListChecks} label="Jobs (24 h)" value={d.jobsLast24h.toLocaleString()} hint={`${m.jobs7.toLocaleString()} in 7 days`} />
        <StatCard
          icon={CheckCircle2}
          label="Success rate (7 days)"
          value={m.successRate == null ? "—" : `${m.successRate.toFixed(m.successRate >= 99.95 ? 0 : 1)}%`}
          hint={`${m.failed7.toLocaleString()} failed`}
        />
        <StatCard icon={Clock} label="Avg processing (7 days)" value={duration(d.avgDurationMs7d)} hint={`${d.inputFiles7d.toLocaleString()} files · ${bytes(d.inputBytes7d)}`} />
        <StatCard
          icon={MessageSquareText}
          label="Unread feedback"
          value={d.feedback.unread.toLocaleString()}
          hint={`${d.feedback.pending.toLocaleString()} pending review`}
          href={ROUTES.DASHBOARD.FEEDBACK}
        />
        <StatCard
          icon={d.workerReachable ? Activity : ServerCrash}
          label="Processing service"
          value={d.workerReachable ? "Online" : "Offline"}
          hint={d.workerTools["powerpoint-to-images"] ? "Slide renderer available" : "Slide renderer unavailable"}
          iconClassName={d.workerReachable ? "bg-green-500/10 text-green-700 dark:text-green-400" : "bg-red-500/10 text-red-700 dark:text-red-400"}
        />
      </div>

      {/* Jobs */}
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Jobs per day"
          subtitle={`Last 14 days · ${m.jobs14.toLocaleString()} jobs`}
          legend={JOB_SERIES}
          table={{ columns: ["Day", "Completed", "Failed", "Other", "Total"], rows: d.jobsDaily14d.map((x) => [shortDate(x.date), x.completed, x.failed, x.other, x.completed + x.failed + x.other]) }}
        >
          <StackedBarChart
            data={d.jobsDaily14d.map((x) => ({ date: x.date, values: { completed: x.completed, failed: x.failed, other: x.other } }))}
            series={JOB_SERIES}
            height={240}
            emptyText="No jobs in the last 14 days"
          />
        </ChartCard>
        <ChartCard
          title="Most used tools"
          subtitle="Jobs in the last 7 days"
          table={{ columns: ["Tool", "Jobs"], rows: d.topTools7d.map((t) => [t.tool, t.jobs]) }}
        >
          <BarList items={d.topTools7d.map((t) => ({ key: t.tool, label: t.tool, value: t.jobs }))} emptyText="No jobs in the last 7 days" />
        </ChartCard>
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
        <ChartCard title="Latest feedback" subtitle="The five newest messages" action={<AppLink href={ROUTES.DASHBOARD.FEEDBACK} className="text-xs text-primary hover:underline">View all</AppLink>}>
          {!fb?.recent.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No feedback yet. It appears here when visitors send it from a tool page.</p>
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
          table={fb ? { columns: ["Tool", "Messages", "Avg rating"], rows: fb.topTools.map((t) => [t.toolName, t.count, t.avgRating ?? "—"]) } : undefined}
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
