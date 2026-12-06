"use client";

import { DragEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Info,
  Loader2,
  Maximize2,
  Printer,
  RotateCcw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { FormSection, SelectInput, TextInput } from "@/components/admin/entity-fields";
import { AppAlert, AppAlertTitle, AppButton, AppCard, AppCardContent, AppInput } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { formatBytes } from "@/components/tools/file-dropzone";
import { PreviewModal } from "@/components/tools/preview-modal";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOptionalI18n } from "@/context/i18n-provider";
import { createSmoothProgress } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { PdfPasswordRequiredError } from "@/tools/engines/pdf-metadata-editor";
import {
  DEFAULT_READER_OPTIONS,
  buildPdfViewerUrl,
  clampPageNumber,
  inspectPdfForReader,
  type PdfReaderOptions,
  type ReaderDocumentInfo,
  type ReaderHeight,
  type ReaderToolbarMode,
  type ReaderViewMode,
} from "@/tools/engines/pdf-reader";
import type { ToolUiComponentProps } from "@/tools/ui-registry";
import { saveBlobAs as triggerBrowserDownload } from "@/lib/download";

interface QueuedReaderPdf {
  id: string;
  file: File;
  status: "inspecting" | "ready" | "needsPassword" | "error";
  info?: ReaderDocumentInfo;
  viewBlob?: Blob;
  blobUrl?: string;
  error?: string;
  passwordInput?: string;
  unlocking?: boolean;
}

const isPdfFile = (f: File) => /\.pdf$/i.test(f.name) || f.type === "application/pdf";

const waitMs = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

const ensureMinFeedback = async (startedAt: number, minMs = 220) => {
  const remaining = minMs - (Date.now() - startedAt);
  if (remaining > 0) await waitMs(remaining);
};

const stemOf = (name: string) => name.replace(/\.pdf$/i, "").trim() || "document";

function downloadFilenameFor(item: QueuedReaderPdf): string {
  if (item.info?.unlocked) {
    return `${stemOf(item.file.name)}_unlocked.pdf`;
  }
  return item.file.name;
}

const HEIGHT_CLASS: Record<ReaderHeight, string> = {
  compact: "h-[560px]",
  standard: "h-[720px]",
  tall: "h-[880px]",
};

/**
 * Custom Client-Side UI for `pdf-reader` (rendered lazily via Hybrid UI Registry).
 * Zero server upload: inspects PDF structure and metadata locally via @cantoo/pdf-lib,
 * supports multi-PDF batch switching, inline unlock of password-locked PDFs, page stepper,
 * zoom/toolbar options, inline metadata panel, print/new-tab/fullscreen modal, and download.
 */
export function PdfReaderTool(_props: ToolUiComponentProps) {
  const { t } = useOptionalI18n();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());

  const [queue, setQueue] = useState<QueuedReaderPdf[]>([]);
  const [inspectPercent, setInspectPercent] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);

  const [options, setOptions] = useState<PdfReaderOptions>(DEFAULT_READER_OPTIONS);
  const [startPageInput, setStartPageInput] = useState("1");

  const [stageOpen, setStageOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [navVersion, setNavVersion] = useState(0);
  const [showInfo, setShowInfo] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [openProgress, setOpenProgress] = useState(0);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);

  const registerBlobUrl = (blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current.add(url);
    return url;
  };

  const revokeManagedUrl = (url?: string) => {
    if (!url) return;
    blobUrlsRef.current.delete(url);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
      urls.clear();
    };
  }, []);

  const validItems = useMemo(
    () => queue.filter((q) => q.status === "ready" && q.info && q.blobUrl),
    [queue],
  );

  const activeItem = useMemo(
    () => validItems.find((q) => q.id === activeId) ?? validItems[0] ?? null,
    [validItems, activeId],
  );

  const inspecting = queue.some((q) => q.status === "inspecting");

  const pageLabel = (count: number) =>
    count === 1 ? t("pdfMeta.pageSingular") : t("pdfMeta.pagePlural", { count });

  const addFiles = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    if (arr.length === 0) return;

    const validPdfs = arr.filter(isPdfFile);
    const rejected = arr.length - validPdfs.length;
    setDropError(rejected > 0 ? t("workspace.onlyAllowedFiles", { allowed: ".pdf" }) : null);
    if (validPdfs.length === 0) return;

    const created: QueuedReaderPdf[] = validPdfs.map((file) => ({
      id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      status: "inspecting",
    }));

    setQueue((prev) => [...prev, ...created]);
    setInspectPercent(1);
    let doneCount = 0;
    const smoothInspect = createSmoothProgress((pct) => setInspectPercent(pct), { start: 1, ceiling: 90, intervalMs: 70 });

    void Promise.all(
      created.map((item) =>
        inspectPdfForReader(item.file)
          .then((inspected) => {
            const url = registerBlobUrl(inspected.viewBlob);
            setQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? { ...q, status: "ready", info: inspected.info, viewBlob: inspected.viewBlob, blobUrl: url }
                  : q,
              ),
            );
          })
          .catch((err) => {
            if (err instanceof PdfPasswordRequiredError) {
              setQueue((prev) =>
                prev.map((q) =>
                  q.id === item.id
                    ? { ...q, status: "needsPassword", error: t("pdfMeta.passwordRequired"), passwordInput: "" }
                    : q,
                ),
              );
              return;
            }
            setQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? { ...q, status: "error", error: err instanceof Error ? err.message : t("pdfMeta.invalidPdf") }
                  : q,
              ),
            );
          })
          .finally(() => {
            doneCount += 1;
            smoothInspect.set(Math.min(99, Math.max(1, Math.round((doneCount / created.length) * 100))));
          }),
      ),
    ).finally(() => {
      smoothInspect.finish();
      setInspectPercent(0);
    });
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (loadingKey !== null) return;
    addFiles(e.dataTransfer.files);
  };

  const handleZoneKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (loadingKey === null) inputRef.current?.click();
    }
  };

  const removeQueued = (id: string) => {
    setQueue((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target?.blobUrl) revokeManagedUrl(target.blobUrl);
      const next = prev.filter((q) => q.id !== id);
      if (!next.some((q) => q.status === "ready")) {
        setStageOpen(false);
        setFullscreenOpen(false);
        setActiveId(null);
      } else if (activeId === id) {
        const nextReady = next.find((q) => q.status === "ready");
        if (nextReady?.info) {
          setActiveId(nextReady.id);
          setCurrentPage(clampPageNumber(options.startPage, nextReady.info.pageCount));
          setNavVersion((v) => v + 1);
        }
      }
      return next;
    });
  };

  const clearAll = () => {
    for (const q of queue) {
      if (q.blobUrl) revokeManagedUrl(q.blobUrl);
    }
    setQueue([]);
    setStageOpen(false);
    setFullscreenOpen(false);
    setActiveId(null);
    setShowInfo(false);
    setDropError(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleUnlock = async (itemId: string) => {
    const target = queue.find((q) => q.id === itemId);
    if (!target || !target.passwordInput?.trim()) return;
    const pwd = target.passwordInput;

    setQueue((prev) => prev.map((q) => (q.id === itemId ? { ...q, unlocking: true } : q)));
    try {
      const inspected = await inspectPdfForReader(target.file, pwd);
      if (target.blobUrl) revokeManagedUrl(target.blobUrl);
      const url = registerBlobUrl(inspected.viewBlob);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === itemId
            ? {
                ...q,
                status: "ready",
                unlocking: false,
                info: inspected.info,
                viewBlob: inspected.viewBlob,
                blobUrl: url,
                error: undefined,
                passwordInput: undefined,
              }
            : q,
        ),
      );
    } catch {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === itemId ? { ...q, unlocking: false, error: t("pdfMeta.wrongPassword") } : q,
        ),
      );
    }
  };

  const openDocument = async (
    key: string,
    item: QueuedReaderPdf,
    mode: "inline" | "fullscreen",
  ) => {
    if (!item.info || !item.blobUrl || loadingKey !== null) return;
    const startedAt = Date.now();
    setLoadingKey(key);
    const ctrl = createSmoothProgress((pct) => setOpenProgress(pct), { start: 1, ceiling: 92, intervalMs: 40 });
    try {
      const targetPage = clampPageNumber(options.startPage, item.info.pageCount);
      await ensureMinFeedback(startedAt);
      ctrl.finish();
      setActiveId(item.id);
      setCurrentPage(targetPage);
      setNavVersion((v) => v + 1);
      setStageOpen(true);
      if (mode === "fullscreen") {
        setFullscreenOpen(true);
      } else if (key === "open") {
        showToast.success(t("pdfReader.openedToast", { name: item.file.name }));
      }
    } finally {
      setLoadingKey(null);
      setOpenProgress(0);
    }
  };

  const selectActivePdf = (item: QueuedReaderPdf) => {
    if (!item.info) return;
    setActiveId(item.id);
    setCurrentPage(clampPageNumber(options.startPage, item.info.pageCount));
    setNavVersion((v) => v + 1);
  };

  const goToPage = (nextPage: number) => {
    if (!activeItem?.info) return;
    const clamped = clampPageNumber(nextPage, activeItem.info.pageCount);
    setCurrentPage(clamped);
    setNavVersion((v) => v + 1);
  };

  const handleDownload = async (key: string, item: QueuedReaderPdf) => {
    if (!item.viewBlob || downloadingKey !== null) return;
    const startedAt = Date.now();
    setDownloadingKey(key);
    const ctrl = createSmoothProgress((pct) => setDownloadProgress(pct), { start: 1, ceiling: 92, intervalMs: 40 });
    try {
      await ensureMinFeedback(startedAt);
      ctrl.finish();
      triggerBrowserDownload(item.viewBlob, downloadFilenameFor(item));
    } finally {
      setDownloadingKey(null);
      setDownloadProgress(0);
    }
  };

  const activeViewerSrc = useMemo(() => {
    if (!activeItem?.blobUrl) return "";
    return buildPdfViewerUrl(activeItem.blobUrl, currentPage, options.viewMode, options.showToolbar);
  }, [activeItem?.blobUrl, currentPage, options.viewMode, options.showToolbar]);

  const handlePrint = () => {
    if (!activeViewerSrc) return;
    try {
      const win = iframeRef.current?.contentWindow;
      if (win && typeof win.print === "function") {
        win.focus();
        win.print();
        return;
      }
    } catch {
      /* fallback below when cross-window print is unavailable */
    }
    window.open(activeViewerSrc, "_blank", "noopener,noreferrer");
  };

  const infoRows = useMemo(() => {
    if (!activeItem?.info) return [];
    const { info } = activeItem;
    const empty = t("pdfReader.infoEmpty");
    return [
      { label: t("pdfMeta.titleLabel"), value: info.title || empty },
      { label: t("pdfMeta.authorLabel"), value: info.author || empty },
      { label: t("pdfMeta.subjectLabel"), value: info.subject || empty },
      { label: t("pdfMeta.keywordsLabel"), value: info.keywords || empty },
      { label: t("pdfMeta.shortCreator"), value: info.creator || empty },
      { label: t("pdfMeta.shortProducer"), value: info.producer || empty },
      { label: t("pdfReader.infoPages"), value: String(info.pageCount) },
      { label: t("pdfReader.infoDimensions"), value: info.paperLabel },
      { label: t("pdfReader.infoSize"), value: formatBytes(activeItem.file.size) },
      ...(info.creationDate ? [{ label: t("pdfReader.infoCreated"), value: info.creationDate }] : []),
      ...(info.modificationDate ? [{ label: t("pdfReader.infoModified"), value: info.modificationDate }] : []),
    ];
  }, [activeItem, t]);

  return (
    <AppCard className="rounded-3xl border-border/80 shadow-2xs">
      <AppCardContent className="space-y-5 p-4 sm:space-y-7 sm:p-6 md:p-8">
        {/* Dropzone + Card-less Queue List */}
        <div className="space-y-4">
          <div className="relative">
            {queue.length > 0 && (
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                title={t("workspace.clear")}
                aria-label={t("workspace.clear")}
                className="absolute right-2.5 top-2.5 z-10 h-8 w-8 gap-0 bg-background/80 px-0 backdrop-blur-md sm:right-3 sm:top-3 sm:w-auto sm:gap-1.5 sm:px-3"
                disabled={loadingKey !== null}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={(e) => {
                  e.stopPropagation();
                  clearAll();
                }}
              >
                <span className="sr-only sm:not-sr-only">{t("workspace.clear")}</span>
              </AppButton>
            )}

            <div
              role="button"
              tabIndex={loadingKey !== null ? -1 : 0}
              aria-label={t("pdfMeta.dropAria")}
              onClick={() => loadingKey === null && inputRef.current?.click()}
              onKeyDown={handleZoneKeyDown}
              onDragOver={(e) => {
                e.preventDefault();
                if (loadingKey === null) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-4 py-7 text-center transition-colors sm:px-6 sm:py-9",
                dragging ? "border-primary bg-primary/5" : "border-border/80 hover:border-primary/50 hover:bg-muted/20",
                queue.length > 0 && "pt-11 sm:pt-9",
                loadingKey !== null && "pointer-events-none opacity-60",
              )}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <UploadCloud className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {queue.length > 0 ? t("pdfMeta.dropMore") : t("pdfMeta.dropPrompt")}
                </p>
                <p className="text-xs text-muted-foreground">{t("pdfMeta.dropHint")}</p>
              </div>
              <input
                ref={inputRef}
                id={inputId}
                data-testid="pdf-reader-file-input"
                type="file"
                accept=".pdf,application/pdf"
                multiple
                className="sr-only"
                onChange={(e) => {
                  if (e.target.files) addFiles(e.target.files);
                  e.currentTarget.value = "";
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
              {queue.map((item) => (
                <li key={item.id} className="flex flex-wrap items-start gap-3 py-3">
                  <span
                    className={cn(
                      "mt-2 h-1.5 w-1.5 shrink-0 rounded-full",
                      item.status === "error"
                        ? "bg-destructive"
                        : item.status === "needsPassword"
                        ? "bg-amber-500"
                        : activeItem?.id === item.id && stageOpen
                        ? "bg-emerald-500"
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
                      {item.info && (
                        <>
                          <span className="text-xs text-muted-foreground">· {pageLabel(item.info.pageCount)}</span>
                          <span className="text-xs text-muted-foreground">· {item.info.paperLabel}</span>
                          {item.info.unlocked && (
                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                              {t("pdfReader.unlockedBadge")}
                            </span>
                          )}
                        </>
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
                            disabled={item.unlocking}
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
                        title={t("pdfReader.readRow")}
                        aria-label={t("pdfReader.readRow")}
                        loading={loadingKey === `row-${item.id}`}
                        disabled={loadingKey !== null && loadingKey !== `row-${item.id}`}
                        className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                        leftIcon={<BookOpen className="h-3.5 w-3.5" />}
                        onClick={() => void openDocument(`row-${item.id}`, item, "inline")}
                      >
                        <span className="sr-only sm:not-sr-only">{t("pdfReader.readRow")}</span>
                      </AppButton>
                    )}
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      disabled={loadingKey !== null}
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

        {/* Reader Settings (Balanced 2-Column Grid) */}
        <FormSection title={t("pdfReader.optionsHeading")} description={t("pdfReader.optionsHelp")}>
          <SelectInput
            id="pdf-reader-view"
            label={t("pdfReader.viewModeLabel")}
            value={options.viewMode}
            onChange={(v) => setOptions((prev) => ({ ...prev, viewMode: v as ReaderViewMode }))}
            disabled={loadingKey !== null}
            options={[
              { value: "FitH", label: t("pdfReader.viewFitH") },
              { value: "Fit", label: t("pdfReader.viewFit") },
              { value: "FitV", label: t("pdfReader.viewFitV") },
              { value: "75", label: t("pdfReader.zoom75") },
              { value: "100", label: t("pdfReader.zoom100") },
              { value: "125", label: t("pdfReader.zoom125") },
              { value: "150", label: t("pdfReader.zoom150") },
            ]}
          />
          <TextInput
            id="pdf-reader-start-page"
            label={t("pdfReader.startPageLabel")}
            type="number"
            min={1}
            value={startPageInput}
            onChange={(v) => {
              setStartPageInput(v);
              const n = Number.parseInt(v, 10);
              setOptions((prev) => ({
                ...prev,
                startPage: Number.isFinite(n) && n >= 1 ? n : 1,
              }));
            }}
            disabled={loadingKey !== null}
          />
          <SelectInput
            id="pdf-reader-toolbar"
            label={t("pdfReader.toolbarLabel")}
            value={options.showToolbar}
            onChange={(v) =>
              setOptions((prev) => ({ ...prev, showToolbar: v === "hide" ? "hide" : "show" as ReaderToolbarMode }))
            }
            disabled={loadingKey !== null}
            options={[
              { value: "show", label: t("pdfReader.toolbarShow") },
              { value: "hide", label: t("pdfReader.toolbarHide") },
            ]}
          />
          <SelectInput
            id="pdf-reader-height"
            label={t("pdfReader.heightLabel")}
            value={options.viewerHeight}
            onChange={(v) => setOptions((prev) => ({ ...prev, viewerHeight: v as ReaderHeight }))}
            disabled={loadingKey !== null}
            options={[
              { value: "compact", label: t("pdfReader.heightCompact") },
              { value: "standard", label: t("pdfReader.heightStandard") },
              { value: "tall", label: t("pdfReader.heightTall") },
            ]}
          />
        </FormSection>

        {/* Primary Action Footer */}
        <div className="border-t border-border/50 pt-4 sm:pt-5">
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
                data-testid="pdf-reader-fullscreen-btn"
                loading={loadingKey === "fullscreen-footer"}
                disabled={inspecting || validItems.length === 0 || (loadingKey !== null && loadingKey !== "fullscreen-footer")}
                leftIcon={<Maximize2 className="h-4 w-4" />}
                onClick={() => {
                  const target = activeItem ?? validItems[0];
                  if (target) void openDocument("fullscreen-footer", target, "fullscreen");
                }}
              >
                {t("pdfReader.fullscreen")}
              </AppButton>
              <AppButton
                type="button"
                size="default"
                className="w-full sm:w-auto"
                data-testid="pdf-reader-open-btn"
                loading={loadingKey === "open"}
                disabled={inspecting || validItems.length === 0 || (loadingKey !== null && loadingKey !== "open")}
                leftIcon={<BookOpen className="h-4 w-4" />}
                onClick={() => {
                  const target = activeItem ?? validItems[0];
                  if (target) void openDocument("open", target, "inline");
                }}
              >
                {validItems.length > 1
                  ? t("pdfReader.openBatch", { count: validItems.length })
                  : t("pdfReader.openSingle")}
              </AppButton>
            </div>
          </div>
          {loadingKey !== null && openProgress > 0 && (
            <ActivityProgress label={t("nUp.reading")} percent={openProgress} className="mt-3" />
          )}
        </div>

        {/* Inline Grouped Reader Stage */}
        {stageOpen && activeItem?.info && activeItem.blobUrl && (
          <section
            data-testid="pdf-reader-stage"
            className="space-y-3.5 rounded-2xl border border-border/60 bg-muted/30 p-3.5 sm:space-y-4 sm:p-5"
          >
            {validItems.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-border/50 pb-3" role="tablist">
                {validItems.map((item) => {
                  const isActive = item.id === activeItem.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => selectActivePdf(item)}
                      className={cn(
                        "max-w-[220px] truncate rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "bg-background/80 text-muted-foreground hover:bg-background hover:text-foreground",
                      )}
                      title={item.file.name}
                    >
                      {item.file.name}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <h3 className="truncate text-sm font-semibold" title={activeItem.file.name}>
                  {activeItem.file.name}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {formatBytes(activeItem.file.size)} · {pageLabel(activeItem.info.pageCount)} · {activeItem.info.paperLabel}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeItem.info.pageCount > 1 && (
                  <div className="flex items-center gap-1 pr-1">
                    <AppButton
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={t("pdfReader.prevPage")}
                      disabled={currentPage <= 1}
                      onClick={() => goToPage(currentPage - 1)}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </AppButton>
                    <span className="px-1.5 text-xs font-medium text-muted-foreground">
                      {t("pdfReader.pageCounter", { current: currentPage, total: activeItem.info.pageCount })}
                    </span>
                    <AppButton
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={t("pdfReader.nextPage")}
                      disabled={currentPage >= activeItem.info.pageCount}
                      onClick={() => goToPage(currentPage + 1)}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </AppButton>
                  </div>
                )}

                <Select
                  value={options.viewMode}
                  onValueChange={(v) => {
                    setOptions((prev) => ({ ...prev, viewMode: v as ReaderViewMode }));
                    setNavVersion((n) => n + 1);
                  }}
                >
                  <SelectTrigger aria-label={t("pdfReader.viewModeLabel")} className="h-8 w-[108px] rounded-lg text-xs sm:w-[132px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FitH">{t("pdfReader.viewFitH")}</SelectItem>
                    <SelectItem value="Fit">{t("pdfReader.viewFit")}</SelectItem>
                    <SelectItem value="FitV">{t("pdfReader.viewFitV")}</SelectItem>
                    <SelectItem value="75">{t("pdfReader.zoom75")}</SelectItem>
                    <SelectItem value="100">{t("pdfReader.zoom100")}</SelectItem>
                    <SelectItem value="125">{t("pdfReader.zoom125")}</SelectItem>
                    <SelectItem value="150">{t("pdfReader.zoom150")}</SelectItem>
                  </SelectContent>
                </Select>

                <AppButton
                  type="button"
                  variant={showInfo ? "soft" : "ghost"}
                  size="sm"
                  data-testid="pdf-reader-info-toggle"
                  title={t("pdfReader.infoBtn")}
                  aria-label={t("pdfReader.infoBtn")}
                  className="h-8 w-8 gap-0 px-0 md:w-auto md:gap-1.5 md:px-2.5"
                  leftIcon={<Info className="h-3.5 w-3.5" />}
                  onClick={() => setShowInfo((prev) => !prev)}
                >
                  <span className="sr-only md:not-sr-only">{t("pdfReader.infoBtn")}</span>
                </AppButton>

                <AppButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  title={t("pdfReader.printBtn")}
                  aria-label={t("pdfReader.printBtn")}
                  className="h-8 w-8 gap-0 px-0 md:w-auto md:gap-1.5 md:px-2.5"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  onClick={handlePrint}
                >
                  <span className="sr-only md:not-sr-only">{t("pdfReader.printBtn")}</span>
                </AppButton>

                <AppButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  title={t("pdfReader.newTabBtn")}
                  aria-label={t("pdfReader.newTabBtn")}
                  className="h-8 w-8 gap-0 px-0 md:w-auto md:gap-1.5 md:px-2.5"
                  leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
                  onClick={() => window.open(activeViewerSrc, "_blank", "noopener,noreferrer")}
                >
                  <span className="sr-only md:not-sr-only">{t("pdfReader.newTabBtn")}</span>
                </AppButton>

                <AppButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  title={t("pdfReader.fullscreen")}
                  aria-label={t("pdfReader.fullscreen")}
                  className="h-8 w-8 gap-0 px-0 md:w-auto md:gap-1.5 md:px-2.5"
                  leftIcon={<Maximize2 className="h-3.5 w-3.5" />}
                  onClick={() => setFullscreenOpen(true)}
                >
                  <span className="sr-only md:not-sr-only">{t("pdfReader.fullscreen")}</span>
                </AppButton>

                <AppButton
                  type="button"
                  variant="soft"
                  size="sm"
                  title={t("workspace.download")}
                  loading={downloadingKey === "inline"}
                  loadingText={`${t("workspace.downloading")} ${downloadProgress}%`}
                  disabled={downloadingKey !== null && downloadingKey !== "inline"}
                  className={cn(
                    "h-8 gap-0 md:gap-1.5",
                    downloadingKey === "inline" ? "px-2.5" : "w-8 px-0 md:w-auto md:px-2.5",
                  )}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                  onClick={() => void handleDownload("inline", activeItem)}
                >
                  <span className="sr-only md:not-sr-only">{t("workspace.download")}</span>
                </AppButton>
              </div>
            </div>

            {downloadingKey !== null && downloadProgress > 0 && (
              <ActivityProgress label={t("workspace.downloading")} percent={downloadProgress} />
            )}

            {showInfo && (
              <dl
                data-testid="pdf-reader-info"
                aria-label={t("pdfReader.infoHeading")}
                className="grid grid-cols-1 gap-x-6 gap-y-2.5 rounded-xl border border-border/60 bg-background/70 p-4 text-xs sm:grid-cols-2 lg:grid-cols-3"
              >
                {infoRows.map((row) => (
                  <div key={row.label} className="min-w-0">
                    <dt className="text-muted-foreground">{row.label}</dt>
                    <dd className="truncate font-medium text-foreground" title={row.value}>
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            <iframe
              ref={iframeRef}
              key={`${activeItem.id}-${navVersion}-${options.viewMode}-${options.showToolbar}`}
              src={activeViewerSrc}
              title={activeItem.file.name}
              className={cn(
                "w-full rounded-xl border border-border/60 bg-background",
                HEIGHT_CLASS[options.viewerHeight],
              )}
            />
          </section>
        )}
      </AppCardContent>

      {/* Fullscreen Reader Modal */}
      <PreviewModal
        open={fullscreenOpen && !!activeItem}
        onOpenChange={setFullscreenOpen}
        defaultFullscreen
        title={activeItem?.file.name ?? ""}
        subtitle={
          activeItem?.info
            ? `${formatBytes(activeItem.file.size)} · ${pageLabel(activeItem.info.pageCount)} · ${activeItem.info.paperLabel}`
            : undefined
        }
        bodyClassName="flex flex-col p-2 sm:p-4"
        headerActions={
          <>
            {activeItem?.info && activeItem.info.pageCount > 1 && (
              <div className="flex items-center gap-1 pr-0.5 sm:pr-1">
                <AppButton
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={t("pdfReader.prevPage")}
                  disabled={currentPage <= 1}
                  onClick={() => goToPage(currentPage - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </AppButton>
                <span className="px-1 text-xs font-medium text-muted-foreground sm:px-2">
                  {t("pdfReader.pageCounter", { current: currentPage, total: activeItem.info.pageCount })}
                </span>
                <AppButton
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={t("pdfReader.nextPage")}
                  disabled={currentPage >= activeItem.info.pageCount}
                  onClick={() => goToPage(currentPage + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </AppButton>
              </div>
            )}

            <AppButton
              type="button"
              variant="outline"
              size="sm"
              title={t("pdfReader.newTabBtn")}
              aria-label={t("pdfReader.newTabBtn")}
              className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
              leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
              onClick={() => activeViewerSrc && window.open(activeViewerSrc, "_blank", "noopener,noreferrer")}
            >
              <span className="sr-only sm:not-sr-only">{t("pdfReader.newTabBtn")}</span>
            </AppButton>

            {activeItem && (
              <AppButton
                type="button"
                size="sm"
                title={t("workspace.download")}
                loading={downloadingKey === "modal"}
                loadingText={t("workspace.downloading")}
                disabled={downloadingKey !== null && downloadingKey !== "modal"}
                className={cn(
                  "h-8 gap-0 sm:gap-1.5",
                  downloadingKey === "modal" ? "px-2.5" : "w-8 px-0 sm:w-auto sm:px-2.5",
                )}
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => void handleDownload("modal", activeItem)}
              >
                <span className="sr-only sm:not-sr-only">{t("workspace.download")}</span>
              </AppButton>
            )}
          </>
        }
      >
        {activeItem && (
          <iframe
            key={`modal-${activeItem.id}-${navVersion}-${options.viewMode}-${options.showToolbar}`}
            title={`${activeItem.file.name} fullscreen`}
            src={activeViewerSrc}
            className="min-h-0 w-full flex-1 rounded-xl border border-border/60 bg-background"
          />
        )}
      </PreviewModal>
    </AppCard>
  );
}
