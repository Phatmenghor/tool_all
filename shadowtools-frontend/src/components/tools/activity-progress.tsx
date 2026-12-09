"use client";

import { CheckCircle2, Clock, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppProgress } from "@/components/custom";
import { clampPercent } from "@/lib/progress";
import { cn } from "@/lib/utils";

export interface ActivityProgressProps {
  label: string;
  detail?: string;
  percent: number;
  /** Total bytes being transferred: adds "12.4 MB of 80 MB · 3.1 MB/s · about 18 s left" under the bar. */
  totalBytes?: number;
  className?: string;
}

const mb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const secs = (s: number) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);

/**
 * Shared 1%–100% progress readout for uploads, processing, previews, ZIP creation and downloads. It always shows how
 * long the step has been running, and for transfers (totalBytes) how much is done, the speed and the time left.
 */
export function ActivityProgress({ label, detail, percent, totalBytes, className }: ActivityProgressProps) {
  const pct = clampPercent(percent, 1, 100);
  const done = pct >= 100;
  const startRef = useRef(Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (done) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [done]);

  const elapsed = (now - startRef.current) / 1000;
  let transfer: string | null = null;
  if (totalBytes && totalBytes > 0 && !done) {
    const sent = (totalBytes * pct) / 100;
    const rate = elapsed > 0.5 ? sent / elapsed : 0;
    const left = rate > 0 ? (totalBytes - sent) / rate : null;
    transfer = [`${mb(sent)} / ${mb(totalBytes)}`, rate > 0 ? `${mb(rate)}/s` : null, left !== null && pct > 2 ? `~${secs(left)}` : null]
      .filter(Boolean).join(" · ");
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("space-y-2 rounded-2xl border border-border/60 bg-muted/30 px-3.5 py-3 sm:px-4", className)}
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
        <span className="shrink-0 font-semibold tabular-nums text-primary">{pct}%</span>
      </div>
      <AppProgress value={pct} aria-label={label} className="h-2" />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-muted-foreground sm:text-xs">
        <span className="min-w-0 break-words tabular-nums">{transfer ?? detail ?? ""}</span>
        {elapsed >= 1 && (
          <span className="inline-flex shrink-0 items-center gap-1 tabular-nums" aria-label={`Elapsed ${secs(elapsed)}`}>
            <Clock className="h-3 w-3" aria-hidden="true" /> {secs(elapsed)}
          </span>
        )}
      </div>
      {transfer && detail && <p className="text-[11px] leading-relaxed text-muted-foreground">{detail}</p>}
    </div>
  );
}
