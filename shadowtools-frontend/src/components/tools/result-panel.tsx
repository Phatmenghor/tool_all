"use client";

import { calcGroupOf } from "@/lib/calc-tools";
import { timeGroupOf } from "@/lib/time-tools";
import { unitGroupOf } from "@/lib/unit-tools";
import { randomGroupOf } from "@/lib/random-tools";
import { colorGroupOf } from "@/lib/color-tools";
import { fontGroupOf } from "@/lib/font-tools";
import { extraToolOf } from "@/lib/extra-tools";
import { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, Download, Loader2 } from "lucide-react";
import { AppButton } from "@/components/custom";
import { formatBytes } from "@/components/tools/file-dropzone";
import { useOptionalI18n } from "@/context/i18n-provider";
import { JobResponse } from "@/types/catalog";
import { axiosClient } from "@/utils/axios";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");

const META_LABELS: Record<string, string> = {
  pages: "Pages", rotated: "Pages rotated", removed: "Pages removed", sizeBefore: "Size before", sizeAfter: "Size after", savedPercent: "Saved (%)",
  tables: "Tables found", slides: "Slides", files: "Files in ZIP", edit: "Edit", page: "Page", encryption: "Encryption",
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

function metaRows(metaJson?: string | null, friendly = false): [string, string][] {
  if (!metaJson) return [];
  try {
    const m = JSON.parse(metaJson) as Record<string, unknown>;
    return Object.entries(m).filter(([k, v]) => v !== null && v !== undefined && k !== "note" && k !== "preview").map(([k, v]) => [META_LABELS[k] ?? (friendly ? friendlyKey(k) : k), typeof v === "number" && (k.startsWith("size") || /bytes$/i.test(k)) ? formatBytes(v) : Array.isArray(v) ? v.join(", ") : String(v)]);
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

function KeyValueReport({ data, friendly = false, swatches = false }: { data: Record<string, unknown>; friendly?: boolean; swatches?: boolean }) {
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
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{t("workspace.chars", { count: text.length.toLocaleString() })}</span>
        <div className="flex flex-wrap gap-2">
          <AppButton type="button" size="sm" variant="outline" className="gap-2" onClick={copy}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? t("workspace.copied") : t("workspace.copy")}
          </AppButton>
          <AppButton asChild size="sm" className="gap-2">
            <a href={url} download={filename ?? undefined}><Download className="h-4 w-4" /> {t("workspace.download")}</a>
          </AppButton>
        </div>
      </div>
      <pre data-testid="text-result" tabIndex={0} aria-label={t("workspace.output")} className="max-h-[480px] overflow-auto whitespace-pre-wrap break-words rounded-xl border bg-background p-4 font-mono text-sm leading-relaxed">{shown}</pre>
      {text.length > MAX_SHOWN && <p className="text-xs text-muted-foreground">{t("workspace.truncated")}</p>}
    </div>
  );
}

export function ResultPanel({ result, isJson, isText = false }: { result: JobResponse; isJson: boolean; isText?: boolean }) {
  const { t } = useOptionalI18n();
  const [json, setJson] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(isJson);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const url = result.downloadUrl ? `${API}${result.downloadUrl}` : null;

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
  const note = noteOf(result.metaJson);
  const preview = previewOf(result.metaJson);
  // an output declared as text can still arrive as a ZIP (for example every sheet of a workbook): only text files are shown in the page
  const showText = isText && isTextLike(result.filename);
  // a picture result (QR code PNG / SVG) is previewed in an <img>, where scripts can never run
  const isPicture = !isJson && !showText && /\.(png|svg|gif|webp|jpe?g)$/i.test(result.filename ?? "");

  return (
    <section aria-live="polite" aria-label="Result" className="space-y-4 rounded-xl border border-success/30 bg-success/10 p-5">
      <div className="flex items-center gap-2 font-semibold text-success">
        <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> {result.durationMs ? t("workspace.doneIn", { sec: (result.durationMs / 1000).toFixed(1) }) : t("workspace.done")}
      </div>
      {rows.length > 0 && (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {rows.map(([k, v]) => <div key={k}><dt className="inline text-muted-foreground">{k}: </dt><dd className="inline font-medium">{v}</dd></div>)}
        </dl>
      )}
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      {preview.length > 0 && (
        <ul aria-label="Files inside" className="max-h-40 list-inside list-disc overflow-auto rounded-lg border bg-background/60 p-3 font-mono text-xs">
          {preview.map((n, i) => <li key={i} className="break-all">{n}</li>)}
        </ul>
      )}

      {isJson ? (
        loading ? <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> {t("workspace.loadingReport")}</p>
        : jsonError ? <p className="text-sm text-destructive">{jsonError}</p>
        : json && "pagesA" in json ? <ComparisonReport d={json as unknown as Comparison} />
        : json ? <KeyValueReport data={json} friendly={calcGroupOf(result.tool) !== null || timeGroupOf(result.tool) !== null || unitGroupOf(result.tool) !== null || randomGroupOf(result.tool) !== null || colorGroupOf(result.tool) !== null || fontGroupOf(result.tool) !== null || extraToolOf(result.tool) !== null} swatches={colorGroupOf(result.tool) !== null} /> : null
      ) : null}

      {!isJson && url && /\.(mp3|wav|ogg|m4a|flac|opus|aac)$/i.test(result.filename ?? "") && <audio controls src={url} className="w-full" aria-label="Audio preview" />}
      {!isJson && url && /\.(mp4|webm|mov)$/i.test(result.filename ?? "") && <video controls src={url} className="max-h-72 w-full rounded-lg border bg-black" aria-label="Video preview" />}
      {showText && url && <TextResult url={url} filename={result.filename ?? null} />}
      {isPicture && url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={result.filename ?? "result"} className="max-h-72 w-auto rounded-lg border bg-white p-3" />
      )}

      {url && !showText && (
        <div className="flex flex-wrap items-center gap-3">
          <AppButton asChild size="lg" className="gap-2">
            <a href={url} download={result.filename ?? undefined}><Download className="h-4 w-4" /> {isJson ? t("workspace.downloadJson") : t("workspace.downloadResult", { name: result.filename ?? "result" })}</a>
          </AppButton>
          {result.sizeBytes ? <span className="text-sm text-muted-foreground">{formatBytes(result.sizeBytes)}</span> : null}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t(showText ? "workspace.privacyTextNote" : "workspace.privacyDeleteNote")}</p>
    </section>
  );
}
