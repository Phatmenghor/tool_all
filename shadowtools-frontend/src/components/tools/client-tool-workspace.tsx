"use client";

import { saveBlobAs } from "@/lib/download";
import { useScrollToResult } from "@/hooks/use-scroll-to-result";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Copy, Download, FileIcon, Play, RotateCcw, Sparkles } from "lucide-react";
import { TextArea } from "@/components/admin/entity-fields";
import { AppAlert, AppAlertTitle, AppButton, AppCard } from "@/components/custom";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { FileDropzone, formatBytes } from "@/components/tools/file-dropzone";
import { OptionsForm, OptionValues, defaultsFor, validateOptions, withDefaults } from "@/components/tools/options-form";
import { KeyValueReport, reportStyleFor } from "@/components/tools/result-panel";
import { useOptionalI18n } from "@/context/i18n-provider";
import { createSmoothProgress } from "@/lib/progress";
import { loadClientTool } from "@/tools/registry";
import type { ClientTool, ClientToolOutput } from "@/tools/types";
import type { ToolDetail } from "@/types/catalog";

/** Largest text a browser-only tool accepts in its main box (it never leaves the device, so this only protects the tab). */
const MAX_TEXT = 2_000_000;
/** Local files are read in the tab; this cap keeps very large files from freezing it. */
const MAX_LOCAL_FILE_MB = 200;

function mergeDefaults(fields: ToolDetail["definition"]["options"], presetOptions?: Record<string, unknown> | null): OptionValues {
  const base = defaultsFor(fields ?? []);
  if (!presetOptions) return base;
  const merged: OptionValues = { ...base };
  for (const [k, v] of Object.entries(presetOptions)) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      merged[k] = v;
    }
  }
  return merged;
}

export function ClientToolWorkspace({ detail }: { detail: ToolDetail }) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const { tool, definition, presetOptions } = detail;
  const fields = useMemo(() => definition.options ?? [], [definition.options]);
  const engineCode = tool.engineCode || tool.slug;
  // Database-first copy (definition.workspace); the engine's built-in strings are only a fallback.
  const ws = definition.workspace;
  const inputLabel = (kh && ws?.inputLabelKh?.trim() ? ws.inputLabelKh : ws?.inputLabelEn?.trim()) || null;
  const inputPlaceholder = (kh && ws?.inputPlaceholderKh?.trim() ? ws.inputPlaceholderKh : ws?.inputPlaceholderEn?.trim()) || null;

  const [engine, setEngine] = useState<ClientTool | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [localFiles, setLocalFiles] = useState<File[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [outputFileUrl, setOutputFileUrl] = useState<string | null>(null);
  const [values, setValues] = useState<OptionValues>(() => mergeDefaults(fields, presetOptions));
  const [output, setOutput] = useState<ClientToolOutput | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const outRef = useScrollToResult<HTMLDivElement>(!!output && !running && !engine?.liveRun);
  const [runProgress, setRunProgress] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  const fileSpec = definition.files;
  const acceptList = useMemo(
    () => (engine?.fileAccept ? engine.fileAccept.split(",").map((a) => a.trim()).filter(Boolean) : (fileSpec?.accept ?? [])),
    [engine?.fileAccept, fileSpec?.accept]
  );
  const showFiles = acceptList.length > 0;
  const maxFiles = fileSpec?.max ?? 1;
  const minFiles = fileSpec?.min ?? (engine?.fileAccept ? 1 : 0);

  // Required fields (marked *) must be filled before anything runs; mirrors the server-side workspace.
  const optReason = useMemo(() => validateOptions(fields, values), [fields, values]);
  const missingFilesReason =
    showFiles && minFiles > 0 && localFiles.length < minFiles
      ? fileSpec?.label
        ? `Select ${minFiles > 1 ? `at least ${minFiles} files` : "a file"} (${fileSpec.label}).`
        : t("workspace.selectLocalFile", { accept: acceptList.join(", ") })
      : null;
  const reason = optReason ?? missingFilesReason;
  const report = output?.json ?? null;
  const reportStyle = useMemo(() => reportStyleFor(tool.slug), [tool.slug]);

  // A different tool (slug / engine) must never inherit the previous tool's input, output or options.
  useEffect(() => {
    setText("");
    setLocalFiles([]);
    setOutput(null);
    setRunError(null);
    setLoadError(null);
    setEngine(null);
    setValues(mergeDefaults(fields, presetOptions));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.slug, engineCode]);

  useEffect(() => {
    let cancelled = false;
    loadClientTool(engineCode)
      .then((mod) => {
        if (cancelled) return;
        if (!mod) {
          setLoadError("Client tool engine is not registered in this build.");
          return;
        }
        setEngine(mod);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Failed to load client tool engine.");
      });
    return () => {
      cancelled = true;
    };
  }, [engineCode]);

  const examples = useMemo(() => {
    const db = (ws?.examples ?? []).filter((e) => e && e.text);
    if (db.length > 0) return db.map((e) => ({ label: (kh && e.labelKh?.trim() ? e.labelKh : e.label) || e.label, text: e.text, options: e.options as Record<string, unknown> | undefined }));
    return (engine?.examples ?? []) as { label: string; text: string; options?: Record<string, unknown> }[];
  }, [ws, kh, engine]);

  const execute = useCallback(
    async (nextText: string, nextValues: OptionValues, activeEngine: ClientTool | null, filesArg?: File[]) => {
      if (!activeEngine) return;
      const invalid = validateOptions(fields, nextValues);
      if (invalid) {
        setOutput(null);
        setRunError(invalid);
        return;
      }
      setRunning(true);
      setRunError(null);
      const ctrl = createSmoothProgress((pct) => setRunProgress(pct), { start: 1, ceiling: 90, intervalMs: 60 });
      try {
        const res = await activeEngine.run({ text: nextText, options: nextValues, files: filesArg ?? localFiles });
        ctrl.finish();
        setOutput(res);
      } catch (err) {
        ctrl.stop();
        setOutput(null);
        setRunError(err instanceof Error ? err.message : "Processing failed.");
      } finally {
        setRunning(false);
      }
    },
    [fields, localFiles]
  );

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!output?.file) {
      setOutputFileUrl(null);
      return;
    }
    const blob =
      output.file.content instanceof Blob
        ? output.file.content
        : new Blob([output.file.content], { type: output.file.mime });
    const url = URL.createObjectURL(blob);
    setOutputFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [output?.file]);

  useEffect(() => {
    if (!engine?.liveRun) return;
    if ((!engine.hideTextInput && !text.trim()) || validateOptions(fields, values)) {
      setOutput(null);
      setRunError(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void execute(text, withDefaults(fields, values), engine);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [engine, fields, text, values, execute]);

  const handleCopy = async () => {
    if (!output?.text) return;
    try {
      await navigator.clipboard.writeText(output.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard permission denied */
    }
  };

  const handleDownload = async () => {
    if ((!output?.file && !output?.text) || downloading) return;
    setDownloading(true);
    const ctrl = createSmoothProgress((pct) => setDownloadProgress(pct), { start: 1, ceiling: 92, intervalMs: 40 });
    try {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
      ctrl.finish();
      const blob =
        output.file?.content instanceof Blob
          ? output.file.content
          : new Blob([output.file?.content ?? output.text ?? ""], { type: output.file?.mime ?? "text/plain;charset=utf-8" });
      saveBlobAs(blob, output.file?.name ?? engine?.downloadFilename ?? `${tool.slug}.txt`);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : "Could not save the file.");
    } finally {
      setDownloading(false);
      setDownloadProgress(0);
    }
  };

  const handleFiles = (list: File[]) => {
    setLocalFiles(list);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(list[0] ? URL.createObjectURL(list[0]) : null);
    if (list.length > 0) void execute(text, withDefaults(fields, values), engine, list);
    else setOutput(null);
  };

  const handleReset = () => {
    setText("");
    setLocalFiles([]);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setValues(mergeDefaults(fields, presetOptions));
    setOutput(null);
    setRunError(null);
  };

  if (loadError) {
    return (
      <AppAlert variant="destructive" role="alert">
        <AlertTriangle className="h-4 w-4" />
        <AppAlertTitle>{loadError}</AppAlertTitle>
      </AppAlert>
    );
  }

  const outputActions = (output?.text || output?.file) ? (
    <div className="flex items-center gap-2">
      {output?.text && (
        <AppButton
          type="button"
          size="sm"
          variant="ghost"
          leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          onClick={handleCopy}
        >
          {copied ? t("workspace.copied") : t("workspace.copy")}
        </AppButton>
      )}
      <AppButton
        type="button"
        size="sm"
        variant="soft"
        loading={downloading}
        loadingText={t("workspace.downloading")}
        leftIcon={<Download className="h-3.5 w-3.5" />}
        onClick={() => void handleDownload()}
      >
        {report ? t("workspace.downloadJson") : t("workspace.download")}
      </AppButton>
    </div>
  ) : null;

  return (
    <AppCard className="space-y-5 rounded-3xl border-border/80 p-4 shadow-2xs sm:space-y-7 sm:p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Runs locally in your browser — your data never leaves this device
        </p>
        {examples.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Examples:</span>
            {examples.map((ex) => (
              <AppButton
                key={ex.label}
                type="button"
                size="sm"
                variant="soft"
                className="h-7 rounded-full px-3 text-xs"
                onClick={() => {
                  const nextOpts = mergeDefaults(fields, { ...(presetOptions ?? {}), ...(ex.options ?? {}) });
                  setText(ex.text);
                  setValues(nextOpts);
                  void execute(ex.text, nextOpts, engine);
                }}
              >
                {ex.label}
              </AppButton>
            ))}
          </div>
        )}
      </div>

      {fields.length > 0 && <OptionsForm fields={fields} values={values} onChange={setValues} disabled={running} />}

      {showFiles && (
        <div className="space-y-3">
          <FileDropzone
            label={fileSpec?.label || t("workspace.selectLocalFile", { accept: acceptList.join(", ") })}
            accept={acceptList}
            max={maxFiles}
            files={localFiles}
            onChange={handleFiles}
            disabled={running}
            maxFileMb={MAX_LOCAL_FILE_MB}
          />
          {previewUrl && localFiles[0]?.type.startsWith("image/") && (
            <img src={previewUrl} alt={localFiles[0].name} className="max-h-[420px] rounded-2xl border bg-background object-contain" />
          )}
          {previewUrl && localFiles[0]?.type === "application/pdf" && (
            <iframe src={previewUrl} title={tool.name} className="h-[520px] w-full rounded-2xl border bg-background" />
          )}
        </div>
      )}

      {report ? (
        <div ref={outRef} className="scroll-mt-20 space-y-3" data-testid="client-report">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium">{engine?.outputLabel ?? t("workspace.output")}</h3>
            {outputActions}
          </div>
          <section aria-live="polite" aria-label="Result" className="rounded-2xl border border-border/60 bg-muted/30 p-3.5 sm:p-5">
            <KeyValueReport data={report} friendly={reportStyle.friendly} swatches={reportStyle.swatches} />
          </section>
        </div>
      ) : output?.file && !output?.text ? (
        <div ref={outRef} className="scroll-mt-20 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium">{engine?.outputLabel ?? t("workspace.output")}</h3>
            {outputActions}
          </div>
          <div className="rounded-2xl border border-border/60 bg-muted/30 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileIcon className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{output.file.name}</span>
              {output.file.content instanceof Blob && (
                <span className="text-xs text-muted-foreground">({formatBytes(output.file.content.size)})</span>
              )}
            </div>
            {outputFileUrl && output.file.mime.startsWith("image/") && (
              <img src={outputFileUrl} alt={output.file.name} className="max-h-[480px] rounded-xl border bg-background object-contain" />
            )}
            {outputFileUrl && output.file.mime === "application/pdf" && (
              <iframe src={outputFileUrl} title={output.file.name} className="h-[520px] w-full rounded-xl border bg-background" />
            )}
          </div>
        </div>
      ) : (
        <div className={engine?.hideTextInput ? "space-y-4" : "grid gap-5 lg:grid-cols-2"}>
          {!engine?.hideTextInput && (
            <TextArea
              id="client-tool-input"
              label={inputLabel ?? engine?.inputLabel ?? t("workspace.input")}
              value={text}
              onChange={setText}
              placeholder={inputPlaceholder ?? engine?.inputPlaceholder ?? t("workspace.inputPlaceholder")}
              rows={10}
              max={MAX_TEXT}
              hint={<p className="text-right text-xs text-muted-foreground">{t("workspace.chars", { count: text.length })}</p>}
              textareaClassName="rounded-2xl border-border/80 bg-background p-4 font-mono text-sm"
            />
          )}

          <div ref={outRef} className="relative scroll-mt-20">
            {outputActions && <div className="absolute right-0 top-[-6px] z-10">{outputActions}</div>}
            <TextArea
              id="client-tool-output"
              label={engine?.outputLabel ?? t("workspace.output")}
              value={output?.text ?? ""}
              onChange={() => undefined}
              readOnly
              showCount={false}
              max={MAX_TEXT * 4}
              placeholder={t("workspace.outputPlaceholder")}
              rows={engine?.hideTextInput ? 5 : 10}
              textareaClassName="rounded-2xl border-border/80 bg-muted/30 p-4 font-mono text-sm"
            />
          </div>
        </div>
      )}

      {output?.stats && output.stats.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-live="polite">
          {output.stats.map((s) => (
            <div key={s.label} className="rounded-xl border bg-muted/40 px-3 py-1.5 text-xs">
              <span className="text-muted-foreground">{s.label}: </span>
              <span className="font-semibold">{s.value}</span>
            </div>
          ))}
        </div>
      )}

      {running && <ActivityProgress label={t("workspace.processing")} percent={runProgress} />}
      {downloading && <ActivityProgress label={t("workspace.downloading")} percent={downloadProgress} />}

      {runError && (
        <AppAlert variant="destructive" role="alert">
          <AlertTriangle className="h-4 w-4" />
          <AppAlertTitle>{runError}</AppAlertTitle>
        </AppAlert>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-border/50 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground" aria-live="polite" data-testid="submit-hint">
          {!running && reason ? reason : ""}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <AppButton type="button" variant="secondary" size="default" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={handleReset}>
            {t("workspace.clear")}
          </AppButton>
          {!engine?.liveRun && (
            <AppButton
              type="button"
              size="default"
              loading={running}
              disabled={!engine || !!reason}
              leftIcon={<Play className="h-4 w-4" />}
              onClick={() => void execute(text, withDefaults(fields, values), engine)}
            >
              {t("workspace.run")}
            </AppButton>
          )}
        </div>
      </div>
    </AppCard>
  );
}
