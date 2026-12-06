"use client";

import { useScrollToResult } from "@/hooks/use-scroll-to-result";
import { DragEvent, KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { FormSection, SelectInput } from "@/components/admin/entity-fields";
import { AppAlert, AppAlertTitle, AppButton, AppCard, AppCardContent, AppInput } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { formatBytes } from "@/components/tools/file-dropzone";
import { PreviewModal } from "@/components/tools/preview-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { createSmoothProgress } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { PdfPasswordRequiredError } from "@/tools/engines/pdf-metadata-editor";
import {
  DEFAULT_NUP_OPTIONS,
  buildNUpZip,
  createNUpPdf,
  createNUpSheetPreview,
  inspectPdfForNUp,
  normalizeNUpCount,
  resolveGrid,
  resolveSheetDimensions,
  type NUpBorder,
  type NUpMargin,
  type NUpOptions,
  type NUpOrder,
  type NUpOrientation,
  type NUpPageSize,
  type ProcessedNUpItem,
} from "@/tools/engines/n-up-pdf";
import type { ToolUiComponentProps } from "@/tools/ui-registry";
import { saveBlobAs as triggerBrowserDownload } from "@/lib/download";

interface QueuedNUpPdf {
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

function NUpLayoutPreview({ options }: { options: NUpOptions }) {
  const { isLandscape } = resolveSheetDimensions(options.pageSize, options.orientation, options.pagesPerSheet, 595.28, 841.89);
  const { cols, rows } = resolveGrid(options.pagesPerSheet, isLandscape);
  const slots = new Array<number>(cols * rows).fill(0);

  for (let i = 0; i < options.pagesPerSheet; i++) {
    let col: number;
    let row: number;
    if (options.order === "ttb") {
      col = Math.floor(i / rows);
      row = i % rows;
    } else if (options.order === "rtl") {
      row = Math.floor(i / cols);
      col = cols - 1 - (i % cols);
    } else {
      row = Math.floor(i / cols);
      col = i % cols;
    }
    const idx = row * cols + col;
    if (idx >= 0 && idx < slots.length) slots[idx] = i + 1;
  }

  const paddingClass =
    options.margin === "none" ? "p-0.5 gap-0.5" : options.margin === "large" ? "p-2 gap-1" : "p-1 gap-0.5";

  return (
    <div className="flex items-center gap-2.5" aria-hidden="true">
      <div
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        className={cn(
          "grid rounded-md border border-border/80 bg-muted/40 shadow-2xs",
          isLandscape ? "h-10 w-14" : "h-14 w-10",
          paddingClass,
        )}
      >
        {slots.map((pageNum, idx) => (
          <div
            key={idx}
            className={cn(
              "flex items-center justify-center rounded-[2px] bg-background/90 text-[8px] font-semibold leading-none text-foreground/75",
              options.border === "thin" ? "border border-primary/50" : "border border-border/50",
            )}
          >
            {cols <= 3 ? pageNum : ""}
          </div>
        ))}
      </div>
      <span className="text-xs font-medium text-muted-foreground">
        {cols} × {rows}
      </span>
    </div>
  );
}

/**
 * Custom Client-Side UI for `n-up-pdf` (rendered lazily via Hybrid UI Registry).
 * Supports multi-PDF upload with no size cap, 1/2/3/4/6/9/16 pages per sheet,
 * source-page matching, page flow order, margins, borders, inline unlock, and single + ZIP download.
 */
export function NUpPdfTool(_props: ToolUiComponentProps) {
  const { t } = useOptionalI18n();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [queue, setQueue] = useState<QueuedNUpPdf[]>([]);
  const [inspectPercent, setInspectPercent] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);

  const [options, setOptions] = useState<NUpOptions>(DEFAULT_NUP_OPTIONS);

  const [running, setRunning] = useState(false);
  const [runPercent, setRunPercent] = useState(0);
  const [zipping, setZipping] = useState(false);
  const [zipPercent, setZipPercent] = useState(0);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [doneCount, setDoneCount] = useState(0);
  const [totalRun, setTotalRun] = useState(0);
  const [results, setResults] = useState<ProcessedNUpItem[]>([]);
  const resultsRef = useScrollToResult<HTMLElement>(results.length > 0 && !running);
  const [runError, setRunError] = useState<string | null>(null);
  const [previewLoadingKey, setPreviewLoadingKey] = useState<string | null>(null);

  const [modalPreview, setModalPreview] = useState<
    | {
        mode: "draft";
        itemId: string;
        title: string;
        subtitle: string;
        url: string;
        sheetIndex: number;
        totalSheets: number;
      }
    | {
        mode: "result";
        title: string;
        subtitle: string;
        url: string;
        blob: Blob;
        filename: string;
      }
    | null
  >(null);
  const modalUrlRef = useRef<string | null>(null);

  const validItems = queue.filter((q) => q.status === "ready");
  const busy = running || zipping;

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

  const openModalWithResult = async (triggerKey: string, item: ProcessedNUpItem) => {
    if (previewLoadingKey !== null) return;
    const startedAt = Date.now();
    setPreviewLoadingKey(triggerKey);
    try {
      await ensureMinFeedback(startedAt, 180);
      const nextUrl = URL.createObjectURL(item.blob);
      if (modalUrlRef.current) URL.revokeObjectURL(modalUrlRef.current);
      modalUrlRef.current = nextUrl;
      setModalPreview({
        mode: "result",
        title: item.outputName,
        subtitle: `${formatBytes(item.sizeBytes)} · ${item.pagesPerSheet}-up · ${pageLabel(item.inputPages)} → ${sheetLabel(item.outputSheets)}`,
        url: nextUrl,
        blob: item.blob,
        filename: item.outputName,
      });
    } finally {
      setPreviewLoadingKey(null);
    }
  };

  const handleOpenDraftPreview = async (triggerKey: string, item: QueuedNUpPdf, sheetIndex = 0) => {
    if (previewLoadingKey !== null) return;
    const startedAt = Date.now();
    setPreviewLoadingKey(triggerKey);
    try {
      const res = await createNUpSheetPreview(item.file, options, sheetIndex, item.password);
      await ensureMinFeedback(startedAt, 180);
      const nextUrl = URL.createObjectURL(res.blob);
      if (modalUrlRef.current) URL.revokeObjectURL(modalUrlRef.current);
      modalUrlRef.current = nextUrl;
      const orientationText = res.isLandscape
        ? t("nUp.previewOrientationLandscape")
        : t("nUp.previewOrientationPortrait");
      setModalPreview({
        mode: "draft",
        itemId: item.id,
        title: item.file.name,
        subtitle: `${options.pagesPerSheet}-up (${res.cols} × ${res.rows}) · ${orientationText} · ${t("nUp.sheetCounter", {
          current: res.sheetIndex + 1,
          total: res.totalSheets,
        })}`,
        url: nextUrl,
        sheetIndex: res.sheetIndex,
        totalSheets: res.totalSheets,
      });
    } catch (err) {
      showToast.error(err instanceof Error ? err.message : t("pdfMeta.invalidPdf"));
    } finally {
      setPreviewLoadingKey(null);
    }
  };

  const pageLabel = (count: number) =>
    count === 1 ? t("pdfMeta.pageSingular") : t("pdfMeta.pagePlural", { count });

  const sheetLabel = (count: number) =>
    count === 1 ? t("nUp.sheetSingular") : t("nUp.sheetPlural", { count });

  const formatDims = (w: number, h: number) => `${Math.round(w)} × ${Math.round(h)} pt`;

  const addFiles = async (incoming: File[]) => {
    if (incoming.length === 0) return;
    const rejected: string[] = [];
    const accepted: QueuedNUpPdf[] = [];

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
    const smoothInspect = createSmoothProgress((pct) => setInspectPercent(pct), { start: 1, ceiling: 90, intervalMs: 70 });

    const inspected = await Promise.all(
      accepted.map(async (entry) => {
        try {
          const info = await inspectPdfForNUp(entry.file);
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
            dimensionsLabel: formatDims(res.info.firstWidth, res.info.firstHeight),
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
      const info = await inspectPdfForNUp(target.file, pwd);
      await ensureMinFeedback(startedAt);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === id
            ? {
                ...q,
                status: "ready",
                pageCount: info.pageCount,
                dimensionsLabel: formatDims(info.firstWidth, info.firstHeight),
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
    setResults([]);
    setRunError(null);
    if (modalPreview?.mode === "draft" && modalPreview.itemId === id) {
      closeModalPreview();
    }
  };

  const handleClearAll = () => {
    setQueue([]);
    setOptions(DEFAULT_NUP_OPTIONS);
    setResults([]);
    setDropError(null);
    setRunError(null);
    setDoneCount(0);
    setTotalRun(0);
    closeModalPreview();
  };

  const handleProcess = async () => {
    if (validItems.length === 0) return;
    const startedAt = Date.now();
    setRunning(true);
    setRunPercent(1);
    setResults([]);
    setRunError(null);
    setDoneCount(0);
    setTotalRun(validItems.length);

    const out: ProcessedNUpItem[] = [];
    const failed: string[] = [];
    const total = validItems.length;
    const ctrl = createSmoothProgress((pct) => setRunPercent(pct), { start: 1, ceiling: 92, intervalMs: 90 });

    for (let i = 0; i < total; i++) {
      const item = validItems[i];
      try {
        const created = await createNUpPdf(item.file, options, item.password);
        out.push({ id: item.id, ...created });
      } catch (err) {
        const msg = err instanceof Error ? err.message : t("pdfMeta.invalidPdf");
        failed.push(`${item.file.name}: ${msg}`);
      }
      setDoneCount(i + 1);
      ctrl.set(Math.min(99, Math.max(1, Math.round(((i + 1) / total) * 100))));
    }

    await ensureMinFeedback(startedAt);
    ctrl.finish();
    setResults(out);
    if (failed.length > 0) setRunError(failed.join(" · "));
    if (out.length > 0) {
      showToast.success(t("nUp.doneToast", { count: out.length }));
    }
    setRunning(false);
    setRunPercent(0);
  };

  const handleDownloadFile = async (key: string, blob: Blob, filename: string) => {
    if (downloadingKey !== null || zipping) return;
    setDownloadingKey(key);
    const ctrl = createSmoothProgress((pct) => setDownloadPercent(pct), { start: 1, ceiling: 92, intervalMs: 40 });
    try {
      await waitMs(250);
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
      const zipBlob = await buildNUpZip(results, (pct) => setZipPercent(pct));
      await ensureMinFeedback(startedAt);
      setZipPercent(100);
      triggerBrowserDownload(zipBlob, "n-up-pdfs.zip");
    } catch {
      showToast.error(t("pdfMeta.zipError"));
    } finally {
      setZipping(false);
      setZipPercent(0);
    }
  };

  return (
    <AppCard className="rounded-3xl border-border/80 shadow-2xs" data-testid="n-up-pdf-tool">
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
                data-testid="n-up-file-input"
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

          {inspectPercent > 0 && (
            <ActivityProgress label={t("nUp.reading")} percent={inspectPercent} />
          )}

          {dropError && (
            <AppAlert variant="destructive" role="alert">
              <AlertTriangle className="h-4 w-4" />
              <AppAlertTitle>{dropError}</AppAlertTitle>
            </AppAlert>
          )}

          {queue.length > 0 && (
            <ul className="divide-y divide-border/50" aria-label={t("pdfMeta.selectedList")}>
              {queue.map((item) => {
                const estimatedSheets =
                  item.pageCount !== undefined ? Math.ceil(item.pageCount / options.pagesPerSheet) : undefined;
                return (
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
                        {item.pageCount !== undefined && estimatedSheets !== undefined && (
                          <span className="text-xs text-muted-foreground">
                            · {pageLabel(item.pageCount)} → {sheetLabel(estimatedSheets)}
                          </span>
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

                      {item.status === "error" && (
                        <p className="text-xs font-medium text-destructive">{item.error}</p>
                      )}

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
                          onClick={() => void handleOpenDraftPreview(`queue-${item.id}`, item, 0)}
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
                );
              })}
            </ul>
          )}
        </div>

        {/* N-up Layout Options (1, 2, 3, 4, 6, 9, 16-up + page/source matching) */}
        <FormSection
          title={t("nUp.optionsHeading")}
          description={t("nUp.optionsHelp")}
          aside={<NUpLayoutPreview options={options} />}
        >
          <SelectInput
            id="n-up-count"
            label={t("nUp.pagesPerSheetLabel")}
            value={String(options.pagesPerSheet)}
            onChange={(v) => setOptions((prev) => ({ ...prev, pagesPerSheet: normalizeNUpCount(v) }))}
            disabled={busy}
            options={[
              { value: "1", label: t("nUp.layout1") },
              { value: "2", label: t("nUp.layout2") },
              { value: "3", label: t("nUp.layout3") },
              { value: "4", label: t("nUp.layout4") },
              { value: "6", label: t("nUp.layout6") },
              { value: "9", label: t("nUp.layout9") },
              { value: "16", label: t("nUp.layout16") },
            ]}
          />
          <SelectInput
            id="n-up-page-size"
            label={t("nUp.pageSizeLabel")}
            value={options.pageSize}
            onChange={(v) => setOptions((prev) => ({ ...prev, pageSize: v as NUpPageSize }))}
            disabled={busy}
            options={[
              { value: "a4", label: t("nUp.sizeA4") },
              { value: "letter", label: t("nUp.sizeLetter") },
              { value: "legal", label: t("nUp.sizeLegal") },
              { value: "source", label: t("nUp.sizeSource") },
            ]}
          />
          <SelectInput
            id="n-up-orientation"
            label={t("nUp.orientationLabel")}
            value={options.orientation}
            onChange={(v) => setOptions((prev) => ({ ...prev, orientation: v as NUpOrientation }))}
            disabled={busy}
            options={[
              { value: "auto", label: t("nUp.orientAuto") },
              { value: "match", label: t("nUp.orientMatch") },
              { value: "portrait", label: t("nUp.orientPortrait") },
              { value: "landscape", label: t("nUp.orientLandscape") },
            ]}
          />
          <SelectInput
            id="n-up-order"
            label={t("nUp.orderLabel")}
            value={options.order}
            onChange={(v) => setOptions((prev) => ({ ...prev, order: v as NUpOrder }))}
            disabled={busy}
            options={[
              { value: "ltr", label: t("nUp.orderLtr") },
              { value: "ttb", label: t("nUp.orderTtb") },
              { value: "rtl", label: t("nUp.orderRtl") },
            ]}
          />
          <SelectInput
            id="n-up-margin"
            label={t("nUp.marginLabel")}
            value={options.margin}
            onChange={(v) => setOptions((prev) => ({ ...prev, margin: v as NUpMargin }))}
            disabled={busy}
            options={[
              { value: "none", label: t("nUp.marginNone") },
              { value: "small", label: t("nUp.marginSmall") },
              { value: "medium", label: t("nUp.marginMedium") },
              { value: "large", label: t("nUp.marginLarge") },
            ]}
          />
          <SelectInput
            id="n-up-border"
            label={t("nUp.borderLabel")}
            value={options.border}
            onChange={(v) => setOptions((prev) => ({ ...prev, border: v as NUpBorder }))}
            disabled={busy}
            options={[
              { value: "none", label: t("nUp.borderNone") },
              { value: "thin", label: t("nUp.borderThin") },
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
                data-testid="n-up-preview-btn"
                loading={previewLoadingKey === "footer"}
                disabled={busy || validItems.length === 0 || (previewLoadingKey !== null && previewLoadingKey !== "footer")}
                leftIcon={<Eye className="h-4 w-4" />}
                onClick={() => validItems[0] && void handleOpenDraftPreview("footer", validItems[0], 0)}
              >
                {t("nUp.previewFile")}
              </AppButton>
              <AppButton
                type="button"
                size="default"
                className="w-full sm:w-auto"
                loading={running}
                disabled={busy || validItems.length === 0}
                leftIcon={<Sparkles className="h-4 w-4" />}
                onClick={() => void handleProcess()}
              >
                {running
                  ? t("nUp.processingCount", { done: doneCount, total: totalRun })
                  : validItems.length > 1
                  ? t("nUp.submitBatch", { count: validItems.length })
                  : t("nUp.submitSingle")}
              </AppButton>
            </div>
          </div>

          {running && (
            <ActivityProgress
              label={t("nUp.processingProgress")}
              detail={t("nUp.processingCount", { done: doneCount, total: totalRun })}
              percent={runPercent || 1}
            />
          )}
          {previewLoadingKey !== null && (
            <ActivityProgress label={t("nUp.previewUpdating")} percent={65} />
          )}
        </div>

        {runError && (
          <AppAlert variant="destructive" role="alert">
            <AlertTriangle className="h-4 w-4" />
            <AppAlertTitle>{runError}</AppAlertTitle>
          </AppAlert>
        )}

        {/* Results Dot List */}
        {results.length > 0 && (
          <section ref={resultsRef} className="scroll-mt-20 space-y-3.5 rounded-2xl border border-border/60 bg-muted/30 p-3.5 sm:space-y-4 sm:p-5" data-testid="n-up-results">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold">{t("nUp.resultsTitle", { count: results.length })}</h3>
                  <p className="text-xs text-muted-foreground">{t("pdfMeta.resultsSubtitle")}</p>
                </div>
              </div>

              {results.length === 1 ? (
                <AppButton
                  type="button"
                  size="default"
                  loading={downloadingKey === "primary"}
                  loadingText={`${t("workspace.downloading")} ${downloadPercent}%`}
                  disabled={downloadingKey !== null && downloadingKey !== "primary"}
                  leftIcon={<Download className="h-4 w-4" />}
                  onClick={() => void handleDownloadFile("primary", results[0].blob, results[0].outputName)}
                >
                  {t("pdfMeta.downloadPdf")}
                </AppButton>
              ) : (
                <AppButton
                  type="button"
                  size="default"
                  loading={zipping}
                  loadingText={`${t("pdfMeta.preparingZip")} ${zipPercent}%`}
                  disabled={downloadingKey !== null}
                  leftIcon={<Archive className="h-4 w-4" />}
                  onClick={() => void handleDownloadAllZip()}
                >
                  {t("pdfMeta.downloadAllZip", { count: results.length })}
                </AppButton>
              )}
            </div>

            {zipping && <ActivityProgress label={t("pdfMeta.preparingZip")} percent={zipPercent || 1} />}
            {downloadingKey !== null && downloadPercent > 0 && (
              <ActivityProgress label={t("workspace.downloading")} percent={downloadPercent} />
            )}

            <ul className="divide-y divide-border/50">
              {results.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate text-sm font-medium" title={item.outputName}>
                      {item.outputName}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        · {formatBytes(item.sizeBytes)} · {item.pagesPerSheet}-up · {pageLabel(item.inputPages)} →{" "}
                        {sheetLabel(item.outputSheets)}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      title={t("nUp.previewFile")}
                      aria-label={t("nUp.previewFile")}
                      loading={previewLoadingKey === `res-${item.id}`}
                      disabled={zipping || (previewLoadingKey !== null && previewLoadingKey !== `res-${item.id}`)}
                      className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => void openModalWithResult(`res-${item.id}`, item)}
                    >
                      <span className="sr-only sm:not-sr-only">{t("nUp.previewFile")}</span>
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="soft"
                      size="sm"
                      title={t("workspace.download")}
                      className={cn(
                        "h-8 shrink-0 gap-0 sm:gap-1.5",
                        downloadingKey === item.id ? "px-2.5" : "w-8 px-0 sm:w-auto sm:px-3",
                      )}
                      loading={downloadingKey === item.id}
                      loadingText={t("workspace.downloading")}
                      disabled={zipping || (downloadingKey !== null && downloadingKey !== item.id)}
                      leftIcon={<Download className="h-3.5 w-3.5" />}
                      onClick={() => void handleDownloadFile(item.id, item.blob, item.outputName)}
                    >
                      <span className="sr-only sm:not-sr-only">{t("workspace.download")}</span>
                    </AppButton>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </AppCardContent>

      {/* Click-to-Preview PDF Modal */}
      <PreviewModal
        open={!!modalPreview}
        onOpenChange={(open) => !open && closeModalPreview()}
        title={modalPreview?.title ?? ""}
        subtitle={modalPreview?.subtitle}
        bodyClassName="flex flex-col p-2 sm:p-4"
        headerActions={
          <>
            {modalPreview?.mode === "draft" && modalPreview.totalSheets > 1 && (
              <div className="flex items-center gap-1 sm:gap-1.5">
                <AppButton
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={t("nUp.prevSheet")}
                  disabled={modalPreview.sheetIndex <= 0 || previewLoadingKey !== null}
                  onClick={() => {
                    const target = validItems.find((q) => q.id === modalPreview.itemId);
                    if (target) void handleOpenDraftPreview("sheet", target, modalPreview.sheetIndex - 1);
                  }}
                >
                  <ChevronLeft className="h-4 w-4" />
                </AppButton>
                <span className="px-1 text-xs font-medium text-muted-foreground sm:px-2">
                  {t("nUp.sheetCounter", {
                    current: modalPreview.sheetIndex + 1,
                    total: modalPreview.totalSheets,
                  })}
                </span>
                <AppButton
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={t("nUp.nextSheet")}
                  disabled={modalPreview.sheetIndex >= modalPreview.totalSheets - 1 || previewLoadingKey !== null}
                  onClick={() => {
                    const target = validItems.find((q) => q.id === modalPreview.itemId);
                    if (target) void handleOpenDraftPreview("sheet", target, modalPreview.sheetIndex + 1);
                  }}
                >
                  <ChevronRight className="h-4 w-4" />
                </AppButton>
              </div>
            )}
            {modalPreview?.mode === "result" && (
              <AppButton
                type="button"
                size="sm"
                title={t("workspace.download")}
                loading={downloadingKey === "modal"}
                loadingText={t("workspace.downloading")}
                className={cn(
                  "h-8 gap-0 sm:gap-1.5",
                  downloadingKey === "modal" ? "px-2.5" : "w-8 px-0 sm:w-auto sm:px-3",
                )}
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => void handleDownloadFile("modal", modalPreview.blob, modalPreview.filename)}
              >
                <span className="sr-only sm:not-sr-only">{t("workspace.download")}</span>
              </AppButton>
            )}
          </>
        }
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
