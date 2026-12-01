"use client";

import { useEffect } from "react";
import { Activity, CheckCircle2, ListChecks, Users, XCircle } from "lucide-react";
import {
  AppBadge,
  AppCard,
  AppCardContent,
  AppCardHeader,
  AppCardTitle,
  AppGridSkeleton,
  AppIcon,
  StatCard,
} from "@/components/custom";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { fetchAdminDashboardService } from "@/redux/features/admin/store/thunks/admin-thunks";

export default function DashboardPage() {
  const dispatch = useAppDispatch();
  const { dashboard: d, isDashboardLoading, error } = useAppSelector((s) => s.admin);
  useEffect(() => { dispatch(fetchAdminDashboardService()); }, [dispatch]);

  const jobs7 = d ? Object.values(d.jobsByStatus7d).reduce((a, b) => a + b, 0) : 0;
  const live = d ? Object.entries(d.toolsByStatus).filter(([k]) => ["IMPLEMENTED", "TESTED", "READY"].includes(k)).reduce((a, [, v]) => a + v, 0) : 0;
  const maxJobs = Math.max(1, ...(d?.topTools7d.map((t) => t.jobs) ?? [1]));

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection breadcrumbs={[{ label: "Dashboard", href: "" }]} title="Overview" />
      {error && <p className="text-sm text-destructive">{error}</p>}
      {isDashboardLoading || !d ? (
        <AppGridSkeleton count={4} itemClassName="h-24" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={Users} label="Users" value={d.users.toLocaleString()} />
          <StatCard icon={ListChecks} label="Jobs (24 h)" value={d.jobsLast24h.toLocaleString()} hint={`${jobs7} in 7 days`} />
          <StatCard icon={CheckCircle2} label="Live tools" value={String(live)} hint={`${d.toolsByStatus["PLANNED"] ?? 0} planned`} />
          <StatCard icon={Activity} label="Processing service" value={d.workerReachable ? "Online" : "Offline"} hint={`${Object.values(d.workerTools).filter(Boolean).length} tools available`} />
        </div>
      )}
      {d && (
        <div className="grid gap-4 lg:grid-cols-3">
          <AppCard className="lg:col-span-2">
            <AppCardHeader><AppCardTitle className="text-base">Most used tools (7 days)</AppCardTitle></AppCardHeader>
            <AppCardContent className="space-y-3">
              {d.topTools7d.length === 0 && <p className="text-sm text-muted-foreground">No jobs yet.</p>}
              {d.topTools7d.map((t) => (
                <div key={t.tool} className="space-y-1">
                  <div className="flex justify-between text-sm"><span>{t.tool}</span><span className="tabular-nums text-muted-foreground">{t.jobs}</span></div>
                  <div className="h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${(t.jobs / maxJobs) * 100}%` }} /></div>
                </div>
              ))}
            </AppCardContent>
          </AppCard>
          <AppCard>
            <AppCardHeader><AppCardTitle className="text-base">Jobs by status (7 days)</AppCardTitle></AppCardHeader>
            <AppCardContent className="space-y-2">
              {Object.entries(d.jobsByStatus7d).map(([k, v]) => (
                <div key={k} className="flex justify-between text-sm">
                  <span>{k}</span>
                  <AppBadge variant={k === "FAILED" ? "destructive" : "secondary"}>{v}</AppBadge>
                </div>
              ))}
            </AppCardContent>
          </AppCard>
          <AppCard className="lg:col-span-3">
            <AppCardHeader><AppCardTitle className="text-base">Processing service: tool availability</AppCardTitle></AppCardHeader>
            <AppCardContent className="flex flex-wrap gap-2">
              {Object.entries(d.workerTools).sort().map(([slug, ok]) => (
                <AppBadge key={slug} variant="outline" className={ok ? "border-success/30 bg-success/10 text-success" : "border-destructive/30 bg-destructive/10 text-destructive"}>
                  {ok ? <AppIcon icon={CheckCircle2} size="xs" className="mr-1" /> : <AppIcon icon={XCircle} size="xs" className="mr-1" />}{slug}
                </AppBadge>
              ))}
              {!d.workerReachable && <p className="text-sm text-destructive">The worker did not answer. Check WORKER_URL and WORKER_API_KEY.</p>}
            </AppCardContent>
          </AppCard>
        </div>
      )}
    </div>
  );
}
