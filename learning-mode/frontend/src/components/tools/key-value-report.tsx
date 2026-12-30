"use client";

/** Key/value report for structured tool results (calculators, units, colour, time, random, fonts): friendly labels, tables and copy blocks. */
import { copyText } from "@/components/shared/common/copy-text";
import { calcGroupOf } from "@/lib/calc-tools";
import { timeGroupOf } from "@/lib/time-tools";
import { unitGroupOf } from "@/lib/unit-tools";
import { randomGroupOf } from "@/lib/random-tools";
import { colorGroupOf } from "@/lib/color-tools";
import { fontGroupOf } from "@/lib/font-tools";
import { extraToolOf } from "@/lib/extra-tools";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { AppButton, AppDownloadMenu, AppSimpleTable } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { localizeCategoryText } from "@/i18n/category-text";
import { contextHeading, engineText, plainHeading } from "./report-text";

type Cell = string | number | boolean | null;
const isCell = (v: unknown): v is Cell => v === null || ["string", "number", "boolean"].includes(typeof v);
const MAX_TABLE_ROWS = 200;

/** A list of flat records, or {columns, rows}, shown as a table (file lists, sheets, database previews). Cell text is always rendered as text. */
function asTable(v: unknown): { columns: string[]; rows: Cell[][] } | null {
  if (
    Array.isArray(v) &&
    v.length > 0 &&
    v.every((r) => r && typeof r === "object" && !Array.isArray(r) && Object.values(r as object).every(isCell))
  ) {
    const columns = Array.from(new Set(v.flatMap((r) => Object.keys(r as object))));
    return { columns, rows: v.map((r) => columns.map((c) => (r as Record<string, Cell>)[c] ?? null)) };
  }
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const o = v as { columns?: unknown; rows?: unknown };
    if (
      Array.isArray(o.columns) &&
      o.columns.every((c) => typeof c === "string") &&
      Array.isArray(o.rows) &&
      o.rows.every((r) => Array.isArray(r) && r.every(isCell))
    ) {
      return { columns: o.columns as string[], rows: o.rows as Cell[][] };
    }
  }
  return null;
}

/** Calculator Tools: readable names for result keys ("startBalance" -> "Start balance", "roiPercent" -> "ROI percent", "kwhPerDay" -> "kWh per day"). */
const ACRONYMS =
  /\b(gpa|bmi|bmr|roi|pmi|hoa|vat|gcd|lcm|iqr|emi|apy|co2|tdee|utc|dst|iso|us|ict|unix|dpi|ppi|css|iec|guid|uuid|ip|mac|pin|api|rgb|rgba|hsl|hsv|hsb|hwb|hex|hex8|cmyk|lab|lch|oklab|oklch|wcag|aa|aaa|png|json|id|ttf|otf|woff|cff|css|html|url|uri|wght|wdth|slnt|opsz|ital|gif|svg|pdf|csv|seo|utm|rsa|aes|gcm|sha|pem|der|csr|ssh|totp|ltv|cac|mrr|arr|nnn|arv|mao|dti|noi|mp3|mp4|wav|flac|ogg|fps|rpm|ph|awg|dbm|mw|met|vo2|bpm|raci|okr|pert|abc|eoq|sku|ats|cv|kpi|gpx|kml|geojson|utm|yiq|hsp)\b/gi;
function friendlyKey(k: string): string {
  const spaced = k
    .replace(/([A-Z])/g, " $1")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  const withAcronyms = spaced.replace(ACRONYMS, (m) =>
    m.toLowerCase() === "co2" ? "CO2" : m.toLowerCase() === "oklab" ? "OKLab" : m.toUpperCase(),
  );
  return withAcronyms
    .replace(/([a-z]{3,})(\d+)/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\bkwh\b/gi, "kWh")
    .replace(/^X(\d)$/, "x$1");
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
        <span
          aria-hidden="true"
          data-testid="color-swatch"
          className="inline-block h-4 w-4 rounded border"
          style={{ backgroundColor: value }}
        />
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
    if (!(await copyText(text))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="min-w-0 space-y-2">
      <pre
        data-testid="copy-block"
        tabIndex={0}
        aria-label={label}
        className="max-w-full whitespace-pre-wrap break-words rounded-lg bg-muted/50 p-3 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]"
      >
        {text}
      </pre>
      <div className="flex flex-wrap items-center gap-2">
        <AppButton type="button" size="sm" variant="outline" className="gap-2" onClick={copy}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? t("workspace.copied") : t("workspace.copy")}
        </AppButton>
        <AppDownloadMenu text={text} filename={`${label}.txt`} title={label} size="sm" variant="outline" />
      </div>
    </div>
  );
}

function DataTable({
  table,
  label,
  friendly = false,
  translate = false,
}: {
  table: { columns: string[]; rows: Cell[][] };
  label: string;
  friendly?: boolean;
  /** Column names are report fields (not the visitor's own data), so they are translated. */
  translate?: boolean;
}) {
  const { t, locale } = useOptionalI18n();
  const shown = table.rows.slice(0, MAX_TABLE_ROWS);
  const heading = (c: string) => {
    // report fields are camelCase names ("perceivedBrightnessYiq"); the visitor's own columns are shown as written
    const english = friendly || (translate && /[a-z][A-Z]/.test(c)) ? friendlyKey(c) : c;
    if (locale !== "kh" || !translate) return english;
    const meant = contextHeading(t, c, table.columns);
    if (meant) return meant;
    const out = localizeCategoryText(t, friendly ? english : plainHeading(c));
    return out === plainHeading(c) ? english : out;
  };
  return (
    <AppSimpleTable
      className="rounded-lg border"
      ariaLabel={label}
      stickyHeader
      compact
      headClassName="bg-muted"
      tableClassName="min-w-max"
      bodyClassName="divide-y"
      rows={shown}
      columns={table.columns.map((c, k) => ({
        key: c,
        header: heading(c),
        headerClassName: "px-3 py-1.5",
        // On a phone a long message wraps (Khmer has no spaces, so any letter may break); wider screens truncate with the full text as title.
        className: "max-w-[16rem] whitespace-normal px-3 py-1 [overflow-wrap:anywhere] sm:max-w-[28rem] sm:truncate sm:whitespace-nowrap",
        title: (r: Cell[]) => (r[k] === null ? "" : String(r[k])),
        render: (r: Cell[]) => <CellValue value={r[k]} friendly={friendly} />,
      }))}
      footer={
        table.rows.length > MAX_TABLE_ROWS && (
          <p className="p-2 text-xs text-muted-foreground">
            {t("toolAssist.showingFirstRows", { max: MAX_TABLE_ROWS, total: table.rows.length.toLocaleString() })}
          </p>
        )
      }
    />
  );
}

/** Keys, certificates, connection URIs and encoded blobs are unreadable squeezed into the value column (they break mid-word):
 * they get a full-width block with copy. */
const isBlockText = (v: string, friendly: boolean) =>
  v.includes("\n") || (v.length > 90 && (friendly || !v.includes(" "))) || (v.length > 40 && !/\s/.test(v));

/** Report fields whose columns come from the visitor's own file or query. */
const USER_DATA = /(rows|preview|records|data|sample)$/i;

/** Result report: headline answer, key/value rows and tables. */
export function KeyValueReport({
  data,
  friendly = false,
  swatches = false,
}: {
  data: Record<string, unknown>;
  friendly?: boolean;
  swatches?: boolean;
}) {
  const { t, locale } = useOptionalI18n();
  if ("result" in data && typeof data.result === "string") {
    const meta = Object.entries(data).filter(([k, v]) => k !== "result" && k !== "structured" && v !== null && v !== undefined);
    return (
      <div className="space-y-3">
        {meta.length > 0 && (
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
            {meta.map(([k, v]) => (
              <div key={k} className="min-w-0 max-w-full [overflow-wrap:anywhere]">
                <dt className="inline font-medium">{locale === "kh" ? localizeCategoryText(t, plainHeading(k)) : k}: </dt>
                <dd className="inline">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
              </div>
            ))}
          </dl>
        )}
        <pre className="max-w-full whitespace-pre-wrap break-words rounded-2xl border bg-editor p-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
          {data.result}
        </pre>
      </div>
    );
  }
  const headline = friendly && typeof data.answer === "string" && data.answer ? data.answer : null;
  const rows = Object.entries(data).filter(([k, v]) => v !== null && v !== undefined && !(headline && k === "answer"));
  // Report keys come from the engines in English; the shared term list supplies the Khmer heading when it has one.
  const nice = (k: string) => {
    const english = friendly ? friendlyKey(k) : plainHeading(k);
    if (locale !== "kh") return english;
    return contextHeading(t, k, Object.keys(data)) ?? localizeCategoryText(t, english);
  };
  const show = (v: unknown) =>
    friendly && typeof v === "boolean" ? (v ? t("common.yes") : t("common.no")) : typeof v === "string" ? engineText(t, v) : String(v);
  return (
    <div className="space-y-4">
      {headline && (
        <p
          className="break-words rounded-xl border bg-background px-4 py-3 text-2xl font-medium tabular-nums tracking-tight"
          aria-label={t("toolUi.answer")}
        >
          {swatches && HEX_LIST.test(headline) ? (
            <span className="flex flex-wrap gap-x-5 gap-y-2">
              {headline.split(/\s+/).map((h, i) => (
                <CellValue key={`${h}-${i}`} value={h} friendly />
              ))}
            </span>
          ) : (
            engineText(t, headline)
          )}
        </p>
      )}
      <dl className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) =>
          asTable(v) ? (
            <div key={k} className="min-w-0 border-b py-1.5 sm:col-span-2">
              <dt className="mb-1 text-muted-foreground">{nice(k)}</dt>
              <dd className="min-w-0">
                <DataTable table={asTable(v)!} label={nice(k)} friendly={friendly} translate={Array.isArray(v) && !USER_DATA.test(k)} />
              </dd>
            </div>
          ) : typeof v === "object" && Object.keys(v as object).length > 0 ? (
            <div key={k} className="min-w-0 border-b py-1.5 sm:col-span-2">
              <dt className="mb-1 text-muted-foreground">{nice(k)}</dt>
              <dd>
                <pre className="max-w-full whitespace-pre-wrap break-words rounded-lg border border-border bg-editor p-3 text-xs leading-relaxed [overflow-wrap:anywhere]">
                  {JSON.stringify(v, null, 2)}
                </pre>
              </dd>
            </div>
          ) : typeof v === "string" && isBlockText(v, friendly) ? (
            <div key={k} className="min-w-0 border-b py-1.5 sm:col-span-2">
              <dt className="mb-1 text-muted-foreground">{nice(k)}</dt>
              <dd>
                <CopyBlock text={v} label={nice(k)} />
              </dd>
            </div>
          ) : (
            <div key={k} className="flex min-w-0 justify-between gap-4 border-b py-1.5">
              <dt className="min-w-0 flex-1 text-muted-foreground [overflow-wrap:anywhere]">{nice(k)}</dt>
              <dd className="min-w-0 max-w-[60%] shrink-0 text-right font-medium [overflow-wrap:anywhere]">
                {typeof v === "object" ? (
                  "-"
                ) : swatches && typeof v === "string" && HEX_COLOR.test(v) ? (
                  <CellValue value={v} friendly />
                ) : (
                  show(v)
                )}
              </dd>
            </div>
          ),
        )}
      </dl>
    </div>
  );
}

/** How a JSON report for `slug` is shown: friendly labels for the calculator-style families, colour swatches for colour tools. */
export function reportStyleFor(slug: string): { friendly: boolean; swatches: boolean } {
  return {
    friendly:
      calcGroupOf(slug) !== null ||
      timeGroupOf(slug) !== null ||
      unitGroupOf(slug) !== null ||
      randomGroupOf(slug) !== null ||
      colorGroupOf(slug) !== null ||
      fontGroupOf(slug) !== null ||
      extraToolOf(slug) !== null,
    swatches: colorGroupOf(slug) !== null,
  };
}
