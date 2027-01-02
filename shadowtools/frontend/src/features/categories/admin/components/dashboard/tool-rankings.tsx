/* Which tools and categories are opened: most viewed or rising in one list, views by category beside it. */
"use client";

import { useState } from "react";
import { AppTabs } from "@/components/custom";
import { BarList, ChartCard } from "@/components/admin/charts";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { ToolUsageStats } from "@/features/tool-usage/store/models/response/tool-usage-response";
import { useCategoryNames } from "../../hooks/use-category-names";
import { PanelBody } from "./panel-body";

export function ToolRankings({ stats, error }: { stats: ToolUsageStats | null; error: string | null }) {
  const { t } = useOptionalI18n();
  const categoryName = useCategoryNames();
  const [list, setList] = useState<"popular" | "trending">("popular");
  const growth = (g: number | null) => (g == null ? t("admin.chart.new") : `+${Math.round(g)}%`);

  return (
    <>
      <ChartCard
        title={t("admin.dashboard.tools")}
        subtitle={stats ? t(`admin.dashboard.${list}Sub`, { days: stats.days }) : undefined}
        action={
          <AppTabs
            look="segmented"
            className="max-w-full flex-wrap"
            aria-label={t("admin.dashboard.tools")}
            value={list}
            onValueChange={setList}
            items={(["popular", "trending"] as const).map((v) => ({ value: v, label: t(`admin.dashboard.${v}`) }))}
          />
        }
      >
        <PanelBody data={stats} error={error} className="h-72">
          {(s) => (
            <BarList
              emptyText={t("admin.dashboard.noViews")}
              items={s[list].map((p) => {
                const views = p.views.toLocaleString();
                return {
                  key: p.slug,
                  label: p.name,
                  title: p.slug,
                  value: p.views,
                  href: ROUTES.PUBLIC.TOOL(p.slug),
                  display: list === "trending" ? `${views} · ${growth(p.growthPercent)}` : views,
                };
              })}
            />
          )}
        </PanelBody>
      </ChartCard>
      <ChartCard
        title={t("admin.dashboard.categories")}
        subtitle={stats ? t("admin.dashboard.popularSub", { days: stats.days }) : undefined}
        table={
          stats
            ? {
                columns: [t("admin.chart.category"), t("admin.chart.views")],
                rows: stats.categories.map((c) => [categoryName(c.categorySlug), c.views]),
              }
            : undefined
        }
      >
        <PanelBody data={stats} error={error} className="h-72">
          {(s) => (
            <BarList
              emptyText={t("admin.dashboard.noViews")}
              items={s.categories.slice(0, 8).map((c) => ({ key: c.categorySlug, label: categoryName(c.categorySlug), value: c.views }))}
            />
          )}
        </PanelBody>
      </ChartCard>
    </>
  );
}
