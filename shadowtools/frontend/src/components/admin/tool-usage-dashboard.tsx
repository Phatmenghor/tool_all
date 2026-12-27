/* Admin dashboard section: real tool usage numbers from the usage logs (total / today / 7 / 30 days, daily chart, registered vs guest,
 * popular, trending, categories, recent activity). Test records are left out unless the switch is on. */
"use client";

import { useEffect } from "react";
import { Activity, CalendarDays, Eye, RefreshCw, TrendingUp, UserCheck } from "lucide-react";
import { AppLink, StatCard, AppButton } from "@/components/custom";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { AreaChart, BarList, ChartCard, SegmentedBar, StackedBarChart, VIZ, shortDate } from "@/components/admin/charts";
import { TestBadge, VisitorCell } from "@/components/tables/tool-usage-table";
import { AppCheckbox as Checkbox } from "@/components/custom/app-checkbox";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { setUsageDays, setUsageIncludeTest } from "@/features/tool-usage/store/slice/tool-usage-slice";
import { fetchToolUsageStatsService } from "@/features/tool-usage/store/thunks/tool-usage-thunks";
import type { PopularToolItem, ToolUsageStats } from "@/features/tool-usage/store/models/response/tool-usage-response";
import { dateTimeFormat } from "@/utils/date/date-time-format";

const WINDOWS = [7, 30, 90] as const;

const growthLabel = (g: number | null) => (g == null ? null : `${g > 0 ? "+" : ""}${Math.round(g)}%`);

function popularItems(list: PopularToolItem[], withGrowth = false) {
  return list.map((p) => ({
    key: p.slug,
    label: p.name,
    title: p.slug,
    value: p.views,
    href: ROUTES.PUBLIC.TOOL(p.slug),
    display:
      withGrowth && growthLabel(p.growthPercent)
        ? `${p.views.toLocaleString()} · ${growthLabel(p.growthPercent)}`
        : p.views.toLocaleString(),
  }));
}

export function ToolUsageDashboard() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const { stats, isStatsLoading, statsError, days, includeTest } = useAppSelector((s) => s.toolUsage);

  const refresh = () => dispatch(fetchToolUsageStatsService({ days, includeTest, limit: 8 }));
  useEffect(() => {
    dispatch(fetchToolUsageStatsService({ days, includeTest, limit: 8 }));
  }, [dispatch, days, includeTest]);

  // the list page loads its own stats into the same slice: only show numbers that match this window and switch
  const fresh = stats && stats.days === days && stats.includeTest === includeTest ? stats : null;

  return (
    <section aria-labelledby="usage-heading" className="flex flex-col gap-4" data-testid="tool-usage-dashboard">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="usage-heading" title={t("admin.usage.stats.title")} className="truncate text-lg font-semibold tracking-tight sm:text-xl">
            {t("admin.usage.stats.title")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("admin.usage.stats.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-[var(--control-md)] cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm font-medium coarse:min-h-[var(--touch-target)]">
            <Checkbox
              checked={includeTest}
              onCheckedChange={(c) => dispatch(setUsageIncludeTest(c === true))}
              aria-label={t("admin.usage.stats.includeTest")}
            />
            {t("admin.usage.stats.includeTest")}
          </label>
          <div
            role="group"
            aria-label={t("admin.chart.days")}
            className="inline-flex h-[var(--control-md)] overflow-hidden rounded-full border border-border bg-card text-sm font-medium coarse:min-h-[var(--touch-target)]"
          >
            {WINDOWS.map((w) => (
              <AppButton
                bare
                key={w}
                type="button"
                aria-pressed={days === w}
                onClick={() => dispatch(setUsageDays(w))}
                className={cn(
                  "inline-flex items-center px-3 leading-none transition-colors",
                  days === w ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                )}
              >
                {w}d
              </AppButton>
            ))}
          </div>
          <AppButton
            bare
            type="button"
            onClick={refresh}
            disabled={isStatsLoading}
            aria-label={t("admin.usage.refresh")}
            className="inline-flex h-[var(--control-md)] w-[var(--control-md)] items-center justify-center rounded-full border border-border bg-card transition-colors hover:bg-muted disabled:opacity-60"
          >
            <RefreshCw className={cn("h-4 w-4", isStatsLoading && "animate-spin")} aria-hidden="true" />
          </AppButton>
          <AppLink
            href={ROUTES.DASHBOARD.TOOL_USAGE}
            className="inline-flex h-[var(--control-md)] items-center rounded-full bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:opacity-90 coarse:min-h-[var(--touch-target)]"
          >
            {t("admin.usage.stats.manage")}
          </AppLink>
        </div>
      </div>

      {statsError && !fresh && <p className="text-sm text-destructive">{statsError}</p>}

      {!fresh ? (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-5" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <AppSkeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : (
        <UsageBody stats={fresh} days={days} />
      )}
    </section>
  );
}

function UsageBody({ stats, days }: { stats: ToolUsageStats; days: number }) {
  const { t } = useOptionalI18n();
  const daily = stats.daily;
  const series = [
    { key: "registered", label: t("admin.usage.stats.registered"), color: VIZ[0] },
    { key: "guest", label: t("admin.usage.stats.guest"), color: VIZ[1] },
  ];
  const windowViews = stats.viewsInWindow;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          icon={Eye}
          label={t("admin.usage.stats.total")}
          value={stats.totalViews.toLocaleString()}
          hint={
            !stats.includeTest && stats.testRecords > 0
              ? t("admin.usage.stats.testRecords", { count: stats.testRecords.toLocaleString() })
              : undefined
          }
        />
        <StatCard icon={CalendarDays} label={t("admin.usage.stats.today")} value={stats.viewsToday.toLocaleString()} />
        <StatCard icon={Activity} label={t("admin.usage.stats.last7")} value={stats.views7d.toLocaleString()} />
        <StatCard icon={TrendingUp} label={t("admin.usage.stats.last30")} value={stats.views30d.toLocaleString()} />
        <StatCard
          icon={UserCheck}
          className="sm:col-span-2 xl:col-span-1"
          label={t("admin.usage.stats.visitors")}
          value={`${stats.registeredViews.toLocaleString()} / ${stats.guestViews.toLocaleString()}`}
          hint={`${t("admin.usage.stats.uniqueUsers", { count: stats.uniqueUsers.toLocaleString() })} · ${t("admin.usage.stats.uniqueGuests", { count: stats.uniqueGuests.toLocaleString() })}`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title={t("admin.usage.stats.daily")}
          subtitle={t("admin.usage.stats.dailySub", { days, count: windowViews.toLocaleString() })}
          legend={series}
          table={{
            columns: [t("admin.chart.day"), series[0].label, series[1].label, t("admin.chart.total")],
            rows: daily.map((d) => [shortDate(d.date), d.registered, d.guest, d.total]),
          }}
        >
          <StackedBarChart
            data={daily.map((d) => ({ date: d.date, values: { registered: d.registered, guest: d.guest } }))}
            series={series}
            height={240}
            emptyText={t("admin.usage.stats.noData")}
          />
        </ChartCard>
        <ChartCard
          title={t("admin.usage.stats.categories")}
          subtitle={t("admin.usage.stats.categoriesSub", { days })}
          table={{
            columns: [t("admin.chart.category"), t("admin.chart.views")],
            rows: stats.categories.map((c) => [c.categorySlug, c.views]),
          }}
        >
          <BarList
            items={stats.categories.map((c) => ({
              key: c.categorySlug,
              label: c.categorySlug,
              value: c.views,
              display: c.views.toLocaleString(),
            }))}
            emptyText={t("admin.usage.stats.noData")}
          />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t("admin.usage.stats.popular")}
          subtitle={t("admin.usage.stats.popularSub", { days })}
          table={{ columns: [t("admin.chart.tool"), t("admin.chart.views")], rows: stats.popular.map((p) => [p.name, p.views]) }}
        >
          <BarList items={popularItems(stats.popular)} emptyText={t("admin.usage.stats.noData")} />
        </ChartCard>
        <ChartCard
          title={t("admin.usage.stats.trending")}
          subtitle={t("admin.usage.stats.trendingSub", { days })}
          table={{
            columns: [t("admin.chart.tool"), t("admin.chart.views"), t("admin.chart.previous"), t("admin.chart.growth")],
            rows: stats.trending.map((p) => [p.name, p.views, p.previousViews, growthLabel(p.growthPercent) ?? t("admin.chart.new")]),
          }}
        >
          <BarList items={popularItems(stats.trending, true)} emptyText={t("admin.usage.stats.noData")} />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t("admin.usage.stats.recent")}
          subtitle={t("admin.usage.stats.recentSub")}
          action={
            <AppLink href={ROUTES.DASHBOARD.TOOL_USAGE} className="text-xs text-primary hover:underline">
              {t("admin.usage.stats.viewAll")}
            </AppLink>
          }
        >
          {!stats.recent.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("admin.usage.stats.noRecent")}</p>
          ) : (
            <ul className="divide-y divide-border" data-testid="usage-recent">
              {stats.recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 truncate text-sm font-medium">
                      {r.toolName}
                      {r.test && <TestBadge label={t("admin.usage.badges.test")} />}
                    </p>
                    <div className="text-xs text-muted-foreground">
                      <VisitorCell row={r} t={t} />
                    </div>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">{dateTimeFormat(r.occurredAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
        <ChartCard
          title={t("admin.usage.stats.visitors")}
          subtitle={t("admin.usage.stats.dailySub", { days, count: windowViews.toLocaleString() })}
        >
          <SegmentedBar
            emptyText={t("admin.usage.stats.noData")}
            segments={[
              {
                key: "registered",
                label: t("admin.usage.stats.registered"),
                value: stats.daily.reduce((a, d) => a + d.registered, 0),
                color: VIZ[0],
              },
              { key: "guest", label: t("admin.usage.stats.guest"), value: stats.daily.reduce((a, d) => a + d.guest, 0), color: VIZ[1] },
            ]}
          />
          <div className="mt-4">
            <AreaChart
              data={daily.map((d) => ({ date: d.date, count: d.total }))}
              label={t("admin.usage.stats.total")}
              color={VIZ[0]}
              height={140}
              emptyText={t("admin.usage.stats.noData")}
            />
          </div>
        </ChartCard>
      </div>
    </>
  );
}
