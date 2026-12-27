"use client";

/** Dev timestamp assist component (tools area). */
import { Check, Copy, Maximize2, RotateCcw, Terminal, X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AppBadge,
  AppButton,
  AppCodeEditor,
  AppDiffViewer,
  AppDownloadMenu,
  AppRegexHighlight,
  AppSummaryGrid,
  parseUnifiedDiff,
  type CodeEditorLanguage,
  type DiffRow,
  type ParsedDiff,
  type RegexMatchSpan,
  type SummaryChip,
  type SummaryRow,
} from "@/components/custom";
import { useFullscreenOverlay } from "@/hooks/use-fullscreen-overlay";
import { cn } from "@/lib/utils";
import type { UnixTimestampResult } from "@/tools/client/dev/net";
import { useOptionalI18n } from "@/context/i18n-provider";
import { translator } from "@/i18n";

type T = (key: string, vars?: Record<string, string | number>) => string;
/** English lookup used when the caller gives no translator (tests, server code). */
const enT: T = translator("en");

export { parseUnifiedDiff, type DiffRow, type ParsedDiff, type SummaryChip, type SummaryRow };

/** Props of the developer-tool result view. */
export interface DevResultViewProps {
  slug: string;
  text: string;
  filename?: string;
  doneBadge?: ReactNode;
  loading?: boolean;
  onClear?: () => void;
  sourceInput?: string;
}

/** Props of the timestamp result view. */
export interface TimestampResultViewProps {
  jsonText: string;
  doneBadge?: ReactNode;
}

/** Tools whose result is shown as a structured report. */
export const STRUCTURED_REPORT_SLUGS = new Set([
  "unix-timestamp-converter",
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

function formatRelative(unixSec: number, nowSec: number, t: T): string {
  const diff = unixSec - nowSec;
  const abs = Math.abs(diff);
  if (abs < 5) return t("devSummary.justNow");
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
      const label = t(`devSummary.unit.${name}${n === 1 ? "" : "s"}`, { n });
      return t(diff >= 0 ? "devSummary.in" : "devSummary.ago", { label });
    }
  }
  return t("devSummary.justNow");
}

function isLeapYearFromIso(isoUtc: string): boolean {
  const y = Number(isoUtc.slice(0, 4));
  if (!Number.isFinite(y)) return false;
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Parses the JSON result of the timestamp tool (null when invalid). */
function parseTimestampResult(jsonText: string): UnixTimestampResult | null {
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
function detectDevLanguage(slug: string, filename?: string): CodeEditorLanguage {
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

function formatPrimitiveValue(v: unknown, t: T): string {
  if (typeof v === "boolean") return v ? t("common.yes") : t("common.no");
  return String(v);
}

function formatArrayItem(item: unknown, t: T): string {
  if (item === null || typeof item !== "object") return formatPrimitiveValue(item, t);
  const rec = item as Record<string, unknown>;
  return Object.entries(rec)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${formatKeyLabel(k)}: ${typeof v === "object" ? JSON.stringify(v) : formatPrimitiveValue(v, t)}`)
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
  return isProse ? { key, label, value, kind: "prose", fullWidth: true } : { key, label, value, kind: "stat" };
}

/** Builds clean human-readable summary rows from a structured Developer Tools JSON result without truncation. */
function buildReadableSummaryRows(slug: string, data: Record<string, unknown>, t: T = enT): SummaryRow[] {
  if (slug === "unix-timestamp-converter") {
    const ts = data as unknown as UnixTimestampResult;
    if (typeof ts.unixSeconds === "number" && typeof ts.iso8601Utc === "string" && typeof ts.rfc2822Utc === "string") {
      const nowSec = Math.floor(Date.now() / 1000);
      const leap = isLeapYearFromIso(ts.iso8601Utc);
      const calendarValue = `${ts.dayOfWeek} · ${t("devSummary.day", { n: ts.dayOfYear })} · W${ts.isoWeek}${leap ? ` · ${t("devSummary.leap")}` : ""}`;
      const extraRows: SummaryRow[] = Object.entries(data)
        .filter(([k, v]) => !KNOWN_TIMESTAMP_KEYS.has(k) && v !== undefined && v !== null)
        .map(([k, v]) =>
          makeTextRow(`extra-${k}`, formatKeyLabel(k), typeof v === "object" ? JSON.stringify(v) : formatPrimitiveValue(v, t)),
        );

      return [
        makeTextRow("rfc2822Utc", t("devSummary.dateTimeUtc"), ts.rfc2822Utc),
        makeTextRow("iso8601Utc", "ISO 8601 (UTC)", ts.iso8601Utc),
        ...(ts.timezone && ts.timezone !== "UTC" && ts.localDateTime
          ? [
              makeTextRow("localDateTime", t("devSummary.local", { tz: ts.timezone }), ts.localDateTime),
              ...(ts.iso8601Local ? [makeTextRow("iso8601Local", `ISO 8601 (${ts.timezone})`, ts.iso8601Local)] : []),
            ]
          : []),
        makeTextRow("relative", t("devSummary.relative"), formatRelative(ts.unixSeconds, nowSec, t)),
        makeTextRow("calendar", t("devSummary.calendar"), calendarValue),
        makeTextRow("unixSeconds", t("devSummary.unixS"), String(ts.unixSeconds)),
        makeTextRow("unixMilliseconds", t("devSummary.unixMs"), String(ts.unixMilliseconds)),
        makeTextRow("unixMicroseconds", t("devSummary.unixUs"), String(ts.unixMicroseconds)),
        ...extraRows,
      ];
    }
  }

  if (slug === "regex-tester") {
    const flagsList = Array.isArray(data.flags) ? data.flags.map((f) => String(f)).filter(Boolean) : [];
    const matchCount = Number(data.matchCount ?? 0);
    const out: SummaryRow[] = [
      makeTextRow("valid", t("devSummary.status"), data.valid ? t("devSummary.valid") : t("devSummary.invalid")),
      makeTextRow("matchCount", t("devSummary.matchesFound"), String(matchCount)),
      makeTextRow("flags", t("devSummary.flags"), flagsList.length ? flagsList.join("") : t("devSummary.none")),
      makeTextRow("pattern", t("devSummary.pattern"), String(data.pattern ?? "")),
    ];
    if (typeof data.note === "string" && data.note) {
      out.push({ key: "note", label: t("devSummary.note"), value: data.note, kind: "prose", fullWidth: true });
    }
    if (typeof data.replaced === "string") {
      out.push({ key: "replaced", label: t("devSummary.replaced"), value: data.replaced, kind: "prose", fullWidth: true });
    }
    if (Array.isArray(data.warnings) && data.warnings.length > 0) {
      out.push({
        key: "warnings",
        label: t("devSummary.warnings", { n: data.warnings.length }),
        value: data.warnings.map((w) => String(w)).join("\n"),
        kind: "list",
        fullWidth: true,
        items: data.warnings.map((w) => String(w)),
      });
    }
    const rawMatches = Array.isArray(data.matches) ? data.matches : [];
    if (rawMatches.length === 0) {
      out.push({ key: "matches", label: t("devSummary.matches"), value: t("devSummary.noneZero"), kind: "stat" });
    } else {
      const items = rawMatches.map((item) => formatArrayItem(item, t));
      out.push({
        key: "matches",
        label: t("devSummary.matchesN", { n: rawMatches.length }),
        value: items.join("\n"),
        kind: "list",
        fullWidth: true,
        items,
      });
    }
    return out;
  }

  const rows: SummaryRow[] = [];
  for (const [key, val] of Object.entries(data)) {
    if (val === undefined || val === null) continue;
    const baseLabel = formatKeyLabel(key);

    if (Array.isArray(val)) {
      if (val.length === 0) {
        rows.push({ key, label: baseLabel, value: t("devSummary.noneZero"), kind: "stat" });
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
        const items = val.map((item) => formatArrayItem(item, t));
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
          const str = typeof nv === "object" ? JSON.stringify(nv) : formatPrimitiveValue(nv, t);
          rows.push(makeTextRow(`${key}.${nk}`, `${baseLabel} · ${formatKeyLabel(nk)}`, str));
        }
      }
      continue;
    }

    rows.push(makeTextRow(key, baseLabel, formatPrimitiveValue(val, t)));
  }
  return rows;
}

/** Unified responsive result container for Developer Tools: 2-per-row Summary preview for structured reports, full-width code editor for code/text tools. */
export function DevResultView({ slug, text, filename, doneBadge, loading = false, onClear, sourceInput }: DevResultViewProps) {
  const { t } = useOptionalI18n();
  const [draftText, setDraftText] = useState(text);
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setDraftText(text);
    setCopied(false);
  }, [text]);

  const lang = useMemo(() => detectDevLanguage(slug, filename), [slug, filename]);
  const isStructured = STRUCTURED_REPORT_SLUGS.has(slug);
  const isDiff = slug === "text-diff-checker";

  const summaryObj = useMemo(() => (isStructured ? parsePlainObject(text) : null), [isStructured, text]);
  const summaryRows = useMemo(() => (summaryObj ? buildReadableSummaryRows(slug, summaryObj, t) : []), [summaryObj, slug, t]);
  const parsedDiff = useMemo(() => (isDiff ? parseUnifiedDiff(text) : null), [isDiff, text]);
  const regexMatches = useMemo<RegexMatchSpan[]>(() => {
    if (slug !== "regex-tester" || !summaryObj || !Array.isArray(summaryObj.matches)) return [];
    return summaryObj.matches
      .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === "object")
      .map((m) => ({
        index: Number(m.index ?? 0),
        end: Number(m.end ?? 0),
        match: String(m.match ?? ""),
      }));
  }, [slug, summaryObj]);

  const hasSummary = isStructured && summaryRows.length > 0;
  const hasCustomView = hasSummary || isDiff;
  const isFsOverlay = fullscreen && hasCustomView;
  const exitFullscreen = useCallback(() => setFullscreen(false), []);
  useFullscreenOverlay(isFsOverlay, exitFullscreen);

  const statusPill = typeof summaryObj?.interpretedAs === "string" ? summaryObj.interpretedAs : filename;

  const targetFilename =
    filename ||
    `${slug}.${lang === "yaml" ? "yaml" : lang === "csv" ? "csv" : lang === "sql" ? "sql" : lang === "diff" ? "diff" : lang === "json" ? "json" : "txt"}`;

  const handleCopy = async () => {
    const content = hasCustomView ? text : draftText;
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
        isFsOverlay
          ? "fixed inset-0 z-[9999] flex h-dvh w-screen flex-col rounded-none border-0 bg-background shadow-2xl"
          : "rounded-2xl border border-border/70",
      )}
      data-testid="ts-ide-preview"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/35 px-3 py-2 text-xs sm:px-3.5 sm:py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2 leading-none">
          <Terminal className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="font-semibold text-foreground">{t("toolUi.result")}</span>
          {doneBadge}
          {parsedDiff ? (
            parsedDiff.identical ? (
              <AppBadge
                variant="secondary"
                data-testid="diff-badge-identical"
                className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold leading-normal text-emerald-700 dark:text-emerald-300"
              >
                {t("toolUi.identical")}
              </AppBadge>
            ) : (
              <>
                <AppBadge
                  variant="secondary"
                  data-testid="diff-badge-added"
                  className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold leading-normal text-emerald-700 dark:text-emerald-300"
                >
                  +{parsedDiff.added} {t("devSummary.added")}
                </AppBadge>
                <AppBadge
                  variant="secondary"
                  data-testid="diff-badge-removed"
                  className="rounded-md bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold leading-normal text-rose-700 dark:text-rose-300"
                >
                  -{parsedDiff.removed} {t("devSummary.removed")}
                </AppBadge>
              </>
            )
          ) : slug === "regex-tester" && summaryObj ? (
            <AppBadge
              variant="secondary"
              data-testid="regex-match-badge"
              className={cn(
                "rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold leading-normal",
                Number(summaryObj.matchCount ?? 0) > 0
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {Number(summaryObj.matchCount ?? 0)} {Number(summaryObj.matchCount ?? 0) === 1 ? "match" : "matches"}
            </AppBadge>
          ) : (
            statusPill && (
              <AppBadge
                variant="outline"
                className="max-w-full break-words rounded-md border-border/60 bg-background/70 px-2 py-0.5 font-mono text-[11px] font-normal leading-normal text-muted-foreground"
              >
                {statusPill}
              </AppBadge>
            )
          )}
        </div>

        {hasCustomView && (
          <div className="flex shrink-0 items-center gap-1.5">
            {onClear && (
              <AppButton
                type="button"
                size="sm"
                variant="outline"
                data-testid="ts-clear-result"
                title={t("common.clear")}
                onClick={onClear}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                className="h-[var(--control-sm)] gap-0 rounded-xl px-2 sm:gap-1.5 sm:px-2.5"
              >
                <span className="sr-only sm:not-sr-only">{t("common.clear")}</span>
              </AppButton>
            )}
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              data-testid="ts-result-fullscreen"
              title={fullscreen ? t("devSummary.exit") : t("devSummary.fullscreen")}
              aria-pressed={fullscreen}
              onClick={() => setFullscreen((f) => !f)}
              leftIcon={fullscreen ? <X className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              className="h-[var(--control-sm)] gap-0 rounded-xl px-2 sm:gap-1.5 sm:px-2.5"
            >
              <span className="sr-only sm:not-sr-only">{fullscreen ? t("devSummary.exit") : t("devSummary.fullscreen")}</span>
            </AppButton>
            <AppDownloadMenu
              text={text}
              data={summaryObj}
              filename={targetFilename}
              title={slug}
              size="sm"
              variant="outline"
              disabled={!text}
              iconOnlyMobile
              data-testid="ts-download-menu"
              className="h-8 rounded-xl px-2 sm:px-2.5"
            />
            <AppButton
              type="button"
              size="sm"
              variant="default"
              data-testid="ts-copy-result"
              title={copied ? t("devSummary.copied") : t("devSummary.copy")}
              onClick={() => void handleCopy()}
              disabled={!text}
              leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              className="h-[var(--control-sm)] gap-0 rounded-xl px-2.5 shadow-sm shadow-primary/25 sm:gap-1.5 sm:px-3"
            >
              <span className="sr-only sm:not-sr-only">{copied ? t("devSummary.copied") : t("devSummary.copy")}</span>
            </AppButton>
          </div>
        )}
      </div>

      <div
        className={cn(
          "p-2.5 sm:p-3",
          isFsOverlay && "min-h-0 flex-1 overflow-y-auto",
          hasCustomView && loading && "opacity-55 transition-opacity duration-150",
        )}
      >
        {hasSummary ? (
          slug === "regex-tester" && sourceInput !== undefined && sourceInput.length > 0 ? (
            <div className="space-y-3">
              <AppRegexHighlight text={sourceInput} matches={regexMatches} />
              <AppSummaryGrid rows={summaryRows} data-testid="ts-readable-list" />
            </div>
          ) : (
            <AppSummaryGrid rows={summaryRows} data-testid="ts-readable-list" />
          )
        ) : parsedDiff ? (
          <AppDiffViewer diff={parsedDiff} />
        ) : (
          <AppCodeEditor
            value={draftText}
            onChange={setDraftText}
            originalValue={text}
            language={lang}
            downloadFilename={targetFilename}
            minRows={3}
            loading={loading}
            onClear={onClear}
            aria-label={`${slug} result editor`}
          />
        )}
      </div>
    </div>
  );

  return isFsOverlay && typeof document !== "undefined" ? createPortal(panelNode, document.body) : panelNode;
}

/** Backwards-compatible Timestamp Result wrapper around DevResultView. */
export function TimestampResultView({ jsonText, doneBadge }: TimestampResultViewProps) {
  if (!parseTimestampResult(jsonText)) return null;
  return <DevResultView slug="unix-timestamp-converter" text={jsonText} filename="timestamp.json" doneBadge={doneBadge} />;
}
