"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import { AppProgress } from "@/components/custom";
import { clampPercent } from "@/lib/progress";
import { cn } from "@/lib/utils";

export interface ActivityProgressProps {
  label: string;
  detail?: string;
  percent: number;
  className?: string;
}

/**
 * Shared iOS-native 1%–100% progress readout for uploads, processing, previews, ZIP creation, and downloads.
 */
export function ActivityProgress({ label, detail, percent, className }: ActivityProgressProps) {
  const pct = clampPercent(percent, 1, 100);
  const done = pct >= 100;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "space-y-2 rounded-2xl border border-border/60 bg-muted/30 px-4 py-3",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="inline-flex min-w-0 items-center gap-2 font-medium text-foreground">
          {done ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" aria-hidden="true" />
          )}
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 font-semibold tabular-nums text-primary">{pct}%</span>
      </div>
      <AppProgress value={pct} aria-label={label} className="h-2" />
      {detail && <p className="text-[11px] leading-relaxed text-muted-foreground">{detail}</p>}
    </div>
  );
}
