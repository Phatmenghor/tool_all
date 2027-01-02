/* Activity over time, once: tool views, sign-ups or feedback per day in the same chart. */
"use client";

import { useState } from "react";
import { AppTabs } from "@/components/custom";
import { ChartCard, StackedBarChart, VIZ, shortDate } from "@/components/admin/charts";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolUsageStats } from "@/features/tool-usage/store/models/response/tool-usage-response";
import type { AdminDashboard } from "../../store/models/dashboard";
import { PanelBody } from "./panel-body";

type Metric = "views" | "signups" | "feedback";

export function ActivityChart({
  days,
  dashboard,
  stats,
  dashboardError,
  statsError,
}: {
  days: number;
  dashboard: AdminDashboard | null;
  stats: ToolUsageStats | null;
  dashboardError: string | null;
  statsError: string | null;
}) {
  const { t, locale } = useOptionalI18n();
  const [metric, setMetric] = useState<Metric>("views");

  const model = () => {
    if (metric === "views") {
      if (!stats) return null;
      const sum = (key: "registered" | "guest") => stats.daily.reduce((a, d) => a + d[key], 0);
      return {
        days: stats.days,
        total: stats.viewsInWindow,
        series: [
          { key: "registered", label: t("admin.dashboard.registered"), color: VIZ[0], value: sum("registered") },
          { key: "guest", label: t("admin.dashboard.guest"), color: VIZ[1], value: sum("guest") },
        ],
        data: stats.daily.map((d) => ({ date: d.date, values: { registered: d.registered, guest: d.guest } as Record<string, number> })),
      };
    }
    if (!dashboard) return null;
    // sign-ups and feedback are kept for 30 days at most
    const rows = (metric === "signups" ? dashboard.signupsDaily30d : dashboard.feedbackDaily30d).slice(-Math.min(days, 30));
    const total = rows.reduce((a, d) => a + d.count, 0);
    return {
      days: rows.length,
      total,
      series: [{ key: "count", label: t(`admin.dashboard.metric.${metric}`), color: VIZ[0], value: total }],
      data: rows.map((d) => ({ date: d.date, values: { count: d.count } as Record<string, number> })),
    };
  };
  const m = model();

  return (
    <ChartCard
      title={t("admin.dashboard.activity")}
      subtitle={m ? t("admin.dashboard.activitySub", { days: m.days, count: m.total.toLocaleString() }) : undefined}
      legend={m?.series}
      table={
        m
          ? {
              columns: [t("admin.chart.day"), ...m.series.map((s) => s.label)],
              rows: m.data.map((d) => [shortDate(d.date, locale), ...m.series.map((s) => d.values[s.key])]),
            }
          : undefined
      }
      action={
        <AppTabs
          look="segmented"
          className="max-w-full flex-wrap"
          aria-label={t("admin.dashboard.activity")}
          value={metric}
          onValueChange={setMetric}
          items={(["views", "signups", "feedback"] as const).map((v) => ({ value: v, label: t(`admin.dashboard.metric.${v}`) }))}
        />
      }
    >
      <PanelBody data={m} error={metric === "views" ? statsError : dashboardError} className="h-60">
        {(d) => <StackedBarChart data={d.data} series={d.series} height={240} emptyText={t("admin.dashboard.noActivity")} />}
      </PanelBody>
    </ChartCard>
  );
}
