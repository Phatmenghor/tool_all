"use client";

/* Run bar at the bottom of the input pane. */
import { RefreshCw, RotateCcw, Sparkles, X } from "lucide-react";
import { AppButton } from "@/components/custom";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { LayoutProps } from "../lib/types";

/** Bottom of the input pane: the reason the tool cannot run yet, Clear, and Run (or Regenerate for random tools). Live tools only get Clear. */
export function RunBar({ shape, session, runner, extra }: Pick<LayoutProps, "shape" | "session" | "runner"> & { extra?: React.ReactNode }) {
  const { t } = useOptionalI18n();
  const showRun = !shape.live || shape.regenerate;
  const hasInput = Boolean(session.text) || session.files.length > 0 || shape.inputs.some((i) => session.inputText(i.id));
  return (
    <div className="shrink-0 space-y-2 border-t border-border/60 bg-muted/20 px-3 py-2" data-testid="run-bar">
      {runner.running && !shape.live && (
        <ActivityProgress label={t("workspace.processing")} detail={runner.detail ?? undefined} percent={runner.progress} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground" aria-live="polite" data-testid="submit-hint">
          {!runner.running && runner.reason ? runner.reason : ""}
        </p>
        <div className="flex shrink-0 items-center gap-2">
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
          {runner.running && !shape.live ? (
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<X className="h-3.5 w-3.5" />}
              onClick={runner.cancel}
              data-testid="workspace-cancel"
            >
              {t("studio.cancel")}
            </AppButton>
          ) : (
            showRun && (
              <AppButton
                type="button"
                size="sm"
                disabled={Boolean(runner.reason) || runner.tooLong}
                leftIcon={shape.regenerate ? <RefreshCw className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                onClick={runner.run}
                data-testid="workspace-run"
              >
                {shape.regenerate
                  ? t("studio.regenerate")
                  : session.files.length > 1
                    ? `${t("workspace.run")} (${session.files.length})`
                    : t("workspace.run")}
              </AppButton>
            )
          )}
        </div>
      </div>
    </div>
  );
}
