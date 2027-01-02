/* Dashboard title with the one set of controls: test records, window, automatic refresh and refresh now. */
"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { AppButton, AppSwitch, AppTabs } from "@/components/custom";
import { AppCheckbox } from "@/components/custom/app-checkbox";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

export const WINDOWS = [7, 30, 90] as const;

// ticks by itself, so the rest of the dashboard is not redrawn every second
function UpdatedAgo({ at }: { at: number | null }) {
  const { t } = useOptionalI18n();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (at === null) return <span>{t("admin.dashboard.notUpdated")}</span>;
  const seconds = Math.max(0, Math.floor((now - at) / 1000));
  return (
    <span data-testid="updated-ago">
      {seconds < 60
        ? t("admin.dashboard.updatedSeconds", { count: seconds })
        : t("admin.dashboard.updatedMinutes", { count: Math.floor(seconds / 60) })}
    </span>
  );
}

const CHIP =
  "inline-flex min-h-[var(--control-md)] cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm font-medium coarse:min-h-[var(--touch-target)]";

export function DashboardToolbar({
  days,
  onDaysChange,
  includeTest,
  onIncludeTestChange,
  paused,
  onPausedChange,
  busy,
  updatedAt,
  onRefresh,
}: {
  days: number;
  onDaysChange: (days: number) => void;
  includeTest: boolean;
  onIncludeTestChange: (include: boolean) => void;
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
  busy: boolean;
  updatedAt: number | null;
  onRefresh: () => void;
}) {
  const { t } = useOptionalI18n();
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="title-page">{t("admin.dashboard.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("admin.dashboard.subtitle")} · <UpdatedAgo at={updatedAt} />
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className={CHIP}>
          <AppCheckbox
            checked={includeTest}
            onCheckedChange={(c) => onIncludeTestChange(c === true)}
            aria-label={t("admin.dashboard.includeTest")}
          />
          {t("admin.dashboard.includeTest")}
        </label>
        <AppTabs
          look="segmented"
          aria-label={t("admin.dashboard.window")}
          value={String(days)}
          onValueChange={(v) => onDaysChange(Number(v))}
          items={WINDOWS.map((w) => ({ value: String(w), label: t("admin.dashboard.daysShort", { count: w }) }))}
        />
        <label className={CHIP}>
          <AppSwitch checked={!paused} onCheckedChange={(on) => onPausedChange(!on)} aria-label={t("admin.dashboard.live")} />
          {t(paused ? "admin.dashboard.paused" : "admin.dashboard.live")}
        </label>
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={busy}
          leftIcon={<RefreshCw className={cn("h-4 w-4", busy && "motion-safe:animate-spin")} aria-hidden="true" />}
        >
          {t("admin.dashboard.refresh")}
        </AppButton>
      </div>
    </div>
  );
}
