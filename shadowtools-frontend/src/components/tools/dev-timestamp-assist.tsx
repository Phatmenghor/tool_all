"use client";

import { Check, Copy, Maximize2, Terminal, X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AppButton, AppCodeEditor, type CodeEditorLanguage } from "@/components/custom";
import { useFullscreenOverlay } from "@/hooks/use-fullscreen-overlay";
import { cn } from "@/lib/utils";
import type { UnixTimestampResult } from "@/tools/client/dev/net";

export interface DevResultViewProps {
  slug: string;
  text: string;
  filename?: string;
  doneBadge?: ReactNode;
}

export interface TimestampResultViewProps {
  jsonText: string;
  doneBadge?: ReactNode;
}

export interface SummaryChip {
  label: string;
  count?: string;
}

export interface SummaryRow {
  key: string;
  label: string;
  value: string;
  kind?: "stat" | "prose" | "list" | "chips";
  fullWidth?: boolean;
  items?: string[];
  chips?: SummaryChip[];
}

export const STRUCTURED_REPORT_SLUGS = new Set([
  "unix-timestamp-converter",
  "jwt-decoder",
  "regex-tester",
  "word-char-byte-counter",
  "cron-expression-parser",
]);

const KNOWN_TIMESTAMP_KEYS = new Set([
  "interpretedAs",
  "unixSeconds",
  "unixMilliseconds",
  "unixMicroseconds",
  "iso8601Utc",
  "rfc2822Utc",
  "dayOfWeek",
  "dayOfYear",
  "isoWeek",
  "timezone",
  "iso8601Local",
  "localDateTime",
]);

const PROSE_KEYS = new Set(["description", "note", "summary", "explanation", "warning", "message"]);

function formatKeyLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
}

function formatRelative(unixSec: number, nowSec: number): string {
  const diff = unixSec - nowSec;
  const abs = Math.abs(diff);
  if (abs < 5) return "just now";
  const units: [number, string][] = [
    [31536000, "year"],
    [2592000, "month"],
    [604800, "week"],
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
    [1, "second"],
  ];
  for (const [sec, name] of units) {
    if (abs >= sec) {
      const n = Math.floor(abs / sec);
      const label = `${n} ${name}${n === 1 ? "" : "s"}`;
      return diff >= 0 ? `in ${label}` : `${label} ago`;
    }
  }
  return "just now";
}

function isLeapYearFromIso(isoUtc: string): boolean {
  const y = Number(isoUtc.slice(0, 4));
  if (!Number.isFinite(y)) return false;
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function parseTimestampResult(jsonText: string): UnixTimestampResult | null {
  try {
    const data = JSON.parse(jsonText) as Partial<UnixTimestampResult> | null;
    if (
      !data ||
      typeof data !== "object" ||
      typeof data.unixSeconds !== "number" ||
      typeof data.unixMilliseconds !== "number" ||
      typeof data.unixMicroseconds !== "number" ||
      typeof data.iso8601Utc !== "string" ||
      typeof data.rfc2822Utc !== "string"
    ) {
      return null;
    }
    return data as UnixTimestampResult;
  } catch {
    return null;
  }
}

function parsePlainObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Picks the matching editor language badge for any Developer Tools output. */
export function detectDevLanguage(slug: string, filename?: string): CodeEditorLanguage {
  const ext = filename?.split(".").pop()?.toLowerCase() ?? "";
  if (
    ext === "json" ||
    STRUCTURED_REPORT_SLUGS.has(slug) ||
    slug === "json-formatter" ||
    slug === "json-minifier" ||
    slug === "yaml-to-json" ||
    slug === "csv-to-json"
  ) {
    return "json";
  }
  if (ext === "yaml" || ext === "yml" || slug === "json-to-yaml") return "yaml";
  if (ext === "csv" || slug === "json-to-csv") return "csv";
  if (ext === "sql" || slug === "sql-formatter") return "sql";
  if (ext === "diff" || slug === "text-diff-checker") return "diff";
  if (ext === "html" || ext === "htm") return "html";
  if (ext === "md" || ext === "markdown") return "markdown";
  return "text";
}

function formatPrimitiveValue(v: unknown): string {
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

function formatArrayItem(item: unknown): string {
  if (item === null || typeof item !== "object") return formatPrimitiveValue(item);
  const rec = item as Record<string, unknown>;
  return Object.entries(rec)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${formatKeyLabel(k)}: ${typeof v === "object" ? JSON.stringify(v) : formatPrimitiveValue(v)}`)
    .join(" · ");
}

function isWordCountArray(arr: unknown[]): arr is { word: unknown; count: unknown }[] {
  return (
    arr.length > 0 &&
    arr.every(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        "word" in item &&
        "count" in item &&
        Object.keys(item as Record<string, unknown>).length === 2,
    )
  );
}

function makeTextRow(key: string, label: string, value: string): SummaryRow {
  const isProse = PROSE_KEYS.has(key.split(".").pop() ?? key) || value.includes("\n") || value.length > 65;
  return isProse
    ? { key, label, value, kind: "prose", fullWidth: true }
    : { key, label, value, kind: "stat" };
}

/** Builds clean human-readable summary rows from a structured Developer Tools JSON result without truncation. */
export function buildReadableSummaryRows(slug: string, data: Record<string, unknown>): SummaryRow[] {
  if (slug === "unix-timestamp-converter") {
    const ts = data as unknown as UnixTimestampResult;
    if (typeof ts.unixSeconds === "number" && typeof ts.iso8601Utc === "string" && typeof ts.rfc2822Utc === "string") {
      const nowSec = Math.floor(Date.now() / 1000);
      const leap = isLeapYearFromIso(ts.iso8601Utc);
      const calendarValue = `${ts.dayOfWeek} · Day ${ts.dayOfYear} · W${ts.isoWeek}${leap ? " · Leap" : ""}`;
      const extraRows: SummaryRow[] = Object.entries(data)
        .filter(([k, v]) => !KNOWN_TIMESTAMP_KEYS.has(k) && v !== undefined && v !== null)
        .map(([k, v]) =>
          makeTextRow(`extra-${k}`, formatKeyLabel(k), typeof v === "object" ? JSON.stringify(v) : formatPrimitiveValue(v)),
        );

      return [
        makeTextRow("rfc2822Utc", "Date & Time (UTC)", ts.rfc2822Utc),
        makeTextRow("iso8601Utc", "ISO 8601 (UTC)", ts.iso8601Utc),
        ...(ts.timezone && ts.timezone !== "UTC" && ts.localDateTime
          ? [
              makeTextRow("localDateTime", `Local (${ts.timezone})`, ts.localDateTime),
              ...(ts.iso8601Local ? [makeTextRow("iso8601Local", `ISO 8601 (${ts.timezone})`, ts.iso8601Local)] : []),
            ]
          : []),
        makeTextRow("relative", "Relative", formatRelative(ts.unixSeconds, nowSec)),
        makeTextRow("calendar", "Calendar", calendarValue),
        makeTextRow("unixSeconds", "Unix (s)", String(ts.unixSeconds)),
        makeTextRow("unixMilliseconds", "Unix (ms)", String(ts.unixMilliseconds)),
        makeTextRow("unixMicroseconds", "Unix (µs)", String(ts.unixMicroseconds)),
        ...extraRows,
      ];
    }
  }

  const rows: SummaryRow[] = [];
  for (const [key, val] of Object.entries(data)) {
    if (val === undefined || val === null) continue;
    const baseLabel = formatKeyLabel(key);

    if (Array.isArray(val)) {
      if (val.length === 0) {
        rows.push({ key, label: baseLabel, value: "None (0)", kind: "stat" });
      } else if (isWordCountArray(val)) {
        const chips = val.map((item) => ({ label: String(item.word), count: String(item.count) }));
        rows.push({
          key,
          label: `${baseLabel} (${val.length})`,
          value: chips.map((c) => `${c.label} (${c.count})`).join(", "),
          kind: "chips",
          fullWidth: true,
          chips,
        });
      } else {
        const items = val.map((item) => formatArrayItem(item));
        rows.push({
          key,
          label: `${baseLabel} (${val.length})`,
          value: items.join("\n"),
          kind: "list",
          fullWidth: true,
          items,
        });
      }
      continue;
    }

    if (typeof val === "object") {
      const nested = Object.entries(val as Record<string, unknown>);
      if (nested.length === 0) {
        rows.push({ key, label: baseLabel, value: "{}", kind: "stat" });
      } else {
        for (const [nk, nv] of nested) {
          if (nv === undefined || nv === null) continue;
          const str = typeof nv === "object" ? JSON.stringify(nv) : formatPrimitiveValue(nv);
          rows.push(makeTextRow(`${key}.${nk}`, `${baseLabel} · ${formatKeyLabel(nk)}`, str));
        }
      }
      continue;
    }

    rows.push(makeTextRow(key, baseLabel, formatPrimitiveValue(val)));
  }
  return rows;
}

/** Unified responsive result container for Developer Tools: 2-per-row Summary preview for structured reports, full-width code editor for code/text tools. */
export function DevResultView({ slug, text, filename, doneBadge }: DevResultViewProps) {
  const [draftText, setDraftText] = useState(text);
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    setDraftText(text);
    setCopied(false);
  }, [text]);

  const lang = useMemo(() => detectDevLanguage(slug, filename), [slug, filename]);
  const isStructured = STRUCTURED_REPORT_SLUGS.has(slug);

  const summaryObj = useMemo(() => (isStructured ? parsePlainObject(text) : null), [isStructured, text]);
  const summaryRows = useMemo(
    () => (summaryObj ? buildReadableSummaryRows(slug, summaryObj) : []),
    [summaryObj, slug],
  );

  const hasSummary = isStructured && summaryRows.length > 0;
  const isFsSummary = fullscreen && hasSummary;
  const exitFullscreen = useCallback(() => setFullscreen(false), []);
  useFullscreenOverlay(isFsSummary, exitFullscreen);

  const statusPill =
    typeof summaryObj?.interpretedAs === "string"
      ? summaryObj.interpretedAs
      : filename;

  const targetFilename = filename || `${slug}.${lang === "yaml" ? "yaml" : lang === "csv" ? "csv" : lang === "sql" ? "sql" : lang === "diff" ? "diff" : lang === "json" ? "json" : "txt"}`;

  const handleCopy = async () => {
    const content = hasSummary ? text : draftText;
    if (!content) return;
    try {
      await navigator?.clipboard?.writeText?.(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const panelNode = (
    <div
      className={cn(
        "overflow-hidden bg-muted/20",
        isFsSummary ? "fixed inset-0 z-[9999] flex h-dvh w-screen flex-col rounded-none border-0 bg-background shadow-2xl" : "rounded-2xl border border-border/70",
      )}
      data-testid="ts-ide-preview"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/35 px-3 py-2 text-xs sm:px-3.5 sm:py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2 leading-none">
          <Terminal className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="font-semibold text-foreground">Result</span>
          {doneBadge}
          {statusPill && (
            <span className="max-w-full break-words rounded-md border border-border/60 bg-background/70 px-2 py-1 font-mono text-[11px] leading-none text-muted-foreground">
              {statusPill}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasSummary && (
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              data-testid="ts-result-fullscreen"
              aria-pressed={fullscreen}
              onClick={() => setFullscreen((f) => !f)}
              leftIcon={fullscreen ? <X className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              className="h-8 rounded-xl px-2.5"
            >
              {fullscreen ? "Exit" : "Fullscreen"}
            </AppButton>
          )}
          <AppButton
            type="button"
            size="sm"
            variant="default"
            data-testid="ts-copy-result"
            onClick={() => void handleCopy()}
            disabled={hasSummary ? !text : !draftText}
            leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            className="h-8 rounded-xl px-3 shadow-sm shadow-primary/25"
          >
            {copied ? "Copied" : "Copy"}
          </AppButton>
        </div>
      </div>

      <div className={cn("p-2.5 sm:p-3", hasSummary && (isFsSummary ? "min-h-0 flex-1 overflow-y-auto" : "max-h-[560px] overflow-y-auto"))}>
        {hasSummary ? (
          <dl data-testid="ts-readable-list" className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {summaryRows.map((row) => (
              <div
                key={row.key}
                className={cn(
                  "min-w-0 rounded-xl border border-border/60 bg-background/80 px-4 py-3",
                  row.fullWidth && "md:col-span-2",
                )}
              >
                {row.kind === "chips" && row.chips ? (
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
                    <dd className="mt-2 flex flex-wrap gap-1.5">
                      {row.chips.map((c, idx) => (
                        <span
                          key={`${c.label}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-muted/35 px-2.5 py-1 text-xs font-medium text-foreground"
                        >
                          <span className="select-all">{c.label}</span>
                          {c.count !== undefined && (
                            <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                              {c.count}
                            </span>
                          )}
                        </span>
                      ))}
                    </dd>
                  </div>
                ) : row.kind === "list" && row.items ? (
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
                    <dd className="mt-2">
                      <ol className={cn("space-y-1.5", !isFsSummary && "max-h-72 overflow-y-auto pr-1")}>
                        {row.items.map((item, idx) => (
                          <li
                            key={`${idx}-${item.slice(0, 24)}`}
                            className="flex items-start gap-2.5 rounded-lg bg-muted/25 px-2.5 py-1.5"
                          >
                            <span className="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-primary/12 px-1 font-mono text-[11px] font-semibold tabular-nums text-primary">
                              {idx + 1}
                            </span>
                            <span className="select-all min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-xs font-medium leading-relaxed text-foreground">
                              {item}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </dd>
                  </div>
                ) : row.kind === "prose" ? (
                  <div className="space-y-1">
                    <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
                    <dd className="select-all whitespace-pre-wrap break-words text-sm font-medium leading-relaxed text-foreground">
                      {row.value}
                    </dd>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
                    <dd className="select-all whitespace-pre-wrap break-words font-mono text-sm font-semibold text-foreground sm:text-right">
                      {row.value}
                    </dd>
                  </div>
                )}
              </div>
            ))}
          </dl>
        ) : (
          <AppCodeEditor
            value={draftText}
            onChange={setDraftText}
            originalValue={text}
            language={lang}
            downloadFilename={targetFilename}
            minRows={18}
            aria-label={`${slug} result editor`}
          />
        )}
      </div>
    </div>
  );

  return isFsSummary && typeof document !== "undefined" ? createPortal(panelNode, document.body) : panelNode;
}

/** Backwards-compatible Timestamp Result wrapper around DevResultView. */
export function TimestampResultView({ jsonText, doneBadge }: TimestampResultViewProps) {
  if (!parseTimestampResult(jsonText)) return null;
  return <DevResultView slug="unix-timestamp-converter" text={jsonText} filename="timestamp.json" doneBadge={doneBadge} />;
}
