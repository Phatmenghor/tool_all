"use client";

/* Status bar content for the workspace. */
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { jsonErrorLine } from "../lib/json-views";
import { formatBytes } from "@/components/tools/file-dropzone";
import type { LayoutProps } from "../lib/types";

/** Announces run milestones independently of the visible status and metrics. */
export function RunStatusAnnouncement({
  running,
  failed,
  completed,
  automatic = false,
}: {
  running: boolean;
  failed: boolean;
  completed: boolean;
  automatic?: boolean;
}) {
  const { t } = useOptionalI18n();
  const message = running
    ? automatic
      ? ""
      : t("workspace.processing")
    : failed
      ? t("studio.status.error")
      : completed && !automatic
        ? t("studio.status.done")
        : "";
  return (
    <span role="status" aria-atomic="true" className="sr-only">
      {message}
    </span>
  );
}

const byteLength = (s: string) => new TextEncoder().encode(s).length;

/** The status bar: what the input is, how big, and how the run went. */
export function StatusContent({ shape, session, runner }: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const formatNumber = (n: number) => n.toLocaleString(locale === "kh" ? "km-KH" : "en-US");
  const first = shape.inputs[0];
  const input = first ? session.inputText(first.id) : "";
  const json = shape.inputLanguage === "json" && first && input.trim() ? jsonErrorLine(input) : undefined;
  const files = session.files;
  const out = runner.output;
  const outSize = out?.file
    ? out.file.content instanceof Blob
      ? out.file.content.size
      : undefined
    : out?.text !== undefined
      ? byteLength(out.text)
      : undefined;

  return (
    <>
      <RunStatusAnnouncement
        running={runner.running}
        failed={Boolean(runner.error)}
        completed={Boolean(out) && !runner.stale}
        automatic={shape.live && !shape.regenerate}
      />
      {runner.running ? (
        <span className="inline-flex items-center gap-1.5 text-primary" data-testid="status-running">
          <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {runner.detail ?? t("workspace.processing")}
          {!shape.live && <span className="tabular-nums">{Math.round(runner.progress)}%</span>}
        </span>
      ) : runner.error ? (
        <span className="inline-flex items-center gap-1.5 text-destructive" data-testid="status-error">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          {t("studio.status.error")}
        </span>
      ) : json === null ? (
        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400" data-testid="status-valid">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t("studio.status.validJson")}
        </span>
      ) : json ? (
        <span className="inline-flex items-center gap-1.5 text-destructive" data-testid="status-invalid">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          {t("studio.status.invalidJson")}
        </span>
      ) : out ? (
        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400" data-testid="status-done">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t("studio.status.done")}
        </span>
      ) : (
        <span>{t("studio.status.ready")}</span>
      )}
      {first && input && (
        <span className="tabular-nums" data-testid="status-input-size">
          {t("studio.status.input")}: {formatNumber(input.length)} {t("studio.status.chars")} · {formatNumber(input.split("\n").length)}{" "}
          {t("studio.status.lines")}
        </span>
      )}
      {files.length > 0 && (
        <span className="tabular-nums">
          {files.length} {t("studio.status.files")} · {formatBytes(files.reduce((n, f) => n + f.size, 0))}
        </span>
      )}
      <span className="ml-auto flex items-center gap-3 tabular-nums">
        {outSize !== undefined && (
          <span data-testid="status-output-size">
            {t("studio.status.output")}: {formatBytes(outSize)}
          </span>
        )}
        {runner.doneSec && out && !runner.running && <span data-testid="status-time">{runner.doneSec}s</span>}
      </span>
    </>
  );
}
