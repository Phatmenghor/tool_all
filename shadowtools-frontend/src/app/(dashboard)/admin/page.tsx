"use client";

import { useEffect } from "react";
import { Activity, CheckCircle2, ListChecks, Users, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { fetchAdminDashboardService } from "@/redux/features/admin/store/thunks/admin-thunks";

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Users; label: string; value: string; hint?: string }) {
  return (
    <Card><CardContent className="flex items-center gap-4 p-5">
      <div className="rounded-lg bg-primary/10 p-3 text-primary"><Icon className="h-5 w-5" /></div>
      <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold tabular-nums">{value}</p>{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>
    </CardContent></Card>
  );
}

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
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isDashboardLoading || !d ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />) : (
          <>
            <Stat icon={Users} label="Users" value={d.users.toLocaleString()} />
            <Stat icon={ListChecks} label="Jobs (24 h)" value={d.jobsLast24h.toLocaleString()} hint={`${jobs7} in 7 days`} />
            <Stat icon={CheckCircle2} label="Live tools" value={String(live)} hint={`${d.toolsByStatus["PLANNED"] ?? 0} planned`} />
            <Stat icon={Activity} label="Processing service" value={d.workerReachable ? "Online" : "Offline"} hint={`${Object.values(d.workerTools).filter(Boolean).length} tools available`} />
          </>
        )}
      </div>
      {d && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle className="text-base">Most used tools (7 days)</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {d.topTools7d.length === 0 && <p className="text-sm text-muted-foreground">No jobs yet.</p>}
              {d.topTools7d.map((t) => (
                <div key={t.tool} className="space-y-1"><div className="flex justify-between text-sm"><span>{t.tool}</span><span className="tabular-nums text-muted-foreground">{t.jobs}</span></div>
                  <div className="h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${(t.jobs / maxJobs) * 100}%` }} /></div></div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Jobs by status (7 days)</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {Object.entries(d.jobsByStatus7d).map(([k, v]) => <div key={k} className="flex justify-between text-sm"><span>{k}</span><Badge variant={k === "FAILED" ? "destructive" : "secondary"}>{v}</Badge></div>)}
            </CardContent>
          </Card>
          <Card className="lg:col-span-3">
            <CardHeader><CardTitle className="text-base">Processing service: tool availability</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {Object.entries(d.workerTools).sort().map(([slug, ok]) => (
                <Badge key={slug} variant="outline" className={ok ? "border-green-300 bg-green-50 text-green-700" : "border-red-300 bg-red-50 text-red-700"}>
                  {ok ? <CheckCircle2 className="mr-1 h-3 w-3" /> : <XCircle className="mr-1 h-3 w-3" />}{slug}
                </Badge>
              ))}
              {!d.workerReachable && <p className="text-sm text-destructive">The worker did not answer. Check WORKER_URL and WORKER_API_KEY.</p>}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
