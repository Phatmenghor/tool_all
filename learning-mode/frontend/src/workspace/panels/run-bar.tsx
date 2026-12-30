"use client";

/* Run bar at the bottom of the input pane. */
import { Check, Copy, RefreshCw, RotateCcw, Sparkles, X } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { AppButton, AppIconButton } from "@/components/custom";
import { copyText } from "@/components/shared/common/copy-text";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { useOptionalI18n } from "@/context/i18n-provider";
import { MOBILE_QUERY, useMediaQuery } from "../hooks/use-media-query";
import type { LayoutProps } from "../lib/types";

/** The "why Run is disabled" prompt stays out of sight on an untouched form (screen readers still get it); it shows once the user typed, changed an option or tried to run. */
export function shouldShowRunHint(s: { attempted: boolean; hasInput: boolean; changedCount: number }): boolean {
  return s.attempted || s.hasInput || s.changedCount > 0;
}

/** Phone: the main action fills the bottom row (54px high, 16px corners). Shared with the PDF workspace. */
export const PHONE_PRIMARY_ACTION =
  "max-md:h-auto max-md:min-h-[var(--control-lg)] coarse:max-md:min-h-[var(--control-lg)] max-md:min-w-0 max-md:flex-1 max-md:whitespace-normal max-md:rounded-[var(--r-control-lg)] max-md:text-base";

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
  const phone = useMediaQuery(MOBILE_QUERY);
  const [copied, setCopied] = useState(false);
  const result = runner.output?.text || (runner.output?.json ? JSON.stringify(runner.output.json, null, 2) : "");
  const copy = async () => {
    if (!(await copyText(result))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="shrink-0 space-y-2 border-t border-border bg-toolbar px-3 py-2" data-testid="run-bar">
      {runner.running && !shape.live && (
        <ActivityProgress label={t("workspace.processing")} detail={runner.detail ?? undefined} percent={runner.progress} />
      )}
      <p
        id={hintId}
        className={cn("break-words text-xs text-muted-foreground empty:m-0 empty:h-0", !revealed && "sr-only")}
        aria-live="polite"
        data-testid="submit-hint"
      >
        {!runner.running && reason}
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2 max-md:flex-nowrap">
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
            className={cn("aria-disabled:cursor-not-allowed aria-disabled:opacity-50", PHONE_PRIMARY_ACTION)}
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
        {showRun && phone && result && (
          <AppIconButton
            label={copied ? t("workspace.copied") : t("workspace.copy")}
            variant="outline"
            className="h-[var(--control-lg)] w-[var(--control-lg)] shrink-0 rounded-[var(--r-control-lg)]"
            onClick={() => void copy()}
            data-testid="run-bar-copy"
          >
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          </AppIconButton>
        )}
      </div>
    </div>
  );
}
