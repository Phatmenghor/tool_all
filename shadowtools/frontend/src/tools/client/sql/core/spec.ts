/* Typed SQL option specs, destructive-action safety helpers, and reusable engine builders. */
import { Opts } from "../../shared/opts";
import { TextOut, type EngineResult, type ReportEngine } from "../../shared/report";
import { DESTRUCTIVE_KH, khActive } from "./kh";
import { DIALECT_SPECS, normalizeDialect } from "./dialects";
import { SQL_DIALECTS, type SqlDialect } from "./types";

export type SqlOption = {
  name: string;
  type: "textarea" | "text" | "number" | "boolean" | "password" | "select";
  default?: string | number | boolean;
  required?: boolean;
  min?: number;
  max?: number;
  options?: readonly { value: string; label?: string }[];
};

export interface SqlTool {
  files?: { label: string; accept: string[]; min: number; max: number };
  options: readonly SqlOption[];
  run: ReportEngine;
}

export const DIALECT_OPTIONS = SQL_DIALECTS.map((value) => ({ value, label: DIALECT_SPECS[value].label }));

export const sqlSourceOpt: SqlOption = { name: "source", type: "textarea", required: true };
export const sqlOtherOpt: SqlOption = { name: "other", type: "textarea", required: true };
export const dialectOpt = (def: SqlDialect = "postgresql"): SqlOption => ({
  name: "dialect",
  type: "select",
  default: def,
  options: DIALECT_OPTIONS,
});
export const versionOpt = (def = "default"): SqlOption => ({
  name: "version",
  type: "text",
  default: def,
});
export const indentOpt: SqlOption = { name: "indent", type: "number", default: 2, min: 0, max: 8 };

/** Reads the selected dialect safely from Opts. */
export function getDialect(opts: Opts, key = "dialect", def: SqlDialect = "postgresql"): SqlDialect {
  return normalizeDialect(opts.str(key, def) ?? def);
}

/** Wraps SQL text output with standard filename and MIME type. */
export function sqlText(text: string, filename = "query.sql", meta: Record<string, unknown> = {}): TextOut {
  return new TextOut(text, filename, "application/sql", meta);
}

/** Builds a text-input SQL tool spec where `text` or `options.source` supplies the SQL source. */
export function fromSqlText(
  run: (source: string, opts: Opts, signal?: AbortSignal) => EngineResult | Promise<EngineResult>,
  options: readonly SqlOption[] = [],
): SqlTool {
  return {
    options: [sqlSourceOpt, ...options],
    run: ({ options: raw, text, signal }) => {
      const opts = new Opts(raw);
      return run((text || opts.str("source", "")) ?? "", opts, signal);
    },
  };
}

/** Builds a form-driven SQL generator or calculator tool spec. */
export function fromSqlForm(
  run: (opts: Opts, signal?: AbortSignal) => EngineResult | Promise<EngineResult>,
  options: readonly SqlOption[] = [],
): SqlTool {
  return {
    options,
    run: ({ options: raw, signal }) => run(new Opts(raw), signal),
  };
}

/** Generates a standard SQL comment warning block and verify-first checklist for destructive statements. */
export function destructiveHeader(action: string, target: string, previewSql?: string): string {
  if (khActive()) {
    const k = DESTRUCTIVE_KH;
    return [k.warn(action, target), k.title, k.backup, k.tx, previewSql ? k.preview(previewSql) : k.confirm].join("\n") + "\n\n";
  }
  const lines = [
    `-- WARNING: DESTRUCTIVE OPERATION (${action} on ${target}).`,
    "-- Verify-first checklist (NO auto-execution):",
    "--   1. Take a verified backup / snapshot before running in production.",
    "--   2. Run inside an explicit transaction (BEGIN; ... ROLLBACK; / COMMIT;) where supported.",
  ];
  if (previewSql) {
    lines.push(`--   3. Preview affected rows first: ${previewSql}`);
  } else {
    lines.push("--   3. Confirm target database, schema, and dependent objects before executing.");
  }
  return lines.join("\n") + "\n\n";
}

/** Parses comma-separated names cleanly while keeping non-empty trimmed tokens. */
export function splitList(raw: string | null | undefined, fallback: readonly string[] = []): string[] {
  const items = (raw ?? "")
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length > 0 ? items : [...fallback];
}

/** Parses simple column definition lines (`name:type[:not_null][:pk][:unique][:default=val]`). */
export interface SimpleColSpec {
  name: string;
  type: string;
  notNull: boolean;
  pk: boolean;
  unique: boolean;
  autoIncrement: boolean;
  defaultValue?: string;
}

/** Parses a compact multi-line column specification string for DDL and data generators. */
export function parseSimpleColumnSpecs(raw: string): SimpleColSpec[] {
  const lines = raw
    .split(/[\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: SimpleColSpec[] = [];
  for (const line of lines) {
    const parts = line.split(":").map((p) => p.trim());
    const name = parts[0];
    if (!name) continue;
    const type = parts[1] || "varchar(255)";
    const flags = parts.slice(2).map((f) => f.toLowerCase());
    const defFlag = parts.slice(2).find((f) => f.toLowerCase().startsWith("default="));
    out.push({
      name,
      type,
      notNull: flags.includes("not_null") || flags.includes("notnull") || flags.includes("pk"),
      pk: flags.includes("pk") || flags.includes("primary_key"),
      unique: flags.includes("unique"),
      autoIncrement: flags.includes("auto") || flags.includes("identity") || flags.includes("serial"),
      defaultValue: defFlag ? defFlag.slice(defFlag.indexOf("=") + 1).trim() : undefined,
    });
  }
  return out;
}
