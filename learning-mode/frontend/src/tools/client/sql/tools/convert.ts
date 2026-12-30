/* Group 5 (part 1): SQL Data & Schema Format Converters (13 tools; json/xml/yaml/csv reused). */
import { stringify as yamlStringify } from "yaml";
import { ClientToolError, FileOut, TextOut } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { DIALECT_SPECS, canonicalizeSqlType, mapSqlType, quoteIdent, quoteLiteral, quoteQualified, unquoteIdent } from "../core/dialects";
import { significantTokens, splitSqlStatements } from "../core/lexer";
import { emitCreateTable, parseSchemaDdl, splitTopLevelCommas } from "../core/schema";
import { dialectOpt, fromSqlText, getDialect, sqlText, type SqlTool } from "../core/spec";
import type { SqlDialect, SqlTableDef } from "../core/types";
import { convertSqlDialect } from "./dialect";

export interface ExtractedRowSet {
  table: string;
  columns: string[];
  rows: Record<string, unknown>[];
}

function decodeSqlValue(raw: string): unknown {
  const s = raw.trim();
  if (/^NULL$/i.test(s)) return null;
  if (/^TRUE$/i.test(s)) return true;
  if (/^FALSE$/i.test(s)) return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith("E'") && s.endsWith("'")) || (s.startsWith("N'") && s.endsWith("'"))) {
    const body = s.startsWith("'") ? s.slice(1, -1) : s.slice(2, -1);
    return body.replace(/''/g, "'").replace(/\\n/g, "\n").replace(/\\'/g, "'");
  }
  return s;
}

/** Extracts row records from INSERT INTO statements or falls back to DDL column definitions as metadata rows. */
export function extractRowsOrSchema(
  source: string,
  dialect: SqlDialect,
): { mode: "rows" | "schema"; datasets: ExtractedRowSet[]; tables: SqlTableDef[] } {
  const slices = splitSqlStatements(source, dialect);
  const byTable = new Map<string, ExtractedRowSet>();

  for (const slice of slices) {
    if (slice.kind !== "INSERT") continue;
    const sig = significantTokens(slice.tokens);
    const intoIdx = sig.findIndex((t) => t.upper === "INTO");
    if (intoIdx === -1 || !sig[intoIdx + 1]) continue;
    let cur = intoIdx + 1;
    let tableName = unquoteIdent(sig[cur].value);
    if (sig[cur + 1]?.value === "." && sig[cur + 2]) {
      tableName = unquoteIdent(sig[cur + 2].value);
      cur += 3;
    } else {
      cur += 1;
    }

    let columns: string[] = [];
    if (sig[cur]?.value === "(") {
      let depth = 0;
      const start = cur + 1;
      let end = cur;
      for (let i = cur; i < sig.length; i += 1) {
        if (sig[i].value === "(") depth += 1;
        else if (sig[i].value === ")") {
          depth -= 1;
          if (depth === 0) {
            end = i;
            break;
          }
        }
      }
      columns = splitTopLevelCommas(sig.slice(start, end))
        .map((p) => (p[0] ? unquoteIdent(p[0].value) : ""))
        .filter(Boolean);
      cur = end + 1;
    }

    const valuesIdx = sig.findIndex((t, idx) => idx >= cur && t.upper === "VALUES");
    if (valuesIdx === -1) continue;
    const valTokens = sig.slice(valuesIdx + 1);
    const tuples: unknown[][] = [];
    let i = 0;
    while (i < valTokens.length) {
      if (valTokens[i].value === "(") {
        let depth = 0;
        const start = i + 1;
        let end = i;
        for (let j = i; j < valTokens.length; j += 1) {
          if (valTokens[j].value === "(") depth += 1;
          else if (valTokens[j].value === ")") {
            depth -= 1;
            if (depth === 0) {
              end = j;
              break;
            }
          }
        }
        const vals = splitTopLevelCommas(valTokens.slice(start, end)).map((part) => decodeSqlValue(part.map((t) => t.value).join(" ")));
        tuples.push(vals);
        i = end + 1;
      } else {
        i += 1;
      }
    }

    if (tuples.length > 0) {
      const cols = columns.length ? columns : tuples[0].map((_, idx) => `col_${idx + 1}`);
      let ds = byTable.get(tableName);
      if (!ds) {
        ds = { table: tableName, columns: cols, rows: [] };
        byTable.set(tableName, ds);
      }
      for (const tuple of tuples) {
        const rec: Record<string, unknown> = {};
        cols.forEach((c, idx) => {
          rec[c] = tuple[idx] ?? null;
        });
        ds.rows.push(rec);
      }
    }
  }

  const schema = parseSchemaDdl(source, dialect);
  if (byTable.size > 0) {
    return { mode: "rows", datasets: [...byTable.values()], tables: schema.tables };
  }
  if (schema.tables.length > 0) {
    const datasets: ExtractedRowSet[] = schema.tables.map((t) => ({
      table: t.name,
      columns: ["column", "type", "nullable", "primaryKey", "default"],
      rows: t.columns.map((c) => ({
        column: c.name,
        type: c.rawType,
        nullable: c.nullable,
        primaryKey: c.primaryKey,
        default: c.defaultValue ?? null,
      })),
    }));
    return { mode: "schema", datasets, tables: schema.tables };
  }
  throw new ClientToolError("NO_CONVERTIBLE_SQL", runtimeT("sqlTools.errors.noConvertibleSql"));
}

function escapeXml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeCsvCell(value: unknown, protectFormulas: boolean): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (protectFormulas && /^[=+\-@]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sqlTypeToPrisma(canonical: string): string {
  switch (canonical) {
    case "smallint":
    case "integer":
    case "serial":
      return "Int";
    case "bigint":
    case "bigserial":
      return "BigInt";
    case "decimal":
      return "Decimal";
    case "float":
    case "double":
      return "Float";
    case "boolean":
      return "Boolean";
    case "date":
    case "timestamp":
    case "timestamptz":
      return "DateTime";
    case "json":
      return "Json";
    case "blob":
      return "Bytes";
    default:
      return "String";
  }
}

function prismaTypeToSql(prismaType: string, dialect: SqlDialect): string {
  const base = prismaType.replace(/[?\[\]]/g, "");
  const map: Record<string, string> = {
    Int: "integer",
    BigInt: "bigint",
    Float: "double",
    Decimal: "decimal",
    Boolean: "boolean",
    DateTime: "timestamptz",
    Json: "json",
    Bytes: "blob",
    String: "varchar(255)",
  };
  return mapSqlType(map[base] ?? "varchar(255)", dialect).type;
}

function pascalName(raw: string): string {
  return (
    raw
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .map((p) => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : ""))
      .join("") || "Model"
  );
}

export const convertTools: Record<string, SqlTool> = {
  "sql-to-json": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const indent = opts.int("indent", 2, 0, 8);
      const extracted = extractRowsOrSchema(source, dialect);
      const payload =
        extracted.datasets.length === 1 ? extracted.datasets[0].rows : Object.fromEntries(extracted.datasets.map((d) => [d.table, d.rows]));
      return new TextOut(JSON.stringify(payload, null, indent), "sql-data.json", "application/json", {
        dialect,
        mode: extracted.mode,
        tables: extracted.datasets.length,
        rows: extracted.datasets.reduce((acc, d) => acc + d.rows.length, 0),
      });
    },
    [dialectOpt(), { name: "indent", type: "number", default: 2, min: 0, max: 8 }],
  ),

  "sql-to-xml": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const rootTag = (opts.str("rootElement", "dataset") ?? "dataset").replace(/[^A-Za-z0-9_-]/g, "") || "dataset";
      const extracted = extractRowsOrSchema(source, dialect);
      const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<${rootTag}>`];
      for (const ds of extracted.datasets) {
        const tblTag = ds.table.replace(/[^A-Za-z0-9_-]/g, "_") || "table";
        lines.push(`  <${tblTag}>`);
        for (const row of ds.rows) {
          lines.push("    <row>");
          for (const col of ds.columns) {
            const cTag = col.replace(/[^A-Za-z0-9_-]/g, "_") || "col";
            const val = row[col];
            lines.push(val === null ? `      <${cTag} nil="true"/>` : `      <${cTag}>${escapeXml(val)}</${cTag}>`);
          }
          lines.push("    </row>");
        }
        lines.push(`  </${tblTag}>`);
      }
      lines.push(`</${rootTag}>`);
      return new TextOut(lines.join("\n"), "sql-data.xml", "application/xml", {
        dialect,
        mode: extracted.mode,
        tables: extracted.datasets.length,
      });
    },
    [dialectOpt(), { name: "rootElement", type: "text", default: "dataset" }],
  ),

  "sql-to-yaml": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const extracted = extractRowsOrSchema(source, dialect);
      const obj = Object.fromEntries(extracted.datasets.map((d) => [d.table, d.rows]));
      return new TextOut(yamlStringify(obj, { indent: 2 }), "sql-data.yaml", "application/yaml", {
        dialect,
        mode: extracted.mode,
        tables: extracted.datasets.length,
      });
    },
    [dialectOpt()],
  ),

  "sql-to-csv": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const protectFormulas = opts.bool("protectFormulas", true);
      const extracted = extractRowsOrSchema(source, dialect);
      const ds = extracted.datasets[0];
      const header = ds.columns.map((c) => escapeCsvCell(c, protectFormulas)).join(",");
      const rows = ds.rows.map((r) => ds.columns.map((c) => escapeCsvCell(r[c], protectFormulas)).join(","));
      return new TextOut([header, ...rows].join("\n"), `${ds.table}.csv`, "text/csv", {
        dialect,
        table: ds.table,
        rows: ds.rows.length,
        columns: ds.columns.length,
      });
    },
    [dialectOpt(), { name: "protectFormulas", type: "boolean", default: true }],
  ),

  "sql-to-excel": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const protectFormulas = opts.bool("protectFormulas", true);
      const extracted = extractRowsOrSchema(source, dialect);
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      for (const ds of extracted.datasets) {
        const ws = wb.addWorksheet(ds.table.slice(0, 31) || "Sheet1");
        ws.addRow(ds.columns);
        for (const row of ds.rows) {
          ws.addRow(
            ds.columns.map((c) => {
              const v = row[c];
              if (protectFormulas && typeof v === "string" && /^[=+\-@]/.test(v)) return `'${v}`;
              return v ?? "";
            }),
          );
        }
      }
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      return new FileOut(blob, `${extracted.datasets[0].table}.xlsx`, {
        dialect,
        sheets: extracted.datasets.map((d) => ({ name: d.table, rows: d.rows.length, columns: d.columns })),
        previewRows: extracted.datasets[0].rows.slice(0, 50),
      });
    },
    [dialectOpt(), { name: "protectFormulas", type: "boolean", default: true }],
  ),

  "excel-to-sql": {
    files: { label: "Excel workbook (.xlsx)", accept: [".xlsx"], min: 1, max: 1 },
    options: [
      dialectOpt(),
      { name: "tableName", type: "text", default: "" },
      { name: "includeCreateTable", type: "boolean", default: true },
      { name: "batchSize", type: "number", default: 100, min: 1, max: 1000 },
    ],
    run: async ({ files, options }) => {
      const opts = new (await import("../../shared/opts")).Opts(options);
      const dialect = getDialect(opts);
      const file = files?.[0];
      if (!file) throw new ClientToolError("MISSING_FILE", runtimeT("sqlTools.errors.missingExcelFile"));
      if (file.size > 2 * 1024 * 1024) {
        throw new ClientToolError("FILE_TOO_LARGE", runtimeT("sqlTools.errors.excelTooLarge"));
      }
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const buf = await file.arrayBuffer();
      await wb.xlsx.load(buf);
      const ws = wb.worksheets[0];
      if (!ws || ws.rowCount < 1) throw new ClientToolError("EMPTY_SHEET", runtimeT("sqlTools.errors.emptyWorksheet"));
      const rawHeaders = (ws.getRow(1).values as unknown[]).slice(1).map((h, i) => String(h ?? `col_${i + 1}`).trim() || `col_${i + 1}`);
      const tableName = (opts.str("tableName", "") ?? "").trim() || ws.name.replace(/[^A-Za-z0-9_]/g, "_") || "imported_rows";
      const rows: unknown[][] = [];
      for (let r = 2; r <= Math.min(ws.rowCount, 10_001); r += 1) {
        const vals = (ws.getRow(r).values as unknown[]).slice(1);
        const row = rawHeaders.map((_, idx) => {
          const cell = vals[idx];
          if (cell && typeof cell === "object" && "formula" in (cell as Record<string, unknown>)) {
            throw new ClientToolError("FORMULA_REJECTED", runtimeT("sqlTools.errors.excelFormulaRejected"));
          }
          return cell ?? null;
        });
        if (row.some((v) => v !== null && v !== "")) rows.push(row);
      }

      const qTable = quoteQualified(tableName, dialect);
      const qCols = rawHeaders.map((h) => quoteIdent(h, dialect));
      const parts: string[] = [];
      if (opts.bool("includeCreateTable", true)) {
        const colDefs = rawHeaders.map((h, idx) => {
          const sampleVals = rows.map((r) => r[idx]).filter((v) => v !== null && v !== "");
          const inferred =
            sampleVals.length > 0 && sampleVals.every((v) => typeof v === "number" && Number.isInteger(v))
              ? "bigint"
              : sampleVals.length > 0 && sampleVals.every((v) => typeof v === "number")
                ? "decimal"
                : sampleVals.length > 0 && sampleVals.every((v) => typeof v === "boolean")
                  ? "boolean"
                  : "varchar(255)";
          return `  ${quoteIdent(h, dialect)} ${mapSqlType(inferred, dialect).type}`;
        });
        parts.push(`CREATE TABLE ${qTable} (\n${colDefs.join(",\n")}\n);`);
      }
      const batchSize = opts.int("batchSize", 100, 1, 1000);
      for (let i = 0; i < rows.length; i += batchSize) {
        const chunk = rows.slice(i, i + batchSize);
        const tuples = chunk.map((r) => `  (${r.map((v) => quoteLiteral(v, dialect)).join(", ")})`);
        parts.push(`INSERT INTO ${qTable} (${qCols.join(", ")})\nVALUES\n${tuples.join(",\n")};`);
      }
      return sqlText(parts.join("\n\n"), `${tableName}.sql`, { dialect, table: tableName, rows: rows.length, columns: rawHeaders.length });
    },
  },

  "sql-to-markdown": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const extracted = extractRowsOrSchema(source, dialect);
      const blocks = extracted.datasets.map((ds) => {
        const head = `| ${ds.columns.join(" | ")} |`;
        const sep = `| ${ds.columns.map(() => "---").join(" | ")} |`;
        const body = ds.rows.map((r) => `| ${ds.columns.map((c) => String(r[c] ?? "").replace(/\|/g, "\\|")).join(" | ")} |`);
        return `### ${ds.table}\n\n${[head, sep, ...body].join("\n")}`;
      });
      return new TextOut(blocks.join("\n\n"), "sql-table.md", "text/markdown", { dialect, tables: extracted.datasets.length });
    },
    [dialectOpt()],
  ),

  "sql-to-html": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const includeCaption = opts.bool("includeCaption", true);
      const extracted = extractRowsOrSchema(source, dialect);
      const blocks = extracted.datasets.map((ds) => {
        const caption = includeCaption ? `  <caption>${escapeHtml(ds.table)}</caption>\n` : "";
        const ths = ds.columns.map((c) => `      <th>${escapeHtml(c)}</th>`).join("\n");
        const trs = ds.rows
          .map((r) => `    <tr>\n${ds.columns.map((c) => `      <td>${escapeHtml(r[c] ?? "")}</td>`).join("\n")}\n    </tr>`)
          .join("\n");
        return `<table>\n${caption}  <thead>\n    <tr>\n${ths}\n    </tr>\n  </thead>\n  <tbody>\n${trs}\n  </tbody>\n</table>`;
      });
      return new TextOut(blocks.join("\n\n"), "sql-table.html", "text/html", { dialect, tables: extracted.datasets.length });
    },
    [dialectOpt(), { name: "includeCaption", type: "boolean", default: true }],
  ),

  "sql-to-dbml": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
      const lines: string[] = [];
      for (const tbl of schema.tables) {
        lines.push(`Table ${tbl.name} {`);
        for (const col of tbl.columns) {
          const settings: string[] = [];
          if (col.primaryKey) settings.push("pk");
          if (col.autoIncrement) settings.push("increment");
          if (!col.nullable && !col.primaryKey) settings.push("not null");
          if (col.unique) settings.push("unique");
          if (col.defaultValue !== undefined) settings.push(`default: \`${col.defaultValue}\``);
          const suffix = settings.length ? ` [${settings.join(", ")}]` : "";
          lines.push(`  ${col.name} ${col.rawType.toLowerCase()}${suffix}`);
        }
        lines.push("}", "");
      }
      for (const tbl of schema.tables) {
        for (const fk of tbl.foreignKeys) {
          lines.push(`Ref: ${tbl.name}.${fk.columns[0]} > ${fk.refTable}.${fk.refColumns[0]}`);
        }
      }
      return new TextOut(lines.join("\n").trim() + "\n", "schema.dbml", "text/plain", { dialect, tables: schema.tables.length });
    },
    [dialectOpt()],
  ),

  "dbml-to-sql": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const tables: SqlTableDef[] = [];
      const tableRegex = /Table\s+("[^"]+"|[A-Za-z0-9_.]+)(?:\s+as\s+[A-Za-z0-9_]+)?\s*\{([\s\S]*?)\}/gi;
      let match: RegExpExecArray | null;
      while ((match = tableRegex.exec(source)) !== null) {
        const name = unquoteIdent(match[1]);
        const body = match[2];
        const columns: SqlTableDef["columns"] = [];
        const pk: string[] = [];
        for (const rawLine of body.split(/\r?\n/)) {
          const line = rawLine.replace(/\/\/.*$/, "").trim();
          if (!line || line.startsWith("indexes") || line.startsWith("Note:")) continue;
          const colMatch = /^("[^"]+"|[A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z0-9_().,]+)(?:\s*\[([^\]]*)\])?/.exec(line);
          if (!colMatch) continue;
          const colName = unquoteIdent(colMatch[1]);
          const rawType = colMatch[2];
          const attrs = (colMatch[3] ?? "").toLowerCase();
          const isPk = /\b(pk|primary key)\b/.test(attrs);
          const isNotNull = isPk || /\bnot null\b/.test(attrs);
          const isUnique = /\bunique\b/.test(attrs);
          const isInc = /\bincrement\b/.test(attrs);
          const defMatch = /default:\s*(`[^`]+`|'[^']+'|[^,\]]+)/i.exec(colMatch[3] ?? "");
          const canonical = canonicalizeSqlType(rawType).canonical;
          columns.push({
            name: colName,
            rawType,
            canonicalType: canonical,
            nullable: !isNotNull,
            primaryKey: isPk,
            unique: isUnique,
            autoIncrement: isInc,
            defaultValue: defMatch ? defMatch[1].replace(/^`|`$/g, "").trim() : undefined,
          });
          if (isPk) pk.push(colName);
        }
        tables.push({ name, columns, primaryKey: pk, foreignKeys: [], constraints: [], indexes: [] });
      }
      const refRegex = /Ref(?:\s+[A-Za-z0-9_]+)?:\s*([A-Za-z0-9_]+)\.([A-Za-z0-9_]+)\s*([<>-])\s*([A-Za-z0-9_]+)\.([A-Za-z0-9_]+)/gi;
      while ((match = refRegex.exec(source)) !== null) {
        const [, t1, c1, op, t2, c2] = match;
        const childTable = op === "<" ? t2 : t1;
        const childCol = op === "<" ? c2 : c1;
        const parentTable = op === "<" ? t1 : t2;
        const parentCol = op === "<" ? c1 : c2;
        const target = tables.find((t) => t.name.toLowerCase() === childTable.toLowerCase());
        if (target) {
          target.foreignKeys.push({ columns: [childCol], refTable: parentTable, refColumns: [parentCol] });
        }
      }
      if (tables.length === 0) throw new ClientToolError("INVALID_DBML", runtimeT("sqlTools.errors.invalidDbml"));
      const sql = tables.map((t) => emitCreateTable(t, dialect)).join("\n\n");
      return sqlText(sql, "schema.sql", { dialect, tables: tables.length });
    },
    [dialectOpt()],
  ),

  "sql-to-prisma-schema": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
      const provider =
        dialect === "mysql" || dialect === "mariadb"
          ? "mysql"
          : dialect === "sqlite"
            ? "sqlite"
            : dialect === "sqlserver"
              ? "sqlserver"
              : "postgresql";
      const lines = [
        "datasource db {",
        `  provider = "${provider}"`,
        '  url      = env("DATABASE_URL")',
        "}",
        "",
        "generator client {",
        '  provider = "prisma-client-js"',
        "}",
        "",
      ];
      for (const tbl of schema.tables) {
        const modelName = pascalName(tbl.name);
        lines.push(`model ${modelName} {`);
        for (const col of tbl.columns) {
          const pType = sqlTypeToPrisma(col.canonicalType);
          const attrs: string[] = [];
          if (col.primaryKey && tbl.primaryKey.length === 1) attrs.push("@id");
          if (col.autoIncrement) attrs.push("@default(autoincrement())");
          else if (col.defaultValue !== undefined) {
            if (/CURRENT_TIMESTAMP|NOW\(\)/i.test(col.defaultValue)) attrs.push("@default(now())");
            else if (/gen_random_uuid|uuid/i.test(col.defaultValue)) attrs.push("@default(uuid())");
            else attrs.push(`@default(${col.defaultValue.replace(/'/g, '"')})`);
          }
          if (col.unique && !col.primaryKey) attrs.push("@unique");
          const optMark = col.nullable && !col.primaryKey ? "?" : "";
          const arrMark = col.isArray ? "[]" : "";
          lines.push(`  ${col.name} ${pType}${arrMark}${optMark}${attrs.length ? " " + attrs.join(" ") : ""}`);
        }
        if (tbl.primaryKey.length > 1) lines.push(`  @@id([${tbl.primaryKey.join(", ")}])`);
        lines.push(`  @@map("${tbl.name}")`, "}", "");
      }
      return new TextOut(lines.join("\n").trim() + "\n", "schema.prisma", "text/plain", { dialect, models: schema.tables.length });
    },
    [dialectOpt()],
  ),

  "prisma-schema-to-sql": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const modelRegex = /model\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{([\s\S]*?)\}/g;
      const tables: SqlTableDef[] = [];
      let match: RegExpExecArray | null;
      while ((match = modelRegex.exec(source)) !== null) {
        const modelName = match[1];
        const body = match[2];
        const mapMatch = /@@map\("([^"]+)"\)/.exec(body);
        const tableName = mapMatch ? mapMatch[1] : modelName.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
        const columns: SqlTableDef["columns"] = [];
        const pk: string[] = [];
        for (const rawLine of body.split(/\r?\n/)) {
          const line = rawLine.replace(/\/\/.*$/, "").trim();
          if (!line || line.startsWith("@@")) continue;
          const m = /^([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z_][A-Za-z0-9_]*\??(?:\[\])?)(.*)$/.exec(line);
          if (!m) continue;
          const [, fieldName, rawPType, rest] = m;
          if (
            !["Int", "BigInt", "Float", "Decimal", "Boolean", "DateTime", "Json", "Bytes", "String"].includes(
              rawPType.replace(/[?\[\]]/g, ""),
            )
          ) {
            continue; // Relation field, not a physical column
          }
          const colMap = /@map\("([^"]+)"\)/.exec(rest);
          const colName = colMap ? colMap[1] : fieldName;
          const isPk = /@id\b/.test(rest);
          const isUnique = /@unique\b/.test(rest);
          const isAuto = /@default\(autoincrement\(\)\)/.test(rest);
          const isNullable = rawPType.endsWith("?") && !isPk;
          const sqlType = prismaTypeToSql(rawPType, dialect);
          let defVal: string | undefined;
          if (/@default\(now\(\)\)/.test(rest)) defVal = DIALECT_SPECS[dialect].currentTimestamp;
          columns.push({
            name: colName,
            rawType: sqlType,
            canonicalType: canonicalizeSqlType(sqlType).canonical,
            nullable: isNullable,
            primaryKey: isPk,
            unique: isUnique,
            autoIncrement: isAuto,
            defaultValue: defVal,
          });
          if (isPk) pk.push(colName);
        }
        tables.push({ name: tableName, columns, primaryKey: pk, foreignKeys: [], constraints: [], indexes: [] });
      }
      if (tables.length === 0) throw new ClientToolError("INVALID_PRISMA", runtimeT("sqlTools.errors.invalidPrisma"));
      const sql = tables.map((t) => emitCreateTable(t, dialect)).join("\n\n");
      return sqlText(sql, "prisma-schema.sql", { dialect, tables: tables.length });
    },
    [dialectOpt()],
  ),

  "sql-dialect-converter": fromSqlText(
    (source, opts) => {
      const fromDialect = getDialect(opts, "sourceDialect", "postgresql");
      const toDialect = getDialect(opts, "targetDialect", "mysql");
      const targetVersion = opts.str("targetVersion", DIALECT_SPECS[toDialect].defaultVersion) ?? DIALECT_SPECS[toDialect].defaultVersion;
      const result = convertSqlDialect(source, fromDialect, toDialect, targetVersion);
      return {
        sourceDialect: fromDialect,
        targetDialect: toDialect,
        targetVersion,
        convertedSql: result.sql,
        conversionReport: result.conversionReport,
      };
    },
    [
      { name: "sourceDialect", type: "select", default: "postgresql", options: dialectOpt().options },
      { name: "targetDialect", type: "select", default: "mysql", options: dialectOpt().options },
      { name: "targetVersion", type: "text", default: "8.4" },
    ],
  ),
};
