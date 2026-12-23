"use client";

/** Key/value report for structured tool results (calculators, units, colour, time, random, fonts): friendly labels, tables and copy blocks. */
import { calcGroupOf } from "@/lib/calc-tools";
import { timeGroupOf } from "@/lib/time-tools";
import { unitGroupOf } from "@/lib/unit-tools";
import { randomGroupOf } from "@/lib/random-tools";
import { colorGroupOf } from "@/lib/color-tools";
import { fontGroupOf } from "@/lib/font-tools";
import { extraToolOf } from "@/lib/extra-tools";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { AppButton, AppDownloadMenu } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";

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
  /\b(gpa|bmi|bmr|roi|pmi|hoa|vat|gcd|lcm|iqr|emi|apy|co2|tdee|utc|dst|iso|us|ict|unix|dpi|ppi|css|iec|guid|uuid|ip|mac|pin|api|rgb|rgba|hsl|hsv|hsb|hwb|hex|hex8|cmyk|lab|lch|oklab|oklch|wcag|aa|aaa|png|json|id|ttf|otf|woff|cff|css|html|url|uri|wght|wdth|slnt|opsz|ital|gif|svg|pdf|csv|seo|utm|rsa|aes|gcm|sha|pem|der|csr|ssh|totp|ltv|cac|mrr|arr|nnn|arv|mao|dti|noi|mp3|mp4|wav|flac|ogg|fps|rpm|ph|awg|dbm|mw|met|vo2|bpm|raci|okr|pert|abc|eoq|sku|ats|cv|kpi|gpx|kml|geojson|utm)\b/gi;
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
      <pre
        data-testid="copy-block"
        tabIndex={0}
        aria-label={label}
        className="whitespace-pre-wrap break-words rounded-lg bg-muted/50 p-3 font-mono text-xs leading-relaxed"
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
}: {
  table: { columns: string[]; rows: Cell[][] };
  label: string;
  friendly?: boolean;
}) {
  const shown = table.rows.slice(0, MAX_TABLE_ROWS);
  return (
    <div className="overflow-x-auto rounded-lg border" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full min-w-max text-left text-xs">
        <thead className="sticky top-0 bg-muted">
          <tr>
            {table.columns.map((c) => (
              <th key={c} scope="col" className="px-3 py-1.5 font-semibold">
                {friendly ? friendlyKey(c) : c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {shown.map((r, i) => (
            <tr key={i}>
              {r.map((c, k) => (
                <td key={k} className="max-w-[28rem] truncate px-3 py-1" title={c === null ? "" : String(c)}>
                  <CellValue value={c} friendly={friendly} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.rows.length > MAX_TABLE_ROWS && (
        <p className="p-2 text-xs text-muted-foreground">
          Showing the first {MAX_TABLE_ROWS} of {table.rows.length.toLocaleString()} rows. Download the report for everything.
        </p>
      )}
    </div>
  );
}

export function KeyValueReport({
  data,
  friendly = false,
  swatches = false,
}: {
  data: Record<string, unknown>;
  friendly?: boolean;
  swatches?: boolean;
}) {
  if ("result" in data && typeof data.result === "string") {
    const meta = Object.entries(data).filter(([k, v]) => k !== "result" && k !== "structured" && v !== null && v !== undefined);
    return (
      <div className="space-y-3">
        {meta.length > 0 && (
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
            {meta.map(([k, v]) => (
              <div key={k}>
                <dt className="inline font-medium">{k}: </dt>
                <dd className="inline">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
              </div>
            ))}
          </dl>
        )}
        <pre className="whitespace-pre-wrap rounded-xl border bg-background p-4 text-sm leading-relaxed">{data.result}</pre>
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
        <p className="break-words rounded-xl border bg-background px-4 py-3 text-2xl font-bold tracking-tight" aria-label="Answer">
          {swatches && HEX_LIST.test(headline) ? (
            <span className="flex flex-wrap gap-x-5 gap-y-2">
              {headline.split(/\s+/).map((h, i) => (
                <CellValue key={`${h}-${i}`} value={h} friendly />
              ))}
            </span>
          ) : (
            headline
          )}
        </p>
      )}
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) =>
          asTable(v) ? (
            <div key={k} className="border-b py-1.5 sm:col-span-2">
              <dt className="mb-1 text-muted-foreground">{nice(k)}</dt>
              <dd>
                <DataTable table={asTable(v)!} label={nice(k)} friendly={friendly} />
              </dd>
            </div>
          ) : typeof v === "object" && Object.keys(v as object).length > 0 ? (
            <div key={k} className="border-b py-1.5 sm:col-span-2">
              <dt className="mb-1 text-muted-foreground">{nice(k)}</dt>
              <dd>
                <pre className="whitespace-pre-wrap break-words rounded-lg bg-muted/50 p-3 text-xs leading-relaxed">
                  {JSON.stringify(v, null, 2)}
                </pre>
              </dd>
            </div>
          ) : friendly && typeof v === "string" && (v.includes("\n") || v.length > 90) ? (
            <div key={k} className="border-b py-1.5 sm:col-span-2">
              <dt className="mb-1 text-muted-foreground">{nice(k)}</dt>
              <dd>
                <CopyBlock text={v} label={nice(k)} />
              </dd>
            </div>
          ) : (
            <div key={k} className="flex justify-between gap-4 border-b py-1.5">
              <dt className="text-muted-foreground">{nice(k)}</dt>
              <dd className="max-w-[60%] break-words text-right font-medium">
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
