"use client";

/** Client tool workspace component (tools area). */
import { saveBlobAs } from "@/lib/download";
import { useScrollToResult } from "@/hooks/use-scroll-to-result";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Archive, Check, CheckCircle2, Copy, Download, Eye, FileIcon, RotateCcw, Sparkles } from "lucide-react";
import { TextArea } from "@/components/admin/entity-fields";
import { AppAlert, AppAlertTitle, AppButton, AppCard, AppDownloadMenu, ToolResultSkeleton } from "@/components/custom";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { DevResultView, STRUCTURED_REPORT_SLUGS } from "@/components/tools/dev-timestamp-assist";
import { FileDropzone, formatBytes } from "@/components/tools/file-dropzone";
import { FilePreviewModal, isPreviewableFile, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { ToolAssist } from "@/components/tools/tool-assist";
import { OptionsForm, OptionValues, defaultsFor, validateOptions, withDefaults } from "@/components/tools/options-form";
import { KeyValueReport, reportStyleFor } from "@/components/tools/result-panel";
import { useOptionalI18n } from "@/context/i18n-provider";
import { createSmoothProgress } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { loadClientTool } from "@/tools/registry";
import type { ClientBatchItem, ClientTool, ClientToolOutput } from "@/tools/types";
import type { ToolDetail } from "@/features/catalogs";

/** Largest text a browser-only tool accepts in its main box (it never leaves the device, so this only protects the tab). */
const MAX_TEXT = 2_000_000;
/** Local files are read in the tab; this cap keeps very large files from freezing it. */
const MAX_LOCAL_FILE_MB = 200;

/** Lets the "Processing" state paint first; the timer stops a background tab (no frames) from freezing the run. */
const waitForPaint = () =>
  new Promise<void>((resolve) => {
    const done = () => resolve();
    setTimeout(done, 120);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(done));
  });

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

/** Tools that answer instantly and keep nothing secret or random: results update as you type, with no Run click. */
const LIVE_RUN_SLUGS = new Set([
  // generators that redraw
  "styled-qr-code-generator", "wifi-qr-generator", "vcard-qr-generator", "barcode-generator",
  // text
  "remove-extra-spaces", "remove-line-breaks", "remove-empty-lines", "find-and-replace-text", "compare-lists", "extract-emails", "extract-urls", "word-frequency-counter",
  // converters (calculators keep an explicit Run, so required fields can block it)
  "length-distance-converter", "weight-mass-converter", "temperature-converter", "area-converter", "volume-capacity-converter", "speed-velocity-converter", "data-storage-converter", "css-typography-unit-converter",
  // colour
  "color-picker-inspector", "color-harmony-generator", "tints-and-shades-generator", "css-gradient-generator", "color-contrast-matrix-checker",
  // date and time
  "timezone-converter", "world-clock-meeting-planner", "add-subtract-time-calculator", "working-days-calculator",
  // developer
  "json-formatter", "json-minifier", "json-to-yaml", "yaml-to-json", "json-to-csv", "csv-to-json", "sql-formatter", "base64-encoder", "base64-decoder", "url-encoder", "url-decoder", "jwt-decoder", "hash-generator", "uuid-generator", "password-generator", "regex-tester", "text-diff-checker", "case-converter", "word-char-byte-counter", "lorem-ipsum-generator", "unix-timestamp-converter", "cron-expression-parser",
  "password-entropy-crack-time-calculator",
]);

/** Tools that update live on option changes AND keep an explicit Run button to generate fresh values on demand. */
const REGENERATE_SLUGS = new Set(["lorem-ipsum-generator", "uuid-generator", "password-generator"]);

export function ClientToolWorkspace({ detail, previewMode = false }: { detail: ToolDetail; previewMode?: boolean }) {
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
  const [outputFileUrl, setOutputFileUrl] = useState<string | null>(null);
  const [values, setValues] = useState<OptionValues>(() => mergeDefaults(fields, presetOptions));
  const [output, setOutput] = useState<ClientToolOutput | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [manualRunning, setManualRunning] = useState(false);
  const runSeqRef = useRef(0);
  const [doneSec, setDoneSec] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<FilePreviewTarget | null>(null);
  const [itemCopiedIdx, setItemCopiedIdx] = useState<number | null>(null);
  const [rowDownloadingIdx, setRowDownloadingIdx] = useState<number | null>(null);
  const outRef = useScrollToResult<HTMLDivElement>(!!output && !running && !engine?.liveRun);
  const [runProgress, setRunProgress] = useState(0);
  const [runDetail, setRunDetail] = useState<string | null>(null);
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
    runSeqRef.current++;
    setText("");
    setLocalFiles([]);
    setOutput(null);
    setRunError(null);
    setLoadError(null);
    setEngine(null);
    setManualRunning(false);
    setDoneSec(null);
    setDirty(false);
    setPreviewTarget(null);
    setItemCopiedIdx(null);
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
        // Generators and all Developer Tools update in real time on input/option changes.
        const shouldLiveRun = LIVE_RUN_SLUGS.has(engineCode) || tool.catalogSlug === "developer-tools";
        setEngine(shouldLiveRun && !mod.liveRun ? { ...mod, liveRun: true } : mod);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Failed to load client tool engine.");
      });
    return () => {
      cancelled = true;
    };
  }, [engineCode, tool.catalogSlug]);

  const examples = useMemo(() => {
    const db = (ws?.examples ?? []).filter((e) => e && e.text);
    if (db.length > 0) return db.map((e) => ({ label: (kh && e.labelKh?.trim() ? e.labelKh : e.label) || e.label, text: e.text, options: e.options as Record<string, unknown> | undefined }));
    return (engine?.examples ?? []) as { label: string; text: string; options?: Record<string, unknown> }[];
  }, [ws, kh, engine]);

  const examplePatch = useMemo(() => {
    const patch: OptionValues = {};
    for (const f of fields) {
      const ex = kh && f.exampleKh && f.exampleKh.trim() ? f.exampleKh : f.example;
      if (ex !== undefined && (f.type === "textarea" || f.type === "text" || f.type === "password")) {
        patch[f.name] = ex;
      }
    }
    return patch;
  }, [fields, kh]);
  const showHeaderTryExample = examples.length === 0 && Object.keys(examplePatch).length > 0;

  const execute = useCallback(
    async (nextText: string, nextValues: OptionValues, activeEngine: ClientTool | null, filesArg?: File[], isLiveTrigger = false) => {
      if (!activeEngine) return;
      const invalid = validateOptions(fields, nextValues);
      if (invalid) {
        runSeqRef.current++;
        setOutput(null);
        setDoneSec(null);
        setRunError(invalid);
        return;
      }
      const seq = ++runSeqRef.current;
      const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
      setRunning(true);
      if (!isLiveTrigger) setManualRunning(true);
      setDirty(false);
      setRunError(null);
      setRunDetail(null);
      setRunProgress(4);
      const ctrl = createSmoothProgress((pct) => setRunProgress(pct), { start: 4, ceiling: 92, intervalMs: 160 });
      try {
        if (!isLiveTrigger) {
          await waitForPaint();
        }
        const res = await activeEngine.run({
          text: nextText,
          options: nextValues,
          files: filesArg ?? localFiles,
          onProgress: (pct, detail) => {
            ctrl.set(pct);
            if (detail !== undefined) setRunDetail(detail);
          },
        });
        ctrl.finish();
        if (seq !== runSeqRef.current) return;
        const elapsedMs = Math.max(10, (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt);
        setDoneSec((elapsedMs / 1000).toFixed(elapsedMs < 1000 ? 2 : 1));
        setOutput(res);
      } catch (err) {
        ctrl.stop();
        if (seq !== runSeqRef.current) return;
        setOutput(null);
        setDoneSec(null);
        setRunError(err instanceof Error ? err.message : "Processing failed.");
      } finally {
        if (seq === runSeqRef.current) {
          setRunning(false);
          setManualRunning(false);
          setRunDetail(null);
        }
      }
    },
    [fields, localFiles]
  );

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
      runSeqRef.current++;
      setOutput(null);
      setRunError(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void execute(text, withDefaults(fields, values), engine, undefined, true);
    }, 60);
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
    setRunError(null);
    if (list.length === 0) {
      setOutput(null);
      setDoneSec(null);
      setDirty(false);
      return;
    }
    if (engine?.liveRun) {
      void execute(text, withDefaults(fields, values), engine, list);
    } else if (output) {
      setDirty(true);
    }
  };

  const handleValuesChange = (next: OptionValues) => {
    setValues(next);
    if (output && !engine?.liveRun) setDirty(true);
  };

  const handleTextChange = (next: string) => {
    setText(next);
    if (output && !engine?.liveRun) setDirty(true);
  };

  const handleReset = () => {
    setText("");
    setLocalFiles([]);
    setValues(mergeDefaults(fields, presetOptions));
    setOutput(null);
    setRunError(null);
    setDoneSec(null);
    setDirty(false);
    setPreviewTarget(null);
  };

  if (loadError) {
    return (
      <AppAlert variant="destructive" role="alert">
        <AlertTriangle className="h-4 w-4" />
        <AppAlertTitle>{loadError}</AppAlertTitle>
      </AppAlert>
    );
  }

  const explicitBatch: ClientBatchItem[] = output?.items ?? [];
  const isBinaryOut = Boolean(
    output?.file &&
      (output.file.mime.startsWith("image/") ||
        output.file.mime === "application/zip" ||
        output.file.mime === "application/pdf")
  );
  const singleSynthesized: ClientBatchItem[] =
    explicitBatch.length === 0 && output && (showFiles ? (output.file || output.text) : (output.file && (isBinaryOut || (!report && !output.text))))
      ? (() => {
          const rawText = (output.text ?? "").trim();
          const isJson = rawText.startsWith("{") || rawText.startsWith("[");
          const fallbackBase = (localFiles[0]?.name ?? detail.tool.slug).replace(/\.[^.]+$/, "");
          const outName = output.file?.name ?? `${fallbackBase}.${isJson ? "json" : "txt"}`;
          const mime = output.file?.mime ?? (outName.endsWith(".json") ? "application/json" : "text/plain");
          const fileBlob = output.file
            ? output.file.content instanceof Blob
              ? output.file.content
              : new Blob([output.file.content], { type: output.file.mime })
            : new Blob([output.text ?? ""], { type: `${mime};charset=utf-8` });
          const itemSummary = typeof output.json?.summary === "string" ? output.json.summary : undefined;
          return [
            {
              input: localFiles[0]?.name ?? outName,
              status: "ok" as const,
              outputName: outName,
              mime,
              sizeBytes: fileBlob.size,
              blob: fileBlob,
              text: output.text,
              ...(itemSummary ? { summary: itemSummary } : {}),
            },
          ];
        })()
      : [];
  const batchItems: ClientBatchItem[] = explicitBatch.length > 0 ? explicitBatch : singleSynthesized;
  const hasBatch = batchItems.length > 0;
  const okBatch = batchItems.filter((item) => item.status === "ok");

  const doneBadge = !engine?.liveRun && doneSec && output ? (
    <span data-testid="done-in-badge" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
      {t("workspace.doneIn", { sec: doneSec })}
    </span>
  ) : null;

  const staleBanner = dirty && output && !running && !engine?.liveRun ? (
    <AppAlert role="status" data-testid="stale-result-banner" className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
      <AppAlertTitle>{t("workspace.settingsChanged")}</AppAlertTitle>
    </AppAlert>
  ) : null;

  const openSinglePreview = () => {
    if (output?.file) {
      const blob =
        output.file.content instanceof Blob
          ? output.file.content
          : new Blob([output.file.content], { type: output.file.mime });
      setPreviewTarget({ file: blob, filename: output.file.name });
      return;
    }
    if (output?.json) {
      const jsonStr = JSON.stringify(output.json, null, 2);
      const name = `${detail.tool.slug}-report.json`;
      setPreviewTarget({ file: new Blob([jsonStr], { type: "application/json;charset=utf-8" }), filename: name });
      return;
    }
    if (output?.text) {
      const raw = output.text.trim();
      const isJson = raw.startsWith("{") || raw.startsWith("[");
      const name = engine?.downloadFilename ?? `${detail.tool.slug}.${isJson ? "json" : "txt"}`;
      const mime = isJson ? "application/json" : "text/plain";
      setPreviewTarget({ file: new Blob([output.text], { type: `${mime};charset=utf-8` }), filename: name });
    }
  };

  const outputActions = (output?.text || output?.file || output?.json) ? (
    <div className="flex flex-wrap items-center gap-1.5">
      {(output?.file ? isPreviewableFile(output.file.name) : Boolean(output?.text || output?.json)) && (
        <AppButton
          type="button"
          size="sm"
          variant="outline"
          data-testid="client-result-preview"
          className="h-9 rounded-xl px-3"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={openSinglePreview}
        >
          {t("nUp.previewFile")}
        </AppButton>
      )}
      {output?.text && (
        <AppButton
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 px-2.5"
          leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          onClick={handleCopy}
        >
          {copied ? t("workspace.copied") : t("workspace.copy")}
        </AppButton>
      )}
      {(isBinaryOut || (output?.file && output?.text === undefined && !report)) ? (
        <AppButton
          type="button"
          size="sm"
          variant="default"
          className="h-9 rounded-xl px-3.5 shadow-sm shadow-primary/25"
          loading={downloading}
          loadingText={t("workspace.downloading")}
          leftIcon={<Download className="h-3.5 w-3.5" />}
          onClick={() => void handleDownload()}
        >
          {report ? t("workspace.downloadJson") : t("workspace.download")}
        </AppButton>
      ) : (
        <AppDownloadMenu
          text={output?.text ?? (report ? JSON.stringify(report, null, 2) : "")}
          data={report}
          filename={output?.file?.name ?? engine?.downloadFilename ?? `${tool.slug}.txt`}
          title={tool.name}
          size="md"
          variant="default"
          data-testid="client-download-menu"
          className="h-9 rounded-xl px-3.5 shadow-sm shadow-primary/25"
        />
      )}
    </div>
  ) : null;

  return (
    <AppCard className="space-y-5 rounded-3xl border-border/80 p-4 shadow-2xs sm:space-y-7 sm:p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Runs locally in your browser — your data never leaves this device
        </p>
        {examples.length > 0 ? (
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
        ) : showHeaderTryExample ? (
          <AppButton
            type="button"
            size="sm"
            variant="soft"
            data-testid="workspace-try-example"
            disabled={running}
            className="h-7 rounded-full px-3 text-xs"
            onClick={() => handleValuesChange({ ...values, ...examplePatch })}
          >
            {t("workspace.tryExample")}
          </AppButton>
        ) : null}
      </div>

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
            testPicker={previewMode ? { catalogSlug: tool.catalogSlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
          />
        </div>
      )}

      <ToolAssist slug={tool.slug} fieldNames={fields.map((f) => f.name)} files={localFiles} values={values} onChange={(v) => handleValuesChange(v)} disabled={running} />
      {fields.length > 0 && <OptionsForm fields={fields} values={values} onChange={handleValuesChange} disabled={running} hideFieldExamples={showHeaderTryExample} />}

      {showFiles ? (
        <>
          <div className="space-y-3 border-t border-border/50 pt-4 sm:pt-5">
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground" aria-live="polite" data-testid="submit-hint">
                {!running && reason
                  ? reason
                  : localFiles.length > 0
                    ? `${localFiles.length} file(s) ready on device`
                    : ""}
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2.5">
                {!engine?.liveRun && (
                  <AppButton
                    type="button"
                    size="default"
                    className="w-full sm:w-auto"
                    loading={running}
                    loadingText={t("workspace.processing")}
                    disabled={!engine || running || !!reason}
                    leftIcon={<Sparkles className="h-4 w-4" />}
                    onClick={() => void execute(text, withDefaults(fields, values), engine)}
                  >
                    {localFiles.length > 1 ? `${t("workspace.run")} (${localFiles.length})` : t("workspace.run")}
                  </AppButton>
                )}
              </div>
            </div>

            {manualRunning && <ActivityProgress label={t("workspace.processing")} detail={runDetail ?? undefined} percent={runProgress} />}
            {downloading && <ActivityProgress label={t("workspace.downloading")} percent={downloadProgress} />}
          </div>

          {runError && (
            <AppAlert variant="destructive" role="alert">
              <AlertTriangle className="h-4 w-4" />
              <AppAlertTitle>{runError}</AppAlertTitle>
            </AppAlert>
          )}
        </>
      ) : (
        <>
          {!engine?.hideTextInput && (
            <TextArea
              id="client-tool-input"
              label={inputLabel ?? engine?.inputLabel ?? t("workspace.input")}
              value={text}
              onChange={handleTextChange}
              placeholder={inputPlaceholder ?? engine?.inputPlaceholder ?? t("workspace.inputPlaceholder")}
              rows={10}
              max={MAX_TEXT}
              hint={<p className="text-right text-xs text-muted-foreground">{t("workspace.chars", { count: text.length })}</p>}
              textareaClassName="rounded-2xl border-border/80 bg-background p-4 font-mono text-sm"
            />
          )}

          {downloading && <ActivityProgress label={t("workspace.downloading")} percent={downloadProgress} />}

          {runError && (
            <AppAlert variant="destructive" role="alert">
              <AlertTriangle className="h-4 w-4" />
              <AppAlertTitle>{runError}</AppAlertTitle>
            </AppAlert>
          )}

          {(() => {
            const showRunButton =
              !(engine?.liveRun ?? (LIVE_RUN_SLUGS.has(engineCode) || tool.catalogSlug === "developer-tools")) ||
              REGENERATE_SLUGS.has(tool.slug);
            const moveClearToDevResult =
              !showFiles && !showRunButton && tool.catalogSlug === "developer-tools" && output?.text !== undefined;
            if (moveClearToDevResult && !reason) return null;
            return (
              <div className="flex flex-col-reverse gap-3 border-t border-border/50 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground" aria-live="polite" data-testid="submit-hint">
                  {!running && reason ? reason : ""}
                </p>
                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  {!moveClearToDevResult && (
                    <AppButton type="button" variant="secondary" size="default" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={handleReset}>
                      {t("workspace.clear")}
                    </AppButton>
                  )}
                  {showRunButton && (
                    <AppButton
                      type="button"
                      size="default"
                      className="w-full sm:w-auto"
                      loading={manualRunning}
                      loadingText={t("workspace.processing")}
                      disabled={!engine || manualRunning || !!reason}
                      leftIcon={<Sparkles className="h-4 w-4" />}
                      onClick={() => void execute(text, withDefaults(fields, values), engine, undefined, false)}
                    >
                      {t("workspace.run")}
                    </AppButton>
                  )}
                </div>
              </div>
            );
          })()}
        </>
      )}

      {!manualRunning && staleBanner}

      {manualRunning && (showFiles || !output) ? (
        <ToolResultSkeleton
          variant={
            showFiles
              ? "files"
              : tool.catalogSlug === "developer-tools" && !STRUCTURED_REPORT_SLUGS.has(tool.slug)
                ? "editor"
                : "summary"
          }
          rows={Math.max(1, localFiles.length)}
        />
      ) : hasBatch ? (
        <section
          ref={outRef}
          data-testid="client-batch-results"
          aria-live="polite"
          aria-label="Result"
          className={cn(
            "scroll-mt-20 space-y-3 rounded-2xl border border-border/70 bg-muted/15 p-4 transition-opacity duration-200 sm:p-5",
            manualRunning && "pointer-events-none opacity-60",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold sm:text-base">
                    {t(batchItems.length === 1 ? "workspace.readyResultsOne" : "workspace.readyResults", { count: batchItems.length })}
                  </h3>
                  {doneBadge}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("workspace.processedLocally")}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {okBatch.length > 1 && output?.text && (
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
              {okBatch.length > 1 && output?.text && output?.file ? (
                <AppButton
                  type="button"
                  size="default"
                  loading={downloading}
                  loadingText={t("workspace.downloading")}
                  leftIcon={<Download className="h-4 w-4" />}
                  onClick={() => void handleDownload()}
                >
                  {t("workspace.download")}
                </AppButton>
              ) : okBatch.length > 1 && output?.file ? (
                <AppButton
                  type="button"
                  size="default"
                  loading={downloading}
                  loadingText={t("workspace.downloading")}
                  leftIcon={<Archive className="h-4 w-4" />}
                  onClick={() => void handleDownload()}
                >
                  {t("workspace.downloadAllZip", { count: okBatch.length })}
                </AppButton>
              ) : null}
            </div>
          </div>

          <ul className={cn("grid grid-cols-1 gap-2.5", batchItems.length > 1 && "md:grid-cols-2")} data-testid="client-result-grid">
            {batchItems.map((item, idx) => {
              const failed = item.status === "error";
              const displayName = failed ? item.input : (item.outputName ?? item.input);
              return (
                <li
                  key={`${item.input}-${idx}`}
                  data-testid={`client-result-row-${idx}`}
                  className={cn(
                    "min-w-0 space-y-2 rounded-xl border p-3 sm:p-3.5",
                    failed ? "border-destructive/50 bg-destructive/5" : "border-border/60 bg-background/60",
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        failed ? "bg-destructive" : "bg-emerald-500",
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate text-sm font-medium text-foreground" title={displayName}>
                        {displayName}
                      </p>
                      {!failed && (item.sizeBytes !== undefined || item.summary) && (
                        <p className="truncate text-xs text-muted-foreground tabular-nums">
                          {item.sizeBytes !== undefined ? formatBytes(item.sizeBytes) : ""}
                          {item.summary ? `${item.sizeBytes !== undefined ? " · " : ""}${item.summary}` : ""}
                        </p>
                      )}
                      {failed && (
                        <p className="break-words text-xs font-medium text-destructive">{item.error}</p>
                      )}
                    </div>

                    {!failed && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        {item.blob && isPreviewableFile(displayName) && (
                          <AppButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            data-testid={`client-result-preview-${idx}`}
                            title={t("nUp.previewFile")}
                            className="h-8 w-8 gap-0 rounded-lg px-0 text-muted-foreground hover:text-foreground sm:w-auto sm:gap-1.5 sm:px-2.5"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() => setPreviewTarget({ file: item.blob!, filename: displayName, subtitle: item.input })}
                          >
                            <span className="sr-only sm:not-sr-only">{t("nUp.previewFile")}</span>
                          </AppButton>
                        )}
                        {item.text !== undefined && (
                          <AppButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            title={t("workspace.copy")}
                            className="h-8 w-8 gap-0 rounded-lg px-0 text-muted-foreground hover:text-foreground sm:w-auto sm:gap-1.5 sm:px-2.5"
                            leftIcon={itemCopiedIdx === idx ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(item.text ?? "");
                                setItemCopiedIdx(idx);
                                window.setTimeout(() => setItemCopiedIdx((c) => (c === idx ? null : c)), 1500);
                              } catch { /* ignore */ }
                            }}
                          >
                            <span className="sr-only sm:not-sr-only">{itemCopiedIdx === idx ? t("workspace.copied") : t("workspace.copy")}</span>
                          </AppButton>
                        )}
                        {item.blob && (
                          <AppButton
                            type="button"
                            variant="soft"
                            size="sm"
                            data-testid={`client-result-download-${idx}`}
                            title={t("workspace.download")}
                            loading={rowDownloadingIdx === idx}
                            disabled={rowDownloadingIdx !== null}
                            className="h-8 w-8 gap-0 rounded-lg px-0 sm:w-auto sm:gap-1.5 sm:px-3"
                            leftIcon={<Download className="h-3.5 w-3.5" />}
                            onClick={async () => {
                              if (!item.blob || rowDownloadingIdx !== null) return;
                              setRowDownloadingIdx(idx);
                              try {
                                saveBlobAs(item.blob, displayName);
                                await new Promise<void>((r) => window.setTimeout(r, 250));
                              } finally {
                                setRowDownloadingIdx(null);
                              }
                            }}
                          >
                            <span className="sr-only sm:not-sr-only">{rowDownloadingIdx === idx ? t("workspace.downloading") : t("workspace.download")}</span>
                          </AppButton>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : report ? (
        <section
          ref={outRef}
          data-testid="client-report"
          aria-live="polite"
          aria-label="Result"
          className={cn(
            "scroll-mt-20 space-y-3 rounded-2xl border border-border/70 bg-muted/15 p-4 transition-opacity duration-200 sm:p-5",
            manualRunning && "pointer-events-none opacity-60",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold sm:text-base">
                    {engine?.outputLabel ?? t("workspace.readyResultsOne", { count: 1 })}
                  </h3>
                  {doneBadge}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("workspace.processedLocally")}
                </p>
              </div>
            </div>
            {outputActions}
          </div>
          <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 sm:p-5">
            <KeyValueReport data={report} friendly={reportStyle.friendly} swatches={reportStyle.swatches} />
          </div>
        </section>
      ) : output?.file && !output?.text ? (
        <div
          ref={outRef}
          className={cn("scroll-mt-20 space-y-3 transition-opacity duration-200", manualRunning && "pointer-events-none opacity-60")}
          data-testid="client-file-result"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-sm font-medium">{engine?.outputLabel ?? t("workspace.output")}</h3>
              {doneBadge}
            </div>
            {outputActions}
          </div>
          <div className="rounded-2xl border border-border/60 bg-muted/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
              <FileIcon className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="min-w-0 truncate">{output.file.name}</span>
              {output.file.content instanceof Blob && (
                <span className="text-xs text-muted-foreground">({formatBytes(output.file.content.size)})</span>
              )}
            </div>
            {outputFileUrl && output.file.mime === "application/pdf" && (
              <iframe src={outputFileUrl} title={output.file.name} className="h-[520px] w-full rounded-xl border bg-background" />
            )}
          </div>
        </div>
      ) : showFiles || !output ? null : (
        <div ref={outRef} className={cn("relative scroll-mt-20 transition-opacity duration-200", tool.catalogSlug !== "developer-tools" && manualRunning && "pointer-events-none opacity-60")}>
          {tool.catalogSlug === "developer-tools" && output.text !== undefined ? (
            <DevResultView
              slug={tool.slug}
              text={output.text}
              filename={output.file?.name}
              doneBadge={doneBadge}
              loading={manualRunning}
              sourceInput={typeof values.input === "string" ? values.input : undefined}
              onClear={
                !(engine?.liveRun ?? (LIVE_RUN_SLUGS.has(engineCode) || tool.catalogSlug === "developer-tools")) ||
                REGENERATE_SLUGS.has(tool.slug)
                  ? undefined
                  : handleReset
              }
            />
          ) : (
            <>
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
                rows={Math.max(3, (output?.text ?? "").split("\n").length)}
                textareaClassName="resize-none overflow-hidden rounded-2xl border-border/80 bg-muted/30 p-4 font-mono text-sm"
              />
              {doneBadge && <div className="mt-1.5">{doneBadge}</div>}
            </>
          )}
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

      <FilePreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </AppCard>
  );
}
