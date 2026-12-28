"use client";

/* Input pane for Nginx log analyzers: local file picker (up to 200 MB, .log / .txt / .gz, read in browser only) plus pasted log editor. */
import { useRef } from "react";
import { FileUp, X } from "lucide-react";
import { AppButton, AppFileInput, AppIconButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { formatBytes, MAX_LOG_BYTES, MAX_LOG_MB } from "@/tools/client/nginx/logs/engine";
import { MAX_TEXT } from "../../../hooks/use-tool-runner";
import type { LayoutProps } from "../../../lib/types";
import { InputEditor } from "../../../panels/input-editor";

/** Local-only log file picker paired with the pasted log text editor. */
export function LogInput(props: LayoutProps) {
  const { shape, session, runner, onSample } = props;
  const { t } = useOptionalI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);

  const file = session.files[0] ?? null;
  const tooBig = Boolean(file && file.size > MAX_LOG_BYTES);
  const spec = shape.inputs[0];
  const inputId = spec?.id ?? "text";
  const defaultSample = spec?.kind === "field" ? spec.field.default : undefined;
  const disabled = runner.running && !shape.live;

  const onFiles = (files: File[]) => {
    const picked = files[0];
    if (picked) session.setFiles([picked]);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2 border-b border-border/60 bg-muted/20 px-3 py-2.5" data-testid="nginx-log-file-bar">
        <div className="flex flex-wrap items-center gap-2">
          <AppButton
            ref={openRef}
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => fileRef.current?.click()}
            data-testid="nginx-log-open-file"
          >
            <FileUp aria-hidden="true" />
            {t("studio.scan.openLog")}
          </AppButton>

          {file ? (
            <div className="flex min-w-0 flex-1 basis-40 items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-1 text-xs">
              <span className="min-w-0 truncate font-mono" title={file.name}>
                {file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span>
              </span>
              <AppIconButton
                label={t("studio.scan.removeLog")}
                disabled={disabled}
                onClick={() => {
                  session.setFiles([]);
                  openRef.current?.focus();
                }}
                data-testid="nginx-log-remove-file"
              >
                <X className="size-4" aria-hidden="true" />
              </AppIconButton>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t("studio.scan.logHint", { mb: MAX_LOG_MB })}</p>
          )}
        </div>

        {tooBig && (
          <p role="alert" className="text-xs font-medium text-destructive" data-testid="nginx-log-too-big">
            {t("studio.scan.logTooBig", { mb: MAX_LOG_MB })}
          </p>
        )}
        {file && <p className="text-xs text-muted-foreground">{t("studio.scan.pasteIgnored")}</p>}

        <AppFileInput
          ref={fileRef}
          className="hidden"
          accept=".log,.txt,.gz,text/plain,application/gzip,application/x-gzip"
          onFiles={onFiles}
        />
      </div>

      <div className="min-h-[7rem] flex-1">
        <InputEditor
          id={inputId.replace(/[^a-z0-9-]/gi, "-")}
          label={t("studio.scan.logText")}
          value={session.inputText(inputId)}
          onChange={(v) => session.setInputText(inputId, v)}
          language="text"
          onSample={onSample ?? undefined}
          sample={typeof defaultSample === "string" ? defaultSample : undefined}
          maxChars={MAX_TEXT}
          disabled={disabled || Boolean(file)}
          hideUpload
        />
      </div>
    </div>
  );
}
