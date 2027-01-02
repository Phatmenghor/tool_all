/* Ranked horizontal bars (label, bar, value). Hover shows the exact value; long labels truncate with a title. */
"use client";

import { ReactNode } from "react";
import { AppLink } from "@/components/custom/app-link";
import { useOptionalI18n } from "@/context/i18n-provider";

/** One row of a BarList. */
export interface BarListItem {
  key: string;
  label: ReactNode;
  title?: string;
  value: number;
  display?: string;
  color?: string;
  href?: string;
}

/** Ranked horizontal bar list. */
export function BarList({ items, emptyText, max: forcedMax }: { items: BarListItem[]; emptyText?: string; max?: number }) {
  const { t } = useOptionalI18n();
  if (!items.length) return <p className="py-8 text-center text-sm text-muted-foreground">{emptyText ?? t("admin.chart.nothingYet")}</p>;
  const max = Math.max(1, forcedMax ?? Math.max(...items.map((i) => i.value)));
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.key} className="group" title={`${i.title ?? (typeof i.label === "string" ? i.label : i.key)}: ${i.display ?? i.value}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            {i.href ? (
              <AppLink href={i.href} className="min-w-0 truncate text-foreground hover:text-primary hover:underline">
                {i.label}
              </AppLink>
            ) : (
              <span className="min-w-0 truncate text-foreground">{i.label}</span>
            )}
            <span className="shrink-0 tabular-nums text-muted-foreground group-hover:text-foreground">
              {i.display ?? i.value.toLocaleString()}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted">
            <div
              className="h-2 rounded-full transition-[width] duration-200"
              style={{ width: `${i.value > 0 ? Math.max(2, (i.value / max) * 100) : 0}%`, background: i.color ?? "var(--viz-1)" }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
