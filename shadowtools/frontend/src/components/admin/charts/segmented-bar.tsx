"use client";

/* Part-of-whole bar: proportional segments with 2px gaps and a legend carrying label, count and share. */
import { LucideIcon } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";

export interface Segment {
  key: string;
  label: string;
  value: number;
  color: string;
  icon?: LucideIcon;
}

export function SegmentedBar({ segments, emptyText }: { segments: Segment[]; emptyText?: string }) {
  const { t } = useOptionalI18n();
  const total = segments.reduce((a, s) => a + s.value, 0);
  return (
    <div className="space-y-3">
      {total === 0 ? (
        <div className="flex h-3 items-center justify-center rounded-full bg-muted" />
      ) : (
        <div
          className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full"
          role="img"
          aria-label={segments.map((s) => `${s.label} ${s.value}`).join(", ")}
        >
          {segments
            .filter((s) => s.value > 0)
            .map((s) => (
              <div
                key={s.key}
                className="h-full first:rounded-l-full last:rounded-r-full"
                style={{ width: `${(s.value / total) * 100}%`, background: s.color }}
                title={`${s.label}: ${s.value}`}
              />
            ))}
        </div>
      )}
      {total === 0 && <p className="text-center text-xs text-muted-foreground">{emptyText ?? t("admin.chart.nothingYet")}</p>}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
              {s.icon && <s.icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span className="truncate">{s.label}</span>
            </span>
            <span className="shrink-0 tabular-nums text-foreground">
              {s.value}
              {total > 0 && <span className="ml-1 text-xs text-muted-foreground">{Math.round((s.value / total) * 100)}%</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
