"use client";

import { saveBlobAs } from "@/lib/download";
import { useScrollToResult } from "@/hooks/use-scroll-to-result";
import { DragEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  ImagePlus,
  Loader2,
  LockOpen,
  RotateCcw,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { CheckInput, FieldShell, FormSection, SelectInput, TextArea, TextInput } from "@/components/admin/entity-fields";
import { AppAlert, AppAlertTitle, AppButton, AppCard, AppCardContent, AppColorInput, AppInput, AppMarginInput, AppSlider } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { formatBytes } from "@/components/tools/file-dropzone";
import { PreviewModal } from "@/components/tools/preview-modal";
import { TableResultEditor, type EditableTable } from "@/components/tools/table-result-editor";
import { useOptionalI18n } from "@/context/i18n-provider";
import { createSmoothProgress } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { PdfPasswordCard } from "@/components/tools/pdf/pdf-password-card";
import { tablesToCombinedCsv } from "@/tools/engines/extract-pdf-tables";
import { tablesToXlsxBlob } from "@/tools/pdf/convert-extra-engines";
import {
  MIGRATED_PDF_TOOLS,
  PdfPasswordRequiredError,
  buildZipArchive,
  inspectPdfSummary,
  type BatchResultItem,
  type InspectedFormField,
  type MigratedPdfToolConfig,
  type PdfToolOptionField,
} from "@/tools/pdf";
import type { ToolUiComponentProps } from "@/tools/ui-registry";
import { ImagePlacer } from "@/components/tools/pdf/image-placer";
import { SignEditor } from "@/components/tools/pdf/sign-editor";
import { PagePicker } from "@/components/tools/pdf/page-picker";
import { SplitPlanner } from "@/components/tools/pdf/split-planner";
import { PageNumberLivePreview, WatermarkLivePreview } from "@/components/tools/pdf/tool-live-previews";
import { watermarkStyleById } from "@/tools/pdf/watermark-styles";
import type { SignStamp } from "@/components/tools/pdf/signature-utils";
import { TextPlacer } from "@/components/tools/pdf/text-placer";
import { FilePreviewModal, isPreviewableFile, textCounts, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { AdminTestFilesModal } from "@/components/tools/admin-test-files-modal";
import { FileTypeTile, UploadDropArea } from "@/components/tools/upload-drop-area";
import { fileExtLabel, fileKind } from "@/components/tools/file-kind";
import { HeaderFooterPlacer } from "@/components/tools/pdf/header-footer-placer";
import { HeaderFooterFields } from "@/components/tools/pdf/header-footer-fields";
import { CropPlacer } from "@/components/tools/pdf/crop-placer";
import { HEADER_FOOTER_SLOTS } from "@/tools/pdf/annotate-engines";
import { fillDefaults, isEmptyValue, numberPlaceholder } from "@/lib/option-defaults";


/** Small file-type tile for a result row (same look as the result card). */
function ResultFileTile({ filename }: { filename: string }) {
  const kind = fileKind(filename);
  const ext = fileExtLabel(filename);
  return (
    <span className={cn("flex h-11 w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl ring-1 ring-inset", kind.tone)} aria-hidden="true">
      <kind.Icon className="h-5 w-5" strokeWidth={1.75} />
      {ext && <span className="text-[8px] font-bold leading-none tracking-wide">{ext}</span>}
    </span>
  );
}

const pagesLabel = (n: number) => `${n} ${n === 1 ? "page" : "pages"}`;
interface QueuedFileItem {
  id: string;
  file: File;
  status: "inspecting" | "ready" | "needsPassword" | "error";
  pageCount?: number;
  dimensionsLabel?: string;
  formFields?: InspectedFormField[];
  error?: string;
  password?: string;
  passwordInput?: string;
  /** The last password tried was wrong (vs. none tried yet). */
  wrongPassword?: boolean;
  /** Opened with a password the user typed. */
  unlocked?: boolean;
  unlocking?: boolean;
}

type ModalPreviewState =
  | { kind: "pdf"; title: string; subtitle: string; url: string; blob?: Blob; filename?: string }
  | { kind: "images"; title: string; subtitle: string; images: { pageNumber: number; filename: string; url: string; blob: Blob }[]; zipBlob: Blob; filename: string }
  | { kind: "text"; title: string; subtitle: string; text: string; blob: Blob; filename: string };

const uid = () => Math.random().toString(36).slice(2, 10);

/** Starting values: number fields start empty (placeholder shows the default), the rest get their default. */
function defaultsFromFields(fields: PdfToolOptionField[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.default !== undefined && f.type !== "number") out[f.key] = f.default;
  }
  return out;
}

/** Every field's default, used to fill empty fields when the tool runs. */
function allDefaults(fields: PdfToolOptionField[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (f.default !== undefined) out[f.key] = f.default;
  return out;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Option keys that make up one four-side field, in top, right, bottom, left order. */
const MARGIN_KEY_SETS = [["marginTop", "marginRight", "marginBottom", "marginLeft"], ["top", "right", "bottom", "left"]];

export function BatchPdfTool({ detail, previewMode = false }: ToolUiComponentProps) {
  const { t } = useOptionalI18n();
  const [testPickerOpen, setTestPickerOpen] = useState(false);
  const slug = detail.tool.engineCode || detail.tool.slug;
  const config: MigratedPdfToolConfig | undefined = MIGRATED_PDF_TOOLS[slug];
  const inputId = useId();
  const overlayInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [queue, setQueue] = useState<QueuedFileItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);
  const [inspectPercent, setInspectPercent] = useState(0);

  const [values, setValues] = useState<Record<string, unknown>>(() =>
    defaultsFromFields(config?.options ?? []),
  );
  const [overlayFile, setOverlayFile] = useState<File | null>(null);
  const [signStamps, setSignStamps] = useState<Record<string, SignStamp[]>>({});
  const [pastedText, setPastedText] = useState("");
  const [viewFile, setViewFile] = useState<FilePreviewTarget | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});

  const [running, setRunning] = useState(false);
  const [runPercent, setRunPercent] = useState(0);
  const [runError, setRunError] = useState<string | null>(null);
  const [results, setResults] = useState<BatchResultItem[]>([]);
  const resultsRef = useScrollToResult<HTMLElement>(results.length > 0 && !running);
  const [activeTableResultId, setActiveTableResultId] = useState("");

  const [zipping, setZipping] = useState(false);
  const [zipPercent, setZipPercent] = useState(0);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewLoadingKey, setPreviewLoadingKey] = useState<string | null>(null);
  const [modalPreview, setModalPreview] = useState<ModalPreviewState | null>(null);

  const smoothRef = useRef<ReturnType<typeof createSmoothProgress> | null>(null);
  const modalPreviewRef = useRef<ModalPreviewState | null>(null);
  modalPreviewRef.current = modalPreview;

  useEffect(() => {
    setValues(defaultsFromFields(config?.options ?? []));
    setQueue([]);
    setResults([]);
    setRunError(null);
    setDropError(null);
    setFormValues({});
    setOverlayFile(null);
    setSignStamps({});
    setPastedText("");
  }, [slug, config]);

  const revokeModalUrls = (m: ModalPreviewState | null) => {
    if (!m) return;
    if (m.kind === "pdf") URL.revokeObjectURL(m.url);
    if (m.kind === "images") m.images.forEach((im) => URL.revokeObjectURL(im.url));
  };

  useEffect(() => {
    return () => {
      smoothRef.current?.stop();
      revokeModalUrls(modalPreviewRef.current);
    };
  }, []);

  if (!config) return null;

  const isPdfInput = config.inputKind === "pdf" || config.inputKind === "compare";
  const maxFiles = config.maxFiles ?? 100;
  const minFiles = config.minFiles ?? 1;
  const inspecting = queue.some((q) => q.status === "inspecting");
  const busy = inspecting || running || zipping;
  const validItems = useMemo(() => queue.filter((q) => q.status === "ready"), [queue]);
  const lockedCount = queue.filter((q) => q.status === "needsPassword").length;
  // what the tool actually uses: empty fields fall back to their defaults
  const effectiveValues = useMemo(() => fillDefaults(values, allDefaults(config?.options ?? [])), [values, config]);

  const primaryFormFields = useMemo(() => {
    const first = validItems.find((v) => v.formFields && v.formFields.length > 0);
    return first?.formFields ?? [];
  }, [validItems]);

  useEffect(() => {
    if (primaryFormFields.length === 0) return;
    setFormValues((prev) => {
      const next = { ...prev };
      for (const f of primaryFormFields) {
        if (!(f.name in next)) next[f.name] = f.value;
      }
      return next;
    });
  }, [primaryFormFields]);

  const closeModal = () => {
    revokeModalUrls(modalPreview);
    setModalPreview(null);
  };

  const inspectOne = async (id: string, file: File, password?: string) => {
    if (!isPdfInput) {
      setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, status: "ready", password } : q)));
      return;
    }
    try {
      const info = await inspectPdfSummary(file, password);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === id
            ? {
                ...q,
                status: "ready",
                pageCount: info.pageCount,
                dimensionsLabel: info.dimensionsLabel,
                formFields: info.formFields,
                password,
                error: undefined,
                unlocking: false,
                wrongPassword: false,
                unlocked: !!password,
              }
            : q,
        ),
      );
    } catch (err) {
      if (err instanceof PdfPasswordRequiredError) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === id
              ? { ...q, status: "needsPassword", error: err.message, unlocking: false, wrongPassword: !!password }
              : q,
          ),
        );
      } else {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === id
              ? { ...q, status: "error", error: err instanceof Error ? err.message : "Could not read PDF.", unlocking: false }
              : q,
          ),
        );
      }
    }
  };

  const addFiles = async (incoming: File[]) => {
    if (busy) return;
    setDropError(null);
    setRunError(null);
    const available = Math.max(0, maxFiles - queue.length);
    const slice = incoming.slice(0, available);
    if (slice.length === 0) {
      if (incoming.length > 0) setDropError(`Maximum ${maxFiles} files allowed.`);
      return;
    }

    const entries: QueuedFileItem[] = slice.map((file) => ({
      id: uid(),
      file,
      status: isPdfInput ? "inspecting" : "ready",
    }));
    setQueue((prev) => [...prev, ...entries]);
    setResults([]);

    if (isPdfInput) {
      for (let i = 0; i < entries.length; i++) {
        setInspectPercent(Math.max(1, Math.round((i / entries.length) * 90)));
        await inspectOne(entries[i].id, entries[i].file);
      }
      setInspectPercent(100);
      window.setTimeout(() => setInspectPercent(0), 250);
    }
  };

  const handleUnlock = async (id: string) => {
    const target = queue.find((q) => q.id === id);
    if (!target) return;
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, unlocking: true } : q)));
    await inspectOne(id, target.file, target.passwordInput ?? "");
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    setQueue((prev) => {
      const next = [...prev];
      const swapIdx = idx + delta;
      if (swapIdx < 0 || swapIdx >= next.length) return prev;
      [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
      return next;
    });
    setResults([]);
  };

  const handleClearAll = () => {
    if (busy) return;
    setQueue([]);
    setResults([]);
    setDropError(null);
    setRunError(null);
    setFormValues({});
    setPastedText("");
    closeModal();
  };

  const handleRun = async () => {
    if (busy) return;
    if (validItems.length < minFiles) {
      setRunError(`Please select at least ${minFiles} file(s).`);
      return;
    }
    if (minFiles === 0 && validItems.length === 0 && !pastedText.trim()) {
      setRunError("Please upload one or more .txt files or paste text below.");
      return;
    }
    for (const f of config.options) {
      if (!f.required) continue;
      const v = values[f.key];
      const empty = f.type === "checkbox" ? v !== true : v === undefined || v === null || String(v).trim() === "";
      if (empty) {
        setRunError(`${f.label} is required.`);
        return;
      }
    }
    setRunning(true);
    setRunError(null);
    setResults([]);
    setRunPercent(1);
    smoothRef.current?.stop();
    const smooth = createSmoothProgress((p) => setRunPercent((prev) => Math.max(prev, p)));
    smoothRef.current = smooth;

    try {
      const signatureBlob = null;
      const produced = await config.runBatch({
        items: validItems.map((q) => ({ file: q.file, password: q.password })),
        values: config.needsSignature ? { ...effectiveValues, signStamps: validItems.map((q) => signStamps[q.id] ?? []) } : effectiveValues,
        overlayFile,
        signatureBlob,
        pastedText,
        formValues,
        onProgress: (pct) => setRunPercent((prev) => Math.max(prev, pct)),
      });
      smooth.finish();
      setRunPercent(100);
      setResults(produced);
      const firstTable = produced.find((r) => r.kind === "tables");
      if (firstTable) setActiveTableResultId(firstTable.id);
    } catch (err) {
      smooth.stop();
      setRunError(err instanceof Error ? err.message : "Processing failed. Please check inputs.");
    } finally {
      window.setTimeout(() => {
        setRunning(false);
        setRunPercent(0);
      }, 300);
    }
  };

  const triggerDownloadBlob = async (key: string, blob: Blob, filename: string) => {
    setDownloadingKey(key);
    setDownloadPercent(25);
    await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
    try {
      setDownloadPercent(75);
      saveBlobAs(blob, filename);
      setDownloadPercent(100);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : "Could not save the file.");
    } finally {
      window.setTimeout(() => {
        setDownloadingKey(null);
        setDownloadPercent(0);
      }, 250);
    }
  };

  const handleDownloadAllZip = async () => {
    if (results.length === 0 || zipping) return;
    setZipping(true);
    setZipPercent(1);
    try {
      const entries: { name: string; data: Blob | Uint8Array | string }[] = results.flatMap(
        (res): { name: string; data: Blob | Uint8Array | string }[] => {
          if (res.kind === "pdf") return [{ name: res.outputName, data: res.blob }];
          if (res.kind === "text" || res.kind === "file") return [{ name: res.outputName, data: res.blob }];
          if (res.kind === "json" || res.kind === "comparison") return [{ name: res.outputName, data: res.blob }];
          if (res.kind === "images") {
            return res.images.map((im) => ({
              name: `${res.sourceName.replace(/\.pdf$/i, "")}/${im.filename}`,
              data: im.blob,
            }));
          }
          if (res.kind === "tables") return [{ name: `${res.baseName}.csv`, data: tablesToCombinedCsv(res.tables) }];
          return [];
        },
      );
      // PDF to CSV: each PDF also as a styled Excel workbook next to its CSV
      for (const res of results) {
        if (res.kind === "tables") entries.push({ name: `${res.baseName}.xlsx`, data: await tablesToXlsxBlob(res.tables) });
      }
      const blob = await buildZipArchive(entries, setZipPercent);
      await triggerDownloadBlob("zip-all", blob, `${slug}-results.zip`);
    } catch (err) {
      showToast.error(err instanceof Error ? err.message : "Could not package ZIP.");
    } finally {
      window.setTimeout(() => {
        setZipping(false);
        setZipPercent(0);
      }, 250);
    }
  };

  const openPdfModal = (key: string, title: string, subtitle: string, blob: Blob, filename?: string) => {
    setPreviewLoadingKey(key);
    revokeModalUrls(modalPreviewRef.current);
    const url = URL.createObjectURL(blob);
    setModalPreview({ kind: "pdf", title, subtitle, url, blob: filename ? blob : undefined, filename });
    setPreviewLoadingKey(null);
  };

  const openResultPreview = (res: BatchResultItem) => {
    if (res.kind === "pdf") {
      openPdfModal(`res-${res.id}`, res.outputName, `${formatBytes(res.sizeBytes)} · ${pagesLabel(res.pageCount)}`, res.blob, res.outputName);
    } else if (res.kind === "images") {
      revokeModalUrls(modalPreviewRef.current);
      setModalPreview({
        kind: "images",
        title: res.outputName,
        subtitle: `${res.images.length} ${res.unitLabel ?? "rendered page(s)"}`,
        images: res.images.map((im) => ({
          pageNumber: im.pageNumber,
          filename: im.filename,
          url: URL.createObjectURL(im.blob),
          blob: im.blob,
        })),
        zipBlob: res.zipBlob,
        filename: res.outputName,
      });
    } else if (res.kind === "text" || res.kind === "json") {
      revokeModalUrls(modalPreviewRef.current);
      setModalPreview({
        kind: "text",
        title: res.outputName,
        subtitle: `${formatBytes(res.sizeBytes)}`,
        text: res.text,
        blob: res.blob,
        filename: res.outputName,
      });
    } else if (res.kind === "file") {
      // Word / Excel / PowerPoint / other files: the shared preview shows them like their app
      setViewFile({ file: res.blob, filename: res.outputName });
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!busy && e.dataTransfer?.files?.length) {
      void addFiles(Array.from(e.dataTransfer.files));
    }
  };

  const openPicker = () => {
    if (previewMode) setTestPickerOpen(true);
    else fileInputRef.current?.click();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.key === "Enter" || e.key === " ") && !busy) {
      e.preventDefault();
      openPicker();
    }
  };

  const tableResults = results.filter((r): r is Extract<BatchResultItem, { kind: "tables" }> => r.kind === "tables");
  const activeTableRes = tableResults.find((r) => r.id === activeTableResultId) ?? tableResults[0] ?? null;
  // One PDF: the table editor. Several PDFs: a plain file list, one CSV per PDF (like the other converters).
  const showTableEditor = tableResults.length === 1;
  const combinedCsvBlob = (res: Extract<BatchResultItem, { kind: "tables" }>) => new Blob([tablesToCombinedCsv(res.tables)], { type: "text/csv;charset=utf-8" });
  // Same tables as a styled workbook: one sheet per table, coloured header, filters (CSV cannot hold any of that).
  const downloadTablesXlsx = async (res: Extract<BatchResultItem, { kind: "tables" }>, key: string) => {
    try {
      await triggerDownloadBlob(key, await tablesToXlsxBlob(res.tables), `${res.baseName}.xlsx`);
    } catch {
      showToast.error("Could not build the Excel file.");
    }
  };

  const headerFooterPreview = config.needsHeaderFooterPlacer ? (
    <HeaderFooterPlacer
        pdf={validItems[0]?.file ?? null}
        pageCount={validItems[0]?.pageCount}
        texts={{
          headerLeft: String(effectiveValues.headerLeft ?? ""), headerCenter: String(effectiveValues.headerCenter ?? ""), headerRight: String(effectiveValues.headerRight ?? ""),
          footerLeft: String(effectiveValues.footerLeft ?? ""), footerCenter: String(effectiveValues.footerCenter ?? ""), footerRight: String(effectiveValues.footerRight ?? ""),
        }}
        fontSize={Number(effectiveValues.fontSize ?? 10)}
        styles={Object.fromEntries(HEADER_FOOTER_SLOTS.map((k) => [k, { size: Number(effectiveValues[`${k}Size`]) || undefined, color: String(effectiveValues[`${k}Color`] ?? "") || undefined, bold: typeof effectiveValues[`${k}Bold`] === "boolean" ? (effectiveValues[`${k}Bold`] as boolean) : undefined }]))}
        bold={effectiveValues.bold === true}
        color={String(effectiveValues.colorHex ?? "#3f3f46")}
        pages={String(effectiveValues.pages ?? "")}
        disabled={busy}
        margins={{
          marginTop: Number(effectiveValues.marginTop ?? 24), marginBottom: Number(effectiveValues.marginBottom ?? 24),
          marginLeft: Number(effectiveValues.marginLeft ?? 36), marginRight: Number(effectiveValues.marginRight ?? 36),
        }}
        onChange={(m) => setValues((prev) => ({ ...prev, ...m }))}
      />
  ) : null;

  const optionsSection = (
    <FormSection title={t("workspace.options") === "workspace.options" ? "Options" : t("workspace.options")}>
      {config.options.map((f) => {
        if (config.needsWatermarkStyles && f.key === "outlineColor" && !values.outline) return null;
        const val = values[f.key];
        // header / footer tools: the six texts + their styles render as one field
        if (config.needsHeaderFooterPlacer && ([...HEADER_FOOTER_SLOTS, "fontSize", "colorHex", "pages"] as string[]).includes(f.key)) {
          if (f.key !== "headerLeft") return null;
          const opt = (k: string) => config.options.find((o) => o.key === k);
          return (
            <HeaderFooterFields
              key="header-footer"
              values={values}
              defaults={{ size: Number(opt("fontSize")?.default ?? 10), color: String(opt("colorHex")?.default ?? "#3f3f46") }}
              placeholders={Object.fromEntries(HEADER_FOOTER_SLOTS.map((k) => [k, opt(k)?.placeholder ?? ""]))}
              disabled={busy}
              onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
              pagesField={opt("pages") && (
                <TextInput
                  id="opt-pages"
                  label={opt("pages")!.label}
                  value={String(values.pages ?? "")}
                  placeholder={opt("pages")!.placeholder}
                  disabled={busy}
                  onChange={(v) => setValues((prev) => ({ ...prev, pages: v }))}
                />
              )}
            />
          );
        }
        // four side values (marginTop… or crop's top…) render together as one margin field, with the page preview beside it
        const sideKeys = MARGIN_KEY_SETS.find((set) => set.includes(f.key) && set.every((k) => config.options.some((o) => o.key === k)));
        if (sideKeys) {
          if (f.key !== sideKeys[0]) return null;
          const [kTop, kRight, kBottom, kLeft] = sideKeys;
          const opt = (k: string) => config.options.find((o) => o.key === k);
          const v = (k: string) => (values[k] === "" || values[k] === undefined ? "" : Number(values[k]));
          const isCrop = !!config.needsCropPlacer;
          const preview = isCrop ? (
            <CropPlacer
              pdf={validItems[0]?.file ?? null}
              pages={String(effectiveValues.pages ?? "")}
              disabled={busy}
              trim={{ top: Number(effectiveValues[kTop] ?? 0), right: Number(effectiveValues[kRight] ?? 0), bottom: Number(effectiveValues[kBottom] ?? 0), left: Number(effectiveValues[kLeft] ?? 0) }}
              onChange={(t) => setValues((prev) => ({ ...prev, [kTop]: t.top, [kRight]: t.right, [kBottom]: t.bottom, [kLeft]: t.left }))}
            />
          ) : headerFooterPreview;
          const marginField = (
            <AppMarginInput
              key="margins"
              idPrefix="opt-margin"
              label={isCrop ? "Trim from each side" : "Margins"}
              className={preview ? undefined : "md:col-span-2"}
              min={f.min}
              max={f.max}
              disabled={busy}
              presets={isCrop ? [{ label: "None", value: 0 }, { label: "Small · 18", value: 18 }, { label: "Medium · 36", value: 36 }, { label: "Large · 72", value: 72 }] : undefined}
              hint={isCrop ? "72 pt = 1 inch (25.4 mm). Empty uses the default shown." : undefined}
              value={{ top: v(kTop), right: v(kRight), bottom: v(kBottom), left: v(kLeft) }}
              defaults={{ top: Number(opt(kTop)?.default), right: Number(opt(kRight)?.default), bottom: Number(opt(kBottom)?.default), left: Number(opt(kLeft)?.default) }}
              onChange={(m) => setValues((prev) => ({ ...prev, [kTop]: m.top, [kRight]: m.right, [kBottom]: m.bottom, [kLeft]: m.left }))}
            />
          );
          if (!preview) return marginField;
          // margins on the left, live page preview on the right (stacked on small screens)
          return (
            <div key="margins" className="grid gap-4 md:col-span-2 md:grid-cols-[minmax(0,auto)_minmax(0,1fr)] md:items-start md:gap-6">
              {marginField}
              <div className="min-w-0 space-y-1.5" data-testid="hf-preview-column">
                <p className="text-sm font-medium">Preview</p>
                {preview}
              </div>
            </div>
          );
        }
        if (f.type === "select" && f.options) {
          return (
            <SelectInput
              key={f.key}
              id={`opt-${f.key}`}
              label={f.label}
              required={f.required}
              value={String(val ?? f.default ?? f.options[0]?.value ?? "")}
              disabled={busy}
              options={f.options}
              onChange={(v) => {
                if (config.needsWatermarkStyles && f.key === "style") {
                  const st = watermarkStyleById(v);
                  setValues((prev) => ({
                    ...prev,
                    style: st.id,
                    rotation: st.rotation,
                    ...(st.opacity !== undefined ? { opacity: Math.round(st.opacity * 100) } : {}),
                    ...(st.color ? { colorHex: st.color } : {}),
                    offsetX: 0,
                    offsetY: 0,
                  }));
                  return;
                }
                setValues((prev) => ({ ...prev, [f.key]: v }));
              }}
            />
          );
        }
        if (f.type === "checkbox") {
          return (
            <CheckInput
              key={f.key}
              id={`opt-${f.key}`}
              label={f.label}
              required={f.required}
              checked={Boolean(val)}
              disabled={busy}
              onChange={(checked) => setValues((prev) => ({ ...prev, [f.key]: checked }))}
            />
          );
        }
        if (f.type === "textarea") {
          return (
            <TextArea
              key={f.key}
              id={`opt-${f.key}`}
              label={f.label}
              required={f.required}
              rows={3}
              showCount={false}
              disabled={busy}
              value={String(val ?? "")}
              placeholder={f.placeholder}
              onChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
              className="md:col-span-2"
            />
          );
        }
        if (f.type === "color") {
          return (
            <FieldShell key={f.key} id={`opt-${f.key}`} label={f.label} required={f.required}>
              <AppColorInput id={`opt-${f.key}`} value={String(val ?? f.default ?? "#000000")} disabled={busy} aria-label={f.label}
                onChange={(hex) => setValues((prev) => ({ ...prev, [f.key]: hex }))} />
            </FieldShell>
          );
        }
        if (f.type === "number" && f.min !== undefined && f.max !== undefined && f.max > f.min && f.max - f.min <= 2000) {
          const sliderVal = Number.isFinite(Number(val ?? f.default)) && String(val ?? f.default ?? "") !== "" ? Number(val ?? f.default) : f.min;
          return (
            <FieldShell key={f.key} id={`opt-${f.key}`} label={f.label} required={f.required} hint={f.help}>
              <div className="flex items-center gap-3">
                <div className="flex-1" aria-hidden="true">
                  <AppSlider
                    value={sliderVal}
                    min={f.min}
                    max={f.max}
                    step={f.step ?? (f.max - f.min <= 10 ? 0.1 : 1)}
                    disabled={busy}
                    data-testid={`opt-slider-${f.key}`}
                    onValueChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
                    className="flex [&_input]:w-full"
                  />
                </div>
                <AppInput
                  id={`opt-${f.key}`}
                  type="number"
                  step="any"
                  value={String(val ?? "")}
                  placeholder={numberPlaceholder(f.default, f.placeholder)}
                  disabled={busy}
                  onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value !== "" ? Number(e.target.value) : "" }))}
                  className="w-24 text-center"
                />
              </div>
            </FieldShell>
          );
        }
        return (
          <TextInput
            key={f.key}
            id={`opt-${f.key}`}
            label={f.label}
            required={f.required}
            type={f.type === "number" ? "number" : "text"}
            min={f.min}
            max={f.max}
            value={String(val ?? "")}
            placeholder={f.type === "number" ? numberPlaceholder(f.default, f.placeholder) : f.placeholder}
            hint={f.help}
            disabled={busy}
            onChange={(v) => setValues((prev) => ({ ...prev, [f.key]: f.type === "number" && v !== "" ? Number(v) : v }))}
          />
        );
      })}
    </FormSection>
  );

  return (
    <AppCard className="rounded-3xl border-border/80 shadow-2xs" data-testid={`batch-pdf-tool-${slug}`}>
      <AppCardContent className="space-y-5 p-4 sm:space-y-7 sm:p-6 md:p-8">
        {/* Multi-file Dropzone */}
        <div className="space-y-3.5">
          <div className="relative">
            {(queue.length > 0 || pastedText.trim().length > 0) && (
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                title={t("workspace.clear")}
                className={cn("absolute z-10 h-8 w-8 gap-0 bg-background/80 px-0 text-muted-foreground backdrop-blur-md hover:text-foreground sm:w-auto sm:gap-1.5 sm:px-3", queue.length > 0 ? "right-2 top-1/2 -translate-y-1/2 sm:right-2.5" : "right-2.5 top-2.5 sm:right-3 sm:top-3")}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                disabled={busy}
                onClick={handleClearAll}
              >
                <span className="sr-only sm:not-sr-only">{t("workspace.clear")}</span>
              </AppButton>
            )}

            <UploadDropArea
              title={config.dropPrompt}
              cta={maxFiles > 1 ? t("workspace.chooseFilesBtn") : t("workspace.chooseFileBtn")}
              ariaLabel={config.dropPrompt}
              hint={config.dropHint}
              hintId={`${inputId}-hint`}
              compact={queue.length > 0}
              compactTitle={maxFiles > 1 ? t("workspace.addMoreFiles") : t("workspace.replaceFile")}
              reserveRight
              dragging={dragging}
              disabled={busy}
              onOpen={openPicker}
              onKeyDown={handleKeyDown}
              onDragOver={(e) => {
                e.preventDefault();
                if (!busy) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              testId="batch-pdf-dropzone"
            >
                <input
                  ref={fileInputRef}
                  id={inputId}
                  data-testid="batch-pdf-file-input"
                  type="file"
                  accept={config.accept}
                  multiple={maxFiles > 1}
                  disabled={busy}
                  tabIndex={-1}
                  className="sr-only"
                  onChange={(e) => {
                    void addFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
            </UploadDropArea>
            {previewMode && (
              <AdminTestFilesModal
                open={testPickerOpen}
                onOpenChange={setTestPickerOpen}
                categorySlug={detail.tool.categorySlug}
                toolSlug={detail.tool.slug}
                toolName={detail.tool.name}
                accept={config.accept.split(",").map((a) => a.trim().toLowerCase()).filter(Boolean)}
                multiple={maxFiles > 1}
                onSelectFiles={(picked) => void addFiles(picked)}
                onBrowseLocal={() => fileInputRef.current?.click()}
              />
            )}
          </div>

          {inspectPercent > 0 && <ActivityProgress label={t("nUp.reading")} percent={inspectPercent} />}

          {dropError && (
            <AppAlert variant="destructive" role="alert">
              <AlertTriangle className="h-4 w-4" />
              <AppAlertTitle>{dropError}</AppAlertTitle>
            </AppAlert>
          )}

          {/* File Queue */}
          {queue.length > 0 && (
            <ul className="space-y-2" aria-label={t("pdfMeta.selectedList")}>
              {queue.map((item, idx) => (
                <li key={item.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-border/60 bg-background/60 p-2.5 sm:p-3">
                  <FileTypeTile filename={item.file.name} status={item.status} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-sm font-medium" title={item.file.name}>{item.file.name}</p>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                      <span>{formatBytes(item.file.size)}</span>
                      {item.pageCount !== undefined && <span>· {pagesLabel(item.pageCount)}</span>}
                      {item.dimensionsLabel && <span>· {item.dimensionsLabel}</span>}
                      {item.status === "inspecting" && (
                        <span className="inline-flex items-center gap-1">
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> {t("nUp.reading")}
                        </span>
                      )}
                    </div>

                    {item.status === "error" && <p className="text-xs font-medium text-destructive">{item.error}</p>}

                    {item.unlocked && item.status === "ready" && (
                      <p className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <LockOpen className="h-3.5 w-3.5" aria-hidden="true" /> {t("pdfMeta.unlockedOk")}
                      </p>
                    )}

                    {item.status === "needsPassword" && (
                      <PdfPasswordCard
                        id={item.id}
                        fileName={item.file.name}
                        value={item.passwordInput ?? ""}
                        onChange={(v) => setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, passwordInput: v } : q)))}
                        onUnlock={() => void handleUnlock(item.id)}
                        wrong={!!item.wrongPassword}
                        unlocking={!!item.unlocking}
                        disabled={busy}
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {config.reorderable && queue.length > 1 && (
                      <>
                        <AppButton
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          disabled={busy || idx === 0}
                          aria-label={`Move ${item.file.name} up`}
                          onClick={() => moveItem(idx, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          disabled={busy || idx === queue.length - 1}
                          aria-label={`Move ${item.file.name} down`}
                          onClick={() => moveItem(idx, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </AppButton>
                      </>
                    )}
                    {!isPdfInput && isPreviewableFile(item.file.name) && (
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        title="View the whole file"
                        disabled={busy}
                        className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                        onClick={() => setViewFile({ file: item.file, filename: item.file.name })}
                        data-testid={`view-file-${idx}`}
                      >
                        <span className="sr-only sm:not-sr-only">View</span>
                      </AppButton>
                    )}
                    {isPdfInput && item.status === "ready" && (
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        title={t("nUp.previewFile")}
                        loading={previewLoadingKey === `q-${item.id}`}
                        disabled={busy}
                        className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                        onClick={() =>
                          openPdfModal(
                            `q-${item.id}`,
                            item.file.name,
                            `${formatBytes(item.file.size)}${item.pageCount ? ` · ${pagesLabel(item.pageCount)}` : ""}`,
                            item.file,
                          )
                        }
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
                      aria-label={`Delete ${item.file.name}`}
                      onClick={() => {
                        setQueue((prev) => prev.filter((q) => q.id !== item.id));
                        setResults([]);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </AppButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Special Input: Plain text paste box for text-to-pdf */}
        {config.allowsPastedText && (
          <div className="space-y-1.5">
            <label htmlFor="txt-paste-area" className="text-xs font-medium text-foreground">
              {/markdown/i.test(config.accept) ? "Or paste Markdown directly" : /html/i.test(config.accept) ? "Or paste HTML directly" : "Or paste plain text directly"}
            </label>
            <textarea
              id="txt-paste-area"
              rows={5}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              disabled={busy}
              placeholder={config.inputKind === "text" && /markdown/i.test(config.accept) ? "# Title\n\nPaste or type Markdown…" : /html/i.test(config.accept) ? "<h1>Title</h1>\n<p>Paste or type HTML…</p>" : "Paste or type text to convert into a PDF…"}
              className="w-full rounded-xl border border-border/70 bg-background p-3 font-mono text-sm outline-none focus:border-primary/70 focus:ring-2 focus:ring-primary/20"
              data-testid="paste-area"
            />
            {pastedText.trim() && (
              <p className="text-[11px] text-muted-foreground" data-testid="paste-note">
                {textCounts(pastedText).words.toLocaleString()} words · becomes its own PDF{validItems.length > 0 ? `, next to your ${validItems.length} file${validItems.length === 1 ? "" : "s"}` : ""}.
              </p>
            )}
          </div>
        )}

        {config.needsSignature && (
          <FormSection title="Sign your PDF" description="Draw, type or upload a signature, drag it where it belongs, and add as many as you need on any page.">
            <div className="sm:col-span-2">
              <SignEditor
                files={validItems.map((q) => ({ id: q.id, name: q.file.name, file: q.file, pageCount: q.pageCount ?? 1 }))}
                stamps={signStamps}
                onChange={setSignStamps}
                disabled={busy}
              />
            </div>
          </FormSection>
        )}

        {/* Dynamic AcroForm Inspector for fill-pdf-forms */}
        {config.needsFormFields && (
          <FormSection
            title="Detected PDF form fields"
            description={
              primaryFormFields.length > 0
                ? `Found ${primaryFormFields.length} fillable field(s) in ${validItems[0]?.file.name ?? "PDF"}.`
                : "Upload a fillable AcroForm PDF above to edit its form fields here."
            }
          >
            {primaryFormFields.map((field) => {
              const cur = formValues[field.name] ?? field.value;
              if (field.kind === "checkbox") {
                return (
                  <CheckInput
                    key={field.name}
                    id={`acro-${field.name}`}
                    label={field.name}
                    checked={Boolean(cur)}
                    disabled={busy}
                    onChange={(checked) => setFormValues((prev) => ({ ...prev, [field.name]: checked }))}
                  />
                );
              }
              if ((field.kind === "dropdown" || field.kind === "radio") && field.options?.length) {
                return (
                  <SelectInput
                    key={field.name}
                    id={`acro-${field.name}`}
                    label={field.name}
                    value={String(cur || field.options[0])}
                    disabled={busy}
                    options={field.options.map((o) => ({ value: o, label: o }))}
                    onChange={(v) => setFormValues((prev) => ({ ...prev, [field.name]: v }))}
                  />
                );
              }
              return (
                <TextInput
                  key={field.name}
                  id={`acro-${field.name}`}
                  label={field.name}
                  value={String(cur ?? "")}
                  disabled={busy}
                  onChange={(v) => setFormValues((prev) => ({ ...prev, [field.name]: v }))}
                />
              );
            })}
          </FormSection>
        )}

        {/* Overlay image + live page placer (add-images-to-pdf), then the standard tool options */}
        {config.needsOverlayImage && (
          <FormSection title="Overlay image" description="Choose the PNG, JPG, or WebP logo/stamp to place onto each PDF.">
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <label
                htmlFor={overlayInputId}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-medium shadow-2xs hover:bg-muted"
              >
                <ImagePlus className="h-4 w-4 text-primary" aria-hidden="true" />
                {overlayFile ? overlayFile.name : "Choose stamp / logo image"}
              </label>
              <input
                id={overlayInputId}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => setOverlayFile(e.target.files?.[0] ?? null)}
              />
              {overlayFile && (
                <span className="text-xs text-muted-foreground">{formatBytes(overlayFile.size)}</span>
              )}
            </div>
            <div className="sm:col-span-2">
              <ImagePlacer
                autoPlace={isEmptyValue(values.xPercent) && isEmptyValue(values.yPercent)}
                pdf={validItems[0]?.file ?? null}
                image={overlayFile}
                pages={String(effectiveValues.pages ?? "")}
                radiusPercent={Number(effectiveValues.cornerRadius ?? 0)}
                opacity={Number(effectiveValues.opacity ?? 1) || 1}
                disabled={busy}
                placement={{
                  xPercent: Number(effectiveValues.xPercent ?? 70),
                  yPercent: Number(effectiveValues.yPercent ?? 80),
                  widthPercent: Number(effectiveValues.widthPercent ?? 25),
                }}
                onChange={(p) => setValues((prev) => ({ ...prev, ...p }))}
              />
            </div>
          </FormSection>
        )}
        {config.needsTextPlacer && (
          <FormSection title="Position on page" description="Drag the text where you want it, or pick a quick position.">
            <div className="sm:col-span-2">
              <TextPlacer
                autoPlace={isEmptyValue(values.xPercent) && isEmptyValue(values.yPercent)}
                pdf={validItems[0]?.file ?? null}
                text={String(effectiveValues.text ?? "")}
                color={String(effectiveValues.colorHex ?? "#1d4ed8")}
                pages={String(effectiveValues.pages ?? "")}
                disabled={busy}
                placement={{
                  xPercent: Number(effectiveValues.xPercent ?? 62),
                  yPercent: Number(effectiveValues.yPercent ?? 92),
                  fontSize: Number(effectiveValues.fontSize ?? 16),
                }}
                onChange={(p) => setValues((prev) => ({ ...prev, ...p }))}
              />
            </div>
          </FormSection>
        )}
        {config.pagePicker && (
          <FormSection title={config.pagePicker.mode === "order" ? "Drag to reorder" : "Pick pages"} description={config.pagePicker.mode === "order" ? "Drag a page to its new place." : (config.pagePicker.verb === "remove" ? "Tap the pages to remove. Use the buttons for all, odd or even." : "All pages start selected. Tap a page to untick it, or use the buttons for none, odd or even.")}>
            <div className="sm:col-span-2">
              <PagePicker
                file={validItems[0]?.file ?? null}
                pageCount={validItems[0]?.pageCount ?? 0}
                items={validItems.map((q) => ({ id: q.id, name: q.file.name, file: q.file, pageCount: q.pageCount ?? 0 }))}
                mode={config.pagePicker.mode}
                verb={config.pagePicker.verb}
                blankMeansAll={config.pagePicker.blankMeansAll}
                autoSelectAll={config.pagePicker.verb !== "remove"}
                value={String(effectiveValues[config.pagePicker.key] ?? "")}
                onChange={(v) => setValues((prev) => ({ ...prev, [config.pagePicker!.key]: v }))}
                fileCount={validItems.length}
                disabled={busy}
              />
            </div>
          </FormSection>
        )}
        {config.needsSplitPlanner && (
          <FormSection title="How to split" description="Pick a way to cut the PDF. The result shows before you run.">
            <div className="sm:col-span-2">
              <SplitPlanner
                values={effectiveValues}
                setValues={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
                pageCount={validItems[0]?.pageCount}
                items={validItems.map((q) => ({ id: q.id, name: q.file.name, pageCount: q.pageCount ?? 0 }))}
                fileCount={validItems.length}
                disabled={busy}
              />
            </div>
          </FormSection>
        )}
        {(config.needsWatermarkStyles || config.needsPageNumberPreview) && (
          <FormSection title="Live preview" description="This is your real PDF. Changes show instantly; drag on the page to place it anywhere.">
            <div className="sm:col-span-2">
              {config.needsWatermarkStyles ? (
                <WatermarkLivePreview
                  items={validItems.map((q) => ({ id: q.id, name: q.file.name, file: q.file, pageCount: q.pageCount ?? 1 }))}
                  values={effectiveValues} setValues={(patch) => setValues((prev) => ({ ...prev, ...patch }))} disabled={busy}
                />
              ) : (
                <PageNumberLivePreview
                  items={validItems.map((q) => ({ id: q.id, name: q.file.name, file: q.file, pageCount: q.pageCount ?? 1 }))}
                  values={effectiveValues} setValues={(patch) => setValues((prev) => ({ ...prev, ...patch }))} disabled={busy}
                />
              )}
            </div>
          </FormSection>
        )}
        {config.options.length > 0 && optionsSection}

        {/* Primary Action Footer */}
        <div className="space-y-3 border-t border-border/50 pt-4 sm:pt-5">
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              {lockedCount > 0
                ? t("pdfMeta.enterPasswordToContinue", { count: lockedCount })
                : validItems.length > 0
                ? `${validItems.length} file(s) ready on device`
                : config.allowsPastedText
                ? "Upload .txt file(s) or paste text above"
                : `Select at least ${minFiles} file(s)`}
            </p>
            <div className="flex items-center gap-2.5">
              <AppButton
                type="button"
                size="default"
                className="w-full sm:w-auto"
                data-testid="batch-pdf-submit-btn"
                loading={running}
                disabled={busy || (minFiles > 0 && validItems.length < minFiles)}
                leftIcon={<Sparkles className="h-4 w-4" />}
                onClick={() => void handleRun()}
              >
                {running
                  ? `Processing ${runPercent}%`
                  : validItems.length > 1 && config.minFiles !== 2 && !config.reorderable
                  ? `${config.submitLabel} (${validItems.length})`
                  : config.submitLabel}
              </AppButton>
            </div>
          </div>

          {running && <ActivityProgress label="Processing locally..." percent={runPercent || 1} />}
        </div>

        {runError && (
          <AppAlert variant="destructive" role="alert">
            <AlertTriangle className="h-4 w-4" />
            <AppAlertTitle>{runError}</AppAlertTitle>
          </AppAlert>
        )}

        {/* Grouped Results */}
        {results.length > 0 && (
          <section
            ref={resultsRef} data-testid="batch-pdf-results"
            className="space-y-4 rounded-2xl border border-emerald-500/25 bg-gradient-to-b from-emerald-500/[0.07] via-card to-card p-4 shadow-sm sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">Ready ({results.length} result{results.length > 1 ? "s" : ""})</h3>
                <p className="text-xs text-muted-foreground">Processed locally on your device.</p>
              </div>

              {results.length > 1 && (
                <AppButton
                  type="button"
                  size="default"
                  loading={zipping}
                  loadingText={`Zipping ${zipPercent}%`}
                  disabled={downloadingKey !== null}
                  onClick={() => void handleDownloadAllZip()}
                >
                  Download all ({results.length}) (.zip)
                </AppButton>
              )}
            </div>

            {zipping && <ActivityProgress label="Packaging ZIP..." percent={zipPercent || 1} />}
            {downloadingKey !== null && downloadPercent > 0 && (
              <ActivityProgress label={t("workspace.downloading")} percent={downloadPercent} />
            )}

            {/* Table CSV Interactive Editor when pdf-to-csv */}
            {showTableEditor && activeTableRes && (
              <div className="space-y-3">
                <TableResultEditor
                  tables={activeTableRes.tables}
                  fileName={activeTableRes.sourceName}
                  format="csv"
                  onChangeTables={(next: EditableTable[]) =>
                    setResults((prev) => prev.map((r) => (r.id === activeTableRes.id && r.kind === "tables" ? { ...r, tables: next } : r)))
                  }
                  download={[
                    {
                      label: "Download CSV",
                      busy: downloadingKey === "csv-all",
                      busyText: `${downloadPercent}%`,
                      onDownload: () => void triggerDownloadBlob("csv-all", combinedCsvBlob(activeTableRes), `${activeTableRes.baseName}.csv`),
                    },
                    {
                      label: "Download Excel",
                      busy: downloadingKey === "xlsx-all",
                      busyText: `${downloadPercent}%`,
                      onDownload: () => void downloadTablesXlsx(activeTableRes, "xlsx-all"),
                    },
                  ]}
                />
              </div>
            )}

            {/* Non-table result rows */}
            {results.some((r) => r.kind !== "tables" || !showTableEditor) && (
              <ul
                className={cn(
                  "grid grid-cols-1 gap-2.5",
                  results.filter((r) => r.kind !== "tables" || !showTableEditor).length > 1 && "md:grid-cols-2",
                )}
                data-testid="batch-pdf-result-grid"
              >
                {results
                  .filter((r) => r.kind !== "tables" || !showTableEditor)
                  .map((res) => (
                    <li
                      key={res.id}
                      className={cn(
                        "min-w-0 space-y-2 rounded-xl border border-border/60 bg-background/60 p-3 sm:p-3.5",
                        res.kind === "comparison" && "md:col-span-2",
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <ResultFileTile filename={res.kind === "tables" ? `${res.baseName}.csv` : res.outputName} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold sm:text-[15px]" title={res.kind === "tables" ? `${res.baseName}.csv` : res.outputName}>
                            {res.kind === "tables" ? `${res.baseName}.csv` : res.outputName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {res.kind === "tables" ? `CSV · ${res.tables.length} table${res.tables.length === 1 ? "" : "s"}` : formatBytes(res.sizeBytes)}
                            {res.kind === "pdf" ? ` · ${pagesLabel(res.pageCount)}${res.summary ? ` · ${res.summary}` : ""}` : ""}
                            {res.kind === "file" ? ` · ${res.mimeLabel}${res.summary ? ` · ${res.summary}` : ""}` : ""}
                            {res.kind === "images" ? ` · ${res.images.length} ${res.unitLabel ?? "rendered page(s)"}` : ""}
                            {res.kind === "comparison"
                              ? res.comparison.identicalText
                                ? " · Identical text"
                                : ` · ${res.comparison.pagesWithChanges} page(s) differ`
                              : ""}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {(res.kind === "pdf" || res.kind === "images" || res.kind === "text" || res.kind === "json" || res.kind === "file") && (
                            <AppButton
                              type="button"
                              variant="outline"
                              size="sm"
                              title={t("nUp.previewFile")}
                              data-testid="local-result-preview"
                              className="h-9 w-9 gap-0 rounded-xl px-0 sm:w-auto sm:px-3"
                              leftIcon={<Eye className="h-3.5 w-3.5 sm:hidden" />}
                              onClick={() => openResultPreview(res)}
                            >
                              <span className="sr-only sm:not-sr-only">{t("nUp.previewFile")}</span>
                            </AppButton>
                          )}

                          {(res.kind === "text" || res.kind === "json") && (
                            <AppButton
                              type="button"
                              variant="ghost"
                              size="sm"
                              title={t("workspace.copy")}
                              className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                              leftIcon={copiedId === res.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                              onClick={async () => {
                                if (await copyToClipboard(res.text)) {
                                  setCopiedId(res.id);
                                  showToast.success("Copied to clipboard");
                                  window.setTimeout(() => setCopiedId((c) => (c === res.id ? null : c)), 1500);
                                }
                              }}
                            >
                              <span className="sr-only sm:not-sr-only">{copiedId === res.id ? t("workspace.copied") : t("workspace.copy")}</span>
                            </AppButton>
                          )}

                          {res.kind === "tables" && (
                            <AppButton
                              type="button"
                              variant="soft"
                              size="sm"
                              title="Download Excel"
                              data-testid="download-xlsx"
                              loading={downloadingKey === `${res.id}-xlsx`}
                              loadingText={t("workspace.downloading")}
                              className="h-8 gap-1.5 px-3"
                              leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                              onClick={() => void downloadTablesXlsx(res, `${res.id}-xlsx`)}
                            >
                              Excel
                            </AppButton>
                          )}

                          <AppButton
                            type="button"
                            variant="default"
                            size="sm"
                            title={t("workspace.download")}
                            loading={downloadingKey === res.id}
                            loadingText={t("workspace.downloading")}
                            className={cn(
                              "h-9 gap-0 rounded-xl shadow-sm shadow-primary/25",
                              downloadingKey === res.id ? "px-3" : "w-9 px-0 sm:w-auto sm:px-3.5",
                            )}
                            leftIcon={<Download className="h-3.5 w-3.5 sm:hidden" />}
                            onClick={() =>
                              void triggerDownloadBlob(
                                res.id,
                                res.kind === "images" ? res.zipBlob : res.kind === "tables" ? combinedCsvBlob(res) : res.blob,
                                res.kind === "tables" ? `${res.baseName}.csv` : res.outputName,
                              )
                            }
                          >
                            <span className="sr-only sm:not-sr-only">{t("workspace.download")}</span>
                          </AppButton>
                        </div>
                      </div>

                      {/* Inline Comparison Diff Summary */}
                      {res.kind === "comparison" && (
                        <div className="space-y-2 rounded-xl border border-border/60 bg-background/80 p-3 text-xs">
                          {res.comparison.warnings.map((w) => (
                            <p key={w} className="rounded bg-amber-500/10 p-2 text-amber-700 dark:text-amber-300">{w}</p>
                          ))}
                          {res.comparison.identicalText ? (
                            <p className="font-medium text-emerald-700 dark:text-emerald-400">Both PDFs have identical extracted text.</p>
                          ) : (
                            res.comparison.pages.map((p) => (
                              <div key={p.page} className="space-y-1 rounded-lg border p-2">
                                <p className="font-semibold">Page {p.page}</p>
                                {p.changes.map((c, idx) => (
                                  <div key={idx} className="space-y-1">
                                    {c.before.map((b, bi) => (
                                      <p key={bi} className="rounded bg-red-500/10 px-2 py-0.5 text-red-700 dark:text-red-300">− {b}</p>
                                    ))}
                                    {c.after.map((a, ai) => (
                                      <p key={ai} className="rounded bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">+ {a}</p>
                                    ))}
                                  </div>
                                ))}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </li>
                  ))}
              </ul>
            )}
          </section>
        )}
      </AppCardContent>

      {/* Shared Native Sheet (Mobile) / Fullscreen-Capable Preview Modal */}
      <PreviewModal
        open={!!modalPreview}
        onOpenChange={(open) => !open && closeModal()}
        title={modalPreview?.title ?? ""}
        subtitle={modalPreview?.subtitle}
        bodyClassName={modalPreview?.kind === "pdf" ? "flex flex-col p-2 sm:p-4" : "p-3 sm:p-5"}
        headerActions={
          modalPreview && (
            <div className="flex items-center gap-1.5">
              {modalPreview.kind === "text" && (
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                  leftIcon={<Copy className="h-3.5 w-3.5" />}
                  onClick={() => void copyToClipboard(modalPreview.text).then((ok) => ok && showToast.success("Copied"))}
                >
                  <span className="sr-only sm:not-sr-only">{t("workspace.copy")}</span>
                </AppButton>
              )}
              {(modalPreview.kind !== "pdf" || modalPreview.blob) && (
                <AppButton
                  type="button"
                  size="sm"
                  className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-3"
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                  onClick={() => {
                    const b =
                      modalPreview.kind === "images"
                        ? modalPreview.zipBlob
                        : modalPreview.kind === "text"
                        ? modalPreview.blob
                        : modalPreview.blob;
                    if (b && modalPreview.filename) void triggerDownloadBlob("modal", b, modalPreview.filename);
                  }}
                >
                  <span className="sr-only sm:not-sr-only">{t("workspace.download")}</span>
                </AppButton>
              )}
            </div>
          )
        }
      >
        {modalPreview?.kind === "pdf" && (
          <iframe
            title={modalPreview.title}
            src={`${modalPreview.url}#view=Fit`}
            className="min-h-0 w-full flex-1 rounded-xl border border-border/60 bg-background"
          />
        )}
        {modalPreview?.kind === "images" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modalPreview.images.map((im) => (
              <div key={im.filename} className="space-y-2 rounded-xl border border-border/60 bg-background p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.url} alt={im.filename} className="w-full rounded-lg border object-contain" />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium">Page {im.pageNumber}</span>
                  <AppButton
                    type="button"
                    size="sm"
                    variant="soft"
                    leftIcon={<Download className="h-3 w-3" />}
                    onClick={() => void triggerDownloadBlob(`img-${im.pageNumber}`, im.blob, im.filename)}
                  >
                    Save
                  </AppButton>
                </div>
              </div>
            ))}
          </div>
        )}
        {modalPreview?.kind === "text" && (
          <pre className="h-full overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-background p-4 font-mono text-xs leading-relaxed">
            {modalPreview.text}
          </pre>
        )}
      </PreviewModal>

      {/* Full view of an uploaded text / Markdown / HTML / image file */}
      <FilePreviewModal target={viewFile} onClose={() => setViewFile(null)} />
    </AppCard>
  );
}
