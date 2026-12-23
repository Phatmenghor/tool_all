"use client";

import { Check, Loader2 } from "lucide-react";

import { fileExtLabel, fileKind } from "@/components/tools/file-kind";
import { AppProgress } from "@/components/custom/app-progress";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

export interface PreviewStep {
  label: string;
  status: "active" | "done";
  /** 0–100 when the step can measure itself (download, drawing pages); otherwise the bar runs indeterminate. */
  pct?: number;
}

/**
 * Loading state of the file preview: the file's type tile, what is happening right now, a progress bar
 * (real percent when known) and the list of steps so far. Every step is a real one, never a fake timer.
 */
export function PreviewLoader({ filename, steps }: { filename: string; steps: PreviewStep[] }) {
  const { t } = useOptionalI18n();
  const kind = fileKind(filename);
  const ext = fileExtLabel(filename);
  const active = steps.find((s) => s.status === "active");
  const pct = active?.pct;

  return (
    <div
      className="flex min-h-[50dvh] flex-1 flex-col items-center justify-center gap-6 px-4 py-10"
      role="status"
      aria-live="polite"
      data-testid="preview-loader"
    >
      <style>{`@keyframes preview-indeterminate{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>

      <div className="relative">
        <span
          className="absolute -inset-3 rounded-[1.75rem] bg-primary/10 [animation-duration:2.2s] motion-safe:animate-ping"
          aria-hidden="true"
        />
        <div
          className={cn(
            "relative flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-3xl bg-card shadow-sm ring-1 ring-inset",
            kind.tone,
          )}
          aria-hidden="true"
        >
          <kind.Icon className="h-8 w-8" strokeWidth={1.6} />
          {ext && <span className="text-[10px] font-bold leading-none tracking-wide">{ext}</span>}
        </div>
      </div>

      <div className="max-w-xs space-y-1 text-center">
        <p className="text-sm font-semibold text-foreground" data-testid="preview-loader-label">
          {active?.label ?? t("toolAssist.preparing")}
          {pct != null ? <span className="ml-1.5 tabular-nums text-muted-foreground">{Math.round(pct)}%</span> : null}
        </p>
        <p className="truncate text-xs text-muted-foreground" title={filename}>
          {filename}
        </p>
      </div>

      <AppProgress
        className="h-1.5 max-w-xs"
        aria-label={active?.label ?? t("toolAssist.preparing")}
        value={pct != null ? Math.round(pct) : undefined}
        indeterminate={pct == null}
      />

      {steps.length > 1 && (
        <ol className="w-full max-w-xs space-y-1.5 text-xs" data-testid="preview-steps">
          {steps.map((s, i) => (
            <li
              key={i}
              className={cn("flex items-center gap-2", s.status === "done" ? "text-muted-foreground" : "font-medium text-foreground")}
            >
              {s.status === "done" ? (
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Check className="h-2.5 w-2.5" strokeWidth={3} />
                </span>
              ) : (
                <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
              )}
              <span>{s.label}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
