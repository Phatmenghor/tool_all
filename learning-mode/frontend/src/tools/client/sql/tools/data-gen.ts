/* Group 7: Data Generation & Processing engines (15 tools) with seeded PRNG, EN/KH locales, and FK consistency. */
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { quoteIdent, quoteLiteral, quoteQualified } from "../core/dialects";
import { parseSchemaDdl } from "../core/schema";
import { destructiveHeader, dialectOpt, fromSqlForm, fromSqlText, getDialect, splitList, sqlText, type SqlTool } from "../core/spec";
import type { SqlColumnDef, SqlDialect, SqlTableDef } from "../core/types";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES_EN = ["Alice Sok", "Dara Chan", "Bopha Kim", "Piseth Ly", "Kanha Heng", "Vanna Meas", "Narin Keo", "Sovann Phan"];
const NAMES_KH = ["សុខា ចាន់", "ដារា សុវណ្ណ", "បុប្ផា គឹម", "ពិសិដ្ឋ លី", "កញ្ញា ហេង", "វណ្ណា មាស", "ណារិន កែវ", "សុវណ្ណ ផាន់"];
const CITIES_EN = ["Phnom Penh", "Siem Reap", "Battambang", "Kampot", "Sihanoukville", "Kandal"];
const CITIES_KH = ["ភ្នំពេញ", "សៀមរាប", "បាត់ដំបង", "កំពត", "ព្រះសីហនុ", "កណ្ដាល"];
const STATUSES = ["active", "pending", "completed", "archived"];

function seededUuid(rand: () => number): string {
  const hex = (n: number) =>
    Math.floor(rand() * 16 ** n)
      .toString(16)
      .padStart(n, "0");
  const variant = (8 + Math.floor(rand() * 4)).toString(16);
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(6)}${hex(6)}`;
}

function generateColumnValue(col: SqlColumnDef, rowIndex: number, rand: () => number, locale: "en" | "kh", fkPool?: unknown[]): unknown {
  if (fkPool && fkPool.length > 0) {
    return fkPool[Math.floor(rand() * fkPool.length)];
  }
  if (col.nullable && !col.primaryKey && rand() < 0.08) return null;
  if (col.enumValues && col.enumValues.length > 0) {
    return col.enumValues[Math.floor(rand() * col.enumValues.length)];
  }
  const lower = col.name.toLowerCase();
  if (
    col.primaryKey &&
    (col.canonicalType === "integer" ||
      col.canonicalType === "bigint" ||
      col.canonicalType === "serial" ||
      col.canonicalType === "bigserial")
  ) {
    return rowIndex + 1;
  }
  if (col.canonicalType === "uuid" || lower.includes("uuid")) return seededUuid(rand);
  if (lower.includes("email")) return `user${rowIndex + 1}@example.com`;
  if (lower.includes("phone") || lower.includes("tel")) return `+855-12-${String(100000 + Math.floor(rand() * 899999))}`;
  if (lower.includes("city") || lower.includes("province")) {
    const list = locale === "kh" ? CITIES_KH : CITIES_EN;
    return list[rowIndex % list.length];
  }
  if (lower.includes("name") || lower.includes("author") || lower.includes("customer")) {
    const list = locale === "kh" ? NAMES_KH : NAMES_EN;
    return list[rowIndex % list.length];
  }
  if (lower.includes("status") || lower.includes("state")) return STATUSES[rowIndex % STATUSES.length];
  if (lower.includes("currency")) return rowIndex % 2 === 0 ? "USD" : "KHR";
  switch (col.canonicalType) {
    case "boolean":
      return rand() > 0.3;
    case "smallint":
    case "integer":
    case "bigint":
    case "serial":
    case "bigserial":
      return Math.floor(rand() * 1000) + 1;
    case "decimal":
    case "float":
    case "double":
      return Number((rand() * 500 + 5).toFixed(2));
    case "date": {
      const day = String(1 + (rowIndex % 28)).padStart(2, "0");
      return `2026-01-${day}`;
    }
    case "time": {
      const hh = String(8 + (rowIndex % 12)).padStart(2, "0");
      return `${hh}:15:00`;
    }
    case "timestamp":
    case "timestamptz": {
      const day = String(1 + (rowIndex % 28)).padStart(2, "0");
      return `2026-01-${day} 10:${String((rowIndex * 7) % 60).padStart(2, "0")}:00`;
    }
    case "json":
      return JSON.stringify({ seq: rowIndex + 1, source: "seed" });
    default:
      return `${col.name}_${rowIndex + 1}`;
  }
}

/** Boundary-row literal for one column: valid for the column type (NULL, zero, epoch dates, nil UUID, empty JSON, unicode text). */
function edgeCaseValue(col: SqlColumnDef, idx: number): unknown {
  const numeric = ["smallint", "integer", "bigint", "serial", "bigserial"].includes(col.canonicalType);
  if (col.primaryKey && numeric) return 9999 + idx;
  if (col.nullable && !col.primaryKey) return null;
  if (col.enumValues && col.enumValues.length > 0) return col.enumValues[0];
  if (numeric || ["decimal", "float", "double"].includes(col.canonicalType)) return 0;
  switch (col.canonicalType) {
    case "boolean":
      return false;
    case "date":
      return "1970-01-01";
    case "time":
      return "00:00:00";
    case "timestamp":
    case "timestamptz":
      return "1970-01-01 00:00:00";
    case "uuid":
      return "00000000-0000-4000-8000-000000000000";
    case "json":
      return "{}";
    default:
      return "O'Connor ខ្មែរ";
  }
}

function generateForSchema(
  tables: SqlTableDef[],
  rowCount: number,
  seed: number,
  locale: "en" | "kh",
  dialect: SqlDialect,
  includeEdgeRow = false,
): string {
  const rand = mulberry32(seed);
  // Sort parent tables before FK children
  const ordered: SqlTableDef[] = [];
  const placed = new Set<string>();
  const remaining = [...tables];
  for (let pass = 0; pass < tables.length + 1 && remaining.length > 0; pass += 1) {
    for (let i = remaining.length - 1; i >= 0; i -= 1) {
      const t = remaining[i];
      const depsReady = t.foreignKeys.every(
        (fk) =>
          fk.refTable.toLowerCase() === t.name.toLowerCase() ||
          placed.has(fk.refTable.toLowerCase()) ||
          !tables.some((x) => x.name.toLowerCase() === fk.refTable.toLowerCase()),
      );
      if (depsReady || pass === tables.length) {
        ordered.push(t);
        placed.add(t.name.toLowerCase());
        remaining.splice(i, 1);
      }
    }
  }

  const pkValues = new Map<string, unknown[]>();
  const chunks: string[] = [];

  for (const tbl of ordered) {
    const qT = quoteQualified(tbl.name, dialect);
    const cols = tbl.columns;
    const qCols = cols.map((c) => quoteIdent(c.name, dialect)).join(", ");
    const tuples: string[] = [];
    const generatedKeys: unknown[] = [];

    for (let r = 0; r < rowCount; r += 1) {
      const vals = cols.map((col) => {
        const fk = tbl.foreignKeys.find((f) => f.columns[0]?.toLowerCase() === col.name.toLowerCase());
        const pool = fk ? pkValues.get(`${fk.refTable.toLowerCase()}.${(fk.refColumns[0] ?? "id").toLowerCase()}`) : undefined;
        const val = generateColumnValue(col, r, rand, locale, pool);
        if (col.primaryKey) generatedKeys.push(val);
        const key = `${tbl.name.toLowerCase()}.${col.name.toLowerCase()}`;
        const list = pkValues.get(key) ?? [];
        list.push(val);
        pkValues.set(key, list);
        return quoteLiteral(val, dialect);
      });
      tuples.push(`  (${vals.join(", ")})`);
    }
    void generatedKeys;
    if (includeEdgeRow) {
      const edgeVals = cols.map((col, idx) => {
        const fk = tbl.foreignKeys.find((f) => f.columns[0]?.toLowerCase() === col.name.toLowerCase());
        const pool = fk ? pkValues.get(`${fk.refTable.toLowerCase()}.${(fk.refColumns[0] ?? "id").toLowerCase()}`) : undefined;
        // A foreign key must point at the parent's boundary row (generated just before), never at a name or text value.
        const val = pool && pool.length > 0 ? pool[pool.length - 1] : edgeCaseValue(col, idx);
        const key = `${tbl.name.toLowerCase()}.${col.name.toLowerCase()}`;
        pkValues.set(key, [...(pkValues.get(key) ?? []), val]);
        return quoteLiteral(val, dialect);
      });
      tuples.push(`  (${edgeVals.join(", ")})`);
    }
    chunks.push(`INSERT INTO ${qT} (${qCols})\nVALUES\n${tuples.join(",\n")};`);
  }
  return chunks.join("\n\n");
}

function buildDdlDataGenerator(defaultRows: number, defaultSeed: number, modeTag: string): SqlTool {
  return fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const rows = opts.int("rows", defaultRows, 1, 500);
      const seed = opts.int("seed", defaultSeed, 1, 999999);
      const locale = opts.choice("locale", ["en", "kh"] as const, "en");
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
      const sql = generateForSchema(schema.tables, rows, seed, locale, dialect);
      return sqlText(sql, `${modeTag}.sql`, { dialect, tables: schema.tables.length, rowsPerTable: rows, seed, locale });
    },
    [
      dialectOpt(),
      { name: "rows", type: "number", default: defaultRows, min: 1, max: 500 },
      { name: "seed", type: "number", default: defaultSeed, min: 1, max: 999999 },
      { name: "locale", type: "select", default: "en", options: [{ value: "en" }, { value: "kh" }] },
    ],
  );
}

export const dataGenTools: Record<string, SqlTool> = {
  "sql-sample-data-generator": buildDdlDataGenerator(5, 42, "sample-data"),
  "sql-mock-data-generator": buildDdlDataGenerator(10, 1337, "mock-data"),

  "sql-test-data-generator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const seed = opts.int("seed", 77, 1, 999999);
      const includeEdgeCases = opts.bool("includeEdgeCases", true);
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
      const sql = generateForSchema(schema.tables, 3, seed, "en", dialect, includeEdgeCases);
      return sqlText(sql, "test-data.sql", { dialect, tables: schema.tables.length, includeEdgeCases, seed });
    },
    [
      dialectOpt(),
      { name: "seed", type: "number", default: 77, min: 1, max: 999999 },
      { name: "includeEdgeCases", type: "boolean", default: true },
    ],
  ),

  "sql-random-data-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "metrics") ?? "metrics";
      const rows = opts.int("rows", 5, 1, 500);
      const seed = opts.int("seed", 2026, 1, 999999);
      const minVal = opts.int("minValue", 1, -1000000, 1000000);
      const maxVal = opts.int("maxValue", 1000, -1000000, 1000000);
      const rand = mulberry32(seed);
      const lo = Math.min(minVal, maxVal);
      const hi = Math.max(minVal, maxVal);
      const qT = quoteQualified(table, dialect);
      const tuples: string[] = [];
      for (let i = 0; i < rows; i += 1) {
        const num = lo + Math.floor(rand() * (hi - lo + 1));
        const score = Number((rand() * 100).toFixed(2));
        const tag = `batch_${(i % 4) + 1}`;
        tuples.push(`  (${i + 1}, ${num}, ${score}, ${quoteLiteral(tag, dialect)})`);
      }
      const sql = `INSERT INTO ${qT} (${quoteIdent("id", dialect)}, ${quoteIdent("sample_value", dialect)}, ${quoteIdent("score", dialect)}, ${quoteIdent("tag", dialect)})\nVALUES\n${tuples.join(",\n")};`;
      return sqlText(sql, "random-data.sql", { dialect, rows, seed });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "metrics", required: true },
      { name: "rows", type: "number", default: 5, min: 1, max: 500 },
      { name: "seed", type: "number", default: 2026, min: 1, max: 999999 },
      { name: "minValue", type: "number", default: 1 },
      { name: "maxValue", type: "number", default: 1000 },
    ],
  ),

  "sql-uuid-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "entities") ?? "entities";
      const column = opts.str("columnName", "id") ?? "id";
      const count = opts.int("count", 5, 1, 500);
      const seed = opts.int("seed", 101, 1, 999999);
      const rand = mulberry32(seed);
      const uuids = Array.from({ length: count }, () => seededUuid(rand));
      const qT = quoteQualified(table, dialect);
      const qC = quoteIdent(column, dialect);
      const sql = `INSERT INTO ${qT} (${qC})\nVALUES\n${uuids.map((u) => `  (${quoteLiteral(u, dialect)})`).join(",\n")};`;
      return sqlText(sql, "uuids.sql", { dialect, count, seed });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "entities", required: true },
      { name: "columnName", type: "text", default: "id", required: true },
      { name: "count", type: "number", default: 5, min: 1, max: 500 },
      { name: "seed", type: "number", default: 101, min: 1, max: 999999 },
    ],
  ),

  "sql-date-and-time-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const startDate = opts.str("startDate", "2026-01-01") ?? "2026-01-01";
      const endDate = opts.str("endDate", "2026-01-31") ?? "2026-01-31";
      const step = opts.choice("step", ["day", "hour", "month"] as const, "day");
      const qStart = quoteLiteral(startDate, dialect);
      const qEnd = quoteLiteral(endDate, dialect);
      let sql: string;
      if (dialect === "postgresql") {
        sql = `SELECT gs::date AS calendar_date\nFROM generate_series(${qStart}::timestamp, ${qEnd}::timestamp, INTERVAL '1 ${step}') AS gs;`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        const unit = step.toUpperCase();
        sql = `WITH RECURSIVE series AS (\n  SELECT CAST(${qStart} AS DATETIME) AS dt\n  UNION ALL\n  SELECT DATE_ADD(dt, INTERVAL 1 ${unit}) FROM series WHERE dt < CAST(${qEnd} AS DATETIME)\n)\nSELECT dt AS calendar_date FROM series;`;
      } else if (dialect === "sqlserver") {
        sql = `WITH series AS (\n  SELECT CAST(${qStart} AS DATETIME2) AS dt\n  UNION ALL\n  SELECT DATEADD(${step}, 1, dt) FROM series WHERE dt < CAST(${qEnd} AS DATETIME2)\n)\nSELECT dt AS calendar_date FROM series OPTION (MAXRECURSION 0);`;
      } else if (dialect === "sqlite") {
        const next = `datetime(dt, '+1 ${step}')`;
        sql = [
          "WITH RECURSIVE series(dt) AS (",
          `  SELECT ${qStart} WHERE julianday(${qStart}) <= julianday(${qEnd})`,
          "  UNION ALL",
          `  SELECT ${next} FROM series WHERE julianday(${next}) <= julianday(${qEnd})`,
          ")",
          "SELECT dt AS calendar_date FROM series;",
        ].join("\n");
      } else {
        sql = `WITH RECURSIVE series (dt) AS (\n  SELECT DATE ${qStart}\n  UNION ALL\n  SELECT dt + INTERVAL '1' ${step.toUpperCase()} FROM series WHERE dt < DATE ${qEnd}\n)\nSELECT dt FROM series;`;
      }
      return sqlText(sql, "date-series.sql", { dialect, startDate, endDate, step });
    },
    [
      dialectOpt(),
      { name: "startDate", type: "text", default: "2026-01-01", required: true },
      { name: "endDate", type: "text", default: "2026-01-31", required: true },
      { name: "step", type: "select", default: "day", options: [{ value: "day" }, { value: "hour" }, { value: "month" }] },
    ],
  ),

  "sql-sequence-data-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "numbers") ?? "numbers";
      const column = opts.str("columnName", "seq_no") ?? "seq_no";
      const start = opts.int("start", 1, -1000000, 1000000);
      const step = opts.int("step", 1, 1, 10000);
      const count = opts.int("count", 10, 1, 1000);
      const vals = Array.from({ length: count }, (_, i) => `  (${start + i * step})`);
      const sql = `INSERT INTO ${quoteQualified(table, dialect)} (${quoteIdent(column, dialect)})\nVALUES\n${vals.join(",\n")};`;
      return sqlText(sql, "sequence-data.sql", { dialect, start, step, count });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "numbers", required: true },
      { name: "columnName", type: "text", default: "seq_no", required: true },
      { name: "start", type: "number", default: 1 },
      { name: "step", type: "number", default: 1, min: 1, max: 10000 },
      { name: "count", type: "number", default: 10, min: 1, max: 1000 },
    ],
  ),

  "sql-insert-data-generator": buildDdlDataGenerator(5, 55, "insert-data"),

  "sql-duplicate-data-finder": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "users") ?? "users";
      const keyColumns = splitList(opts.str("keyColumns", "email"), ["email"]);
      const qT = quoteQualified(table, dialect);
      const qKeys = keyColumns.map((c) => quoteIdent(c, dialect)).join(", ");
      const sql = [
        `SELECT ${qKeys}, COUNT(*) AS ${quoteIdent("duplicate_count", dialect)}`,
        `FROM ${qT}`,
        `GROUP BY ${qKeys}`,
        `HAVING COUNT(*) > 1`,
        `ORDER BY ${quoteIdent("duplicate_count", dialect)} DESC;`,
      ].join("\n");
      return sqlText(sql, "find-duplicates.sql", { dialect, table, keyColumns: keyColumns.length });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "users", required: true },
      { name: "keyColumns", type: "text", default: "email", required: true },
    ],
  ),

  "sql-duplicate-data-remover": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "users") ?? "users";
      const keyColumns = splitList(opts.str("keyColumns", "email"), ["email"]);
      const idColumn = opts.str("idColumn", "id") ?? "id";
      const keep = opts.choice("keep", ["oldest", "newest"] as const, "oldest");
      const qT = quoteQualified(table, dialect);
      const qId = quoteIdent(idColumn, dialect);
      const qKeys = keyColumns.map((c) => quoteIdent(c, dialect)).join(", ");
      const orderDir = keep === "oldest" ? "ASC" : "DESC";
      const preview = `SELECT ${qId}, ${qKeys} FROM (SELECT ${qId}, ${qKeys}, ROW_NUMBER() OVER (PARTITION BY ${qKeys} ORDER BY ${qId} ${orderDir}) AS rn FROM ${qT}) d WHERE rn > 1;`;
      const header = destructiveHeader("DELETE DUPLICATES", table, preview);
      const stmt = [
        `WITH ranked AS (`,
        `  SELECT ${qId},`,
        `    ROW_NUMBER() OVER (PARTITION BY ${qKeys} ORDER BY ${qId} ${orderDir}) AS rn`,
        `  FROM ${qT}`,
        `)`,
        `DELETE FROM ${qT}`,
        `WHERE ${qId} IN (SELECT ${qId} FROM ranked WHERE rn > 1);`,
      ].join("\n");
      return sqlText(`${header}${stmt}`, "remove-duplicates.sql", { dialect, table, keep, destructive: true });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "users", required: true },
      { name: "keyColumns", type: "text", default: "email", required: true },
      { name: "idColumn", type: "text", default: "id", required: true },
      { name: "keep", type: "select", default: "oldest", options: [{ value: "oldest" }, { value: "newest" }] },
    ],
  ),

  "sql-null-data-analyzer": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "customers") ?? "customers";
      const columns = splitList(opts.str("columns", "email, phone, address"), ["email"]);
      const qT = quoteQualified(table, dialect);
      const parts = columns.map((c) => {
        const qC = quoteIdent(c, dialect);
        return `SELECT ${quoteLiteral(c, dialect)} AS column_name,\n  COUNT(*) AS total_rows,\n  SUM(CASE WHEN ${qC} IS NULL THEN 1 ELSE 0 END) AS null_rows,\n  ROUND(100.0 * SUM(CASE WHEN ${qC} IS NULL THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) AS null_pct\nFROM ${qT}`;
      });
      return sqlText(parts.join("\nUNION ALL\n") + ";", "null-analysis.sql", { dialect, table, columns: columns.length });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "customers", required: true },
      { name: "columns", type: "text", default: "email, phone, address", required: true },
    ],
  ),

  "sql-data-masking-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "customers") ?? "customers";
      const emailCol = opts.str("emailColumn", "email") ?? "email";
      const phoneCol = opts.str("phoneColumn", "phone") ?? "phone";
      const qT = quoteQualified(table, dialect);
      const qE = quoteIdent(emailCol, dialect);
      const qP = quoteIdent(phoneCol, dialect);
      const emailExpr =
        dialect === "postgresql"
          ? `CONCAT('***@', SPLIT_PART(${qE}, '@', 2))`
          : dialect === "mysql" || dialect === "mariadb"
            ? `CONCAT('***@', SUBSTRING_INDEX(${qE}, '@', -1))`
            : `'***@masked.invalid'`;
      const phoneExpr =
        dialect === "sqlserver"
          ? `CONCAT('***-***-', RIGHT(${qP}, 4))`
          : dialect === "sqlite"
            ? `'***-' || substr(${qP}, -4)`
            : `CONCAT('***-***-', RIGHT(${qP}, 4))`;
      const header = destructiveHeader("IN-PLACE DATA MASKING UPDATE", table, `SELECT ${qE}, ${qP} FROM ${qT} LIMIT 10;`);
      const sql = `${header}-- Run ONLY on non-production copies or staging databases.\nBEGIN;\nUPDATE ${qT}\nSET\n  ${qE} = CASE WHEN ${qE} IS NOT NULL THEN ${emailExpr} ELSE NULL END,\n  ${qP} = CASE WHEN ${qP} IS NOT NULL THEN ${phoneExpr} ELSE NULL END;\nCOMMIT;`;
      return sqlText(sql, "mask-data.sql", { dialect, table, destructive: true });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "customers", required: true },
      { name: "emailColumn", type: "text", default: "email" },
      { name: "phoneColumn", type: "text", default: "phone" },
    ],
  ),

  "sql-data-anonymization-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "users") ?? "users";
      const idCol = opts.str("idColumn", "id") ?? "id";
      const piiCols = splitList(opts.str("piiColumns", "full_name, email, national_id"), ["full_name", "email"]);
      const qT = quoteQualified(table, dialect);
      const qId = quoteIdent(idCol, dialect);
      const sets = piiCols.map((c) => {
        const qC = quoteIdent(c, dialect);
        if (c.toLowerCase().includes("email")) {
          return dialect === "mysql" || dialect === "mariadb"
            ? `  ${qC} = CONCAT('anon_', ${qId}, '@example.invalid')`
            : `  ${qC} = 'anon_' || CAST(${qId} AS VARCHAR(32)) || '@example.invalid'`;
        }
        return dialect === "mysql" || dialect === "mariadb"
          ? `  ${qC} = CONCAT('REDACTED_', ${qId})`
          : `  ${qC} = 'REDACTED_' || CAST(${qId} AS VARCHAR(32))`;
      });
      const header = destructiveHeader("IRREVERSIBLE ANONYMIZATION UPDATE", table);
      const sql = `${header}-- Run ONLY on sanitized staging/analytics clones.\nBEGIN;\nUPDATE ${qT}\nSET\n${sets.join(",\n")};\nCOMMIT;`;
      return sqlText(sql, "anonymize-data.sql", { dialect, table, columns: piiCols.length, destructive: true });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "users", required: true },
      { name: "idColumn", type: "text", default: "id", required: true },
      { name: "piiColumns", type: "text", default: "full_name, email, national_id", required: true },
    ],
  ),

  "sql-data-cleanup-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "customers") ?? "customers";
      const textColumns = splitList(opts.str("textColumns", "full_name, email"), ["full_name"]);
      const emptyToNull = opts.bool("emptyToNull", true);
      const lowercaseEmail = opts.bool("lowercaseEmail", true);
      const qT = quoteQualified(table, dialect);
      const sets = textColumns.map((c) => {
        const qC = quoteIdent(c, dialect);
        let expr = `TRIM(${qC})`;
        if (lowercaseEmail && c.toLowerCase().includes("email")) expr = `LOWER(${expr})`;
        if (emptyToNull) expr = `NULLIF(${expr}, '')`;
        return `  ${qC} = ${expr}`;
      });
      const header = destructiveHeader(
        "DATA CLEANUP UPDATE",
        table,
        `SELECT ${textColumns.map((c) => quoteIdent(c, dialect)).join(", ")} FROM ${qT} LIMIT 20;`,
      );
      const sql = `${header}BEGIN;\nUPDATE ${qT}\nSET\n${sets.join(",\n")};\nCOMMIT;`;
      return sqlText(sql, "cleanup-data.sql", { dialect, table, columns: textColumns.length, destructive: true });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "customers", required: true },
      { name: "textColumns", type: "text", default: "full_name, email", required: true },
      { name: "emptyToNull", type: "boolean", default: true },
      { name: "lowercaseEmail", type: "boolean", default: true },
    ],
  ),

  "sql-data-migration-script-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const sourceTable = opts.str("sourceTable", "legacy_customers") ?? "legacy_customers";
      const targetTable = opts.str("targetTable", "customers") ?? "customers";
      const mapping = opts.str("columnMapping", "id -> id\nfull_name -> name\nemail_addr -> email") ?? "";
      const batchSize = opts.int("batchSize", 1000, 10, 100000);
      const pairs = mapping
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.split("->").map((s) => s.trim()))
        .filter((p) => p[0] && p[1]);
      if (pairs.length === 0) throw new ClientToolError("INVALID_MAPPING", runtimeT("sqlTools.errors.invalidColumnMapping"));
      const qSrc = quoteQualified(sourceTable, dialect);
      const qTgt = quoteQualified(targetTable, dialect);
      const srcCols = pairs.map((p) => `s.${quoteIdent(p[0], dialect)}`).join(", ");
      const tgtCols = pairs.map((p) => quoteIdent(p[1], dialect)).join(", ");
      const keySrc = quoteIdent(pairs[0][0], dialect);
      const keyTgt = quoteIdent(pairs[0][1], dialect);
      const sql = [
        `-- Idempotent batched data migration (${sourceTable} -> ${targetTable}, batchSize=${batchSize})`,
        `BEGIN;`,
        `INSERT INTO ${qTgt} (${tgtCols})`,
        `SELECT ${srcCols}`,
        `FROM ${qSrc} s`,
        `WHERE NOT EXISTS (`,
        `  SELECT 1 FROM ${qTgt} t WHERE t.${keyTgt} = s.${keySrc}`,
        `)`,
        `ORDER BY s.${keySrc}`,
        dialect === "sqlserver" || dialect === "oracle" ? `OFFSET 0 ROWS FETCH NEXT ${batchSize} ROWS ONLY;` : `LIMIT ${batchSize};`,
        `COMMIT;`,
      ].join("\n");
      return sqlText(sql, "data-migration.sql", { dialect, sourceTable, targetTable, mappedColumns: pairs.length });
    },
    [
      dialectOpt(),
      { name: "sourceTable", type: "text", default: "legacy_customers", required: true },
      { name: "targetTable", type: "text", default: "customers", required: true },
      { name: "columnMapping", type: "textarea", default: "id -> id\nfull_name -> name\nemail_addr -> email", required: true },
      { name: "batchSize", type: "number", default: 1000, min: 10, max: 100000 },
    ],
  ),
};
