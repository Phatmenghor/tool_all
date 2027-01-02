/* The key live numbers, one tile each. */
"use client";

import { CalendarDays, Eye, LucideIcon, UserCheck, Users, Wrench } from "lucide-react";
import { StatCard } from "@/components/custom";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolUsageStats } from "@/features/tool-usage/store/models/response/tool-usage-response";
import type { AdminDashboard } from "../../store/models/dashboard";

const LIVE = ["IMPLEMENTED", "TESTED", "READY"];
const BUILDING = ["DESIGNED", "IN_PROGRESS"];

export function KpiRow({
  dashboard,
  stats,
  days,
  dashboardFailed,
  statsFailed,
}: {
  dashboard: AdminDashboard | null;
  stats: ToolUsageStats | null;
  days: number;
  dashboardFailed: boolean;
  statsFailed: boolean;
}) {
  const { t } = useOptionalI18n();
  const n = (value: number) => value.toLocaleString();
  const count = (keys: string[]) => keys.reduce((a, k) => a + (dashboard?.toolsByStatus[k] ?? 0), 0);
  // a tile without data keeps its place: a placeholder while loading, a dash after a failure
  const waiting = (failed: boolean, icon: LucideIcon, label: string) =>
    failed ? (
      <StatCard key={label} icon={icon} label={label} value="—" />
    ) : (
      <AppSkeleton key={label} className="h-24 w-full rounded-2xl" aria-busy="true" />
    );

  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" data-testid="kpi-row">
      {stats ? (
        <>
          <StatCard
            icon={CalendarDays}
            label={t("admin.dashboard.viewsToday")}
            value={n(stats.viewsToday)}
            hint={t("admin.dashboard.viewsWeek", { count: n(stats.views7d) })}
          />
          <StatCard
            icon={Eye}
            label={t("admin.dashboard.viewsWindow", { days: stats.days })}
            value={n(stats.viewsInWindow)}
            hint={
              !stats.includeTest && stats.testRecords > 0
                ? t("admin.dashboard.viewsTotalHidden", { count: n(stats.totalViews), test: n(stats.testRecords) })
                : t("admin.dashboard.viewsTotal", { count: n(stats.totalViews) })
            }
          />
          <StatCard
            icon={UserCheck}
            label={t("admin.dashboard.visitors", { days: stats.days })}
            value={n(stats.uniqueUsers + stats.uniqueGuests)}
            hint={t("admin.dashboard.visitorsHint", { users: n(stats.uniqueUsers), guests: n(stats.uniqueGuests) })}
          />
        </>
      ) : (
        [t("admin.dashboard.viewsToday"), t("admin.dashboard.viewsWindow", { days }), t("admin.dashboard.visitors", { days })].map(
          (label) => waiting(statsFailed, Eye, label),
        )
      )}
      {dashboard ? (
        <>
          <StatCard
            icon={Users}
            label={t("admin.dashboard.users")}
            value={n(dashboard.users)}
            hint={t("admin.dashboard.usersHint", { count: n(dashboard.usersLast30d) })}
            href={ROUTES.DASHBOARD.USERS}
          />
          <StatCard
            icon={Wrench}
            label={t("admin.dashboard.liveTools")}
            value={n(count(LIVE))}
            hint={t("admin.dashboard.liveHint", { building: n(count(BUILDING)), planned: n(count(["PLANNED"])) })}
            href={ROUTES.DASHBOARD.TOOLS}
          />
        </>
      ) : (
        [t("admin.dashboard.users"), t("admin.dashboard.liveTools")].map((label) => waiting(dashboardFailed, Users, label))
      )}
    </div>
  );
}
