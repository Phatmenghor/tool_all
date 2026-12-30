/* Serializers shared by every Data Generator: rows -> JSON, JSON Lines, CSV, TSV, SQL, XML, YAML, TOML, Markdown, HTML table, plain lines. */

export type Row = Record<string, unknown>;

export const FORMATS = ["json", "jsonl", "csv", "tsv", "sql", "xml", "yaml", "toml", "markdown", "html", "lines"] as const;
export type Format = (typeof FORMATS)[number];

export const FORMAT_EXT: Record<Format, [ext: string, mime: string]> = {
  json: ["json", "application/json"],
  jsonl: ["jsonl", "application/x-ndjson"],
  csv: ["csv", "text/csv"],
  tsv: ["tsv", "text/tab-separated-values"],
  sql: ["sql", "application/sql"],
  xml: ["xml", "application/xml"],
  yaml: ["yaml", "application/yaml"],
  toml: ["toml", "application/toml"],
  markdown: ["md", "text/markdown"],
  html: ["html", "text/html"],
  lines: ["txt", "text/plain"],
};

const scalar = (v: unknown): string => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

const csvCell = (v: unknown, sep: string): string => {
  const s = scalar(v);
  return s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

const sqlValue = (v: unknown): string => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NULL";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  return `'${scalar(v).replaceAll("'", "''")}'`;
};

const sqlIdent = (n: string): string => `"${n.replaceAll('"', '""')}"`;

const xmlText = (s: string): string => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const xmlName = (n: string): string => (/^[A-Za-z_][\w.-]*$/.test(n) ? n : `f_${n.replace(/[^\w.-]/g, "_")}`);

const yamlScalar = (v: unknown): string => {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  const s = String(v);
  const ambiguous =
    /^[\s\-?:,[\]{}#&*!|>'"%@`]|:(\s|$)|\s#|[\n\r\t]|\s$/.test(s) ||
    /^(true|false|null|yes|no|on|off|~|[-+]?(\d[\d_]*(\.\d*)?|\.\d+)(e[-+]?\d+)?|0x[\da-f]+|0o[0-7]+|[-+]?\.(inf|nan))$/i.test(s);
  return s === "" || ambiguous ? JSON.stringify(s) : s;
};

function yamlValue(v: unknown, indent: string): string {
  if (Array.isArray(v)) return v.length ? "\n" + v.map((x) => `${indent}- ${yamlInline(x, indent + "  ")}`).join("\n") : " []";
  if (v && typeof v === "object") {
    const e = Object.entries(v as Row);
    return e.length ? "\n" + e.map(([k, x]) => `${indent}${yamlScalar(k)}:${yamlValue(x, indent + "  ")}`).join("\n") : " {}";
  }
  return ` ${yamlScalar(v)}`;
}
function yamlInline(v: unknown, indent: string): string {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const e = Object.entries(v as Row);
    if (!e.length) return "{}";
    return e.map(([k, x], i) => (i === 0 ? "" : indent) + `${yamlScalar(k)}:${yamlValue(x, indent + "  ")}`).join("\n");
  }
  return Array.isArray(v) ? (v.length ? yamlValue(v, indent).trimStart() : "[]") : yamlScalar(v);
}

const tomlValue = (v: unknown): string => {
  if (v === null || v === undefined) return '""';
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return `[${v.map(tomlValue).join(", ")}]`;
  if (typeof v === "object")
    return `{ ${Object.entries(v as Row)
      .map(([k, x]) => `${tomlKey(k)} = ${tomlValue(x)}`)
      .join(", ")} }`;
  return JSON.stringify(String(v));
};
const tomlKey = (k: string): string => (/^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k));

const mdCell = (v: unknown): string => scalar(v).replaceAll("|", "\\|").replaceAll("\n", " ");

export interface FormatOpts {
  table?: string;
  root?: string;
  /** Skip the header row in CSV/TSV. */
  noHeader?: boolean;
  /** One value per line; used by the `lines` format for single-field results. */
  field?: string;
}

/** Column order: the union of keys in first-seen order. */
export function columnsOf(rows: readonly Row[]): string[] {
  const seen = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) seen.add(k);
  return [...seen];
}

export function serialize(rows: readonly Row[], format: Format, o: FormatOpts = {}): string {
  const cols = columnsOf(rows);
  const table = o.table || "data";
  switch (format) {
    case "json":
      return JSON.stringify(rows, null, 2);
    case "jsonl":
      return rows.map((r) => JSON.stringify(r)).join("\n");
    case "csv":
    case "tsv": {
      const sep = format === "csv" ? "," : "\t";
      const lines = rows.map((r) => cols.map((c) => csvCell(r[c], sep)).join(sep));
      return (o.noHeader ? lines : [cols.map((c) => csvCell(c, sep)).join(sep), ...lines]).join("\n");
    }
    case "sql":
      return rows
        .map(
          (r) =>
            `INSERT INTO ${sqlIdent(table)} (${cols.map(sqlIdent).join(", ")}) VALUES (${cols.map((c) => sqlValue(r[c])).join(", ")});`,
        )
        .join("\n");
    case "xml": {
      const root = xmlName(o.root || "records");
      const body = rows
        .map((r) => `  <record>\n${cols.map((c) => `    <${xmlName(c)}>${xmlText(scalar(r[c]))}</${xmlName(c)}>`).join("\n")}\n  </record>`)
        .join("\n");
      return `<?xml version="1.0" encoding="UTF-8"?>\n<${root}>\n${body}\n</${root}>`;
    }
    case "yaml":
      return rows.length ? rows.map((r) => `- ${yamlInline(r, "  ")}`).join("\n") : "[]";
    case "toml":
      return rows
        .map(
          (r) =>
            `[[${tomlKey(table)}]]\n${cols
              .filter((c) => c in r)
              .map((c) => `${tomlKey(c)} = ${tomlValue(r[c])}`)
              .join("\n")}`,
        )
        .join("\n\n");
    case "markdown":
      return [
        `| ${cols.map(mdCell).join(" | ")} |`,
        `| ${cols.map(() => "---").join(" | ")} |`,
        ...rows.map((r) => `| ${cols.map((c) => mdCell(r[c])).join(" | ")} |`),
      ].join("\n");
    case "html":
      return `<table>\n  <thead>\n    <tr>${cols.map((c) => `<th>${xmlText(c)}</th>`).join("")}</tr>\n  </thead>\n  <tbody>\n${rows
        .map((r) => `    <tr>${cols.map((c) => `<td>${xmlText(scalar(r[c]))}</td>`).join("")}</tr>`)
        .join("\n")}\n  </tbody>\n</table>`;
    case "lines": {
      const f = o.field && cols.includes(o.field) ? o.field : cols[0];
      return rows.map((r) => scalar(r[f])).join("\n");
    }
  }
}

/** True when the rows contain nested values that CSV-like formats can only store as JSON text. */
export const hasNested = (rows: readonly Row[]): boolean =>
  rows.some((r) => Object.values(r).some((v) => v !== null && typeof v === "object"));
