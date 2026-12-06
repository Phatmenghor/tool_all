"use client";

import { saveBlobAs } from "@/lib/download";
import { useScrollToResult } from "@/hooks/use-scroll-to-result";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Copy, Download, Play, RotateCcw, Sparkles } from "lucide-react";
import { AppAlert, AppAlertTitle, AppButton, AppCard } from "@/components/custom";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { OptionsForm, OptionValues, defaultsFor } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { createSmoothProgress } from "@/lib/progress";
import { loadClientTool } from "@/tools/registry";
import type { ClientTool, ClientToolOutput } from "@/tools/types";
import type { ToolDetail } from "@/types/catalog";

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

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [engine, setEngine] = useState<ClientTool | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [localFiles, setLocalFiles] = useState<File[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [values, setValues] = useState<OptionValues>(() => mergeDefaults(fields, presetOptions));
  const [output, setOutput] = useState<ClientToolOutput | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const outRef = useScrollToResult<HTMLDivElement>(!!output && !running && !engine?.liveRun);
  const [runProgress, setRunProgress] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [copied, setCopied] = useState(false);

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
    [localFiles]
  );

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!engine?.liveRun) return;
    if (!engine.hideTextInput && !text.trim()) {
      setOutput(null);
      setRunError(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void execute(text, values, engine);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [engine, text, values, execute]);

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

  const handleReset = () => {
    setText("");
    setLocalFiles([]);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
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
              <button
                key={ex.label}
                type="button"
                  onClick={() => {
                    const nextOpts = mergeDefaults(fields, { ...(presetOptions ?? {}), ...(ex.options ?? {}) });
                    setText(ex.text);
                    setValues(nextOpts);
                    void execute(ex.text, nextOpts, engine);
                  }}
                className="rounded-full border bg-muted/50 px-3 py-1 text-xs font-medium transition hover:bg-muted"
              >
                {ex.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {fields.length > 0 && <OptionsForm fields={fields} values={values} onChange={setValues} disabled={running} />}

      {engine?.fileAccept && (
        <div className="space-y-3">
          <label htmlFor="client-local-file" className="block text-sm font-medium">
            {t("workspace.selectLocalFile", { accept: engine.fileAccept })}
          </label>
          <input
            ref={fileInputRef}
            id="client-local-file"
            type="file"
            accept={engine.fileAccept}
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              setLocalFiles(list);
              if (previewUrl) URL.revokeObjectURL(previewUrl);
              const nextUrl = list[0] ? URL.createObjectURL(list[0]) : null;
              setPreviewUrl(nextUrl);
              void execute(text, values, engine, list);
            }}
            className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-primary-foreground"
          />
          {previewUrl && (
            <iframe
              src={previewUrl}
              title={tool.name}
              className="h-[520px] w-full rounded-2xl border bg-background"
            />
          )}
        </div>
      )}

      <div className={engine?.hideTextInput ? "space-y-4" : "grid gap-5 lg:grid-cols-2"}>
        {!engine?.hideTextInput && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="client-tool-input" className="text-sm font-medium">
                {inputLabel ?? engine?.inputLabel ?? t("workspace.input")}
              </label>
              <span className="text-xs text-muted-foreground">{t("workspace.chars", { count: text.length })}</span>
            </div>
            <textarea
              id="client-tool-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={inputPlaceholder ?? engine?.inputPlaceholder ?? t("workspace.inputPlaceholder")}
              rows={10}
              className="w-full rounded-2xl border bg-background p-4 font-mono text-sm outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        )}

        <div ref={outRef} className="scroll-mt-20 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="client-tool-output" className="text-sm font-medium">
              {engine?.outputLabel ?? t("workspace.output")}
            </label>
            <div className="flex items-center gap-2">
              {output?.text && (
                <>
                  <AppButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    onClick={handleCopy}
                  >
                    {copied ? t("workspace.copied") : t("workspace.copy")}
                  </AppButton>
                  <AppButton
                    type="button"
                    size="sm"
                    variant="soft"
                    loading={downloading}
                    loadingText={t("workspace.downloading")}
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => void handleDownload()}
                  >
                    {t("workspace.download")}
                  </AppButton>
                </>
              )}
            </div>
          </div>
          <textarea
            id="client-tool-output"
            readOnly
            value={output?.text ?? ""}
            placeholder={t("workspace.outputPlaceholder")}
            rows={engine?.hideTextInput ? 5 : 10}
            className="w-full rounded-2xl border bg-muted/30 p-4 font-mono text-sm outline-none"
          />
        </div>
      </div>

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

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border/50 pt-5">
        <AppButton type="button" variant="secondary" size="default" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={handleReset}>
          {t("workspace.clear")}
        </AppButton>
        {!engine?.liveRun && (
          <AppButton
            type="button"
            size="default"
            loading={running}
            disabled={!engine}
            leftIcon={<Play className="h-4 w-4" />}
            onClick={() => void execute(text, values, engine)}
          >
            {t("workspace.run")}
          </AppButton>
        )}
      </div>
    </AppCard>
  );
}
