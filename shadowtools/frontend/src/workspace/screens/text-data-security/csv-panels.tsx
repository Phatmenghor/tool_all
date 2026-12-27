"use client";

/* Panels for the CSV tools: pick or paste a file, see its first rows (click a column name to fill a setting), and read the result as a table. */
import { Clipboard, Download, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AppButton,
  AppTextarea,
  AppToggleButton,
  AppTable,
  AppTableBody,
  AppTableCell,
  AppTableHead,
  AppTableHeaderCell,
  AppTableRow,
} from "@/components/custom";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { detectDelimiter, parseCsvPreview } from "@/components/tools/tool-assist";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/categories";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import { outputLabelOf } from "../../lib/labels";
import type { LayoutProps } from "../../lib/types";
import { MAX_LOCAL_FILE_MB } from "../../layouts/file-batch";
import { BatchResults } from "../../panels/batch-results";
import { PaneButton, PaneFrame } from "../../panels/pane-frame";
import { CodeView } from "../../viewers/code-view";
import { TableView } from "../../viewers/table-view";
import type { TableData } from "../../lib/json-views";
import { useTds, type TdsKey } from "./i18n";
import { CopyButton, SendToMenu, StatChips, type ChipSpec } from "./shared";

const DELIMS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };
const HANDOFF_KEY = "st.handoff.v1";
const PREVIEW_BYTES = 65536;
const PREVIEW_ROWS = 7;
const RESULT_ROWS = 300;

/** Small, real tables to try each tool on. */
const PEOPLE = [
  "id,name,city,age,email",
  "1,Sok Dara,Phnom Penh,31,dara@example.com",
  "2,Chan Nary,Siem Reap,27,nary@example.com",
  "3,Vann Pich,Phnom Penh,45,pich@example.com",
  "4,Lim Sreyleak,Battambang,22,leak@example.com",
  "5,Sok Dara,Phnom Penh,31,dara@example.com",
  "6,Heng Visal,Kampot,38,visal@example.com",
  "7,Kim Sophea,Siem Reap,29,sophea@example.com",
  "8,Ouk Rithy,Phnom Penh,52,rithy@example.com",
].join("\n");

const MESSY = [
  "id, name ,city,email,note",
  '1,"  Sok   Dara ",Phnom  Penh,DARA@EXAMPLE.COM,N/A',
  "2,Chan Nary,  Siem Reap  ,nary@example.com,-",
  ",,,,",
  "3,Vann   Pich,Phnom Penh,pich@example.com,null",
  "4, Lim Sreyleak ,Battambang,,",
].join("\n");

interface Sample {
  csv: string;
  options?: Record<string, string | number | boolean>;
}

export const CSV_SAMPLES: Record<string, Sample> = {
  "clean-csv-data": { csv: MESSY, options: { nullTokens: "N/A, null, -", removeEmptyColumns: true } },
  "deduplicate-csv-rows": { csv: PEOPLE, options: { columns: "email" } },
  "filter-csv-rows": { csv: PEOPLE, options: { column: "city", operator: "equals", value: "Phnom Penh" } },
  "sort-csv-rows": { csv: PEOPLE, options: { column: "age", order: "desc", type: "number" } },
  "split-csv-file": { csv: PEOPLE, options: { mode: "rows", rowsPerFile: 3 } },
  "csv-to-sql-inserts": { csv: PEOPLE, options: { tableName: "customers" } },
};

const NEXT_STEPS: { slug: string; key: TdsKey }[] = [
  { slug: "csv-to-json", key: "toolCsvToJson" },
  { slug: "clean-csv-data", key: "toolCleanCsv" },
  { slug: "deduplicate-csv-rows", key: "toolDedupeCsv" },
  { slug: "filter-csv-rows", key: "toolFilterCsv" },
  { slug: "sort-csv-rows", key: "toolSortCsv" },
  { slug: "csv-to-sql-inserts", key: "toolCsvToSql" },
];

/** Which inline settings matter for what the visitor has chosen so far. */
function isRelevant(slug: string, f: OptionField, v: Record<string, unknown>): boolean {
  if (slug === "filter-csv-rows") {
    const op = String(v.operator ?? "equals");
    if (f.name === "value") return op !== "empty" && op !== "notEmpty";
    if (f.name === "valueTo") return op === "between";
  }
  if (slug === "split-csv-file") {
    const mode = String(v.mode ?? "rows");
    if (f.name === "rowsPerFile") return mode === "rows";
    if (f.name === "parts") return mode === "parts";
    if (f.name === "column") return mode === "column";
  }
  return true;
}

function useCsvFile() {
  return (text: string, name = "pasted.csv") => new File([text], name, { type: "text/csv" });
}

const letter = (i: number) => String.fromCharCode(65 + (i % 26));

/** Input pane for CSV tools: file, paste box and column picker. */
export function CsvInput(props: LayoutProps) {
  const { detail, shape, session, runner } = props;
  const slug = detail.tool.slug;
  const tds = useTds();
  const { t } = useOptionalI18n();
  const makeFile = useCsvFile();
  const rules = shape.files!;
  const [showPaste, setShowPaste] = useState(false);
  const [pasted, setPasted] = useState("");
  const [autoRun, setAutoRun] = useState(false);
  const { setFiles, setValues, values } = session;
  const fields = detail.definition.options ?? [];

  // A CSV handed over by another tool: read it before the session consumes the hand-off.
  const peeked = useRef(false);
  useEffect(() => {
    if (peeked.current) return;
    peeked.current = true;
    try {
      const raw = sessionStorage.getItem(HANDOFF_KEY);
      if (!raw) return;
      const h = JSON.parse(raw) as { slug?: string; text?: string; at?: number };
      if (h.slug !== slug || typeof h.text !== "string" || Date.now() - (h.at ?? 0) > 60_000) return;
      setFiles([makeFile(h.text, "received.csv")]);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setAutoRun(true);
    } catch {
      /* no hand-off */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After a sample, pasted text or a hand-off, run straight away (small by nature); picked files wait for Run.
  useEffect(() => {
    if (autoRun && session.files.length > 0 && !runner.reason) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setAutoRun(false);
      runner.run();
    }
  }, [autoRun, runner, session.files.length]);

  const sample = CSV_SAMPLES[slug];
  const trySample = () => {
    if (!sample) return;
    setFiles([makeFile(sample.csv, "sample.csv")]);
    setValues({ ...values, ...(sample.options ?? {}) });
    setAutoRun(true);
  };

  const inline = shape.inlineFields.filter((f) => isRelevant(slug, f, values));

  return (
    <div className="space-y-4" data-testid="csv-input">
      <FileDropzone
        label={rules.label || t("workspace.selectLocalFile", { accept: rules.accept.join(", ") })}
        accept={rules.accept}
        max={rules.max}
        files={session.files}
        onChange={(f) => setFiles(f)}
        disabled={runner.running}
        maxFileMb={MAX_LOCAL_FILE_MB}
      />
      <div className="flex flex-wrap items-center gap-2">
        {sample && (
          <AppButton
            type="button"
            variant="soft"
            size="sm"
            onClick={trySample}
            data-testid="csv-try-sample"
            className="rounded-full px-3.5"
          >
            <Sparkles aria-hidden="true" />
            {t("studio.trySample")}
          </AppButton>
        )}
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowPaste((v) => !v)}
          aria-expanded={showPaste}
          data-testid="csv-paste-toggle"
          className="rounded-full px-3.5"
        >
          <Clipboard aria-hidden="true" />
          {tds("pasteCsv")}
        </AppButton>
      </div>
      {showPaste && (
        <div className="space-y-2" data-testid="csv-paste">
          <AppTextarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={6}
            spellCheck={false}
            placeholder={tds("pasteHint")}
            aria-label={tds("pasteCsv")}
            data-testid="csv-paste-text"
            className="resize-y p-3 font-mono text-xs"
          />
          <AppButton
            type="button"
            size="sm"
            disabled={!pasted.trim()}
            data-testid="csv-use-pasted"
            onClick={() => {
              setFiles([makeFile(pasted)]);
              setShowPaste(false);
              setAutoRun(true);
            }}
          >
            {tds("usePasted")}
          </AppButton>
        </div>
      )}
      {inline.length > 0 && (
        <div data-testid="inline-fields">
          <OptionsForm fields={inline} values={values} onChange={setValues} disabled={runner.running} hideFieldExamples />
        </div>
      )}
      {session.files[0] && (
        <CsvPreview file={session.files[0]} fields={fields} values={values} onChange={setValues} disabled={runner.running} />
      )}
    </div>
  );
}

/** The first rows of the picked file. Column names are buttons that fill the tool's column settings. */
function CsvPreview({
  file,
  fields,
  values,
  onChange,
  disabled,
}: {
  file: File;
  fields: OptionField[];
  values: Record<string, string | number | boolean | undefined>;
  onChange: (v: Record<string, string | number | boolean | undefined>) => void;
  disabled?: boolean;
}) {
  const tds = useTds();
  const names = fields.map((f) => f.name);
  const targets = ["column", "column2", "columns"].filter((n) => names.includes(n));
  const [target, setTarget] = useState(targets[0] ?? "");
  const [rows, setRows] = useState<string[][] | null>(null);
  const hasHeader = values.header !== false;
  const delimOpt = String(values.delimiter ?? "auto");

  useEffect(() => {
    let off = false;
    file
      .slice(0, PREVIEW_BYTES)
      .text()
      .then((text) => {
        if (off) return;
        const clean = text.replace(/^\ufeff/, "");
        setRows(parseCsvPreview(clean, DELIMS[delimOpt] ?? detectDelimiter(clean), PREVIEW_ROWS));
      })
      .catch(() => !off && setRows([]));
    return () => {
      off = true;
    };
  }, [file, delimOpt]);

  if (!rows) return null;
  if (rows.length === 0) return <p className="text-xs text-muted-foreground">{tds("fileEmpty")}</p>;
  const cols = Math.max(...rows.map((r) => r.length));
  const nameOf = (i: number) => (hasHeader && rows[0][i] ? rows[0][i] : letter(i));
  const body = (hasHeader ? rows.slice(1) : rows).slice(0, PREVIEW_ROWS - 1);
  const labelFor = (n: string) => tds(n === "column2" ? "fieldColumn2" : n === "columns" ? "fieldColumns" : "fieldColumn");
  const current = (n: string) =>
    String(values[n] ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  const picked = (name: string) => targets.some((n) => current(n).includes(name));
  const pick = (i: number) => {
    if (!target) return;
    const name = nameOf(i);
    if (target === "columns") {
      const now = current("columns");
      onChange({ ...values, columns: (now.includes(name) ? now.filter((x) => x !== name) : [...now, name]).join(", ") });
    } else onChange({ ...values, [target]: name });
  };

  return (
    <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3" data-testid="csv-preview">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold uppercase tracking-wide text-muted-foreground">{tds("previewTitle")}</span>
        <span className="text-muted-foreground">{tds("previewNote", { count: body.length })}</span>
      </div>
      {targets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">{tds("clickToFill")}</span>
          {targets.length === 1 ? (
            <span className="font-medium">{labelFor(targets[0])}</span>
          ) : (
            targets.map((n) => (
              <AppToggleButton
                key={n}
                type="button"
                disabled={disabled}
                active={target === n}
                onClick={() => setTarget(n)}
                data-testid={`csv-target-${n}`}
                className={cn(
                  "h-7 rounded-full border px-2.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  target === n ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted",
                )}
              >
                {labelFor(n)}
              </AppToggleButton>
            ))
          )}
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border border-border/60 bg-background">
        <AppTable className="w-full text-left text-xs">
          <AppTableHead>
            <AppTableRow>
              {Array.from({ length: cols }, (_, i) => (
                <AppTableHeaderCell key={i} className="whitespace-nowrap border-b border-border/60 p-1.5">
                  <AppButton
                    bare
                    type="button"
                    disabled={disabled || targets.length === 0}
                    onClick={() => pick(i)}
                    data-testid={`csv-col-${i}`}
                    className={cn(
                      "rounded-md px-2 py-1 font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transition-none",
                      picked(nameOf(i)) ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-primary/15 disabled:hover:bg-muted",
                    )}
                  >
                    {nameOf(i)}
                  </AppButton>
                </AppTableHeaderCell>
              ))}
            </AppTableRow>
          </AppTableHead>
          <AppTableBody>
            {body.map((r, ri) => (
              <AppTableRow key={ri} className="odd:bg-muted/20">
                {Array.from({ length: cols }, (_, i) => (
                  <AppTableCell key={i} className="max-w-[12rem] truncate whitespace-nowrap px-2.5 py-1 text-muted-foreground">
                    {r[i] ?? ""}
                  </AppTableCell>
                ))}
              </AppTableRow>
            ))}
          </AppTableBody>
        </AppTable>
      </div>
    </div>
  );
}

const CSV_CHIPS: ChipSpec[] = [
  { key: "rows", label: "statRows" },
  { key: "columns", label: "statColumns" },
  { key: "rowsRemoved", label: "statRowsRemoved" },
  { key: "columnsRemoved", label: "statColumnsRemoved" },
  { key: "cellsChanged", label: "statCellsChanged" },
  { key: "rowsPadded", label: "statRowsPadded" },
];

/** Result rows as a table; headerless results get A, B, C column names. */
function csvToTable(text: string, hasHeader: boolean, maxRows = RESULT_ROWS): TableData | null {
  const clean = text.replace(/^\ufeff/, "");
  const rows = parseCsvPreview(clean, detectDelimiter(clean), maxRows + 2);
  if (rows.length === 0) return null;
  const width = Math.max(...rows.map((r) => r.length));
  const raw = hasHeader ? rows[0] : Array.from({ length: width }, (_, i) => letter(i));
  const seen = new Map<string, number>();
  const columns = Array.from({ length: width }, (_, i) => {
    const base = raw[i] || letter(i);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });
  const bodyRows = (hasHeader ? rows.slice(1) : rows).slice(0, maxRows);
  return {
    columns,
    rows: bodyRows.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? ""]))),
    truncated: false,
  };
}

/** Output pane for CSV tools: table or text view. */
export function CsvOutput(props: LayoutProps) {
  const { detail, engine, runner, session } = props;
  const tds = useTds();
  const { t, locale } = useOptionalI18n();
  const [view, setView] = useState<"table" | "text">("table");
  const out = runner.output;
  const slug = detail.tool.slug;
  const label = outputLabelOf(engine, locale, t);
  const text = out?.text;
  const isCsv = out?.file?.mime === "text/csv" && text !== undefined;
  const isSql = out !== null && text !== undefined && !isCsv && /\.sql$/i.test(out.file?.name ?? "");
  const hasHeader = session.values.header !== false;
  const table = useMemo(() => (isCsv && text ? csvToTable(text, hasHeader) : null), [isCsv, text, hasHeader]);

  const download = () => {
    if (!out?.file) return;
    const blob = out.file.content instanceof Blob ? out.file.content : new Blob([out.file.content], { type: out.file.mime });
    try {
      saveBlobAs(blob, out.file.name);
    } catch {
      /* empty blob */
    }
  };

  if (!out || runner.error) {
    return (
      <PaneFrame label={label} testId="result-pane">
        <div
          className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground"
          data-testid={runner.error ? "result-error" : "result-empty"}
          role={runner.error ? "alert" : undefined}
        >
          {runner.error ? (
            <p className="font-medium text-destructive">{runner.error}</p>
          ) : (
            <p className="max-w-xs">{runner.running ? t("workspace.processing") : t("studio.empty.manual")}</p>
          )}
        </div>
      </PaneFrame>
    );
  }

  if (!isCsv && !isSql) {
    // Several files (a split) or any other file: the shared list with preview and Download all.
    return (
      <PaneFrame label={label} testId="result-pane">
        <BatchResults output={out} fallbackName={slug} onDownloadAll={out.file ? download : undefined} />
      </PaneFrame>
    );
  }

  const rowsTotal = typeof out.meta?.rows === "number" ? out.meta.rows : null;
  return (
    <PaneFrame
      label={label}
      testId="result-pane"
      actions={<CopyButton text={(text ?? "").replace(/^\ufeff/, "")} testId="result-copy" />}
      secondaryActions={
        <>
          {isCsv && (
            <>
              <AppButton
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={view === "table"}
                onClick={() => setView("table")}
                data-testid="csv-view-table"
                className="h-7 px-2 aria-pressed:bg-primary/10 aria-pressed:text-primary"
              >
                {tds("viewTable")}
              </AppButton>
              <AppButton
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={view === "text"}
                onClick={() => setView("text")}
                data-testid="csv-view-text"
                className="h-7 px-2 aria-pressed:bg-primary/10 aria-pressed:text-primary"
              >
                {tds("viewCsv")}
              </AppButton>
            </>
          )}
          {isCsv && (
            <SendToMenu
              text={(text ?? "").replace(/^\ufeff/, "")}
              targets={NEXT_STEPS.filter((s) => s.slug !== slug).map((s) => ({ slug: s.slug, label: tds(s.key) }))}
            />
          )}
          <PaneButton icon={<Download />} onClick={download} testId="result-download">
            {t("workspace.download")}
          </PaneButton>
        </>
      }
    >
      <div className="flex h-full min-h-0 flex-col">
        <StatChips chips={CSV_CHIPS} meta={out.meta} />
        {runner.stale ? (
          <p
            role="status"
            data-testid="stale-result-banner"
            className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-800 dark:text-amber-300"
          >
            {t("workspace.settingsChanged")}
          </p>
        ) : null}
        <div className="min-h-0 flex-1">
          {isCsv && view === "table" && table ? (
            <div className="flex h-full min-h-0 flex-col" data-testid="csv-result-table">
              <div className="min-h-0 flex-1">
                <TableView data={table} />
              </div>
              {rowsTotal !== null && rowsTotal > table.rows.length && (
                <p className="shrink-0 border-t border-border/60 px-3 py-1 text-xs text-muted-foreground">
                  {tds("csvMore", { shown: table.rows.length, total: rowsTotal })}
                </p>
              )}
            </div>
          ) : (
            <CodeView
              text={(text ?? "").replace(/^\ufeff/, "")}
              language={isSql ? "sql" : "csv"}
              aria-label={label}
              data-testid="result-code"
            />
          )}
        </div>
      </div>
    </PaneFrame>
  );
}
