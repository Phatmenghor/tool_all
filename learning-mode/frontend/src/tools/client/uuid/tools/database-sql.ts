/* Database ID tools, part 1: shared SQL helpers and the generic, PostgreSQL and MySQL/MariaDB generators.
 * Every identifier goes through the SQL core quoting; numbers are validated integers; no user text is ever put into a SQL comment. */
import type { Opts } from "../../shared/opts";
import { DIALECT_SPECS, quoteIdent, quoteLiteral, quoteQualified, unquoteIdent } from "../../sql/core/dialects";
import { DIALECT_OPTIONS, getDialect } from "../../sql/core/spec";
import type { SqlDialect } from "../../sql/core/types";
import { env } from "../core/env";
import { fail } from "../core/errors";
import { defineTool, out, type IdOption, type IdTool, type Pair } from "../core/spec";
import { V7State, buildV4, type Uuid } from "../core/uuid";

// ------------------------------------------------------------------------------------------------- option and name helpers
export const dialectOpt = (def: SqlDialect = "postgresql", only?: readonly SqlDialect[]): IdOption => ({
  name: "dialect",
  type: "select",
  default: def,
  options: only ? DIALECT_OPTIONS.filter((d) => only.includes(d.value)) : DIALECT_OPTIONS,
});
export const tableOpt = (def = "orders"): IdOption => ({ name: "tableName", type: "text", default: def, required: true });
export const columnOpt = (def = "id"): IdOption => ({ name: "columnName", type: "text", default: def, required: true });
export const sampleCountOpt = (def = 3): IdOption => ({
  name: "count",
  type: "number",
  default: def,
  min: 1,
  max: 100,
  desc: ["How many sample values to show (1 to 100).", "ចំនួនតម្លៃគំរូដែលត្រូវបង្ហាញ (១ ដល់ ១០០)។"],
});
export const intOpt = (name: string, def: number, desc: Pair, min = -Number.MAX_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER): IdOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc,
});
export const boolOpt = (name: string, def: boolean, desc: Pair): IdOption => ({ name, type: "boolean", default: def, desc });
export const choiceOpt = (name: string, values: readonly string[], def: string, desc: Pair): IdOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc,
});

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
/** A name option: control characters (which could end a `--` comment line) are refused. */
const nameOf = (o: Opts, key: string, def: string): string => {
  const v = o.str(key, def, false, null, 256) ?? def;
  if (CONTROL.test(v)) fail("invalidCharacter", { char: "control" });
  return v;
};
export const dialectOf = (o: Opts, def: SqlDialect = "postgresql"): SqlDialect => getDialect(o, "dialect", def);
/** Quoted (optionally schema-qualified) table name. */
export const tbl = (o: Opts, d: SqlDialect, key = "tableName", def = "orders"): string => quoteQualified(nameOf(o, key, def), d);
/** Quoted single column or object name. */
export const col = (o: Opts, d: SqlDialect, key = "columnName", def = "id"): string => quoteIdent(nameOf(o, key, def), d);
export const qual = (o: Opts, d: SqlDialect, key: string, def: string): string => quoteQualified(nameOf(o, key, def), d);

const PATH = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*){1,2}$/;
/** Last segment of a table name, unquoted, for derived names (index names and catalog lookups). */
export const rawLast = (o: Opts, key = "tableName", def = "orders"): string => {
  const t = nameOf(o, key, def).trim();
  return (PATH.test(t) ? (t.split(".").pop() as string) : unquoteIdent(t)).replace(/\0/g, "");
};
/** Raw (unquoted, NUL-free) text of a name option, for string literals such as pg_get_serial_sequence(table, column). */
export const rawOf = (o: Opts, key: string, def: string): string => unquoteIdent(nameOf(o, key, def)).replace(/\0/g, "");
/** `schema.table.column` or `table.column` split into the quoted table and the quoted column. */
export function splitColumnPath(raw: string, d: SqlDialect): { table: string; column: string } {
  const t = raw.trim();
  if (!PATH.test(t)) fail("invalidPattern");
  const parts = t.split(".");
  return { table: quoteQualified(parts.slice(0, -1).join("."), d), column: quoteIdent(parts[parts.length - 1], d) };
}

export const label = (d: SqlDialect): string => DIALECT_SPECS[d].label;
export const sqlOut = (text: string, slug: string, d: SqlDialect | null, meta: Record<string, unknown> = {}) =>
  out(text, `${slug}.sql`, { ...(d ? { dialect: d } : {}), ...meta }, "application/sql");
export const comment = (lines: readonly string[]): string => lines.map((l) => `-- ${l}`).join("\n");
export const join = (...parts: (string | false | null | undefined)[]): string =>
  parts.filter((p): p is string => typeof p === "string").join("\n");
export const GENERATED_NOTE = "Generated template: review it and run it on a copy of your database first.";

// ------------------------------------------------------------------------------------------------- key strategies
export type Strategy = "identity" | "uuid" | "uuidv7" | "ulid" | "snowflake";
export const STRATEGIES: readonly Strategy[] = ["identity", "uuid", "uuidv7", "ulid", "snowflake"];

/** SQLite has no UUID function: this expression builds an RFC 9562 version 4 text UUID from randomblob. */
export const SQLITE_UUID4 =
  "lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || " +
  "substr('89ab', (random() & 3) + 1, 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))";

/** Native UUID column type and the SQL expression that generates a random value (null: the dialect has none). */
export const UUID_TYPE: Record<SqlDialect, string> = {
  postgresql: "UUID",
  mysql: "BINARY(16)",
  mariadb: "UUID",
  oracle: "RAW(16)",
  sqlserver: "UNIQUEIDENTIFIER",
  sqlite: "TEXT",
  standard: "CHAR(36)",
};
export const UUID_EXPR: Record<SqlDialect, string | null> = {
  postgresql: "gen_random_uuid()",
  mysql: "UUID_TO_BIN(UUID(), 1)",
  mariadb: "UUID()",
  oracle: "SYS_GUID()",
  sqlserver: "NEWID()",
  sqlite: SQLITE_UUID4,
  standard: null,
};
/** DEFAULT clause for a generated expression (MySQL and SQLite need parentheses around expressions). */
export const defaultOf = (d: SqlDialect, expr: string): string =>
  d === "mysql" || d === "sqlite" ? `DEFAULT (${expr})` : `DEFAULT ${expr}`;
/** Column definition with NOT NULL placed where the dialect expects it (Oracle: after DEFAULT). */
export const colDef = (d: SqlDialect, type: string, def?: string | null): string =>
  d === "oracle" ? `${type}${def ? ` ${def}` : ""} NOT NULL` : `${type} NOT NULL${def ? ` ${def}` : ""}`;

const ULID_TYPE: Record<SqlDialect, string> = {
  postgresql: "CHAR(26)",
  mysql: "CHAR(26) CHARACTER SET ascii COLLATE ascii_bin",
  mariadb: "CHAR(26) CHARACTER SET ascii COLLATE ascii_bin",
  oracle: "CHAR(26)",
  sqlserver: "CHAR(26) COLLATE Latin1_General_100_BIN2",
  sqlite: "TEXT",
  standard: "CHAR(26)",
};
const BIGINT: Record<SqlDialect, string> = {
  postgresql: "BIGINT",
  mysql: "BIGINT UNSIGNED",
  mariadb: "BIGINT UNSIGNED",
  oracle: "NUMBER(19)",
  sqlserver: "BIGINT",
  sqlite: "INTEGER",
  standard: "BIGINT",
};
const UUIDV7_TYPE: Record<SqlDialect, string> = { ...UUID_TYPE, sqlite: "BLOB", standard: "BINARY(16)" };
const IDENTITY: Record<SqlDialect, string> = {
  postgresql: "BIGINT GENERATED ALWAYS AS IDENTITY",
  mysql: "BIGINT UNSIGNED NOT NULL AUTO_INCREMENT",
  mariadb: "BIGINT UNSIGNED NOT NULL AUTO_INCREMENT",
  oracle: "NUMBER(19) GENERATED ALWAYS AS IDENTITY",
  sqlserver: "BIGINT IDENTITY(1,1) NOT NULL",
  sqlite: "INTEGER",
  standard: "BIGINT GENERATED ALWAYS AS IDENTITY",
};

/** Type and DEFAULT clause of a primary key column for a strategy. */
export function keyColumn(d: SqlDialect, s: Strategy): string {
  if (s === "identity") return IDENTITY[d];
  if (s === "ulid") return colDef(d, ULID_TYPE[d]);
  if (s === "snowflake") return colDef(d, BIGINT[d]);
  if (s === "uuidv7") return colDef(d, UUIDV7_TYPE[d]);
  const expr = d === "sqlserver" ? "NEWID()" : UUID_EXPR[d];
  if (d === "postgresql") return `UUID ${defaultOf(d, "gen_random_uuid()")}`;
  return colDef(d, UUID_TYPE[d], expr ? defaultOf(d, expr) : null);
}
export const pkClause = (d: SqlDialect, s: Strategy): string =>
  d === "sqlite" && s === "identity" ? "PRIMARY KEY AUTOINCREMENT" : "PRIMARY KEY";

const TS_COLUMN: Record<SqlDialect, string> = {
  postgresql: "TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP",
  mysql: "DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)",
  mariadb: "DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)",
  oracle: "TIMESTAMP WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL",
  sqlserver: "DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME()",
  sqlite: "TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
  standard: "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP",
};
export const createdAtColumn = (d: SqlDialect): string => `${quoteIdent("created_at", d)} ${TS_COLUMN[d]}`;

/** CREATE TABLE with the given column definitions. */
export const createTable = (name: string, columns: readonly string[]): string =>
  `CREATE TABLE ${name} (\n${columns.map((c) => `  ${c}`).join(",\n")}\n);`;

// ------------------------------------------------------------------------------------------------- sample values
/** A sample v7 UUID literal of the deterministic-or-real env. */
export const sampleUuids = (n: number, kind: "v4" | "v7"): Uuid[] => {
  const st = new V7State();
  return Array.from({ length: n }, () => (kind === "v7" ? st.next(env.now()) : buildV4()));
};
/** MySQL UUID_TO_BIN(uuid, 1): swaps the time-low and time-high groups so the high timestamp bits come first. */
export const mysqlSwap = (b: Uint8Array): Uint8Array => Uint8Array.from([b[6], b[7], b[4], b[5], b[0], b[1], b[2], b[3], ...b.slice(8)]);
export const mysqlUnswap = (b: Uint8Array): Uint8Array => Uint8Array.from([b[4], b[5], b[6], b[7], b[2], b[3], b[0], b[1], ...b.slice(8)]);

// ------------------------------------------------------------------------------------------------- sequences
export interface SeqOpts {
  start: number;
  inc: number;
  min: number | null;
  max: number | null;
  cache: number;
  cycle: boolean;
}
export const seqOptions: IdOption[] = [
  intOpt("startAt", 1, ["First number of the sequence.", "លេខដំបូងនៃលំដាប់។"]),
  intOpt("step", 1, ["Increment between two numbers (not 0).", "ចំនួនបន្ថែមរវាងលេខពីរ (មិនមែន 0)។"]),
  { name: "minValue", type: "number", desc: ["Lowest value; empty keeps the database default.", "តម្លៃទាបបំផុត ទទេរក្សាលំនាំដើមមូលដ្ឋានទិន្នន័យ។"] },
  { name: "maxValue", type: "number", desc: ["Highest value; empty keeps the database default.", "តម្លៃខ្ពស់បំផុត ទទេរក្សាលំនាំដើមមូលដ្ឋានទិន្នន័យ។"] },
  intOpt(
    "cache",
    1,
    [
      "Numbers preloaded per session; larger is faster but leaves bigger gaps after a restart.",
      "ចំនួនលេខផ្ទុកជាមុនក្នុងមួយសម័យ ធំជាងលឿនជាងប៉ុន្តែទុកគម្លាតធំជាងបន្ទាប់ពីចាប់ផ្តើមឡើងវិញ។",
    ],
    1,
    1_000_000,
  ),
  boolOpt("cycle", false, [
    "Restart from the lowest value after the highest one (values then repeat).",
    "ចាប់ផ្តើមពីតម្លៃទាបបំផុតឡើងវិញបន្ទាប់ពីតម្លៃខ្ពស់បំផុត (តម្លៃនឹងស្ទួន)។",
  ]),
];

export function seqOf(o: Opts): SeqOpts {
  const optInt = (k: string) => o.int(k, null, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
  const s: SeqOpts = {
    start: o.int("startAt", 1, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
    inc: o.int("step", 1, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
    min: optInt("minValue"),
    max: optInt("maxValue"),
    cache: o.int("cache", 1, 1, 1_000_000),
    cycle: o.bool("cycle", false),
  };
  if (s.inc === 0) fail("invalidRange");
  if (s.min !== null && s.max !== null && s.min > s.max) fail("invalidRange");
  if ((s.min !== null && s.start < s.min) || (s.max !== null && s.start > s.max)) fail("invalidRange");
  return s;
}

const SEQ_TYPE: Partial<Record<SqlDialect, string>> = { postgresql: "AS BIGINT ", sqlserver: "AS BIGINT ", standard: "AS BIGINT " };

/** Sequence options in the order and spelling of the dialect (shared by CREATE SEQUENCE and Oracle identity columns). */
export function seqClauses(d: SqlDialect, s: SeqOpts): string {
  const bound = (kw: "MINVALUE" | "MAXVALUE", v: number | null) => (v === null ? "" : ` ${kw} ${v}`);
  const cyc = d === "oracle" || d === "mariadb" ? (s.cycle ? " CYCLE" : " NOCYCLE") : s.cycle ? " CYCLE" : " NO CYCLE";
  const cache = d === "oracle" ? (s.cache >= 2 ? ` CACHE ${s.cache}` : " NOCACHE") : d === "standard" ? "" : ` CACHE ${s.cache}`;
  return `START WITH ${s.start} INCREMENT BY ${s.inc}${bound("MINVALUE", s.min)}${bound("MAXVALUE", s.max)}${cache}${cyc}`;
}

/** CREATE SEQUENCE for the dialects that have it (null for MySQL and SQLite, which have no sequences). */
export function createSequence(d: SqlDialect, name: string, s: SeqOpts): string | null {
  if (d === "mysql" || d === "sqlite") return null;
  return `CREATE SEQUENCE ${name} ${SEQ_TYPE[d] ?? ""}${seqClauses(d, s)};`;
}

/** Statement that reads the next value. */
export function nextValue(d: SqlDialect, name: string): string {
  if (d === "postgresql") return `SELECT nextval(${quoteLiteral(name, d)});`;
  if (d === "oracle") return `SELECT ${name}.NEXTVAL FROM dual;`;
  if (d === "mysql") return "SELECT LAST_INSERT_ID();";
  if (d === "sqlite") return "SELECT last_insert_rowid();";
  return `SELECT NEXT VALUE FOR ${name};`;
}

/** Table-based emulation for MySQL and SQLite, which have no CREATE SEQUENCE. */
function emulateSequence(d: "mysql" | "sqlite", name: string, s: SeqOpts): string {
  const first = BigInt(s.start) - BigInt(s.inc);
  if (d === "mysql") {
    return join(
      comment([
        "MySQL has no CREATE SEQUENCE: a one-row table with LAST_INSERT_ID(expr) gives an atomic counter.",
        "min, max, cache and cycle are not emulated.",
      ]),
      `CREATE TABLE ${name} (${quoteIdent("id", d)} BIGINT NOT NULL) ENGINE=InnoDB;`,
      `INSERT INTO ${name} (${quoteIdent("id", d)}) VALUES (${first});`,
      "",
      comment(["Next value: the row stays locked until your transaction ends, so concurrent callers queue."]),
      `UPDATE ${name} SET ${quoteIdent("id", d)} = LAST_INSERT_ID(${quoteIdent("id", d)} + ${s.inc});`,
      "SELECT LAST_INSERT_ID();",
    );
  }
  if (s.start < 1 || s.inc !== 1) fail("invalidRange");
  return join(
    comment([
      "SQLite has no CREATE SEQUENCE: AUTOINCREMENT on a helper table gives an ever-increasing counter.",
      "The step is always 1 and min, max, cache and cycle are not emulated.",
    ]),
    `CREATE TABLE ${name} (${quoteIdent("id", d)} INTEGER PRIMARY KEY AUTOINCREMENT);`,
    `INSERT INTO ${name} (${quoteIdent("id", d)}) VALUES (${first});`,
    "",
    comment(["Next value:"]),
    `INSERT INTO ${name} DEFAULT VALUES;`,
    "SELECT last_insert_rowid();",
  );
}

export function sequenceSql(d: SqlDialect, name: string, s: SeqOpts): string {
  if (d === "mysql" || d === "sqlite") return emulateSequence(d, name, s);
  return join(`${createSequence(d, name, s)}`, "", nextValue(d, name));
}

// ------------------------------------------------------------------------------------------------- tool factory
const NOTE_PAIR: Pair = [
  `${GENERATED_NOTE} Names are quoted for the chosen dialect.`,
  "គំរូដែលបានបង្កើត៖ សូមពិនិត្យវា ហើយដំណើរការលើច្បាប់ចម្លងនៃមូលដ្ឋានទិន្នន័យរបស់អ្នកជាមុន។ ឈ្មោះត្រូវបានដាក់សញ្ញាសម្រង់តាម dialect ដែលបានជ្រើស។",
];
export const withNote = (p: Pair): Pair => [`${p[0]} ${NOTE_PAIR[0]}`, `${p[1]} ${NOTE_PAIR[1]}`];

export type SqlSpec = Omit<IdTool, "input" | "limit"> & { limit: Pair };
export const sqlTool = (t: SqlSpec): IdTool => defineTool({ ...t, limit: withNote(t.limit) });
