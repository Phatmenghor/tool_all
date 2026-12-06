"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Code2,
  Columns,
  Copy,
  Download,
  FileSpreadsheet,
  Maximize2,
  Plus,
  Search,
  Table2,
  Trash2,
} from "lucide-react";
import { AppButton, AppInput } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { PreviewModal } from "@/components/tools/preview-modal";
import { SelectActionButton, type SelectActionOption } from "@/components/tools/select-action-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import {
  parseCsvToRows,
  tableToCsv,
  tableToMarkdown,
  tableToTsv,
  tablesToJson,
  type ExtractedPdfTable,
} from "@/tools/engines/extract-pdf-tables";

export type EditableTable = ExtractedPdfTable;
export type TableEditorMode = "table" | "json" | "csv";
type CopyFormat = "cells" | "csv" | "json" | "markdown";

const COPY_FORMAT_FOR_MODE: Record<TableEditorMode, CopyFormat> = { table: "cells", json: "json", csv: "csv" };

export interface TableResultEditorProps {
  tables: EditableTable[];
  onChangeTables: (next: EditableTable[]) => void;
  fileName?: string;
  onDownloadCsv?: (table: EditableTable) => void;
  onDownloadJson?: () => void;
  downloadingKey?: string | null;
  downloadPercent?: number;
  /** Extra entries merged into the [format ▾ | Download] control (e.g. "All tables (.zip)"). Listed first. */
  extraDownloadOptions?: ExtraDownloadOption[];
}

export interface ExtraDownloadOption {
  value: string;
  label: string;
  shortLabel?: string;
  onDownload: () => void;
  busy?: boolean;
  busyText?: string;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback below */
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

function parseEditableJsonTables(
  raw: string,
  fallbackTables: EditableTable[],
): EditableTable[] | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const list =
      parsed && typeof parsed === "object" && !Array.isArray(parsed) && Array.isArray((parsed as { tables?: unknown }).tables)
        ? (parsed as { tables: unknown[] }).tables
        : Array.isArray(parsed)
        ? parsed
        : null;
    if (!list) return null;

    const out: EditableTable[] = [];
    for (let i = 0; i < list.length; i++) {
      const entry = list[i] as Record<string, unknown> | null;
      if (!entry || typeof entry !== "object" || !Array.isArray(entry.rows)) return null;
      const rows = entry.rows.map((r) =>
        Array.isArray(r) ? r.map((cell) => (cell === null || cell === undefined ? "" : String(cell))) : [],
      );
      const page = typeof entry.page === "number" && Number.isFinite(entry.page) ? entry.page : fallbackTables[i]?.page ?? 1;
      const table = typeof entry.table === "number" && Number.isFinite(entry.table) ? entry.table : i + 1;
      out.push({
        id: fallbackTables[i]?.id ?? `p${page}-t${table}`,
        page,
        table,
        rows,
      });
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Shared iOS-native interactive Table Result Viewer & Editor.
 * Supports inline cell editing, add/delete rows & columns, JSON & CSV raw editing
 * with bi-directional sync, full-screen editor modal, copy as TSV/CSV/JSON/Markdown, and export.
 */
export function TableResultEditor({
  tables,
  onChangeTables,
  fileName,
  onDownloadCsv,
  onDownloadJson,
  downloadingKey = null,
  downloadPercent = 0,
  extraDownloadOptions = [],
}: TableResultEditorProps) {
  const { t } = useOptionalI18n();
  const [viewMode, setViewMode] = useState<TableEditorMode>("table");
  const [selectedId, setSelectedId] = useState<string>(tables[0]?.id ?? "");
  const [searchQuery, setSearchQuery] = useState("");
  const [fullscreen, setFullscreen] = useState(false);

  const [jsonDraft, setJsonDraft] = useState(() => tablesToJson(tables));
  const [jsonValid, setJsonValid] = useState(true);
  const [csvDraft, setCsvDraft] = useState(() => (tables[0] ? tableToCsv(tables[0].rows) : ""));
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFormat, setCopyFormat] = useState<CopyFormat>("cells");
  const [downloadFormat, setDownloadFormat] = useState<string>("csv");

  // Pre-select the format that matches the current view; the user can still change it before copying / downloading.
  useEffect(() => {
    setCopyFormat(COPY_FORMAT_FOR_MODE[viewMode]);
    setDownloadFormat(viewMode === "json" ? "json" : "");
  }, [viewMode]);

  const activeTable = useMemo(
    () => tables.find((tbl) => tbl.id === selectedId) ?? tables[0] ?? null,
    [tables, selectedId],
  );

  // Sync text drafts whenever active table selection or view mode switches
  useEffect(() => {
    if (viewMode === "json") {
      setJsonDraft(tablesToJson(tables));
      setJsonValid(true);
    } else if (viewMode === "csv") {
      setCsvDraft(activeTable ? tableToCsv(activeTable.rows) : "");
    }
  }, [viewMode, activeTable?.id, tables, activeTable]);

  const markCopied = (key: string, label: string) => {
    setCopiedKey(key);
    showToast.success(label);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const handleCellEdit = (rowIdx: number, colIdx: number, nextVal: string) => {
    if (!activeTable) return;
    const nextRows = activeTable.rows.map((r, rI) =>
      rI === rowIdx ? r.map((c, cI) => (cI === colIdx ? nextVal : c)) : r,
    );
    onChangeTables(tables.map((tbl) => (tbl.id === activeTable.id ? { ...tbl, rows: nextRows } : tbl)));
  };

  const handleAddRow = () => {
    if (!activeTable) return;
    const colCount = Math.max(1, activeTable.rows[0]?.length ?? 1);
    const blankRow = Array.from({ length: colCount }, () => "");
    const nextRows = [...activeTable.rows, blankRow];
    onChangeTables(tables.map((tbl) => (tbl.id === activeTable.id ? { ...tbl, rows: nextRows } : tbl)));
  };

  const handleAddColumn = () => {
    if (!activeTable) return;
    const nextRows =
      activeTable.rows.length === 0
        ? [["Column 1"]]
        : activeTable.rows.map((r, rIdx) => [...r, rIdx === 0 ? `Column ${r.length + 1}` : ""]);
    onChangeTables(tables.map((tbl) => (tbl.id === activeTable.id ? { ...tbl, rows: nextRows } : tbl)));
  };

  const handleDeleteRow = (rowIdx: number) => {
    if (!activeTable || activeTable.rows.length <= 1) return;
    const nextRows = activeTable.rows.filter((_, idx) => idx !== rowIdx);
    onChangeTables(tables.map((tbl) => (tbl.id === activeTable.id ? { ...tbl, rows: nextRows } : tbl)));
  };

  const handleDeleteCol = (colIdx: number) => {
    if (!activeTable || (activeTable.rows[0]?.length ?? 0) <= 1) return;
    const nextRows = activeTable.rows.map((r) => r.filter((_, idx) => idx !== colIdx));
    onChangeTables(tables.map((tbl) => (tbl.id === activeTable.id ? { ...tbl, rows: nextRows } : tbl)));
  };

  const handleJsonChange = (nextText: string) => {
    setJsonDraft(nextText);
    const parsed = parseEditableJsonTables(nextText, tables);
    if (parsed) {
      setJsonValid(true);
      onChangeTables(parsed);
    } else {
      setJsonValid(false);
    }
  };

  const handleFormatJson = () => {
    const parsed = parseEditableJsonTables(jsonDraft, tables);
    if (!parsed) return;
    setJsonDraft(tablesToJson(parsed));
    setJsonValid(true);
  };

  const handleCsvChange = (nextText: string) => {
    setCsvDraft(nextText);
    if (!activeTable) return;
    const parsedRows = parseCsvToRows(nextText);
    if (parsedRows.length > 0) {
      onChangeTables(tables.map((tbl) => (tbl.id === activeTable.id ? { ...tbl, rows: parsedRows } : tbl)));
    }
  };

  const handleCopy = async () => {
    let text = "";
    let toast = "";
    if (copyFormat === "json") {
      text = viewMode === "json" && jsonValid ? jsonDraft : tablesToJson(tables);
      toast = t("tableEditor.copiedJson");
    } else {
      if (!activeTable) return;
      if (copyFormat === "csv") {
        text = tableToCsv(activeTable.rows);
        toast = t("tableEditor.copiedCsv");
      } else if (copyFormat === "markdown") {
        text = tableToMarkdown(activeTable.rows);
        toast = t("tableEditor.copiedMarkdown");
      } else {
        text = tableToTsv(activeTable.rows);
        toast = t("tableEditor.copiedCells");
      }
    }
    if (await copyTextToClipboard(text)) markCopied("copy", toast);
  };



  if (tables.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border/70 bg-background/60 p-6 text-center text-sm text-muted-foreground">
        {t("tableEditor.noTablesFound")}
      </div>
    );
  }

  const colCount = Math.max(1, ...(activeTable?.rows ?? []).map((r) => r.length));
  const queryLower = searchQuery.trim().toLowerCase();
  const visibleRowEntries = (activeTable?.rows ?? [])
    .map((row, idx) => ({ row, idx }))
    .filter(({ row, idx }) => {
      if (!queryLower || idx === 0) return true;
      return row.some((c) => c.toLowerCase().includes(queryLower));
    });

  const copyOptions: SelectActionOption[] = [
    { value: "cells", label: t("tableEditor.formatCells"), shortLabel: "Excel" },
    { value: "csv", label: t("tableEditor.formatCsv") },
    { value: "json", label: t("tableEditor.formatJson") },
    { value: "markdown", label: t("tableEditor.formatMarkdown"), shortLabel: "MD" },
  ];
  const downloadOptions: SelectActionOption[] = [
    ...extraDownloadOptions.map(({ value, label, shortLabel }) => ({ value, label, shortLabel })),
    ...(onDownloadCsv ? [{ value: "csv", label: t("tableEditor.downloadCsvTable"), shortLabel: "CSV" }] : []),
    ...(onDownloadJson ? [{ value: "json", label: t("tableEditor.downloadJsonAll"), shortLabel: "JSON" }] : []),
  ];
  const effectiveDownloadFormat = downloadOptions.some((o) => o.value === downloadFormat)
    ? downloadFormat
    : downloadOptions[0]?.value ?? "csv";
  const selectedExtra = extraDownloadOptions.find((o) => o.value === effectiveDownloadFormat);
  const downloadKey =
    effectiveDownloadFormat === "csv" && activeTable ? `csv-${activeTable.id}` : "json-editor";
  const anyExtraBusy = extraDownloadOptions.some((o) => o.busy);
  const downloadBusy = selectedExtra ? !!selectedExtra.busy : downloadingKey === downloadKey;
  const downloadBusyText = selectedExtra?.busyText ?? `${downloadPercent}%`;
  const handleDownload = () => {
    if (selectedExtra) selectedExtra.onDownload();
    else if (effectiveDownloadFormat === "csv" && activeTable && onDownloadCsv) onDownloadCsv(activeTable);
    else if (onDownloadJson) onDownloadJson();
  };

  const tableSelector =
    tables.length > 1 ? (
      <Select value={activeTable?.id} onValueChange={setSelectedId}>
        <SelectTrigger
          aria-label={t("tableEditor.selectTable")}
          title={t("tableEditor.selectTable")}
          className="h-8 w-auto min-w-0 max-w-[60%] shrink gap-1.5 rounded-lg px-2.5 text-xs font-medium sm:max-w-xs"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="rounded-xl">
          {tables.map((tbl) => (
            <SelectItem key={tbl.id} value={tbl.id} className="rounded-lg text-xs">
              {t("tableEditor.tableBadge", { page: tbl.page, table: tbl.table, rows: tbl.rows.length })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : null;

  const renderEditorBody = (isModal: boolean) => (
    <div className={cn("space-y-3", isModal && "flex min-h-0 flex-1 flex-col gap-3 space-y-0")}>
      {/* Toolbar: view switcher + merged [format ▾ | Copy] and [format ▾ | Download] */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex shrink-0 rounded-xl border border-border/70 bg-background/80 p-0.5 sm:p-1">
          {(
            [
              { id: "table", label: t("tableEditor.tabTable"), Icon: Table2 },
              { id: "json", label: t("tableEditor.tabJson"), Icon: Code2 },
              { id: "csv", label: t("tableEditor.tabCsv"), Icon: FileSpreadsheet },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = viewMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                aria-pressed={active}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors sm:gap-1.5 sm:px-2.5",
                  active
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <SelectActionButton
            data-testid="table-editor-copy"
            options={copyOptions}
            value={copyFormat}
            onValueChange={(v) => setCopyFormat(v as CopyFormat)}
            selectLabel={t("tableEditor.copyFormatLabel")}
            actionLabel={copiedKey === "copy" ? t("workspace.copied") : t("tableEditor.copyTable")}
            icon={copiedKey === "copy" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            onAction={() => void handleCopy()}
            variant="ghost"
          />

          {downloadOptions.length > 0 && (
            <SelectActionButton
              data-testid="table-editor-download"
              options={downloadOptions}
              value={effectiveDownloadFormat}
              onValueChange={setDownloadFormat}
              selectLabel={t("tableEditor.downloadFormatLabel")}
              actionLabel={t("tableEditor.download")}
              icon={<Download className="h-3.5 w-3.5" />}
              onAction={handleDownload}
              variant="soft"
              loading={downloadBusy}
              loadingText={downloadBusyText}
              disabled={(downloadingKey !== null || anyExtraBusy) && !downloadBusy}
            />
          )}

          {!isModal && (
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              data-testid="table-editor-fullscreen-btn"
              title={t("tableEditor.fullscreenEdit")}
              aria-label={t("tableEditor.fullscreenEdit")}
              className="h-8 w-8 shrink-0 gap-0 px-0"
              onClick={() => setFullscreen(true)}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </AppButton>
          )}
        </div>
      </div>

      {/* CSV mode: table selector row */}
      {viewMode === "csv" && tableSelector && <div className="flex items-center">{tableSelector}</div>}

      {/* Mode 1: Interactive Editable Table */}
      {viewMode === "table" && activeTable && (
        <div className={cn("space-y-2", isModal && "flex min-h-0 flex-1 flex-col gap-2 space-y-0")}>
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            {tableSelector}
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <AppInput
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("tableEditor.filterRows")}
                aria-label={t("tableEditor.filterRows")}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:ml-auto">
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                title={t("tableEditor.addRow")}
                aria-label={t("tableEditor.addRow")}
                className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={handleAddRow}
              >
                <span className="sr-only sm:not-sr-only">{t("tableEditor.addRow")}</span>
              </AppButton>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                title={t("tableEditor.addColumn")}
                aria-label={t("tableEditor.addColumn")}
                className="h-8 w-8 gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
                leftIcon={<Columns className="h-3.5 w-3.5" />}
                onClick={handleAddColumn}
              >
                <span className="sr-only sm:not-sr-only">{t("tableEditor.addColumn")}</span>
              </AppButton>
            </div>
          </div>

          <div
            className={cn(
              "overflow-auto rounded-xl border border-border/70 bg-background",
              isModal ? "min-h-0 flex-1" : "max-h-[380px] sm:max-h-[420px]",
            )}
          >
            <table className="w-full min-w-max border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-sm">
                <tr>
                  <th className="w-9 border-b border-r border-border/60 px-2 py-1.5 text-center text-[11px] font-medium text-muted-foreground">
                    #
                  </th>
                  {Array.from({ length: colCount }, (_, colIdx) => (
                    <th key={colIdx} className="min-w-[120px] border-b border-r border-border/60 p-1 last:border-r-0">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          aria-label={`Row 1 Column ${colIdx + 1}`}
                          value={activeTable.rows[0]?.[colIdx] ?? ""}
                          onChange={(e) => handleCellEdit(0, colIdx, e.target.value)}
                          className="w-full rounded-md bg-transparent px-2 py-1 text-xs font-semibold text-foreground outline-none focus:bg-primary/5 focus:ring-1 focus:ring-primary/40"
                        />
                        {colCount > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCol(colIdx)}
                            aria-label={`Delete column ${colIdx + 1}`}
                            className="shrink-0 rounded p-0.5 text-muted-foreground/70 hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="w-8 border-b border-border/60 px-1" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {visibleRowEntries
                  .filter(({ idx }) => idx > 0)
                  .map(({ row, idx }) => (
                    <tr key={idx} className="hover:bg-muted/25">
                      <td className="border-r border-border/50 px-2 py-1 text-center text-[11px] tabular-nums text-muted-foreground">
                        {idx}
                      </td>
                      {Array.from({ length: colCount }, (_, colIdx) => (
                        <td key={colIdx} className="border-r border-border/50 p-1 last:border-r-0">
                          <input
                            type="text"
                            aria-label={`Row ${idx + 1} Column ${colIdx + 1}`}
                            value={row[colIdx] ?? ""}
                            onChange={(e) => handleCellEdit(idx, colIdx, e.target.value)}
                            className="w-full rounded-md bg-transparent px-2 py-1 text-xs text-foreground outline-none focus:bg-primary/5 focus:ring-1 focus:ring-primary/40"
                          />
                        </td>
                      ))}
                      <td className="px-1 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(idx)}
                          aria-label={`Delete row ${idx + 1}`}
                          className="rounded p-1 text-muted-foreground/70 hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground">{t("tableEditor.editHint")}</p>
        </div>
      )}

      {/* Mode 2: Editable Formatted JSON */}
      {viewMode === "json" && (
        <div className={cn("space-y-2", isModal && "flex min-h-0 flex-1 flex-col gap-2 space-y-0")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                jsonValid
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-destructive/15 text-destructive",
              )}
            >
              {jsonValid ? t("tableEditor.validJson") : t("tableEditor.invalidJson")}
            </span>
            <AppButton type="button" variant="outline" size="sm" disabled={!jsonValid} onClick={handleFormatJson}>
              {t("tableEditor.formatJson")}
            </AppButton>
          </div>
          <textarea
            aria-label={t("tableEditor.jsonEditorAria")}
            value={jsonDraft}
            onChange={(e) => handleJsonChange(e.target.value)}
            spellCheck={false}
            rows={isModal ? 22 : 14}
            className={cn(
              "w-full rounded-xl border border-border/70 bg-background p-3 font-mono text-xs leading-relaxed outline-none focus:border-primary/70 focus:ring-2 focus:ring-primary/20 sm:p-3.5",
              isModal && "min-h-0 flex-1 resize-none",
            )}
          />
        </div>
      )}

      {/* Mode 3: Editable CSV */}
      {viewMode === "csv" && activeTable && (
        <div className={cn("space-y-2", isModal && "flex min-h-0 flex-1 flex-col gap-2 space-y-0")}>
          <textarea
            aria-label={t("tableEditor.csvEditorAria")}
            value={csvDraft}
            onChange={(e) => handleCsvChange(e.target.value)}
            spellCheck={false}
            rows={isModal ? 22 : 12}
            className={cn(
              "w-full rounded-xl border border-border/70 bg-background p-3 font-mono text-xs leading-relaxed outline-none focus:border-primary/70 focus:ring-2 focus:ring-primary/20 sm:p-3.5",
              isModal && "min-h-0 flex-1 resize-none",
            )}
          />
          <p className="text-[11px] text-muted-foreground">{t("tableEditor.csvEditHint")}</p>
        </div>
      )}
    </div>
  );

  return (
    <div data-testid="table-result-editor" className="space-y-3">
      {renderEditorBody(false)}

      {/* Fullscreen Spreadsheet / JSON / CSV Editor Modal */}
      <PreviewModal
        open={fullscreen}
        onOpenChange={setFullscreen}
        defaultFullscreen
        title={
          fileName ? `${fileName} — ${t("tableEditor.fullscreenTitle")}` : t("tableEditor.fullscreenTitle")
        }
        subtitle={t("tableEditor.fullscreenSubtitle", { count: tables.length })}
        bodyClassName="flex flex-col bg-card p-3 sm:p-5"
      >
        {renderEditorBody(true)}
      </PreviewModal>
    </div>
  );
}
