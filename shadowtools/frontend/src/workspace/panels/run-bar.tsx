"use client";

/* Run bar at the bottom of the input pane. */
import { RefreshCw, RotateCcw, Sparkles, X } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { AppButton } from "@/components/custom";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { LayoutProps } from "../lib/types";

/** The "why Run is disabled" prompt stays out of sight on an untouched form (screen readers still get it); it shows once the user typed, changed an option or tried to run. */
export function shouldShowRunHint(s: { attempted: boolean; hasInput: boolean; changedCount: number }): boolean {
  return s.attempted || s.hasInput || s.changedCount > 0;
}

/** Bottom of the input pane: the reason the tool cannot run yet, Clear, and Run (or Regenerate for random tools). Live tools only get Clear. */
export function RunBar({ shape, session, runner, extra }: Pick<LayoutProps, "shape" | "session" | "runner"> & { extra?: React.ReactNode }) {
  const { t } = useOptionalI18n();
  const hintId = useId();
  const reason = runner.reason ?? (runner.tooLong ? t("studio.textTooLong") : null);
  const cancelling = runner.running && !shape.live;
  const showRun = !shape.live || shape.regenerate;
  const hasInput = Boolean(session.text) || session.files.length > 0 || shape.inputs.some((i) => session.inputText(i.id));
  const [attempted, setAttempted] = useState(false);
  const revealed = shouldShowRunHint({ attempted, hasInput, changedCount: session.changedCount });
  return (
    <div className="shrink-0 space-y-2 border-t border-border bg-card px-3 py-2" data-testid="run-bar">
      {runner.running && !shape.live && (
        <ActivityProgress label={t("workspace.processing")} detail={runner.detail ?? undefined} percent={runner.progress} />
      )}
      <p id={hintId} className={cn("break-words text-xs text-muted-foreground empty:m-0 empty:h-0", !revealed && "sr-only")} aria-live="polite" data-testid="submit-hint">
        {!runner.running && reason}
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {extra}
        <AppButton
          type="button"
          size="sm"
          variant="ghost"
          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          onClick={session.resetAll}
          disabled={!hasInput && session.changedCount === 0}
          data-testid="workspace-clear"
        >
          {t("workspace.clear")}
        </AppButton>
        {showRun && (
          <AppButton
            type="button"
            size="sm"
            variant={cancelling ? "outline" : "default"}
            aria-describedby={reason && !cancelling ? hintId : undefined}
            aria-disabled={!cancelling && Boolean(reason)}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            leftIcon={cancelling ? <X /> : shape.regenerate ? <RefreshCw /> : <Sparkles />}
            onClick={() => {
              if (cancelling) runner.cancel();
              else if (!reason) runner.run();
              else setAttempted(true);
            }}
            data-testid={cancelling ? "workspace-cancel" : "workspace-run"}
          >
            {cancelling
              ? t("studio.cancel")
              : shape.regenerate
                ? t("studio.regenerate")
                : session.files.length > 1
                  ? `${t("workspace.run")} (${session.files.length})`
                  : t("workspace.run")}
          </AppButton>
        )}
      </div>
    </div>
  );
}
