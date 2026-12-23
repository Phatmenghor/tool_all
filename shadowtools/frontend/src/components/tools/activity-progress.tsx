"use client";

/** Activity progress component (tools area). */
import { CheckCircle2, Clock, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppProgress } from "@/components/custom";
import { clampPercent } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

export interface ActivityProgressProps {
  label: string;
  detail?: string;
  percent: number;
  /** Total bytes being transferred: adds "12.4 MB of 80 MB · 3.1 MB/s · about 18 s left" under the bar. */
  totalBytes?: number;
  className?: string;
}

const mb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
type T = (key: string, vars?: Record<string, string | number>) => string;

/** 75 -> "1 min 15 s" in the current language. */
const secs = (s: number, t: T) =>
  s < 60
    ? t("toolAssist.secs", { s: Math.max(1, Math.round(s)) })
    : t("toolAssist.minSecs", { m: Math.floor(s / 60), s: Math.round(s % 60) });

/**
 * Shared 1%–100% progress readout for uploads, processing, previews, ZIP creation and downloads. It always shows how
 * long the step has been running, and for transfers (totalBytes) how much is done, the speed and the time left.
 */
export function ActivityProgress({ label, detail, percent, totalBytes, className }: ActivityProgressProps) {
  const { t } = useOptionalI18n();
  const pct = clampPercent(percent, 1, 100);
  const done = pct >= 100;
  const startRef = useRef(Date.now());
  const [now, setNow] = useState(() => Date.now());
  const hasTransfer = Boolean(totalBytes && totalBytes > 0);

  useEffect(() => {
    if (done) return;
    const id = window.setInterval(() => setNow(Date.now()), hasTransfer ? 500 : 1000);
    return () => window.clearInterval(id);
  }, [done, hasTransfer]);

  const elapsed = (now - startRef.current) / 1000;
  let transfer: string | null = null;
  if (totalBytes && totalBytes > 0 && !done) {
    const sent = (totalBytes * pct) / 100;
    const rate = elapsed > 0.5 ? sent / elapsed : 0;
    const left = rate > 0 ? (totalBytes - sent) / rate : null;
    transfer = [`${mb(sent)} / ${mb(totalBytes)}`, rate > 0 ? `${mb(rate)}/s` : null, left !== null && pct > 2 ? `~${secs(left, t)}` : null]
      .filter(Boolean)
      .join(" · ");
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "space-y-2 rounded-2xl border border-border/60 bg-muted/30 px-3.5 py-3 duration-150 animate-in fade-in-0 sm:px-4",
        className,
      )}
      data-testid="activity-progress"
    >
      <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
        <span className="inline-flex min-w-0 items-center gap-2 font-medium text-foreground">
          {done ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
          )}
          <span className="truncate">{label}</span>
        </span>
        <div className="flex shrink-0 items-center gap-2.5">
          {elapsed >= 1 && (
            <span
              className="inline-flex items-center gap-1 text-[11px] tabular-nums text-muted-foreground"
              aria-label={t("toolAssist.elapsed", { time: secs(elapsed, t) })}
            >
              <Clock className="h-3 w-3" aria-hidden="true" /> {secs(elapsed, t)}
            </span>
          )}
          <span className="font-semibold tabular-nums text-primary">{pct}%</span>
        </div>
      </div>
      <AppProgress value={pct} aria-label={label} className="h-2" />
      {(transfer || detail) && (
        <p className="min-w-0 truncate text-[11px] tabular-nums text-muted-foreground sm:text-xs" data-testid="activity-progress-detail">
          {transfer && detail ? `${transfer} · ${detail}` : (transfer ?? detail)}
        </p>
      )}
    </div>
  );
}
