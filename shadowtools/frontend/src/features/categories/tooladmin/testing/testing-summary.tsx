/* Clickable counters, three progress bars and the quick filters above the tools table. */
"use client";

import { AppButton, AppProgress, AppSkeleton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { QUICK_FILTERS, type TestingStats } from "./testing.model";

/** Filter fields a counter sets (the others are cleared first). */
export type CounterFilter = Partial<Record<"quickFilter" | "automatedStatus" | "manualStatus", string>>;

export const COUNTERS: [keyof TestingStats, CounterFilter][] = [
  ["total", { quickFilter: "ALL" }],
  ["automatedPassed", { automatedStatus: "PASSED" }],
  ["automatedFailed", { automatedStatus: "FAILED" }],
  ["manualPassed", { manualStatus: "PASSED" }],
  ["manualFailed", { manualStatus: "FAILED" }],
  ["manualPending", { manualStatus: "NOT_TESTED" }],
  ["inProgress", { manualStatus: "IN_PROGRESS" }],
  ["retestRequired", { quickFilter: "RETEST_REQUIRED" }],
  ["blocked", { quickFilter: "BLOCKED" }],
  ["fullyVerified", { quickFilter: "FULLY_VERIFIED" }],
  ["remaining", { quickFilter: "NEED_MY_REVIEW" }],
];

export function TestingSummary({
  stats,
  loading,
  error,
  quickFilter,
  onFilter,
  onRetry,
}: {
  stats: TestingStats | null;
  loading: boolean;
  error: string | null;
  quickFilter: string;
  onFilter: (filter: CounterFilter) => void;
  onRetry: () => void;
}) {
  const { t } = useOptionalI18n();
  return (
    <section aria-label={t("admin.testing.summary")} className="space-y-3 rounded-2xl border border-border/80 bg-card p-3">
      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          {error}
          <AppButton variant="outline" size="sm" onClick={onRetry}>
            {t("common.retry")}
          </AppButton>
        </div>
      ) : !stats ? (
        loading && <AppSkeleton className="h-24 rounded-xl" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-11">
            {COUNTERS.map(([key, filter]) => (
              <AppButton
                key={key}
                bare
                data-testid={`counter-${key}`}
                onClick={() => onFilter(filter)}
                className="flex flex-col items-start rounded-xl border border-border/70 bg-muted/25 px-3 py-2 text-left hover:bg-muted"
              >
                <span className="text-xs text-muted-foreground">{t(`admin.testing.counter.${key}`)}</span>
                <span className="text-lg font-medium tabular-nums">{stats[key]}</span>
              </AppButton>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {(["automatedPercent", "manualPercent", "overallPercent"] as const).map((key) => {
              const value = Math.round(stats[key] * 10) / 10;
              return (
                <div key={key} className="space-y-1">
                  <div className="flex justify-between gap-2 text-xs text-muted-foreground">
                    <span>{t(`admin.testing.progress.${key}`)}</span>
                    <span className="tabular-nums">{value}%</span>
                  </div>
                  <AppProgress value={value} aria-label={t(`admin.testing.progress.${key}`)} />
                </div>
              );
            })}
          </div>
        </>
      )}
      <div role="group" aria-label={t("admin.testing.quickFilters")} className="flex flex-wrap gap-1.5">
        {QUICK_FILTERS.map((q) => (
          <AppButton
            key={q}
            size="sm"
            variant={quickFilter === q ? "default" : "outline"}
            aria-pressed={quickFilter === q}
            className="rounded-full"
            onClick={() => onFilter({ quickFilter: q })}
          >
            {t(`admin.testing.quick.${q}`)}
          </AppButton>
        ))}
      </div>
    </section>
  );
}
