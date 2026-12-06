"use client";

import { useScrollToResult } from "@/hooks/use-scroll-to-result";
import { DragEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { FormSection, SelectInput, TextInput } from "@/components/admin/entity-fields";
import { AppAlert, AppAlertTitle, AppButton, AppCard, AppCardContent, AppInput } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { formatBytes } from "@/components/tools/file-dropzone";
import { PreviewModal } from "@/components/tools/preview-modal";
import { TableResultEditor, type EditableTable } from "@/components/tools/table-result-editor";
import { useOptionalI18n } from "@/context/i18n-provider";
import { createSmoothProgress } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { PdfPasswordRequiredError } from "@/tools/engines/pdf-metadata-editor";
import {
  DEFAULT_EXTRACT_TABLES_OPTIONS,
  buildExtractedTablesZip,
  extractTablesFromPdf,
  inspectPdfForTables,
  tableToCsv,
  tablesToJson,
  type ExtractTablesOptions,
  type ProcessedTablePdfItem,
  type TableDetectionMode,
  type TableExportFormat,
  type TableTrimMode,
} from "@/tools/engines/extract-pdf-tables";
import type { ToolUiComponentProps } from "@/tools/ui-registry";
import { saveBlobAs as triggerBrowserDownload } from "@/lib/download";

interface QueuedTablePdf {
  id: string;
  file: File;
  status: "inspecting" | "ready" | "needsPassword" | "error";
  pageCount?: number;
  dimensionsLabel?: string;
  error?: string;
  password?: string;
  passwordInput?: string;
  unlocking?: boolean;
}

const isPdfFile = (f: File) => /\.pdf$/i.test(f.name) || f.type === "application/pdf";

const waitMs = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

const ensureMinFeedback = async (startedAt: number, minMs = 220) => {
  const remaining = minMs - (Date.now() - startedAt);
  if (remaining > 0) await waitMs(remaining);
};

/**
 * Custom Client-Side UI for `extract-pdf-tables` (rendered lazily via Hybrid UI Registry).
 * Runs 100% locally in the browser using PDF.js + JSZip: supports multi-PDF batches with no size cap,
 * inline password unlock, 1%–100% progress monitoring, click-to-preview PDF modal,
 * and shared interactive Table / JSON / CSV + Fullscreen TableResultEditor.
 */
export function ExtractPdfTablesTool(_props: ToolUiComponentProps) {
  const { t } = useOptionalI18n();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const modalUrlRef = useRef<string | null>(null);

  const [queue, setQueue] = useState<QueuedTablePdf[]>([]);
  const [inspectPercent, setInspectPercent] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);

  const [options, setOptions] = useState<ExtractTablesOptions>(DEFAULT_EXTRACT_TABLES_OPTIONS);

  const [running, setRunning] = useState(false);
  const [runPercent, setRunPercent] = useState(0);
  const [doneCount, setDoneCount] = useState(0);
  const [totalRun, setTotalRun] = useState(0);
  const [results, setResults] = useState<ProcessedTablePdfItem[]>([]);
  const resultsRef = useScrollToResult<HTMLElement>(results.length > 0 && !running);
  const [activeResultId, setActiveResultId] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const [zipping, setZipping] = useState(false);
  const [zipPercent, setZipPercent] = useState(0);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadPercent, setDownloadPercent] = useState(0);

  const [previewLoadingKey, setPreviewLoadingKey] = useState<string | null>(null);
  const [modalPreview, setModalPreview] = useState<{
    title: string;
    subtitle: string;
    url: string;
  } | null>(null);

  const validItems = useMemo(() => queue.filter((q) => q.status === "ready"), [queue]);
  const busy = running || zipping;

  const activeResult = useMemo(
    () => results.find((r) => r.id === activeResultId) ?? results[0] ?? null,
    [results, activeResultId],
  );

  useEffect(() => {
    return () => {
      if (modalUrlRef.current) URL.revokeObjectURL(modalUrlRef.current);
    };
  }, []);

  const closeModalPreview = () => {
    if (modalUrlRef.current) {
      URL.revokeObjectURL(modalUrlRef.current);
      modalUrlRef.current = null;
    }
    setModalPreview(null);
  };

  const pageLabel = (count: number) =>
    count === 1 ? t("pdfMeta.pageSingular") : t("pdfMeta.pagePlural", { count });

  const tableCountLabel = (count: number) =>
    count === 1 ? t("pdfTables.tableSingular") : t("pdfTables.tablePlural", { count });

  const addFiles = async (incoming: File[]) => {
    if (incoming.length === 0) return;
    const rejected: string[] = [];
    const accepted: QueuedTablePdf[] = [];

    for (const file of incoming) {
      if (!isPdfFile(file)) {
        rejected.push(t("workspace.notSupported", { name: file.name, accept: ".pdf" }));
      } else if (file.size === 0) {
        rejected.push(t("workspace.emptyFile", { name: file.name }));
      } else {
        accepted.push({
          id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          status: "inspecting",
        });
      }
    }

    setDropError(rejected.length ? rejected.join(" ") : null);
    if (accepted.length === 0) return;

    setQueue((prev) => [...prev, ...accepted]);
    setResults([]);
    setRunError(null);
    setInspectPercent(1);

    let doneInspect = 0;
    const smoothInspect = createSmoothProgress((pct) => setInspectPercent(pct), {
      start: 1,
      ceiling: 90,
      intervalMs: 70,
    });

    const inspected = await Promise.all(
      accepted.map(async (entry) => {
        try {
          const info = await inspectPdfForTables(entry.file);
          return { id: entry.id, kind: "ok" as const, info };
        } catch (err) {
          if (err instanceof PdfPasswordRequiredError) {
            return { id: entry.id, kind: "locked" as const };
          }
          return {
            id: entry.id,
            kind: "err" as const,
            error: err instanceof Error ? err.message : t("pdfMeta.invalidPdf"),
          };
        } finally {
          doneInspect += 1;
          smoothInspect.set(Math.min(99, Math.max(1, Math.round((doneInspect / accepted.length) * 100))));
        }
      }),
    );
    smoothInspect.finish();
    setInspectPercent(0);

    const byId = new Map(inspected.map((r) => [r.id, r]));
    setQueue((prev) =>
      prev.map((item) => {
        const res = byId.get(item.id);
        if (!res) return item;
        if (res.kind === "ok") {
          return {
            ...item,
            status: "ready",
            pageCount: res.info.pageCount,
            dimensionsLabel: `${Math.round(res.info.firstWidth)} × ${Math.round(res.info.firstHeight)} pt`,
          };
        }
        if (res.kind === "locked") {
          return { ...item, status: "needsPassword", error: t("pdfMeta.passwordRequired"), passwordInput: "" };
        }
        return { ...item, status: "error", error: res.error };
      }),
    );
  };

  const handleUnlock = async (id: string) => {
    const target = queue.find((q) => q.id === id);
    if (!target || target.unlocking) return;
    const startedAt = Date.now();
    const pwd = target.passwordInput ?? "";
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, unlocking: true } : q)));
    try {
      const info = await inspectPdfForTables(target.file, pwd);
      await ensureMinFeedback(startedAt);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === id
            ? {
                ...q,
                status: "ready",
                pageCount: info.pageCount,
                dimensionsLabel: `${Math.round(info.firstWidth)} × ${Math.round(info.firstHeight)} pt`,
                password: pwd,
                error: undefined,
                unlocking: false,
              }
            : q,
        ),
      );
    } catch (err) {
      await ensureMinFeedback(startedAt);
      const msg =
        err instanceof PdfPasswordRequiredError
          ? t("pdfMeta.wrongPassword")
          : err instanceof Error
          ? err.message
          : t("pdfMeta.invalidPdf");
      setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, unlocking: false, error: msg } : q)));
    }
  };

  const handleOpenPreview = async (triggerKey: string, item: QueuedTablePdf) => {
    if (previewLoadingKey !== null) return;
    const startedAt = Date.now();
    setPreviewLoadingKey(triggerKey);
    try {
      await ensureMinFeedback(startedAt, 180);
      const nextUrl = URL.createObjectURL(item.file);
      if (modalUrlRef.current) URL.revokeObjectURL(modalUrlRef.current);
      modalUrlRef.current = nextUrl;
      setModalPreview({
        title: item.file.name,
        subtitle: `${formatBytes(item.file.size)}${item.pageCount ? ` · ${pageLabel(item.pageCount)}` : ""}`,
        url: nextUrl,
      });
    } finally {
      setPreviewLoadingKey(null);
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!busy) void addFiles(Array.from(e.dataTransfer.files));
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if ((e.key === "Enter" || e.key === " ") && !busy) {
      e.preventDefault();
      inputRef.current?.click();
    }
  };

  const removeQueued = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
    setResults((prev) => prev.filter((r) => r.id !== id));
    setRunError(null);
  };

  const handleClearAll = () => {
    setQueue([]);
    setOptions(DEFAULT_EXTRACT_TABLES_OPTIONS);
    setResults([]);
    setActiveResultId(null);
    setDropError(null);
    setRunError(null);
    setDoneCount(0);
    setTotalRun(0);
    closeModalPreview();
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleExtract = async () => {
    if (validItems.length === 0) return;
    const startedAt = Date.now();
    setRunning(true);
    setRunPercent(1);
    setResults([]);
    setRunError(null);
    setDoneCount(0);
    setTotalRun(validItems.length);

    const out: ProcessedTablePdfItem[] = [];
    const failed: string[] = [];
    const total = validItems.length;
    const smooth = createSmoothProgress((pct) => setRunPercent(pct), {
      start: 1,
      ceiling: 94,
      intervalMs: 90,
    });

    for (let i = 0; i < total; i++) {
      const item = validItems[i];
      try {
        const extracted = await extractTablesFromPdf(item.file, options, item.password, (filePct) => {
          const overall = Math.round(((i + filePct / 100) / total) * 100);
          smooth.set(Math.min(99, Math.max(1, overall)));
        });
        out.push({ id: item.id, ...extracted });
      } catch (err) {
        const msg = err instanceof Error ? err.message : t("pdfMeta.invalidPdf");
        failed.push(`${item.file.name}: ${msg}`);
      }
      setDoneCount(i + 1);
      smooth.set(Math.min(99, Math.max(1, Math.round(((i + 1) / total) * 100))));
    }

    await ensureMinFeedback(startedAt);
    smooth.finish();
    setResults(out);
    setActiveResultId(out[0]?.id ?? null);
    if (failed.length > 0) setRunError(failed.join(" · "));
    if (out.length > 0) {
      const totalTables = out.reduce((s, r) => s + r.tables.length, 0);
      showToast.success(t("pdfTables.doneToast", { tables: totalTables, files: out.length }));
    }
    setRunning(false);
    setRunPercent(0);
  };

  const handleDownloadBlob = async (key: string, blob: Blob, filename: string) => {
    if (downloadingKey !== null || zipping) return;
    setDownloadingKey(key);
    const ctrl = createSmoothProgress((pct) => setDownloadPercent(pct), { start: 1, ceiling: 92, intervalMs: 40 });
    try {
      await waitMs(220);
      ctrl.finish();
      triggerBrowserDownload(blob, filename);
    } finally {
      setDownloadingKey(null);
      setDownloadPercent(0);
    }
  };

  const handleDownloadAllZip = async () => {
    if (results.length === 0 || downloadingKey !== null || zipping) return;
    const startedAt = Date.now();
    setZipping(true);
    setZipPercent(1);
    try {
      const zipBlob = await buildExtractedTablesZip(results, options.exportFormat, (pct) => setZipPercent(pct));
      await ensureMinFeedback(startedAt);
      setZipPercent(100);
      triggerBrowserDownload(zipBlob, "extracted-pdf-tables.zip");
    } catch {
      showToast.error(t("pdfMeta.zipError"));
    } finally {
      setZipping(false);
      setZipPercent(0);
    }
  };

  const updateActiveTables = (nextTables: EditableTable[]) => {
    if (!activeResult) return;
    setResults((prev) =>
      prev.map((item) => (item.id === activeResult.id ? { ...item, tables: nextTables } : item)),
    );
  };

  const totalExtractedTables = useMemo(
    () => results.reduce((sum, item) => sum + item.tables.length, 0),
    [results],
  );

  return (
    <AppCard className="rounded-3xl border-border/80 shadow-2xs" data-testid="extract-pdf-tables-tool">
      <AppCardContent className="space-y-5 p-4 sm:space-y-7 sm:p-6 md:p-8">
        {/* Multi-PDF Dropzone */}
        <div className="space-y-3.5">
          <div className="relative">
            {queue.length > 0 && (
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                title={t("workspace.clear")}
                aria-label={t("workspace.clear")}
                className="absolute right-2.5 top-2.5 z-10 h-8 w-8 gap-0 bg-background/80 px-0 text-muted-foreground backdrop-blur-md hover:text-foreground sm:right-3 sm:top-3 sm:w-auto sm:gap-1.5 sm:px-3"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                disabled={busy}
                onClick={handleClearAll}
              >
                <span className="sr-only sm:not-sr-only">{t("workspace.clear")}</span>
              </AppButton>
            )}

            <div
              role="button"
              tabIndex={busy ? -1 : 0}
              aria-label={t("pdfMeta.dropAria")}
              aria-describedby={`${inputId}-hint`}
              aria-disabled={busy}
              onClick={() => !busy && inputRef.current?.click()}
              onKeyDown={handleKeyDown}
              onDragOver={(e) => {
                e.preventDefault();
                if (!busy) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                "group flex cursor-pointer flex-col items-center justify-center gap-3.5 rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-6 sm:py-10",
                dragging
                  ? "scale-[1.01] border-primary bg-primary/5 shadow-sm"
                  : "border-border/80 bg-muted/20 hover:border-primary/50 hover:bg-muted/35",
                busy && "cursor-not-allowed opacity-60",
              )}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15 transition-transform duration-200 group-hover:scale-105">
                <UploadCloud className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {dragging ? t("workspace.dropHere") : queue.length > 0 ? t("pdfMeta.dropMore") : t("pdfMeta.dropPrompt")}
                </p>
                <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">
                  {t("pdfMeta.dropHint")}
                </p>
              </div>
              <span className="mt-0.5 inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background/80 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-2xs transition-colors group-hover:border-primary/40">
                {t("pdfMeta.selectFilesCta")}
              </span>
              <input
                ref={inputRef}
                id={inputId}
                data-testid="extract-tables-file-input"
                type="file"
                accept=".pdf,application/pdf"
                multiple
                disabled={busy}
                tabIndex={-1}
                className="sr-only"
                onChange={(e) => {
                  void addFiles(Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {inspectPercent > 0 && <ActivityProgress label={t("nUp.reading")} percent={inspectPercent} />}

          {dropError && (
            <AppAlert variant="destructive" role="alert">
              <AlertTriangle className="h-4 w-4" />
              <AppAlertTitle>{dropError}</AppAlertTitle>
            </AppAlert>
          )}

          {queue.length > 0 && (
            <ul className="divide-y divide-border/50" aria-label={t("pdfMeta.selectedList")}>
              {queue.map((item) => (
                <li key={item.id} className="flex flex-wrap items-start gap-3 py-3">
                  <span
                    className={cn(
                      "mt-2 h-1.5 w-1.5 shrink-0 rounded-full",
                      item.status === "error"
                        ? "bg-destructive"
                        : item.status === "needsPassword"
                        ? "bg-amber-500"
                        : "bg-primary",
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <span className="truncate font-medium" title={item.file.name}>
                        {item.file.name}
                      </span>
                      <span className="text-xs text-muted-foreground">· {formatBytes(item.file.size)}</span>
                      {item.pageCount !== undefined && (
                        <span className="text-xs text-muted-foreground">· {pageLabel(item.pageCount)}</span>
                      )}
                      {item.dimensionsLabel && (
                        <span className="text-xs text-muted-foreground">· {item.dimensionsLabel}</span>
                      )}
                      {item.status === "inspecting" && (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> {t("nUp.reading")}
                        </span>
                      )}
                    </div>

                    {item.status === "error" && <p className="text-xs font-medium text-destructive">{item.error}</p>}

                    {item.status === "needsPassword" && (
                      <div className="space-y-1.5 pt-0.5">
                        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{item.error}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <AppInput
                            type="password"
                            aria-label={`${t("pdfMeta.passwordPlaceholder")} ${item.file.name}`}
                            placeholder={t("pdfMeta.passwordPlaceholder")}
                            value={item.passwordInput ?? ""}
                            disabled={busy || item.unlocking}
                            onChange={(e) =>
                              setQueue((prev) =>
                                prev.map((q) => (q.id === item.id ? { ...q, passwordInput: e.target.value } : q)),
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleUnlock(item.id);
                              }
                            }}
                            className="h-8 max-w-[240px] text-xs"
                          />
                          <AppButton
                            type="button"
                            variant="outline"
                            size="sm"
                            loading={!!item.unlocking}
                            disabled={busy}
                            onClick={() => void handleUnlock(item.id)}
                          >
                            {t("pdfMeta.unlockBtn")}
                          </AppButton>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {item.status === "ready" && (
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        title={t("nUp.previewFile")}
                        aria-label={t("nUp.previewFile")}
                        loading={previewLoadingKey === `queue-${item.id}`}
                        disabled={busy || (previewLoadingKey !== null && previewLoadingKey !== `queue-${item.id}`)}
                        className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                        onClick={() => void handleOpenPreview(`queue-${item.id}`, item)}
                      >
                        <span className="sr-only sm:not-sr-only">{t("nUp.previewFile")}</span>
                      </AppButton>
                    )}
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      disabled={busy}
                      aria-label={`${t("admin.toolStudio.delete")} ${item.file.name}`}
                      onClick={() => removeQueued(item.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </AppButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Table Extraction Options (Balanced 2-Column Grid) */}
        <FormSection title={t("pdfTables.optionsHeading")} description={t("pdfTables.optionsHelp")}>
          <TextInput
            id="extract-tables-pages"
            label={t("pdfTables.pagesLabel")}
            placeholder={t("pdfTables.pagesPlaceholder")}
            value={options.pages}
            onChange={(v) => setOptions((prev) => ({ ...prev, pages: v }))}
            disabled={busy}
          />
          <SelectInput
            id="extract-tables-mode"
            label={t("pdfTables.modeLabel")}
            value={options.detectionMode}
            onChange={(v) => setOptions((prev) => ({ ...prev, detectionMode: v as TableDetectionMode }))}
            disabled={busy}
            options={[
              { value: "auto", label: t("pdfTables.modeAuto") },
              { value: "lattice", label: t("pdfTables.modeLattice") },
              { value: "stream", label: t("pdfTables.modeStream") },
            ]}
          />
          <SelectInput
            id="extract-tables-trim"
            label={t("pdfTables.trimLabel")}
            value={options.trimMode}
            onChange={(v) => setOptions((prev) => ({ ...prev, trimMode: (v === "raw" ? "raw" : "clean") as TableTrimMode }))}
            disabled={busy}
            options={[
              { value: "clean", label: t("pdfTables.trimClean") },
              { value: "raw", label: t("pdfTables.trimRaw") },
            ]}
          />
          <SelectInput
            id="extract-tables-format"
            label={t("pdfTables.formatLabel")}
            value={options.exportFormat}
            onChange={(v) => setOptions((prev) => ({ ...prev, exportFormat: v as TableExportFormat }))}
            disabled={busy}
            options={[
              { value: "both", label: t("pdfTables.formatBoth") },
              { value: "csv", label: t("pdfTables.formatCsv") },
              { value: "json", label: t("pdfTables.formatJson") },
            ]}
          />
        </FormSection>

        {/* Primary Action Footer */}
        <div className="space-y-3 border-t border-border/50 pt-4 sm:pt-5">
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              {validItems.length === 0
                ? t("pdfMeta.selectAtLeastOne")
                : t("pdfMeta.filesReady", { count: validItems.length })}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
              <AppButton
                type="button"
                variant="secondary"
                size="default"
                className="w-full sm:w-auto"
                data-testid="extract-tables-preview-btn"
                loading={previewLoadingKey === "footer"}
                disabled={busy || validItems.length === 0 || (previewLoadingKey !== null && previewLoadingKey !== "footer")}
                leftIcon={<Eye className="h-4 w-4" />}
                onClick={() => validItems[0] && void handleOpenPreview("footer", validItems[0])}
              >
                {t("nUp.previewFile")}
              </AppButton>
              <AppButton
                type="button"
                size="default"
                className="w-full sm:w-auto"
                data-testid="extract-tables-submit-btn"
                loading={running}
                disabled={busy || validItems.length === 0}
                leftIcon={<Sparkles className="h-4 w-4" />}
                onClick={() => void handleExtract()}
              >
                {running
                  ? t("nUp.processingCount", { done: doneCount, total: totalRun })
                  : validItems.length > 1
                  ? t("pdfTables.submitBatch", { count: validItems.length })
                  : t("pdfTables.submitSingle")}
              </AppButton>
            </div>
          </div>

          {running && (
            <ActivityProgress
              label={t("pdfTables.processingProgress")}
              detail={t("nUp.processingCount", { done: doneCount, total: totalRun })}
              percent={runPercent || 1}
            />
          )}
        </div>

        {runError && (
          <AppAlert variant="destructive" role="alert">
            <AlertTriangle className="h-4 w-4" />
            <AppAlertTitle>{runError}</AppAlertTitle>
          </AppAlert>
        )}

        {/* Grouped Results Inset with Interactive TableResultEditor */}
        {results.length > 0 && activeResult && (
          <section ref={resultsRef} className="scroll-mt-20 space-y-3.5 rounded-2xl border border-border/60 bg-muted/30 p-3.5 sm:space-y-4 sm:p-5" data-testid="extract-tables-results">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold">
                    {t("pdfTables.resultsTitle", {
                      tables: totalExtractedTables,
                      tableText: tableCountLabel(totalExtractedTables),
                    })}
                  </h3>
                  <p className="text-xs text-muted-foreground">{t("pdfTables.resultsSubtitle")}</p>
                </div>
              </div>
            </div>

            {zipping && <ActivityProgress label={t("pdfMeta.preparingZip")} percent={zipPercent || 1} />}
            {downloadingKey !== null && downloadPercent > 0 && (
              <ActivityProgress label={t("workspace.downloading")} percent={downloadPercent} />
            )}

            {results.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-border/50 pb-3" role="tablist">
                {results.map((resItem) => {
                  const isActive = resItem.id === activeResult.id;
                  return (
                    <button
                      key={resItem.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveResultId(resItem.id)}
                      className={cn(
                        "max-w-[240px] truncate rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "bg-background/80 text-muted-foreground hover:bg-background hover:text-foreground",
                      )}
                      title={resItem.originalName}
                    >
                      {resItem.originalName} ({resItem.tables.length})
                    </button>
                  );
                })}
              </div>
            )}

            <TableResultEditor
              tables={activeResult.tables}
              onChangeTables={updateActiveTables}
              fileName={activeResult.originalName}
              downloadingKey={downloadingKey}
              downloadPercent={downloadPercent}
              onDownloadCsv={(tbl) =>
                void handleDownloadBlob(
                  `csv-${tbl.id}`,
                  new Blob([tableToCsv(tbl.rows)], { type: "text/csv;charset=utf-8" }),
                  `${activeResult.baseName}_p${tbl.page}_table${tbl.table}.csv`,
                )
              }
              extraDownloadOptions={[
                {
                  value: "zip",
                  label:
                    results.length > 1
                      ? t("pdfMeta.downloadAllZip", { count: results.length })
                      : t("pdfTables.downloadZipSingle"),
                  shortLabel: "ZIP",
                  onDownload: () => void handleDownloadAllZip(),
                  busy: zipping,
                  busyText: `${zipPercent}%`,
                },
              ]}
              onDownloadJson={() =>
                void handleDownloadBlob(
                  "json-editor",
                  new Blob([tablesToJson(activeResult.tables)], { type: "application/json;charset=utf-8" }),
                  `${activeResult.baseName}_tables.json`,
                )
              }
            />
          </section>
        )}
      </AppCardContent>

      {/* Click-to-Preview PDF Dialog */}
      <PreviewModal
        open={!!modalPreview}
        onOpenChange={(open) => !open && closeModalPreview()}
        title={modalPreview?.title ?? ""}
        subtitle={modalPreview?.subtitle}
        bodyClassName="flex flex-col p-2 sm:p-4"
      >
        {modalPreview && (
          <iframe
            title={modalPreview.title}
            src={`${modalPreview.url}#view=Fit`}
            className="min-h-0 w-full flex-1 rounded-xl border border-border/60 bg-background"
          />
        )}
      </PreviewModal>
    </AppCard>
  );
}
