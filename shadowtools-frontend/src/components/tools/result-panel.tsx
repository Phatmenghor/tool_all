"use client";

import { calcGroupOf } from "@/lib/calc-tools";
import { timeGroupOf } from "@/lib/time-tools";
import { unitGroupOf } from "@/lib/unit-tools";
import { randomGroupOf } from "@/lib/random-tools";
import { colorGroupOf } from "@/lib/color-tools";
import { fontGroupOf } from "@/lib/font-tools";
import { extraToolOf } from "@/lib/extra-tools";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, ChevronDown, Copy, Download, Eye, FileArchive, ListChecks, Loader2, Maximize2, ShieldCheck } from "lucide-react";
import { fileKind } from "@/components/tools/file-kind";
import { AppButton } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { ArchiveGallery, MAX_GALLERY_BYTES } from "@/components/tools/archive-gallery";
import { FilePreviewModal, isPreviewableFile, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { TableResultEditor, type EditableTable } from "@/components/tools/table-result-editor";
import { formatBytes } from "@/components/tools/file-dropzone";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { downloadUrlWithProgress } from "@/lib/progress";
import { saveBlobAs } from "@/lib/download";
import { tablesToJson } from "@/tools/engines/extract-pdf-tables";
import { JobResponse } from "@/types/catalog";
import { axiosClient } from "@/utils/axios";
import { getToken } from "@/utils/local-storage/token";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");

const META_LABELS: Record<string, string> = {
  pages: "Pages", rotated: "Pages rotated", removed: "Pages removed", sizeBefore: "Size before", sizeAfter: "Size after", savedPercent: "Saved (%)",
  tables: "Tables found", slides: "Slides", files: "Files in ZIP", edit: "Edit", page: "Page", encryption: "Encryption",
  conformance: "Standard", colorProfile: "Colour profile", fonts: "Fonts",
  // Image Tools
  originalBytes: "Size before", newBytes: "Size after", withMetadata: "Pictures with hidden data", pieces: "Pieces", dpi: "DPI",
  sizes: "Icon sizes", images: "Pictures", hasLocation: "Contains a location", colors: "Colours",
  // Developer Tools
  bytesSaved: "Bytes saved", inputBytes: "Input bytes", outputBytes: "Output bytes", matches: "Matches", valid: "Valid", count: "Count",
  // File & Archive Tools
  bytes: "Size", folders: "Folders", entries: "Entries", safe: "Safe to open", rows: "Rows", columns: "Columns", delimiter: "Delimiter", encoding: "Encoding",
  records: "Records", sheets: "Sheets", sheet: "Sheet", parts: "Pieces", chunkBytes: "Piece size", verified: "Checked against manifest", match: "Checksum matches",
  mismatch: "Name and content differ", type: "File type", identical: "Identical", linesAdded: "Lines added", linesRemoved: "Lines removed", sizeA: "Size of file A",
  sizeB: "Size of file B", totalBytes: "Total size", fileBytes: "File size", shown: "Bytes shown", from: "From", to: "To", characters: "Characters", replaced: "Replaced",
  fromFormat: "From format", toFormat: "To format", glyphsBefore: "Glyphs before", glyphsAfter: "Glyphs after", charactersKept: "Characters kept", charactersNotInFont: "Not in the font", sizeIncrease: "Size increase",
  lf: "LF lines", crlf: "CRLF lines", cr: "CR lines", views: "Views",
  // Document & Office Tools
  words: "Words", workbooks: "Workbooks", presentations: "Presentations", cellsChanged: "Cells cleaned", rowsRemoved: "Duplicate rows removed", formulas: "Formulas turned into values", withoutSavedValue: "Formulas with no saved result", skipped: "Skipped", slideSize: "Slide shape", truncated: "Shortened", skippedPictures: "Pictures skipped", cleared: "Removed", cells: "Cells", format: "Format",
  // Data & CSV Tools
  rowsKept: "Rows kept", cellsFilled: "Cells filled", columnsRemoved: "Columns removed", columnsKept: "Columns kept", columnsBefore: "Columns before", groups: "Groups", pivotColumns: "New columns", joinType: "Join type", statements: "SQL statements", dialect: "Database", issues: "Problems found", issuesShown: "Problems listed", added: "Rows added", changed: "Rows changed", seed: "Seed", duplicateRows: "Repeated rows", columnsAnonymized: "Columns anonymized", method: "Method", columnsUnpivoted: "Columns unpivoted", rowsBefore: "Rows before", matchedRightRows: "File 2 rows matched", unmatchedRightRows: "File 2 rows not matched", leftRows: "Rows in file 1", rightRows: "Rows in file 2", sortedBy: "Sorted by", rowsPadded: "Short rows padded", changes: "Changes",
  // QR & Barcode Tools
  version: "QR version", errorCorrection: "Error correction", widthPx: "Width (px)", heightPx: "Height (px)", network: "Network", security: "Security", hasPassword: "Has a password", contact: "Contact", fields: "Fields", number: "Number", latitude: "Latitude", longitude: "Longitude", style: "Link type", event: "Event", allDay: "All day", shape: "Shape", hasLogo: "Has a logo", code: "Code", modules: "Bar modules", checkDigit: "Check digit", checkDigitAdded: "Check digit added", labels: "Labels", pageSize: "Paper", labelSizeMm: "Label size (mm)", distinctCodes: "Different codes", codes: "Codes found", pagesScanned: "Pages scanned", checked: "Checked", hidden: "Hidden network", scansBack: "Read back by our scanner",
};

/** Text shown inside the page only when the result file really is text. A ZIP, a workbook or any other binary file is offered for download instead. */
const TEXT_LIKE = /\.(txt|csv|tsv|json|md|log|xml|html?|ya?ml|sql|ini|diff|ndjson|jsonl)$/i;
const isTextLike = (filename?: string | null) => !filename || TEXT_LIKE.test(filename);

/** Keys that the header chips / the per-file list already show, so they are not repeated as raw rows. */
const CHIP_KEYS = new Set(["note", "preview", "items", "itemsOmitted", "filesProcessed", "filesCount", "succeeded", "failed", "files", "pages", "images", "savedPercent", "sizeBefore", "sizeAfter", "tables", "slides"]);

function metaRows(metaJson?: string | null, friendly = false): [string, string][] {
  if (!metaJson) return [];
  try {
    const m = JSON.parse(metaJson) as Record<string, unknown>;
    return Object.entries(m).filter(([k, v]) => v !== null && v !== undefined && !CHIP_KEYS.has(k)).map(([k, v]) => [META_LABELS[k] ?? (friendly ? friendlyKey(k) : k), typeof v === "number" && (k.startsWith("size") || /bytes$/i.test(k)) ? formatBytes(v) : Array.isArray(v) ? v.join(", ") : String(v)]);
  } catch {
    return [];
  }
}

/** The first few member names of an archive result (meta.preview). Shown as a plain list, never as links or markup. */
const previewOf = (metaJson?: string | null): string[] => {
  try {
    const v = metaJson ? (JSON.parse(metaJson) as { preview?: unknown }).preview : null;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 50) : [];
  } catch { return []; }
};

export interface BatchItem { input: string; output?: string; sizeBytes?: number; status: string; count?: number; error?: string }

/** Per-file report of a multi-file job (worker meta.items). Text only: never rendered as markup. */
export const batchItemsOf = (metaJson?: string | null): BatchItem[] => {
  try {
    const v = metaJson ? (JSON.parse(metaJson) as { items?: unknown }).items : null;
    if (!Array.isArray(v)) return [];
    return v.filter((i): i is Record<string, unknown> => !!i && typeof i === "object" && typeof (i as { input?: unknown }).input === "string").slice(0, 200).map((i) => ({
      input: String(i.input), output: typeof i.output === "string" ? i.output : undefined, sizeBytes: typeof i.sizeBytes === "number" ? i.sizeBytes : undefined,
      status: i.status === "failed" ? "failed" : "ok", count: typeof i.count === "number" ? i.count : undefined, error: typeof i.error === "string" ? i.error : undefined,
    }));
  } catch { return []; }
};

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Key numbers of a result as short chips ("3 images", "Saved 42%", "5 pages") instead of raw "Files in ZIP: 3" text. */
export function statChips(metaJson: string | null | undefined, t: Translate): string[] {
  if (!metaJson) return [];
  let m: Record<string, unknown>;
  try { m = JSON.parse(metaJson) as Record<string, unknown>; } catch { return []; }
  const num = (k: string) => (typeof m[k] === "number" ? (m[k] as number) : null);
  const chips: string[] = [];
  const batch = num("filesProcessed") ?? num("filesCount");
  // the batch size is not shown as a chip: the "Results per file" card below already counts the files
  const plural = (key: string, n: number) => t(n === 1 ? `workspace.${key}One` : `workspace.${key}`, { count: n });
  const images = num("images"); if (images !== null) chips.push(plural("chipImages", images));
  const pages = num("pages"); if (pages !== null) chips.push(plural("chipPages", pages));
  const tables = num("tables"); if (tables !== null) chips.push(plural("chipTables", tables));
  const slides = num("slides"); if (slides !== null) chips.push(plural("chipSlides", slides));
  const saved = num("savedPercent"); if (saved !== null && saved > 0) chips.push(t("workspace.chipSaved", { pct: saved }));
  const before = num("sizeBefore"), after = num("sizeAfter");
  if (before !== null && after !== null) chips.push(`${formatBytes(before)} → ${formatBytes(after)}`);
  const files = num("files"); if (files !== null && batch === null) chips.push(plural("chipFiles", files));
  const failed = num("failed"); if (failed !== null && failed > 0) chips.push(t("workspace.chipFailed", { count: failed }));
  return chips;
}

const noteOf = (metaJson?: string | null) => {
  try { return metaJson ? ((JSON.parse(metaJson) as { note?: string }).note ?? null) : null; } catch { return null; }
};

type Cell = string | number | boolean | null;
const isCell = (v: unknown): v is Cell => v === null || ["string", "number", "boolean"].includes(typeof v);
const MAX_TABLE_ROWS = 200;

/** A list of flat records, or {columns, rows}, shown as a table (file lists, sheets, database previews). Cell text is always rendered as text. */
function asTable(v: unknown): { columns: string[]; rows: Cell[][] } | null {
  if (Array.isArray(v) && v.length > 0 && v.every((r) => r && typeof r === "object" && !Array.isArray(r) && Object.values(r as object).every(isCell))) {
    const columns = Array.from(new Set(v.flatMap((r) => Object.keys(r as object))));
    return { columns, rows: v.map((r) => columns.map((c) => ((r as Record<string, Cell>)[c] ?? null))) };
  }
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const o = v as { columns?: unknown; rows?: unknown };
    if (Array.isArray(o.columns) && o.columns.every((c) => typeof c === "string") && Array.isArray(o.rows) && o.rows.every((r) => Array.isArray(r) && r.every(isCell))) {
      return { columns: o.columns as string[], rows: o.rows as Cell[][] };
    }
  }
  return null;
}

/** Calculator Tools: readable names for result keys ("startBalance" -> "Start balance", "roiPercent" -> "ROI percent", "kwhPerDay" -> "kWh per day"). */
const ACRONYMS = /\b(gpa|bmi|bmr|roi|pmi|hoa|vat|gcd|lcm|iqr|emi|apy|co2|tdee|utc|dst|iso|us|ict|unix|dpi|ppi|css|iec|guid|uuid|ip|mac|pin|api|rgb|rgba|hsl|hsv|hsb|hwb|hex|hex8|cmyk|lab|lch|oklab|oklch|wcag|aa|aaa|png|json|id|ttf|otf|woff|cff|css|html|url|uri|wght|wdth|slnt|opsz|ital|gif|svg|pdf|csv|seo|utm|rsa|aes|gcm|sha|pem|der|csr|ssh|totp|ltv|cac|mrr|arr|nnn|arv|mao|dti|noi|mp3|mp4|wav|flac|ogg|fps|rpm|ph|awg|dbm|mw|met|vo2|bpm|raci|okr|pert|abc|eoq|sku|ats|cv|kpi|gpx|kml|geojson|utm)\b/gi;
function friendlyKey(k: string): string {
  const spaced = k.replace(/([A-Z])/g, " $1").replace(/\s+/g, " ").trim().toLowerCase();
  const withAcronyms = spaced.replace(ACRONYMS, (m) => (m.toLowerCase() === "co2" ? "CO2" : m.toLowerCase() === "oklab" ? "OKLab" : m.toUpperCase()));
  return withAcronyms.replace(/([a-z]{3,})(\d+)/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()).replace(/\bkwh\b/gi, "kWh").replace(/^X(\d)$/, "x$1");
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const HEX_LIST = /^#[0-9a-f]{6}(\s+#[0-9a-f]{6})*$/i;

/** A colour code in a table cell shows a small swatch next to the code (Random Color Generator). The swatch is decoration: the code is the real content. */
function CellValue({ value, friendly }: { value: Cell; friendly: boolean }) {
  if (value === null) return null;
  const text = String(value);
  if (friendly && typeof value === "string" && HEX_COLOR.test(value)) {
    return (
      <span className="inline-flex items-center gap-2">
        <span aria-hidden="true" data-testid="color-swatch" className="inline-block h-4 w-4 rounded border" style={{ backgroundColor: value }} />
        <span className="font-mono">{text}</span>
      </span>
    );
  }
  return <>{text}</>;
}

/** Long or multi-line text in a friendly report (a list of IDs, a JSON of profiles, a card sequence): shown as text only, with a copy button. */
function CopyBlock({ text, label }: { text: string; label: string }) {
  const { t } = useOptionalI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="space-y-2">
      <pre data-testid="copy-block" tabIndex={0} aria-label={label} className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted/50 p-3 font-mono text-xs leading-relaxed">{text}</pre>
      <AppButton type="button" size="sm" variant="outline" className="gap-2" onClick={copy}>
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? t("workspace.copied") : t("workspace.copy")}
      </AppButton>
    </div>
  );
}

function DataTable({ table, label, friendly = false }: { table: { columns: string[]; rows: Cell[][] }; label: string; friendly?: boolean }) {
  const shown = table.rows.slice(0, MAX_TABLE_ROWS);
  return (
    <div className="max-h-80 overflow-auto rounded-lg border" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full min-w-max text-left text-xs">
        <thead className="sticky top-0 bg-muted"><tr>{table.columns.map((c) => <th key={c} scope="col" className="px-3 py-1.5 font-semibold">{friendly ? friendlyKey(c) : c}</th>)}</tr></thead>
        <tbody className="divide-y">
          {shown.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} className="max-w-[28rem] truncate px-3 py-1" title={c === null ? "" : String(c)}><CellValue value={c} friendly={friendly} /></td>)}</tr>)}
        </tbody>
      </table>
      {table.rows.length > MAX_TABLE_ROWS && <p className="p-2 text-xs text-muted-foreground">Showing the first {MAX_TABLE_ROWS} of {table.rows.length.toLocaleString()} rows. Download the report for everything.</p>}
    </div>
  );
}

export function KeyValueReport({ data, friendly = false, swatches = false }: { data: Record<string, unknown>; friendly?: boolean; swatches?: boolean }) {
  if ("result" in data && typeof data.result === "string") {
    const meta = Object.entries(data).filter(([k, v]) => k !== "result" && k !== "structured" && v !== null && v !== undefined);
    return (
      <div className="space-y-3">
        {meta.length > 0 && (
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
            {meta.map(([k, v]) => (
              <div key={k}><dt className="inline font-medium">{k}: </dt><dd className="inline">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd></div>
            ))}
          </dl>
        )}
        <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-xl border bg-background p-4 text-sm leading-relaxed">
          {data.result}
        </pre>
      </div>
    );
  }
  const headline = friendly && typeof data.answer === "string" && data.answer ? data.answer : null;
  const rows = Object.entries(data).filter(([k, v]) => v !== null && v !== undefined && !(headline && k === "answer"));
  const nice = (k: string) => (friendly ? friendlyKey(k) : k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()));
  const show = (v: unknown) => (friendly && typeof v === "boolean" ? (v ? "Yes" : "No") : String(v));
  return (
    <div className="space-y-4">
    {headline && (
      <p className="rounded-xl border bg-background px-4 py-3 text-2xl font-bold tracking-tight break-words" aria-label="Answer">
        {swatches && HEX_LIST.test(headline)
          ? <span className="flex flex-wrap gap-x-5 gap-y-2">{headline.split(/\s+/).map((h, i) => <CellValue key={`${h}-${i}`} value={h} friendly />)}</span>
          : headline}
      </p>
    )}
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {rows.map(([k, v]) =>
        asTable(v) ? (
          <div key={k} className="border-b py-1.5 sm:col-span-2">
            <dt className="mb-1 text-muted-foreground">{nice(k)}</dt>
            <dd><DataTable table={asTable(v)!} label={nice(k)} friendly={friendly} /></dd>
          </div>
        ) : typeof v === "object" && Object.keys(v as object).length > 0 ? (
          <div key={k} className="border-b py-1.5 sm:col-span-2">
            <dt className="mb-1 text-muted-foreground">{nice(k)}</dt>
            <dd><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted/50 p-3 text-xs leading-relaxed">{JSON.stringify(v, null, 2)}</pre></dd>
          </div>
        ) : friendly && typeof v === "string" && (v.includes("\n") || v.length > 90) ? (
          <div key={k} className="border-b py-1.5 sm:col-span-2">
            <dt className="mb-1 text-muted-foreground">{nice(k)}</dt>
            <dd><CopyBlock text={v} label={nice(k)} /></dd>
          </div>
        ) : (
          <div key={k} className="flex justify-between gap-4 border-b py-1.5">
            <dt className="text-muted-foreground">{nice(k)}</dt>
            <dd className="max-w-[60%] break-words text-right font-medium">{typeof v === "object" ? "-" : swatches && typeof v === "string" && HEX_COLOR.test(v) ? <CellValue value={v} friendly /> : show(v)}</dd>
          </div>
        ),
      )}
    </dl>
    </div>
  );
}

interface Change { type: string; before: string[]; after: string[] }
interface Comparison { pagesA: number; pagesB: number; pagesWithChanges: number; linesAdded: number; linesRemoved: number; identicalText: boolean; warnings: string[]; pages: { page: number; changes: Change[] }[] }

function ComparisonReport({ d }: { d: Comparison }) {
  return (
    <div className="space-y-4 text-sm">
      <p className="font-medium">{d.identicalText ? "The text of both PDFs is identical." : `${d.pagesWithChanges} page(s) differ · ${d.linesAdded} line(s) added · ${d.linesRemoved} removed`}</p>
      <p className="text-muted-foreground">Original: {d.pagesA} pages · Revised: {d.pagesB} pages</p>
      {d.warnings.map((w) => <p key={w} className="rounded bg-amber-500/10 p-2 text-amber-700 dark:text-amber-300">{w}</p>)}
      {d.pages.map((p) => (
        <section key={p.page} aria-label={`Page ${p.page} changes`} className="rounded-lg border">
          <h4 className="border-b bg-muted/50 px-3 py-1.5 font-semibold">Page {p.page}</h4>
          <ul className="divide-y">
            {p.changes.map((c, i) => (
              <li key={i} className="space-y-1 p-3">
                {c.before.map((l, k) => <p key={`b${k}`} className="rounded bg-red-500/10 px-2 py-0.5 text-red-700 dark:text-red-300"><span aria-hidden="true">− </span><span className="sr-only">Removed: </span>{l}</p>)}
                {c.after.map((l, k) => <p key={`a${k}`} className="rounded bg-green-50 px-2 py-0.5 text-green-700 dark:text-green-400"><span aria-hidden="true">+ </span><span className="sr-only">Added: </span>{l}</p>)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Longest text shown inside the page. Longer results are still copied and downloaded in full. */
const MAX_SHOWN = 200_000;

/** Developer Tools: the result is plain text (JSON, YAML, code, hashes...). It is shown inside a <pre> as text only - never run or rendered as HTML. */
function TextResult({ url, filename }: { url: string; filename: string | null }) {
  const { t } = useOptionalI18n();
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [textPreview, setTextPreview] = useState<FilePreviewTarget | null>(null);

  const handleTrackedDownload = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (downloadProgress !== null) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    setDownloadProgress(1);
    try {
      await downloadUrlWithProgress(url, filename ?? "result.txt", (pct) => setDownloadProgress(pct), getToken());
    } catch (err) {
      showToast.error(err instanceof Error ? err.message : t("workspace.downloadFailed"));
    } finally {
      setDownloadProgress(null);
    }
  };

  useEffect(() => {
    let cancelled = false;
    axiosClient
      .get<string>(url, { responseType: "text", transformResponse: [(d: string) => d] })
      .then((res) => !cancelled && setText(typeof res.data === "string" ? res.data : String(res.data)))
      .catch(() => !cancelled && setError(true));
    return () => { cancelled = true; };
  }, [url]);

  const copy = async () => {
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (error) return <p className="text-sm text-destructive">{t("workspace.reportLoadError")}</p>;
  if (text === null) return <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> {t("workspace.loadingReport")}</p>;
  const shown = text.length > MAX_SHOWN ? text.slice(0, MAX_SHOWN) : text;
  const downloading = downloadProgress !== null;
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{t("workspace.chars", { count: text.length.toLocaleString() })}</span>
        <div className="flex flex-wrap gap-2">
          <AppButton
            type="button"
            size="sm"
            variant="ghost"
            leftIcon={<Maximize2 className="h-4 w-4" />}
            onClick={() =>
              setTextPreview({
                file: new Blob([text], { type: "text/plain;charset=utf-8" }),
                filename: filename ?? "report.txt",
              })
            }
          >
            <span className="max-sm:sr-only">{t("tableEditor.fullscreenEdit")}</span>
          </AppButton>
          <AppButton type="button" size="sm" variant="secondary" className="gap-2" onClick={copy}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? t("workspace.copied") : t("workspace.copy")}
          </AppButton>
          <AppButton asChild size="sm" variant="soft">
            <a
              href={url}
              download={filename ?? undefined}
              aria-busy={downloading || undefined}
              onClick={handleTrackedDownload}
            >
              {downloading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4 shrink-0" />}
              {downloading ? `${t("workspace.downloading")} ${downloadProgress}%` : t("workspace.download")}
            </a>
          </AppButton>
        </div>
      </div>
      {downloading && <ActivityProgress label={t("workspace.downloading")} percent={downloadProgress} />}
      <pre data-testid="text-result" tabIndex={0} aria-label={t("workspace.output")} className="max-h-[480px] overflow-auto whitespace-pre-wrap break-words rounded-xl border bg-background p-4 font-mono text-sm leading-relaxed">{shown}</pre>
      {text.length > MAX_SHOWN && <p className="text-xs text-muted-foreground">{t("workspace.truncated")}</p>}
      <FilePreviewModal target={textPreview} onClose={() => setTextPreview(null)} />
    </div>
  );
}

function asExtractedTables(json: Record<string, unknown> | null): EditableTable[] | null {
  if (!json || !Array.isArray(json.tables)) return null;
  const list = json.tables as unknown[];
  const out: EditableTable[] = [];
  for (let i = 0; i < list.length; i++) {
    const entry = list[i] as Record<string, unknown> | null;
    if (!entry || typeof entry !== "object" || !Array.isArray(entry.rows)) return null;
    const rows = entry.rows.map((r) => (Array.isArray(r) ? r.map((c) => (c == null ? "" : String(c))) : []));
    const page = typeof entry.page === "number" ? entry.page : 1;
    const table = typeof entry.table === "number" ? entry.table : i + 1;
    out.push({ id: `p${page}-t${table}-${i}`, page, table, rows });
  }
  return out;
}

/** How a JSON report for `slug` is shown: friendly labels for the calculator-style families, colour swatches for colour tools. */
export function reportStyleFor(slug: string): { friendly: boolean; swatches: boolean } {
  return {
    friendly: calcGroupOf(slug) !== null || timeGroupOf(slug) !== null || unitGroupOf(slug) !== null || randomGroupOf(slug) !== null || colorGroupOf(slug) !== null || fontGroupOf(slug) !== null || extraToolOf(slug) !== null,
    swatches: colorGroupOf(slug) !== null,
  };
}

export function ResultPanel({ result, isJson, isText = false }: { result: JobResponse; isJson: boolean; isText?: boolean }) {
  const { t } = useOptionalI18n();
  const [json, setJson] = useState<Record<string, unknown> | null>(null);
  const [editedTables, setEditedTables] = useState<EditableTable[] | null>(null);
  const [loading, setLoading] = useState(isJson);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [previewTarget, setPreviewTarget] = useState<FilePreviewTarget | null>(null);
  const url = result.downloadUrl ? `${API}${result.downloadUrl}` : null;
  const downloading = downloadProgress !== null;
  const isZip = /\.zip$/i.test(result.filename ?? "");
  const [zipLoading, setZipLoading] = useState(false);
  const tooBigToUnpack = (result.sizeBytes ?? 0) > MAX_GALLERY_BYTES;

  useEffect(() => {
    setEditedTables(asExtractedTables(json));
  }, [json]);

  useEffect(() => {
    setPreviewBlob(null);
    setPreviewTarget(null);
  }, [result.downloadUrl]);

  // a ZIP result is read right away so its contents (thumbnails, file list) show inline, without an extra click
  useEffect(() => {
    if (!isZip || !result.downloadUrl || tooBigToUnpack || isJson || isText) return;
    let cancelled = false;
    setZipLoading(true);
    void (async () => {
      try {
        const res = await axiosClient.get<Blob>(result.downloadUrl!, { responseType: "blob" });
        if (!cancelled && res?.data) setPreviewBlob(res.data);
      } catch { /* the download button still works; the gallery just stays hidden */ }
      finally { if (!cancelled) setZipLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [isZip, isJson, isText, tooBigToUnpack, result.downloadUrl]);

  // The modal opens at once and downloads the result itself (with progress); the blob is kept for the next opening.
  const openResultPreview = () => {
    if (!result.downloadUrl) return;
    const filename = result.filename ?? "result";
    if (previewBlob) {
      setPreviewTarget({ file: previewBlob, filename });
      return;
    }
    const downloadUrl = result.downloadUrl;
    setPreviewTarget({
      filename,
      loadFile: async (onProgress) => {
        try {
          const res = await axiosClient.get<Blob>(downloadUrl, {
            responseType: "blob",
            onDownloadProgress: (e) => {
              const total = e.total || result.sizeBytes || 0;
              if (total > 0) onProgress(Math.min(100, Math.round((e.loaded / total) * 100)));
            },
          });
          setPreviewBlob(res.data);
          return res.data;
        } catch {
          showToast.error("Could not load file preview.");
          throw new Error("The result could not be downloaded for the preview. Try Download instead.");
        }
      },
    });
  };

  const handleTrackedDownload = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!url || downloading) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    setDownloadProgress(1);
    try {
      await downloadUrlWithProgress(url, result.filename ?? "result", (pct) => setDownloadProgress(pct), getToken());
    } catch (err) {
      showToast.error(err instanceof Error ? err.message : t("workspace.downloadFailed"));
    } finally {
      setDownloadProgress(null);
    }
  };

  useEffect(() => {
    if (!isJson || !result.downloadUrl) return;
    let cancelled = false;
    axiosClient
      .get<Record<string, unknown>>(result.downloadUrl)
      .then((res) => !cancelled && setJson(res.data))
      .catch(() => !cancelled && setJsonError("The report could not be loaded."))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [isJson, result.downloadUrl]);

  const rows = metaRows(result.metaJson, extraToolOf(result.tool) !== null);
  const chips = statChips(result.metaJson, t as Translate);
  const batch = batchItemsOf(result.metaJson);
  const batchFailed = batch.filter((b) => b.status === "failed").length;
  const batchOk = batch.length - batchFailed;
  const note = noteOf(result.metaJson);
  const preview = previewOf(result.metaJson);
  // an output declared as text can still arrive as a ZIP (for example every sheet of a workbook): only text files are shown in the page
  const showText = isText && isTextLike(result.filename);
  // a picture result (QR code PNG / SVG) is previewed in an <img>, where scripts can never run
  const dlLabel = downloading
    ? `${t("workspace.downloading")} ${downloadProgress}%`
    : t("workspace.download");
  const isPicture = !isJson && !showText && /\.(png|svg|gif|webp|jpe?g)$/i.test(result.filename ?? "");

  const kind = fileKind(result.filename);
  const ext = (result.filename ?? "").includes(".") ? (result.filename ?? "").split(".").pop()!.toUpperCase() : "";
  const doneLabel = result.durationMs ? t("workspace.doneIn", { sec: (result.durationMs / 1000).toFixed(1) }) : t("workspace.done");
  const showActions = !!url && !showText && editedTables === null;

  return (
    <section
      aria-live="polite"
      aria-label="Result"
      className="overflow-hidden rounded-2xl border border-emerald-500/25 bg-gradient-to-b from-emerald-500/[0.07] via-card to-card shadow-sm"
    >
      <div className="space-y-4 p-4 sm:p-6">
      <div className="space-y-4" data-testid="result-header">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
          {/* file tile + name: what you got, at a glance */}
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <div className="relative shrink-0">
              <div className={cn("flex h-14 w-14 flex-col items-center justify-center gap-0.5 rounded-2xl ring-1 ring-inset", kind.tone)} aria-hidden="true">
                <kind.Icon className="h-6 w-6" strokeWidth={1.75} />
                {ext && ext.length <= 4 && <span className="text-[9px] font-bold leading-none tracking-wide">{ext}</span>}
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm ring-2 ring-card" aria-hidden="true">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {doneLabel}
              </p>
              {result.filename ? (
                <p className="flex min-w-0 items-baseline gap-2" title={result.filename} data-testid="result-filename">
                  <span className="truncate text-base font-semibold text-foreground sm:text-lg">{result.filename}</span>
                  {result.sizeBytes ? <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">{formatBytes(result.sizeBytes)}</span> : null}
                </p>
              ) : (
                <p className="text-base font-semibold text-foreground sm:text-lg">{t("workspace.done")}</p>
              )}
            </div>
          </div>

          {/* primary actions sit beside the file on desktop, full width under it on phones */}
          {showText && url && isPreviewableFile(result.filename) && (
            <div className="flex shrink-0 items-center gap-2" data-testid="result-actions">
              <AppButton
                type="button"
                variant="outline"
                size="default"
                className="h-10 rounded-xl"
                data-testid="result-preview-btn"
                leftIcon={<Eye className="h-4 w-4" />}
                onClick={openResultPreview}
              >
                {t("nUp.previewFile")}
              </AppButton>
            </div>
          )}
          {showActions && (
            <div className="grid grid-cols-1 gap-2 min-[380px]:flex min-[380px]:flex-wrap sm:shrink-0 sm:flex-nowrap sm:gap-2.5" data-testid="result-actions">
              {isPreviewableFile(result.filename) && (
                <AppButton
                  type="button"
                  variant="outline"
                  size="default"
                  className="h-11 rounded-xl min-[380px]:flex-1 sm:h-10 sm:flex-none"
                  data-testid="result-preview-btn"
                  leftIcon={<Eye className="h-4 w-4" />}
                  aria-label={t("nUp.previewFile")}
                  title={t("nUp.previewFile")}
                  onClick={openResultPreview}
                >
                  <span className="truncate">{t("nUp.previewFile")}</span>
                </AppButton>
              )}
              <AppButton asChild size="default" className="h-11 rounded-xl shadow-sm shadow-primary/25 min-[380px]:flex-1 sm:h-10 sm:flex-none sm:px-5">
                <a
                  href={url}
                  download={result.filename ?? undefined}
                  aria-busy={downloading || undefined}
                  aria-label={dlLabel}
                  title={dlLabel}
                  onClick={handleTrackedDownload}
                >
                  {downloading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4 shrink-0" />}
                  <span className="truncate">{dlLabel}</span>
                </a>
              </AppButton>
            </div>
          )}
        </div>
        {downloading && <ActivityProgress label={t("workspace.downloading")} percent={downloadProgress} totalBytes={result.sizeBytes ?? undefined} />}
        {(chips.length > 0 || rows.length > 0) && (
          <ul className="flex flex-wrap gap-1.5" aria-label={t("workspace.resultStats")} data-testid="result-chips">
            {chips.map((c) => <li key={c} className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{c}</li>)}
            {rows.map(([k, v]) => <li key={k} className="rounded-full border border-border/70 bg-background/70 px-2.5 py-1 text-xs"><span className="text-muted-foreground">{k}: </span><span className="font-medium">{v}</span></li>)}
          </ul>
        )}
      </div>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      {batch.length > 0 && (
        <details className="group overflow-hidden rounded-xl border border-border/70 bg-background/70" open={batch.some((b) => b.status === "failed")} data-testid="batch-report">
          <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden sm:px-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true"><ListChecks className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1 truncate">{t("workspace.perFileResults")}</span>
            <span className="flex shrink-0 items-center gap-1.5 text-xs">
              {batchOk > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-3 w-3" aria-hidden="true" />{batchOk}</span>}
              {batchFailed > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 font-semibold text-destructive"><AlertTriangle className="h-3 w-3" aria-hidden="true" />{batchFailed}</span>}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <ul className="divide-y divide-border/50 border-t border-border/50">
            {batch.map((b, i) => (
              <li key={`${b.input}-${i}`} className="flex items-start gap-2.5 px-3 py-2.5 text-xs sm:px-4">
                {b.status === "failed"
                  ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-label={t("workspace.itemFailed")} />
                  : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label={t("workspace.itemOk")} />}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="truncate text-sm font-medium" title={b.input}>{b.input}</p>
                  <p className={cn("break-words", b.status === "failed" ? "text-destructive" : "text-muted-foreground")}>{b.status === "failed" ? (b.error ?? t("workspace.itemFailed")) : [b.output, b.count ? t("workspace.chipFiles", { count: b.count }) : null, b.sizeBytes ? formatBytes(b.sizeBytes) : null].filter(Boolean).join(" · ")}</p>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {preview.length > 0 && (
        <ul aria-label="Files inside" className="max-h-40 list-inside list-disc overflow-auto rounded-lg border bg-background/60 p-3 font-mono text-xs">
          {preview.map((n, i) => <li key={i} className="break-all">{n}</li>)}
        </ul>
      )}

      {isJson ? (
        loading ? <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> {t("workspace.loadingReport")}</p>
        : jsonError ? <p className="text-sm text-destructive">{jsonError}</p>
        : json && "pagesA" in json ? <ComparisonReport d={json as unknown as Comparison} />
        : editedTables !== null ? (
          <TableResultEditor
            tables={editedTables}
            onChangeTables={setEditedTables}
            fileName={result.filename ?? undefined}
            format="json"
            download={{
              label: "Download JSON",
              onDownload: () => saveBlobAs(new Blob([tablesToJson(editedTables)], { type: "application/json;charset=utf-8" }), result.filename ?? "extracted_tables.json"),
            }}
          />
        )
        : json ? <KeyValueReport data={json} {...reportStyleFor(result.tool)} /> : null
      ) : null}

      {!isJson && url && /\.(mp3|wav|ogg|m4a|flac|opus|aac)$/i.test(result.filename ?? "") && <audio controls src={url} className="w-full" aria-label="Audio preview" />}
      {!isJson && url && /\.(mp4|webm|mov)$/i.test(result.filename ?? "") && <video controls src={url} className="max-h-72 w-full rounded-lg border bg-black" aria-label="Video preview" />}
      {showText && url && <TextResult url={url} filename={result.filename ?? null} />}
      {isPicture && url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={result.filename ?? "result"} className="max-h-72 w-auto rounded-lg border bg-white p-3" />
      )}

      {isZip && !isJson && !showText && !tooBigToUnpack && (
        <ArchiveGallery blob={previewBlob} loading={zipLoading} onPreview={(target) => setPreviewTarget(target)} />
      )}

      </div>
      <p className="flex items-start gap-2 border-t border-border/50 bg-muted/30 px-4 py-3 text-xs text-muted-foreground sm:px-6">
        <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        {t(showText ? "workspace.privacyTextNote" : "workspace.privacyDeleteNote")}
      </p>
      <FilePreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </section>
  );
}
