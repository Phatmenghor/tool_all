/* Dialect-aware SQL text: quoting, literals, CREATE TABLE with inferred types, multi-row and single-row INSERTs, UPDATEs. */
import type { Row } from "./format";
import { fail } from "./spec";

export const DIALECTS = ["postgresql", "mysql", "mariadb", "oracle", "sqlserver", "sqlite"] as const;
export type Dialect = (typeof DIALECTS)[number];

export const ident = (d: Dialect, n: string): string => {
  if (d === "mysql" || d === "mariadb") return `\`${n.replaceAll("`", "``")}\``;
  if (d === "sqlserver") return `[${n.replaceAll("]", "]]")}]`;
  return `"${n.replaceAll('"', '""')}"`;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

export function literal(d: Dialect, v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NULL";
  if (typeof v === "boolean") return d === "postgresql" || d === "mysql" || d === "mariadb" ? (v ? "TRUE" : "FALSE") : v ? "1" : "0";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  // MySQL and MariaDB DATETIME literals take no "T...Z" form: the UTC value is written as "date time".
  if ((d === "mysql" || d === "mariadb") && ISO_TS.test(s)) return `'${s.slice(0, 10)} ${s.slice(11, 19)}'`;
  if (d === "oracle" && ISO_DATE.test(s)) return `DATE '${s}'`;
  if (d === "oracle" && ISO_TS.test(s)) return `TIMESTAMP '${s.slice(0, 10)} ${s.slice(11, 19)}'`;
  let q = `'${s.replaceAll("'", "''")}'`;
  if (d === "mysql" || d === "mariadb") q = q.replaceAll("\\", "\\\\");
  if (d === "sqlserver" && /[^\x00-\x7f]/.test(s)) q = `N${q}`;
  return q;
}

export function colType(d: Dialect, samples: unknown[]): string {
  const vs = samples.filter((x) => x !== null && x !== undefined);
  const v = vs[0];
  if (typeof v === "boolean")
    return d === "postgresql"
      ? "BOOLEAN"
      : d === "sqlserver"
        ? "BIT"
        : d === "oracle"
          ? "NUMBER(1)"
          : d === "sqlite"
            ? "INTEGER"
            : "BOOLEAN";
  if (typeof v === "number") {
    if (vs.every((x) => Number.isInteger(x))) return d === "oracle" ? "NUMBER(19)" : d === "sqlite" ? "INTEGER" : "BIGINT";
    return d === "sqlite" ? "REAL" : d === "oracle" ? "NUMBER(14,2)" : d === "postgresql" ? "NUMERIC(14,2)" : "DECIMAL(14,2)";
  }
  const strs = vs.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x)));
  if (strs.length && strs.every((s) => ISO_DATE.test(s))) return "DATE";
  if (strs.length && strs.every((s) => ISO_TS.test(s)))
    return d === "postgresql"
      ? "TIMESTAMP"
      : d === "sqlserver"
        ? "DATETIME2"
        : d === "mysql" || d === "mariadb"
          ? "DATETIME"
          : d === "sqlite"
            ? "TEXT"
            : "TIMESTAMP";
  const max = Math.max(1, ...strs.map((s) => [...s].length));
  const len = Math.min(4000, Math.max(32, 2 ** Math.ceil(Math.log2(max + 1))));
  if (max > 2000) return d === "oracle" ? "CLOB" : d === "sqlserver" ? "NVARCHAR(MAX)" : "TEXT";
  return d === "oracle" ? `VARCHAR2(${len})` : d === "sqlserver" ? `NVARCHAR(${len})` : d === "sqlite" ? "TEXT" : `VARCHAR(${len})`;
}

export function columns(rows: readonly Row[]): string[] {
  return [...new Set(rows.flatMap((r) => Object.keys(r)))];
}

export function createTable(d: Dialect, table: string, rows: readonly Row[], pk?: string): string {
  const cols = columns(rows);
  const lines = cols.map(
    (c) =>
      `  ${ident(d, c)} ${colType(
        d,
        rows.map((r) => r[c]),
      )}${c === pk ? " PRIMARY KEY" : ""}`,
  );
  return `CREATE TABLE ${ident(d, table)} (\n${lines.join(",\n")}\n);`;
}

export function insertSql(d: Dialect, table: string, rows: readonly Row[], batch = 1): string {
  if (!rows.length) return "";
  const cols = columns(rows);
  const head = `INSERT INTO ${ident(d, table)} (${cols.map((c) => ident(d, c)).join(", ")}) VALUES`;
  const tuple = (r: Row) => `(${cols.map((c) => literal(d, r[c])).join(", ")})`;
  if (batch <= 1 || d === "oracle") return rows.map((r) => `${head} ${tuple(r)};`).join("\n");
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += batch)
    out.push(
      `${head}\n  ${rows
        .slice(i, i + batch)
        .map(tuple)
        .join(",\n  ")};`,
    );
  return out.join("\n");
}

export function updateSql(d: Dialect, table: string, rows: readonly Row[], key: string, setCols: string[]): string {
  return rows
    .map(
      (r) =>
        `UPDATE ${ident(d, table)} SET ${setCols.map((c) => `${ident(d, c)} = ${literal(d, r[c])}`).join(", ")} WHERE ${ident(d, key)} = ${literal(d, r[key])};`,
    )
    .join("\n");
}

/** Parses simple CREATE TABLE statements into {table, columns[{name,type,pk,notNull,ref}]}. */
export interface ParsedColumn {
  name: string;
  type: string;
  pk: boolean;
  notNull: boolean;
  ref?: string;
}
export function parseCreateTables(ddl: string): { table: string; columns: ParsedColumn[] }[] {
  const out: { table: string; columns: ParsedColumn[] }[] = [];
  const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?([`"\[]?[\w.]+[`"\]]?)\s*\(([\s\S]*?)\)\s*(?:engine[^;]*)?;/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(ddl))) {
    const table = m[1].replace(/[`"[\]]/g, "");
    const body = m[2];
    const parts: string[] = [];
    let depth = 0;
    let cur = "";
    for (const ch of body) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) {
        parts.push(cur);
        cur = "";
      } else cur += ch;
    }
    parts.push(cur);
    const cols: ParsedColumn[] = [];
    const tablePk = new Set<string>();
    for (const raw of parts) {
      const p = raw.trim();
      if (!p) continue;
      const pkm = /^primary\s+key\s*\(([^)]+)\)/i.exec(p);
      if (pkm) {
        pkm[1].split(",").forEach((x) => tablePk.add(x.trim().replace(/[`"[\]]/g, "")));
        continue;
      }
      if (/^(constraint|unique|foreign|key|index|check)\b/i.test(p)) continue;
      const cm = /^([`"[]?[\w]+[`"\]]?)\s+([A-Za-z_]+(?:\s*\([^)]*\))?)([\s\S]*)$/.exec(p);
      if (!cm) continue;
      const rest = cm[3];
      const ref = /references\s+([`"\[]?\w+[`"\]]?)/i.exec(rest)?.[1]?.replace(/[`"[\]]/g, "");
      cols.push({
        name: cm[1].replace(/[`"[\]]/g, ""),
        type: cm[2].toLowerCase(),
        pk: /primary\s+key/i.test(rest),
        notNull: /not\s+null/i.test(rest),
        ref,
      });
    }
    for (const c of cols) if (tablePk.has(c.name)) c.pk = true;
    if (!cols.length) fail("invalidSchema", { detail: `table ${table} has no columns` });
    out.push({ table, columns: cols });
  }
  if (!out.length) fail("invalidSchema", { detail: "no CREATE TABLE found" });
  return out;
}

/** Chooses a field type for a parsed column (name hints first, then the SQL type). */
export function fieldForColumn(c: ParsedColumn, index: number, parentRows: Record<string, number>): string {
  if (c.ref && parentRows[c.ref]) return `${c.name}:int(1;${parentRows[c.ref]})`;
  const n = c.name.toLowerCase();
  const t = c.type;
  if (c.pk && /int|serial|number/.test(t)) return `${c.name}:seq(1)`;
  if (/uuid|guid/.test(t) || (c.pk && /char|text/.test(t))) return `${c.name}:uuid`;
  if (/email/.test(n)) return `${c.name}:email`;
  if (/phone|mobile/.test(n)) return `${c.name}:phone`;
  if (/first.?name/.test(n)) return `${c.name}:firstName`;
  if (/last.?name|surname/.test(n)) return `${c.name}:lastName`;
  if (/full.?name|^name$/.test(n)) return `${c.name}:fullName`;
  if (/user.?name|login/.test(n)) return `${c.name}:username`;
  if (/city/.test(n)) return `${c.name}:city`;
  if (/country/.test(n)) return `${c.name}:country`;
  if (/address/.test(n)) return `${c.name}:address`;
  if (/company/.test(n)) return `${c.name}:company`;
  if (/url|website/.test(n)) return `${c.name}:url`;
  if (/title/.test(n)) return `${c.name}:title`;
  if (/desc|note|comment|bio/.test(n)) return `${c.name}:sentence`;
  if (/bool|bit|tinyint\(1\)/.test(t)) return `${c.name}:boolean`;
  if (/timestamp|datetime/.test(t)) return `${c.name}:datetime`;
  if (/^date/.test(t)) return `${c.name}:date`;
  if (/int|serial|number\(\d+\)$/.test(t)) return `${c.name}:int(1;1000)`;
  if (/decimal|numeric|float|double|real|money|number/.test(t)) return `${c.name}:decimal(1;1000;2)`;
  if (/json/.test(t)) return `${c.name}:constant({})`;
  void index;
  return `${c.name}:word`;
}
