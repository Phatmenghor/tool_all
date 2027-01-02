"use client";

/* Input and output panels for Document & Office and File & Archive tools:
 * - Local one-click sample files and conditional inline options (no hidden primary settings)
 * - Readable inline results for text, Markdown, CSV, hashes, HTML source, checksum verdicts and ZIP safety reports
 * - ZIP tree, slide gallery, HTML preview, and tabular size comparisons using shared design tokens only. */
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Copy, Download, ShieldAlert, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppAlert, AppAlertDescription, AppAlertTitle, AppButton, AppSummaryGrid, AppTabs, type SummaryRow } from "@/components/custom";
import { copyText } from "@/components/shared/common/copy-text";
import { ArchiveGallery } from "@/components/tools/archive-gallery";
import { FileDropzone, formatBytes } from "@/components/tools/file-dropzone";
import { FilePreviewModal, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { OptionsForm, defaultsFor, type OptionValues } from "@/components/tools/options-form";
import { detectDelimiter, parseCsvPreview } from "@/components/tools/tool-assist";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/categories";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import type { ClientToolOutput } from "@/tools/types";
import type { TableData } from "../../lib/json-views";
import { outputLabelOf } from "../../lib/labels";
import type { LayoutProps } from "../../lib/types";
import { MAX_LOCAL_FILE_MB } from "../../layouts/file-batch";
import { BatchResults } from "../../panels/batch-results";
import { PaneButton, PaneFrame } from "../../panels/pane-frame";
import { PaneZoom } from "../../panels/pane-zoom";
import { ResultPane, type ExtraView } from "../../panels/result-pane";
import { ArchiveTree } from "../../viewers/archive-tree";
import { CodeView } from "../../viewers/code-view";
import { TableView } from "../../viewers/table-view";
import { createOfficeArchiveSample, hasOfficeArchiveSample } from "./samples";

export type OfficeArchiveMode = "tree-input" | "tree-output" | "html-preview" | "default";

type OutputTab = "contents" | "gallery" | "preview" | "source" | "result";

const DELIMS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };
const CSV_PREVIEW_ROWS = 300;

/** Tools whose result is a report or text conversion rather than a compressed/repacked copy of the upload. */
const NO_SIZE_COMPARE = new Set([
  "file-hash-generator",
  "file-checksum-verifier",
  "zip-inspector",
  "word-to-txt",
  "word-to-markdown",
  "excel-to-csv",
]);

/** Bilingual UI labels specific to Office & Archive result summaries. */
const OA_TEXT = {
  summary: { en: "Summary", kh: "សង្ខេប" },
  sourceHtml: { en: "HTML", kh: "កូដ HTML" },
  loadingSample: { en: "Loading sample…", kh: "កំពុងផ្ទុកគំរូ…" },
  sampleFailed: { en: "Could not load the sample file.", kh: "មិនអាចផ្ទុកឯកសារគំរូបានទេ។" },
  matchTitle: { en: "Checksum matches", kh: "លេខផ្ទៀងផ្ទាត់ត្រូវគ្នា" },
  mismatchTitle: { en: "Checksum does not match", kh: "លេខផ្ទៀងផ្ទាត់មិនត្រូវគ្នា" },
  safeTitle: { en: "Safe to extract", kh: "សុវត្ថិភាពសម្រាប់ពន្លា" },
  unsafeTitle: { en: "Unsafe archive — do not extract", kh: "បណ្ណសារមិនមានសុវត្ថិភាព — កុំពន្លា" },
  clearedLabel: { en: "Metadata removed", kh: "ទិន្នន័យមេតាដែលបានលុប" },
  nothingCleared: { en: "No hidden metadata was found to remove.", kh: "មិនមានទិន្នន័យមេតាលាក់ដើម្បីលុបទេ។" },
  file: { en: "File", kh: "ឯកសារ" },
  algorithm: { en: "Algorithm", kh: "ក្បួនដោះស្រាយ" },
  expected: { en: "Expected", kh: "តម្លៃរំពឹងទុក" },
  actual: { en: "Actual", kh: "តម្លៃជាក់ស្តែង" },
  size: { en: "Size", kh: "ទំហំ" },
  entries: { en: "Entries", kh: "ធាតុសរុប" },
  files: { en: "Files", kh: "ឯកសារ" },
  folders: { en: "Folders", kh: "ថតឯកសារ" },
  uncompressed: { en: "Uncompressed", kh: "ទំហំមិនបង្រួម" },
  ratio: { en: "Compression ratio", kh: "សមាមាត្របង្រួម" },
  encryptedEntries: { en: "Password-protected", kh: "ការពារដោយពាក្យសម្ងាត់" },
  comment: { en: "Comment", kh: "មតិយោបល់" },
  paragraphs: { en: "Paragraphs", kh: "កថាខណ្ឌ" },
  tables: { en: "Tables", kh: "តារាង" },
  pictures: { en: "Pictures", kh: "រូបភាព" },
  words: { en: "Words", kh: "ពាក្យ" },
  rows: { en: "Rows", kh: "ជួរដេក" },
  sheet: { en: "Sheet", kh: "សន្លឹក" },
} as const;

type OaKey = keyof typeof OA_TEXT;

function useOaText() {
  const { locale } = useOptionalI18n();
  const kh = locale === "kh";
  return (key: OaKey) => (kh ? OA_TEXT[key].kh : OA_TEXT[key].en);
}

/** Hides inline options that have no effect under the visitor's active mode. */
export function isOfficeOptionRelevant(slug: string, field: OptionField, values: OptionValues): boolean {
  if (slug === "merge-excel-workbooks") {
    const mode = String(values.mode ?? "sheets");
    if (field.name === "header" || field.name === "addSource") return mode === "stack";
  }
  if (slug === "excel-to-csv") {
    if (field.name === "sheet") return values.allSheets !== true;
  }
  return true;
}

const blobOf = (f: NonNullable<ClientToolOutput["file"]>): Blob =>
  f.content instanceof Blob ? f.content : new Blob([f.content], { type: f.mime });

function zipOf(out: ClientToolOutput | null): { blob: Blob; name: string } | null {
  if (!out) return null;
  if (out.file && /\.zip$/i.test(out.file.name)) return { blob: blobOf(out.file), name: out.file.name };
  const it = out.items?.find((i) => i.status === "ok" && i.blob && /\.zip$/i.test(i.outputName ?? ""));
  return it?.blob ? { blob: it.blob, name: it.outputName ?? "archive.zip" } : null;
}

function outputBytes(out: ClientToolOutput | null): number | null {
  if (!out) return null;
  if (out.items && out.items.length > 0) {
    const ok = out.items.filter((i) => i.status === "ok");
    const sizes = ok.map((i) => i.sizeBytes ?? i.blob?.size ?? 0);
    return sizes.length ? sizes.reduce((a, b) => a + b, 0) : null;
  }
  if (out.file) return blobOf(out.file).size;
  if (out.text !== undefined) return new TextEncoder().encode(out.text).length;
  return null;
}

function colLetter(i: number): string {
  let n = i + 1;
  let out = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function csvTextToTable(text: string, preferredDelim?: string): TableData | null {
  const clean = text.replace(/^\ufeff/, "");
  const rows = parseCsvPreview(clean, preferredDelim ?? detectDelimiter(clean), CSV_PREVIEW_ROWS + 2);
  if (rows.length === 0) return null;
  const width = Math.max(...rows.map((r) => r.length));
  const raw = rows[0];
  const seen = new Map<string, number>();
  const columns = Array.from({ length: width }, (_, i) => {
    const base = raw[i] || colLetter(i);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });
  const body = rows.slice(1, CSV_PREVIEW_ROWS + 1);
  return {
    columns,
    rows: body.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? ""]))),
    truncated: false,
  };
}

function tryJsonObject(text: string | undefined): Record<string, unknown> | null {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Input pane for Office and Archive tools: dropzone, sample button, and relevant inline fields. */
export function OfficeArchiveInput(props: LayoutProps) {
  const { detail, shape, session, runner, previewMode } = props;
  const { t } = useOptionalI18n();
  const oa = useOaText();
  const rules = shape.files!;
  const { tool, definition } = detail;
  const slug = tool.slug;
  const fields = definition.options ?? [];

  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [autoRun, setAutoRun] = useState(false);

  useEffect(() => {
    if (autoRun && session.files.length > 0 && !runner.reason && !runner.running) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- auto-run newly loaded local sample
      setAutoRun(false);
      runner.run();
    }
  }, [autoRun, runner, runner.reason, runner.running, session.files.length]);

  const handleSample = async () => {
    setLoadingSample(true);
    setSampleError(null);
    try {
      const sample = await createOfficeArchiveSample(slug);
      if (!sample) return;
      session.setFiles(sample.files);
      session.setValues({ ...defaultsFor(fields), ...(sample.options ?? {}) });
      setAutoRun(true);
    } catch {
      setSampleError(oa("sampleFailed"));
    } finally {
      setLoadingSample(false);
    }
  };

  // Checksum verifier keeps its required `expected` textarea right below the dropzone.
  const expectedField = slug === "file-checksum-verifier" ? fields.filter((f) => f.name === "expected") : [];
  const inlineFields = shape.inlineFields.filter((f) => isOfficeOptionRelevant(slug, f, session.values));

  return (
    <div className="space-y-4" data-testid="office-archive-input">
      <FileDropzone
        label={rules.label || t("workspace.selectLocalFile", { accept: rules.accept.join(", ") })}
        accept={rules.accept}
        max={rules.max}
        files={session.files}
        onChange={session.setFiles}
        disabled={runner.running || loadingSample}
        maxFileMb={MAX_LOCAL_FILE_MB}
        testPicker={previewMode ? { categorySlug: tool.categorySlug, toolSlug: slug, toolName: tool.name } : undefined}
      />
      {hasOfficeArchiveSample(slug) && (
        <div className="flex flex-wrap items-center gap-2">
          <AppButton
            type="button"
            variant="soft"
            size="sm"
            loading={loadingSample}
            loadingText={oa("loadingSample")}
            disabled={runner.running}
            onClick={() => void handleSample()}
            data-testid="oa-try-sample"
            className="rounded-full px-3.5"
          >
            <Sparkles aria-hidden="true" />
            {t("studio.trySample")}
          </AppButton>
        </div>
      )}
      {sampleError && (
        <AppAlert look="soft" role="alert" data-testid="oa-sample-error">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{sampleError}</span>
        </AppAlert>
      )}
      {expectedField.length > 0 && (
        <div data-testid="checksum-expected-field">
          <OptionsForm
            fields={expectedField}
            values={session.values}
            onChange={session.setValues}
            disabled={runner.running}
            hideFieldExamples
          />
        </div>
      )}
      {inlineFields.length > 0 && (
        <div data-testid="inline-fields">
          <OptionsForm
            fields={inlineFields}
            values={session.values}
            onChange={session.setValues}
            disabled={runner.running}
            hideFieldExamples
          />
        </div>
      )}
    </div>
  );
}

/** Readable Match / No-match card for File Checksum Verifier. */
function ChecksumSummary({ report }: { report: Record<string, unknown> }) {
  const oa = useOaText();
  const matched = report.match === true;
  const actualRaw = report.actual;
  const actualText =
    typeof actualRaw === "string"
      ? actualRaw
      : actualRaw && typeof actualRaw === "object"
        ? Object.entries(actualRaw as Record<string, unknown>)
            .map(([k, v]) => `${k.toUpperCase()}: ${String(v)}`)
            .join("\n")
        : "";
  const rows: SummaryRow[] = [
    { key: "file", label: oa("file"), value: String(report.file ?? "") },
    { key: "algorithm", label: oa("algorithm"), value: String(report.algorithm ?? "") },
    ...(typeof report.sizeBytes === "number" ? [{ key: "size", label: oa("size"), value: formatBytes(report.sizeBytes) }] : []),
    { key: "expected", label: oa("expected"), value: String(report.expected ?? ""), fullWidth: true },
    { key: "actual", label: oa("actual"), value: actualText, fullWidth: true },
  ];

  return (
    <div className="h-full space-y-3 overflow-auto p-3 sm:p-4" data-testid="checksum-summary">
      <AppAlert
        role="status"
        className={cn(
          "items-start px-3 py-2.5 text-sm text-foreground",
          matched ? "border-success/30 bg-success-50 [&>svg]:text-success" : "border-error/30 bg-error-50 [&>svg]:text-error",
        )}
      >
        {matched ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <div className="min-w-0 space-y-0.5">
          <AppAlertTitle className="text-sm font-medium">{matched ? oa("matchTitle") : oa("mismatchTitle")}</AppAlertTitle>
          {typeof report.verdict === "string" && (
            <AppAlertDescription className="break-words text-xs text-muted-foreground">{report.verdict}</AppAlertDescription>
          )}
        </div>
      </AppAlert>
      <AppSummaryGrid rows={rows} data-testid="checksum-summary-grid" />
    </div>
  );
}

/** Readable safety & size summary card for ZIP Inspector. */
function ZipInspectorSummary({ report }: { report: Record<string, unknown> }) {
  const { locale } = useOptionalI18n();
  const oa = useOaText();
  const safe = report.safe === true;
  const numLocale = locale === "kh" ? "km-KH" : "en-US";
  const fmtInt = (v: unknown) => (typeof v === "number" ? v.toLocaleString(numLocale) : String(v ?? "0"));
  const rows: SummaryRow[] = [
    { key: "file", label: oa("file"), value: String(report.file ?? "") },
    { key: "entries", label: oa("entries"), value: fmtInt(report.entries) },
    { key: "files", label: oa("files"), value: fmtInt(report.files) },
    { key: "folders", label: oa("folders"), value: fmtInt(report.folders) },
    ...(typeof report.sizeBytes === "number" ? [{ key: "size", label: oa("size"), value: formatBytes(report.sizeBytes) }] : []),
    { key: "uncompressed", label: oa("uncompressed"), value: String(report.uncompressedHuman ?? "") },
    { key: "ratio", label: oa("ratio"), value: `${String(report.ratio ?? 0)}x` },
    { key: "encrypted", label: oa("encryptedEntries"), value: fmtInt(report.passwordProtectedEntries) },
    ...(typeof report.comment === "string" && report.comment.trim()
      ? [{ key: "comment", label: oa("comment"), value: report.comment, kind: "prose" as const }]
      : []),
  ];

  return (
    <div className="h-full space-y-3 overflow-auto p-3 sm:p-4" data-testid="zip-inspector-summary">
      <AppAlert
        role="status"
        className={cn(
          "items-start px-3 py-2.5 text-sm text-foreground",
          safe ? "border-success/30 bg-success-50 [&>svg]:text-success" : "border-error/30 bg-error-50 [&>svg]:text-error",
        )}
      >
        {safe ? (
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <div className="min-w-0 space-y-0.5">
          <AppAlertTitle className="text-sm font-medium">{safe ? oa("safeTitle") : oa("unsafeTitle")}</AppAlertTitle>
          {typeof report.verdict === "string" && (
            <AppAlertDescription className="break-words text-xs text-muted-foreground">{report.verdict}</AppAlertDescription>
          )}
        </div>
      </AppAlert>
      <AppSummaryGrid rows={rows} data-testid="zip-inspector-grid" />
    </div>
  );
}

/** Compact metric strip for Word/Excel text outputs (paragraphs, tables, words, rows). */
function MetaStrip({ meta }: { meta: Record<string, unknown> | undefined }) {
  const { locale } = useOptionalI18n();
  const oa = useOaText();
  if (!meta) return null;
  const numLocale = locale === "kh" ? "km-KH" : "en-US";
  const specs: Array<{ key: string; label: OaKey }> = [
    { key: "paragraphs", label: "paragraphs" },
    { key: "tables", label: "tables" },
    { key: "pictures", label: "pictures" },
    { key: "words", label: "words" },
    { key: "rows", label: "rows" },
    { key: "sheet", label: "sheet" },
  ];
  const items = specs
    .map((s) => {
      const v = meta[s.key];
      if (typeof v === "number") return { key: s.key, label: oa(s.label), value: v.toLocaleString(numLocale) };
      if (typeof v === "string" && v.trim()) return { key: s.key, label: oa(s.label), value: v };
      return null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  if (items.length === 0) return null;
  return (
    <ul className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 border-b border-border/60 bg-toolbar px-3 py-1.5" data-testid="oa-meta-strip">
      {items.map((item) => (
        <li key={item.key} className="flex items-baseline gap-1.5 text-xs text-muted-foreground">
          <span className="font-medium tabular-nums text-foreground">{item.value}</span>
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** HTML source code tab with Copy and Download actions for Word to HTML. */
function HtmlSourcePane({ html, label, onDownload }: { html: string; label: string; onDownload?: () => void }) {
  const { t } = useOptionalI18n();
  const [copied, setCopied] = useState(false);
  return (
    <PaneFrame
      label={label}
      testId="html-source-pane"
      actions={
        <PaneButton
          icon={copied ? <Check /> : <Copy />}
          testId="html-source-copy"
          onClick={async () => {
            if (!(await copyText(html))) return;
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? t("workspace.copied") : t("workspace.copy")}
        </PaneButton>
      }
      secondaryActions={
        onDownload ? (
          <PaneButton icon={<Download />} onClick={onDownload} testId="html-source-download">
            {t("workspace.download")}
          </PaneButton>
        ) : undefined
      }
    >
      <CodeView text={html} language="html" aria-label={label} data-testid="html-source-code" />
    </PaneFrame>
  );
}

/** Ensures rendered HTML preview documents have readable paper contrast in both light and dark UI themes. */
function previewDocOf(html: string): string {
  const paper = "html,body{color-scheme:light;background:Canvas;color:CanvasText}";
  if (html.includes("<style>")) return html.replace("<style>", `<style>${paper}`);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${paper}body{font-family:system-ui,sans-serif;line-height:1.6;margin:1.5rem}</style></head><body>${html}</body></html>`;
}

/** Output pane for Office and Archive tools: inline text/JSON/table/HTML views plus ZIP tree, slide gallery and size line. */
export function OfficeArchiveOutput({ mode, ...props }: LayoutProps & { mode: OfficeArchiveMode }) {
  const { t, locale } = useOptionalI18n();
  const oa = useOaText();
  const { runner, session, engine, detail } = props;
  const slug = detail.tool.slug;
  const out = runner.output;
  const [tab, setTab] = useState<OutputTab | null>(null);
  const [preview, setPreview] = useState<FilePreviewTarget | null>(null);

  const inputZip = mode === "tree-input" ? (session.files.find((f) => /\.zip$/i.test(f.name)) ?? null) : null;
  const outZip = useMemo(() => zipOf(out), [out]);

  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    if (mode !== "html-preview" || !out) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset when output clears
      setHtml(null);
      return;
    }
    const direct = out.html ?? (out.text && /<\w+/.test(out.text) ? out.text : null);
    if (direct) {
      setHtml(direct);
      return;
    }
    const file =
      out.file && /\.html?$/i.test(out.file.name)
        ? blobOf(out.file)
        : out.items?.find((i) => i.status === "ok" && i.blob && /\.html?$/i.test(i.outputName ?? ""))?.blob;
    let cancelled = false;
    if (file) void file.text().then((x) => !cancelled && setHtml(x));
    else setHtml(null);
    return () => {
      cancelled = true;
    };
  }, [mode, out]);

  const isSlides = slug === "powerpoint-to-images";
  // TextOut sets both `text` and `file`; FileOut sets only `file` (and optional `json` summary).
  const isTextResult = Boolean(out && out.text !== undefined && !(out.items && out.items.length > 0));
  const hasBatch = Boolean(out && !isTextResult && ((out.items && out.items.length > 0) || out.file));

  const tabs: { id: OutputTab; label: string }[] = [];
  if (inputZip) tabs.push({ id: "contents", label: t("filews.contents") });
  if (!inputZip && outZip && (mode === "tree-output" || slug === "excel-to-csv")) {
    tabs.push({ id: "contents", label: t("filews.contents") });
  }
  if (!inputZip && outZip && isSlides) tabs.push({ id: "gallery", label: t("filews.gallery") });
  if (html) {
    tabs.push({ id: "preview", label: t("filews.preview") });
    tabs.push({ id: "source", label: oa("sourceHtml") });
  }
  if (tabs.length > 0) tabs.push({ id: "result", label: t("studio.output") });

  // Move to Result when a run finishes on extract-zip-archive / zip-inspector or when an error arrives.
  const ran = useRef<ClientToolOutput | null>(null);
  const lastErr = useRef<string | null>(null);
  useEffect(() => {
    if (runner.error && runner.error !== lastErr.current) {
      lastErr.current = runner.error;
      setTab("result");
      return;
    }
    if (!runner.error) lastErr.current = null;
    if (out && out !== ran.current) {
      ran.current = out;
      if (mode === "tree-input") setTab("result");
      else setTab(null);
    }
    if (!out) ran.current = null;
  }, [out, runner.error, mode]);

  const active: OutputTab = tab && tabs.some((x) => x.id === tab) ? tab : (tabs[0]?.id ?? "result");

  const downloadAll = () => {
    if (!out?.file) return;
    try {
      saveBlobAs(blobOf(out.file), out.file.name);
    } catch {
      /* empty file */
    }
  };

  const inBytes = session.files.reduce((n, f) => n + f.size, 0);
  const outB = outputBytes(out);
  const delta = inBytes > 0 && outB !== null && outB > 0 ? Math.round(((outB - inBytes) / inBytes) * 100) : null;
  const sizeStrip =
    out && !isTextResult && session.files.length > 0 && outB !== null && outB > 0 && !NO_SIZE_COMPARE.has(slug) ? (
      <p
        className="flex shrink-0 flex-wrap items-center gap-x-2 border-b border-border/60 bg-toolbar px-3 py-1.5 text-xs tabular-nums text-muted-foreground"
        data-testid="size-strip"
      >
        <span>
          {t("filews.before")}: <span className="font-medium text-foreground">{formatBytes(inBytes)}</span>
        </span>
        <ArrowRight className="h-3 w-3" aria-hidden="true" />
        <span>
          {t("filews.after")}: <span className="font-medium text-foreground">{formatBytes(outB)}</span>
        </span>
        {delta !== null && (
          <span className={cn(delta <= 0 ? "text-success" : "")}>
            ({delta > 0 ? "+" : ""}
            {delta}%)
          </span>
        )}
      </p>
    ) : null;

  const clearedRaw = slug === "remove-office-metadata" && typeof out?.json?.cleared === "string" ? out.json.cleared : null;
  const clearedBanner =
    clearedRaw !== null ? (
      <div className="shrink-0 border-b border-border/60 p-3">
        <AppAlert
          role="status"
          data-testid="metadata-cleared-banner"
          className={cn(
            "items-start px-3 py-2 text-xs text-foreground",
            clearedRaw === "nothing to remove"
              ? "border-info/30 bg-info-50 [&>svg]:text-info"
              : "border-success/30 bg-success-50 [&>svg]:text-success",
          )}
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 space-y-0.5">
            <AppAlertTitle className="text-xs font-medium">{oa("clearedLabel")}</AppAlertTitle>
            <AppAlertDescription className="break-words text-xs text-muted-foreground">
              {clearedRaw === "nothing to remove" ? oa("nothingCleared") : clearedRaw}
            </AppAlertDescription>
          </div>
        </AppAlert>
      </div>
    ) : null;

  const parsedJson = useMemo(
    () => (isTextResult && (slug === "file-checksum-verifier" || slug === "zip-inspector") ? tryJsonObject(out?.text) : null),
    [isTextResult, slug, out?.text],
  );

  const csvDelim = DELIMS[String(session.values.delimiter ?? "comma")];
  const csvTable = useMemo(
    () => (isTextResult && slug === "excel-to-csv" && out?.text ? csvTextToTable(out.text, csvDelim) : null),
    [isTextResult, slug, out?.text, csvDelim],
  );
  const csvTotalRows = typeof out?.meta?.rows === "number" ? out.meta.rows : null;

  const extraViews: ExtraView[] | undefined = useMemo(() => {
    if (slug === "file-checksum-verifier" && parsedJson) {
      return [{ id: "summary", label: oa("summary"), first: true, render: () => <ChecksumSummary report={parsedJson} /> }];
    }
    if (slug === "zip-inspector" && parsedJson) {
      return [{ id: "summary", label: oa("summary"), first: true, render: () => <ZipInspectorSummary report={parsedJson} /> }];
    }
    if (slug === "excel-to-csv" && csvTable) {
      return [
        {
          id: "table",
          label: t("studio.view.table"),
          first: true,
          render: () => (
            <div className="flex h-full min-h-0 flex-col" data-testid="excel-csv-table">
              <div className="min-h-0 flex-1">
                <TableView data={csvTable} />
              </div>
              {csvTotalRows !== null && csvTotalRows > csvTable.rows.length + 1 && (
                <p className="shrink-0 border-t border-border/60 px-3 py-1 text-xs text-muted-foreground">
                  {t("screens.tds.csvMore", { shown: csvTable.rows.length, total: csvTotalRows })}
                </p>
              )}
            </div>
          ),
        },
      ];
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `oa` and `t` are read at build time; the listed inputs and locale are what change the tabs
  }, [slug, parsedJson, csvTable, csvTotalRows, locale]);

  const defaultView =
    slug === "file-checksum-verifier" || slug === "zip-inspector"
      ? parsedJson
        ? "summary"
        : undefined
      : slug === "excel-to-csv" && csvTable
        ? "table"
        : undefined;

  const showMetaStrip = isTextResult && (slug === "word-to-txt" || slug === "word-to-markdown" || slug === "excel-to-csv");

  const resultBody =
    hasBatch && out ? (
      <PaneFrame label={outputLabelOf(engine, locale, t)} hideHeader={tabs.length > 0} testId="result-pane">
        <div className="flex h-full min-h-0 flex-col">
          {clearedBanner}
          <div className="min-h-0 flex-1">
            <BatchResults output={out} fallbackName={slug} onDownloadAll={out.file ? downloadAll : undefined} />
          </div>
        </div>
      </PaneFrame>
    ) : (
      <div className="flex h-full min-h-0 flex-col">
        {showMetaStrip && <MetaStrip meta={out?.meta} />}
        <div className="min-h-0 flex-1">
          <ResultPane {...props} extraViews={extraViews} defaultView={defaultView} />
        </div>
      </div>
    );

  if (tabs.length === 0) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-background" data-testid="file-tools-output">
        {sizeStrip}
        <div className="min-h-0 flex-1">{resultBody}</div>
      </div>
    );
  }

  return (
    <PaneZoom
      label={outputLabelOf(engine, locale, t)}
      testId="file-tools-output"
      tabs={
        <AppTabs
          look="tint"
          value={active}
          onValueChange={setTab}
          items={tabs.map((x) => ({ value: x.id, label: x.label, "data-testid": `output-tab-${x.id}` }))}
        />
      }
    >
      {active === "result" && sizeStrip}
      <div className="min-h-0 flex-1">
        {active === "contents" && inputZip && <ArchiveTree blob={inputZip} name={inputZip.name} />}
        {active === "contents" && !inputZip && outZip && <ArchiveTree blob={outZip.blob} name={outZip.name} />}
        {active === "gallery" && outZip && (
          <div className="h-full overflow-y-auto p-3">
            <ArchiveGallery blob={outZip.blob} onPreview={setPreview} />
          </div>
        )}
        {active === "preview" && html && (
          <iframe
            title={t("filews.preview")}
            sandbox=""
            srcDoc={previewDocOf(html)}
            className="h-full w-full border-0 bg-background"
            data-testid="html-preview"
          />
        )}
        {active === "source" && html && (
          <HtmlSourcePane html={html} label={oa("sourceHtml")} onDownload={out?.file ? downloadAll : undefined} />
        )}
        {active === "result" && resultBody}
      </div>
      <FilePreviewModal target={preview} onClose={() => setPreview(null)} />
    </PaneZoom>
  );
}
