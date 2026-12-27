"use client";

/* Card around a chart: title, subtitle, optional legend and a Chart/Table switch (the table is the accessible view). */
import { AppTable, AppTableBody, AppTableCell, AppTableHead, AppTableHeaderCell, AppTableRow, AppButton } from "@/components/custom";
import { ReactNode, useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

export interface ChartTable {
  columns: string[];
  rows: (string | number)[][];
}

export interface LegendItem {
  label: string;
  color: string;
  value?: string | number;
}

function ChartLegend({ items, className }: { items: LegendItem[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} aria-hidden="true" />
          {i.label}
          {i.value !== undefined && <span className="font-medium tabular-nums text-foreground">{i.value}</span>}
        </li>
      ))}
    </ul>
  );
}

export function ChartCard({
  title,
  subtitle,
  legend,
  table,
  action,
  className,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  legend?: LegendItem[];
  table?: ChartTable;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useOptionalI18n();
  const [view, setView] = useState<"chart" | "table">("chart");
  const switchLabel = view === "chart" ? t("admin.chart.showTable") : t("admin.chart.showChart");
  return (
    <section className={cn("shadow-2xs flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 sm:p-5", className)}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 title={title} className="truncate text-sm font-semibold text-foreground sm:text-base">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {action}
          {table && (
            <AppButton
              bare
              type="button"
              onClick={() => setView(view === "chart" ? "table" : "chart")}
              className="inline-flex h-[var(--control-sm)] w-[var(--control-sm)] items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)]"
              title={switchLabel}
              aria-label={switchLabel}
            >
              {view === "chart" ? <Table2 className="h-4 w-4" /> : <BarChart3 className="h-4 w-4" />}
            </AppButton>
          )}
        </div>
      </header>
      {legend && legend.length > 1 && view === "chart" && <ChartLegend items={legend} className="mb-3" />}
      <div className="min-w-0 flex-1">
        {view === "table" && table ? (
          <div className="max-h-72 overflow-auto rounded-lg border border-border">
            <AppTable className="w-full text-sm">
              <AppTableHead className="sticky top-0 bg-muted/80 backdrop-blur">
                <AppTableRow>
                  {table.columns.map((c, i) => (
                    <AppTableHeaderCell
                      key={c}
                      className={cn("px-3 py-2 text-xs font-medium text-muted-foreground", i === 0 ? "text-left" : "text-right")}
                    >
                      {c}
                    </AppTableHeaderCell>
                  ))}
                </AppTableRow>
              </AppTableHead>
              <AppTableBody>
                {table.rows.map((r, ri) => (
                  <AppTableRow key={ri} className="border-t border-border">
                    {r.map((v, i) => (
                      <AppTableCell key={i} className={cn("px-3 py-1.5", i === 0 ? "text-left" : "text-right tabular-nums")}>
                        {v}
                      </AppTableCell>
                    ))}
                  </AppTableRow>
                ))}
              </AppTableBody>
            </AppTable>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}
