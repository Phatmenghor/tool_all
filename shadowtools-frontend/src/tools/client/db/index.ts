/* All 20 Database Tools (100% browser-side, port of db_tools.py + sql.js for SQLite). */
import ExcelJS from "exceljs";
import { styleTableSheet } from "@/lib/excel-style";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import catalog from "../specs/database-tools.json";
import { addDays, iso } from "../shared/dates";
import { formatG, pyFixed, pyRound, splitLines } from "../shared/py";
import { PyRandom, Rng } from "../shared/py-random";
import { csvRead } from "../shared/pytext";
import { FileOut, TextOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const ROW_CAP = 1000;
const rPy = (x: number, nd = 2) => Number(pyRound(x, nd));
const rInt = (x: number) => Number(pyRound(x, 0));
const fN = (x: number, nd: number) => pyFixed(x, nd);
const gFmt = (x: number) => formatG(x, 6);

const DIALECT_NAMES: Record<string, string> = { postgres: "PostgreSQL", mysql: "MySQL", sqlite: "SQLite" };

let sqlPromise: Promise<SqlJsStatic> | null = null;
function getSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    const isBrowser = typeof window !== "undefined" && typeof process === "undefined";
    sqlPromise = initSqlJs(isBrowser ? { locateFile: (f: string) => `/wasm/${f}` } : undefined);
  }
  return sqlPromise!;
}

async function openSqlite(file: File): Promise<Database> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const hdr = new TextDecoder("latin1").decode(bytes.slice(0, 16));
  if (hdr !== "SQLite format 3\0") {
    throw xErr("INVALID_DATABASE", "This does not look like a SQLite database file. A renamed file is refused.");
  }
  try {
    const SQL = await getSql();
    const db = new SQL.Database(bytes);
    db.run("PRAGMA query_only = ON;");
    db.exec("SELECT count(*) FROM sqlite_master;");
    return db;
  } catch {
    throw xErr("INVALID_DATABASE", "The database could not be opened. The file may be damaged or encrypted.");
  }
}

function sqliteTables(db: Database): string[] {
  const res = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  return res.length ? res[0].values.map((r) => String(r[0])) : [];
}

function qi(name: string, dialect = "postgres"): string {
  const q = dialect === "mysql" ? "`" : '"';
  return `${q}${name.replaceAll(q, q + q)}${q}`;
}

function sqlq(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

function plainVal(v: unknown): unknown {
  if (v instanceof Uint8Array) {
    return Array.from(v, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return v;
}

function csvEncode(rows: unknown[][], bom = false): string {
  const body =
    rows
      .map((r) =>
        r
          .map((c) => {
            const v = plainVal(c);
            const s = v === null || v === undefined ? "" : String(v);
            return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(","),
      )
      .join("\r\n") + "\r\n";
  return bom ? `\ufeff${body}` : body;
}

const TYPE_MAP: Record<string, Record<string, string>> = {
  int: { postgres: "INTEGER", mysql: "INT", sqlite: "INTEGER" },
  bigint: { postgres: "BIGINT", mysql: "BIGINT", sqlite: "INTEGER" },
  smallint: { postgres: "SMALLINT", mysql: "SMALLINT", sqlite: "INTEGER" },
  text: { postgres: "TEXT", mysql: "TEXT", sqlite: "TEXT" },
  bool: { postgres: "BOOLEAN", mysql: "TINYINT(1)", sqlite: "INTEGER" },
  date: { postgres: "DATE", mysql: "DATE", sqlite: "TEXT" },
  timestamp: { postgres: "TIMESTAMP", mysql: "DATETIME", sqlite: "TEXT" },
  float: { postgres: "DOUBLE PRECISION", mysql: "DOUBLE", sqlite: "REAL" },
  uuid: { postgres: "UUID", mysql: "CHAR(36)", sqlite: "TEXT" },
  json: { postgres: "JSONB", mysql: "JSON", sqlite: "TEXT" },
  blob: { postgres: "BYTEA", mysql: "BLOB", sqlite: "BLOB" },
};

function mapType(rawT: string, d: string): string {
  let t = rawT.trim().toLowerCase();
  let m = /^(varchar|char|string)\((\d+)\)$/.exec(t);
  if (m) return ({ postgres: `VARCHAR(${m[2]})`, mysql: `VARCHAR(${m[2]})`, sqlite: "TEXT" } as Record<string, string>)[d];
  m = /^(?:decimal|numeric|money)(?:\((\d+)(?:,\s*(\d+))?\))?$/.exec(t);
  if (m) {
    const pr = `(${m[1] ?? "12"},${m[2] ?? "2"})`;
    return ({ postgres: `NUMERIC${pr}`, mysql: `DECIMAL${pr}`, sqlite: "NUMERIC" } as Record<string, string>)[d];
  }
  const alias: Record<string, string> = { integer: "int", boolean: "bool", datetime: "timestamp", double: "float", real: "float" };
  t = alias[t] ?? t;
  if (t in TYPE_MAP) return TYPE_MAP[t][d];
  throw xErr("UNKNOWN_TYPE", `The type '${t.slice(0, 20)}' is not known. Use int, bigint, text, varchar(n), bool, date, timestamp, float, decimal(p,s), uuid, json or blob.`);
}

function inferColType(vals: unknown[]): string {
  const vs = vals.filter((v) => v !== null && v !== undefined && v !== "");
  if (!vs.length) return "text";
  if (vs.every((v) => typeof v === "boolean" || ["true", "false"].includes(String(v).toLowerCase()))) return "bool";
  if (vs.every((v) => (typeof v === "number" && Number.isInteger(v)) || /^-?\d{1,18}$/.test(String(v)))) return "int";
  if (vs.every((v) => typeof v === "number" || /^-?\d+\.\d+$/.test(String(v)))) return "float";
  if (vs.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)))) return "date";
  if (vs.every((v) => /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?.*/.test(String(v)))) return "timestamp";
  return "text";
}

function parseTableRows(raw: string): { cols: string[]; rows: unknown[][] } {
  const s = raw.trim();
  if (!s) throw xErr("EMPTY_INPUT", "Please paste JSON or CSV data.");
  if (s[0] === "[" || s[0] === "{") {
    let d: any;
    try {
      d = JSON.parse(s);
    } catch {
      throw xErr("INVALID_JSON", "The JSON could not be read. Check commas and quotes.");
    }
    if (d && !Array.isArray(d) && typeof d === "object") d = [d];
    if (!Array.isArray(d) || !d.length || !d.every((r) => r && typeof r === "object" && !Array.isArray(r))) {
      throw xErr("INVALID_JSON", 'Use a JSON array of objects, like [{"id": 1}].');
    }
    const cols: string[] = [];
    for (const r of d) {
      for (const k of Object.keys(r)) {
        if (!cols.includes(k)) cols.push(k);
      }
    }
    const rows = d.map((r) =>
      cols.map((c) => {
        const v = r[c];
        return v !== null && typeof v === "object" ? JSON.stringify(v) : (v ?? null);
      }),
    );
    return { cols, rows };
  }
  const rd = csvRead(s);
  if (rd.length < 2) throw xErr("INVALID_CSV", "CSV needs a header line and at least one data line.");
  const cols = rd[0].map((c) => c.trim());
  const rows = rd
    .slice(1)
    .filter((r) => r.some((x) => x.trim()))
    .map((r) => Array.from({ length: cols.length }, (_, i) => (r[i] !== undefined && r[i] !== "" ? r[i] : null)));
  return { cols, rows };
}

const ident = (s: string) => {
  const clean = String(s).trim().replace(/\W+/g, "_").replace(/^_+|_+$/g, "").toLowerCase() || "col";
  return /^\d/.test(clean) ? `c_${clean}` : clean;
};

function minifySql(sql: string): string {
  const out: string[] = [];
  let i = 0;
  const n = sql.length;
  let pend = false;
  while (i < n) {
    const c = sql[i];
    if (c === "'" || c === '"' || c === "`") {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === c) {
          if (j + 1 < n && sql[j + 1] === c) {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      if (pend && out.length && !"(,".includes(out[out.length - 1].slice(-1))) out.push(" ");
      pend = false;
      out.push(sql.slice(i, j + 1));
      i = j + 1;
    } else if (sql.startsWith("--", i)) {
      const j = sql.indexOf("\n", i);
      i = j < 0 ? n : j;
      pend = true;
    } else if (sql.startsWith("/*", i)) {
      const j = sql.indexOf("*/", i + 2);
      i = j < 0 ? n : j + 2;
      pend = true;
    } else if (/\s/.test(c)) {
      pend = true;
      i++;
    } else {
      if (pend && out.length && !"(,;".includes(out[out.length - 1].slice(-1)) && !"),;".includes(c)) out.push(" ");
      pend = false;
      out.push(c);
      i++;
    }
  }
  return out.join("").trim();
}

function splitTop(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  let q = "";
  for (const ch of s) {
    if (q) {
      cur += ch;
      if (ch === q) q = "";
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") q = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function humanBytes(b: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  for (const u of units) {
    if (b < 1024 || u === "TB") return u !== "B" ? `${fN(b, 2)} ${u}` : `${fN(b, 0)} B`;
    b /= 1024;
  }
  return "";
}

function formatUuidV4(bits: bigint): string {
  const b = new Uint8Array(16);
  let x = bits;
  for (let i = 15; i >= 0; i--) {
    b[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const FIRST_NAMES = ["Sok", "Dara", "Vanna", "Sophea", "Chantha", "Rith", "Nary", "Bopha", "Kosal", "Sreyleak", "Alex", "Maria", "John", "Lina", "Omar", "Mei"];
const LAST_NAMES = ["Chan", "Kim", "Lim", "Heng", "Pich", "Sam", "Tan", "Nguyen", "Smith", "Garcia", "Khan", "Lee"];
const MOCK_WORDS = "alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa quebec romeo sierra tango".split(" ");
const MOCK_TYPES = new Set(["id", "int", "name", "email", "uuid", "date", "price", "bool", "word", "text"]);

const SCHEMES: Record<string, [string, number]> = {
  postgres: ["postgresql", 5432],
  mysql: ["mysql", 3306],
  mongodb: ["mongodb", 27017],
  redis: ["redis", 6379],
};
const DBNAMES: Record<string, string> = { postgres: "PostgreSQL", mysql: "MySQL", mongodb: "MongoDB", redis: "Redis" };

const COL_SIZES: Record<string, number> = {
  smallint: 2, int: 4, integer: 4, bigint: 8, serial: 4, bigserial: 8, bool: 1, boolean: 1,
  float: 8, double: 8, real: 4, date: 4, timestamp: 8, timestamptz: 8, uuid: 16, text: 60,
  json: 200, jsonb: 200, numeric: 12, decimal: 12,
};

function colSize(tRaw: string): number {
  const t = tRaw.trim().toLowerCase();
  const m = /^(?:var)?char\((\d+)\)$/.exec(t);
  if (m) return Math.min(Number(m[1]), 400) * 0.6 + 1;
  const base = t.replace(/\(.*$/, "");
  if (base in COL_SIZES) return COL_SIZES[base];
  throw xErr("UNKNOWN_TYPE", `The type '${t.slice(0, 20)}' is not known. Try int, bigint, varchar(n), text, uuid, timestamp, date, numeric, bool.`);
}

/* JSONPath helpers */
type JpTok = ["key", string] | ["idx", number] | ["wild", null] | ["slice", [number | null, number | null]] | ["filter", string] | ["rec", null];

function jpTokens(path: string): JpTok[] {
  const s = path.trim();
  if (!s.startsWith("$")) throw xErr("INVALID_PATH", "The path must start with $, for example $.items[0].name");
  let i = 1;
  const toks: JpTok[] = [];
  while (i < s.length) {
    if (s.startsWith("..", i)) {
      toks.push(["rec", null]);
      i += 2;
      if (i < s.length && s[i] !== "[" && s[i] !== ".") {
        const m = /^[\w\-*]+/.exec(s.slice(i));
        if (!m) throw xErr("INVALID_PATH", "Bad name after '..'.");
        toks.push(m[0] === "*" ? ["wild", null] : ["key", m[0]]);
        i += m[0].length;
      }
    } else if (s[i] === ".") {
      const m = /^\.([\w-]+|\*)/.exec(s.slice(i));
      if (!m) throw xErr("INVALID_PATH", `Unexpected text at position ${i}.`);
      toks.push(m[1] === "*" ? ["wild", null] : ["key", m[1]]);
      i += m[0].length;
    } else if (s[i] === "[") {
      let depth = 0;
      let j = -1;
      for (let k = i; k < s.length; k++) {
        if (s[k] === "[") depth++;
        else if (s[k] === "]") depth--;
        if (depth === 0) {
          j = k;
          break;
        }
      }
      if (j < 0) throw xErr("INVALID_PATH", "A [ is not closed.");
      const inner = s.slice(i + 1, j).trim();
      if (inner === "*") toks.push(["wild", null]);
      else if (/^-?\d+$/.test(inner)) toks.push(["idx", Number(inner)]);
      else if (/^(-?\d*):(-?\d*)$/.test(inner)) {
        const [a, b] = inner.split(":");
        toks.push(["slice", [a ? Number(a) : null, b ? Number(b) : null]]);
      } else if (/^('[^']*'|"[^"]*")$/.test(inner)) {
        toks.push(["key", inner.slice(1, -1)]);
      } else if (inner.startsWith("?(") && inner.endsWith(")")) {
        toks.push(["filter", inner.slice(2, -1).trim()]);
      } else {
        throw xErr("INVALID_PATH", `Cannot understand [${inner.slice(0, 30)}].`);
      }
      i = j + 1;
    } else {
      throw xErr("INVALID_PATH", `Unexpected text at position ${i}.`);
    }
  }
  return toks;
}

function cmpVal(tok: string, node: unknown): any {
  const t = tok.trim();
  if (t.startsWith("@")) {
    let cur: any = node;
    for (const part of t.slice(1).match(/[\w-]+/g) ?? []) {
      cur = cur && typeof cur === "object" && !Array.isArray(cur) ? cur[part] : undefined;
    }
    return cur;
  }
  try {
    return JSON.parse(t.replace(/'/g, '"'));
  } catch {
    throw xErr("INVALID_PATH", `Cannot read the value '${t.slice(0, 20)}' in the filter.`);
  }
}

function filterOk(expr: string, node: unknown): boolean {
  for (const orp of expr.split(/\s*\|\|\s*/)) {
    let good = true;
    for (const term of orp.split(/\s*&&\s*/)) {
      const m = /^\s*(@[\w.-]*)\s*(==|!=|>=|<=|>|<)\s*(.+?)\s*$/.exec(term);
      if (!m) {
        good = good && (term.trim().startsWith("@") ? Boolean(cmpVal(term, node)) : false);
        continue;
      }
      const a = cmpVal(m[1], node);
      const b = cmpVal(m[3], node);
      const op = m[2];
      let r = false;
      if (op === "==") r = a === b;
      else if (op === "!=") r = a !== b;
      else if (typeof a === typeof b && (typeof a === "number" || typeof a === "string")) {
        if (op === ">") r = a > b;
        else if (op === "<") r = a < b;
        else if (op === ">=") r = a >= b;
        else if (op === "<=") r = a <= b;
      }
      good = good && r;
    }
    if (good) return true;
  }
  return false;
}

function jpEval(toks: JpTok[], data: unknown): unknown[] {
  let cur: unknown[] = [data];
  for (const [kind, arg] of toks) {
    const nxt: unknown[] = [];
    for (const n of cur) {
      if (kind === "key") {
        if (n && typeof n === "object" && !Array.isArray(n) && arg in n) nxt.push((n as Record<string, unknown>)[arg]);
      } else if (kind === "idx") {
        if (Array.isArray(n)) {
          const idx = arg < 0 ? n.length + arg : arg;
          if (idx >= 0 && idx < n.length) nxt.push(n[idx]);
        }
      } else if (kind === "wild") {
        if (Array.isArray(n)) nxt.push(...n);
        else if (n && typeof n === "object") nxt.push(...Object.values(n));
      } else if (kind === "slice") {
        if (Array.isArray(n)) nxt.push(...n.slice(arg[0] ?? undefined, arg[1] ?? undefined));
      } else if (kind === "filter") {
        if (Array.isArray(n)) nxt.push(...n.filter((x) => filterOk(arg, x)));
      } else if (kind === "rec") {
        const stack: unknown[] = [n];
        while (stack.length) {
          const x = stack.shift()!;
          nxt.push(x);
          if (Array.isArray(x)) stack.push(...x);
          else if (x && typeof x === "object") stack.push(...Object.values(x));
        }
      }
    }
    cur = nxt;
    if (cur.length > 5000) throw xErr("TOO_MANY_MATCHES", "More than 5,000 matches. Use a narrower path.");
  }
  return cur;
}

function tokValues(s: string): unknown[] {
  const out: unknown[] = [];
  let i = 0;
  const n = s.length;
  while (i < n) {
    const c = s[i];
    if (" \t\r\n,".includes(c)) {
      i++;
    } else if (c === "'") {
      let j = i + 1;
      let buf = "";
      let closed = false;
      while (j < n) {
        if (s[j] === "'" && j + 1 < n && s[j + 1] === "'") {
          buf += "'";
          j += 2;
        } else if (s[j] === "\\" && j + 1 < n) {
          buf += s[j + 1];
          j += 2;
        } else if (s[j] === "'") {
          closed = true;
          break;
        } else {
          buf += s[j];
          j++;
        }
      }
      if (!closed) throw xErr("INVALID_SQL", "A quote is not closed in the VALUES list.");
      out.push(buf);
      i = j + 1;
    } else {
      const v = /^[^,\s)]+/.exec(s.slice(i))![0];
      const u = v.toUpperCase();
      if (u === "NULL") out.push(null);
      else if (u === "TRUE") out.push(true);
      else if (u === "FALSE") out.push(false);
      else if (/^-?\d+$/.test(v)) out.push(Number(v));
      else if (/^-?\d*\.\d+(e[+-]?\d+)?$/i.test(v)) out.push(Number(v));
      else out.push(v);
      i += v.length;
    }
  }
  return out;
}

export const DB_ENGINES = xkitEngine(catalog, {
  "sqlite-readonly-query-runner": async (p, files) => {
    const q = String(p.query).replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, " ").trim().replace(/;+$/, "").trim();
    if (!q) throw xErr("EMPTY_INPUT", "Please type a query.");
    if (q.includes(";")) throw xErr("MULTIPLE_STATEMENTS", "Run one statement at a time (remove the extra semicolons).");
    if (!/^(select|with|explain)\b/i.test(q)) {
      throw xErr("QUERY_NOT_ALLOWED", "Only SELECT, WITH and EXPLAIN queries are allowed. This tool never changes a database.");
    }
    const db = await openSqlite(files[0]);
    let cols: string[] = [];
    let rows: unknown[][] = [];
    try {
      const res = db.exec(q);
      if (res.length) {
        cols = res[0].columns;
        rows = res[0].values.slice(0, p.limit + 1);
      }
    } catch (e) {
      throw xErr("QUERY_ERROR", `The query failed: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
    } finally {
      db.close();
    }
    const more = rows.length > p.limit;
    rows = rows.slice(0, p.limit);
    if (p.format === "csv") {
      return new TextOut(csvEncode([cols, ...rows], true), "query-result.csv", "text/csv", { rows: rows.length, truncated: more });
    }
    return {
      answer: `${rows.length} row(s)${more ? " (more rows exist, limit reached)" : ""}`,
      rowCount: rows.length,
      truncated: more ? "yes" : "no",
      columns: cols.join(", "),
      rows: rows.map((r) => Object.fromEntries(cols.map((c, idx) => [c, plainVal(r[idx])]))),
    };
  },

  "sql-create-table-ddl-builder": (p) => {
    const d = p.dialect;
    const name = String(p.table).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name)) {
      throw xErr("INVALID_NAME", "The table name must be letters, numbers and underscores, and not start with a number.");
    }
    const Q = p.quote ? (x: string) => qi(x, d) : (x: string) => x;
    const cols: string[] = [];
    const pks: string[] = [];
    const lns = linesOf(p.columns, 200);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 2 || !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(parts[0])) {
        throw xErr("INVALID_LINE", `Line ${i + 1} ('${lns[i].slice(0, 40)}') should look like: name | type | flags`);
      }
      const flags = (parts[2] ?? "").split(",").map((f) => f.trim().toLowerCase()).filter(Boolean);
      const typ = mapType(parts[1], d);
      const auto = flags.includes("auto");
      const litePk = auto && d === "sqlite";
      let sql = `  ${Q(parts[0])} `;
      if (auto && d === "postgres") sql += typ === "BIGINT" ? "BIGSERIAL" : "SERIAL";
      else if (litePk) sql += "INTEGER PRIMARY KEY AUTOINCREMENT";
      else sql += typ + (auto && d === "mysql" ? " AUTO_INCREMENT" : "");
      if (flags.includes("pk") && !litePk) pks.push(parts[0]);
      if ((flags.includes("notnull") || flags.includes("pk")) && !litePk) sql += " NOT NULL";
      if (flags.includes("unique")) sql += " UNIQUE";
      for (const f of flags) {
        if (f.startsWith("default=")) {
          const v = f.slice(8);
          if (["now", "current_timestamp"].includes(v.toLowerCase())) sql += " DEFAULT CURRENT_TIMESTAMP";
          else if (/^(-?\d+(\.\d+)?|true|false|null)$/i.test(v)) {
            sql += ` DEFAULT ${["true", "false", "null"].includes(v.toLowerCase()) ? v.toUpperCase() : v}`;
          } else sql += ` DEFAULT ${sqlq(v)}`;
        }
      }
      cols.push(sql);
    }
    if (!cols.length) throw xErr("EMPTY_INPUT", "Please add at least one column.");
    const body = [...cols, ...(pks.length ? [`  PRIMARY KEY (${pks.map(Q).join(", ")})`] : [])].join(",\n");
    const ddl = `CREATE TABLE ${Q(name)} (\n${body}\n)${d === "mysql" ? " ENGINE=InnoDB DEFAULT CHARSET=utf8mb4" : ""};`;
    return { answer: `CREATE TABLE with ${cols.length} column(s) for ${DIALECT_NAMES[d]}`, columns: cols.length, ddl };
  },

  "sqlite-table-exporter": async (p, files) => {
    const db = await openSqlite(files[0]);
    let names: string[];
    const t = String(p.table).trim();
    let cols: string[] = [];
    let rows: unknown[][] = [];
    try {
      names = sqliteTables(db);
      if (!t) {
        const list = names.map((n) => {
          const r = db.exec(`SELECT count(*) FROM ${qi(n, "sqlite")}`);
          return { table: n, rows: r.length ? Number(r[0].values[0][0]) : 0 };
        });
        return { answer: `${names.length} table(s) in this database`, tables: list };
      }
      if (!names.includes(t) && t !== "sqlite_master") {
        throw xErr("TABLE_NOT_FOUND", `There is no table named '${t.slice(0, 40)}'. Tables: ${names.slice(0, 20).join(", ") || "(none)"}.`);
      }
      const stmt = db.prepare(`SELECT * FROM ${qi(t, "sqlite")} LIMIT ?`);
      stmt.bind([p.limit]);
      cols = stmt.getColumnNames();
      while (stmt.step()) rows.push(stmt.get());
      stmt.free();
    } catch (e) {
      if (e instanceof Error && "code" in e) throw e;
      throw xErr("QUERY_ERROR", `The table could not be read: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
    } finally {
      db.close();
    }
    const meta = { table: t, rows: rows.length };
    if (p.format === "csv") return new TextOut(csvEncode([cols, ...rows], true), `${t}.csv`, "text/csv", meta);
    if (p.format === "json") {
      const jsonStr = JSON.stringify(rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, plainVal(r[i])]))), null, 2);
      return new FileOut(new Blob([jsonStr], { type: "application/json" }), `${t}.json`, meta);
    }
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(t.slice(0, 31));
    ws.addRow(cols);
    for (const r of rows) ws.addRow(r.map((v) => plainVal(v)));
    styleTableSheet(ws);
    const buf = await wb.xlsx.writeBuffer();
    return new FileOut(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${t}.xlsx`, meta);
  },

  "json-csv-to-sql-ddl-inserts": (p) => {
    const { cols, rows } = parseTableRows(p.data);
    if (rows.length > 20000 || cols.length > 200) throw xErr("TOO_MUCH_DATA", "Use up to 20,000 rows and 200 columns.");
    const d = p.dialect;
    const t = ident(p.table);
    const names = cols.map(ident);
    const types = cols.map((_, i) => inferColType(rows.map((r) => r[i])));
    const ddl = `CREATE TABLE ${qi(t, d)} (\n${names.map((n, i) => `  ${qi(n, d)} ${mapType(types[i], d)}`).join(",\n")}\n);`;
    const lit = (v: unknown, ty: string) => {
      if (v === null || v === undefined || v === "") return "NULL";
      if (ty === "int" || ty === "float") return String(v);
      if (ty === "bool") {
        const isT = String(v).toLowerCase() === "true";
        return d !== "sqlite" ? (isT ? "TRUE" : "FALSE") : isT ? "1" : "0";
      }
      return sqlq(v);
    };
    const head = `INSERT INTO ${qi(t, d)} (${names.map((n) => qi(n, d)).join(", ")}) VALUES\n`;
    const ins: string[] = [];
    for (let i = 0; i < rows.length; i += p.batch) {
      const chunk = rows.slice(i, i + p.batch);
      ins.push(`${head}${chunk.map((r) => `  (${r.map((v, j) => lit(v, types[j])).join(", ")})`).join(",\n")};`);
    }
    return {
      answer: `${cols.length} column(s), ${rows.length} row(s), ${ins.length} INSERT statement(s)`,
      columns: cols.length,
      rows: rows.length,
      inserts: ins.length,
      guessedTypes: names.map((column, i) => ({ column, type: types[i] })),
      sql: `${ddl}\n\n${ins.join("\n\n")}`,
    };
  },

  "sql-minifier-compressor": (p) => {
    const src = String(p.sql);
    const out = minifySql(src);
    return {
      answer: `${src.length} -> ${out.length} characters (${fN((1 - out.length / Math.max(1, src.length)) * 100, 0)}% smaller)`,
      beforeChars: src.length,
      afterChars: out.length,
      sql: out,
    };
  },

  "sql-ddl-to-mermaid-erd": (p) => {
    const sql = String(p.ddl).replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, " ");
    const tables: Record<string, { cols: [string, string, boolean][]; pk: Set<string> }> = {};
    const rels: [string, string, string][] = [];
    const rx = /create\s+table\s+(?:if\s+not\s+exists\s+)?([`"\[\]\w.]+)\s*\(/gi;
    let m: RegExpExecArray | null;
    while ((m = rx.exec(sql)) !== null) {
      let depth = 1;
      let i = m.index + m[0].length;
      while (i < sql.length && depth) {
        if (sql[i] === "(") depth++;
        else if (sql[i] === ")") depth--;
        i++;
      }
      const tname = m[1].replace(/[`"\[\]]/g, "").split(".").pop()!;
      const body = sql.slice(m.index + m[0].length, i - 1);
      const cols: [string, string, boolean][] = [];
      const pk = new Set<string>();
      for (const part of splitTop(body)) {
        const low = part.toLowerCase();
        const pm = /^(?:constraint\s+\S+\s+)?primary\s+key\s*\(([\s\S]*?)\)/i.exec(part);
        if (pm) {
          pm[1].split(",").forEach((c) => pk.add(c.replace(/[`"\s]/g, "")));
          continue;
        }
        const fm = /^(?:constraint\s+\S+\s+)?foreign\s+key\s*\(([\s\S]*?)\)\s*references\s+([`"\w.]+)/i.exec(part);
        if (fm) {
          const ref = fm[2].replace(/[`"]/g, "").split(".").pop()!;
          fm[1].split(",").forEach((c) => rels.push([tname, c.replace(/[`"\s]/g, ""), ref]));
          continue;
        }
        if (/^(unique|key|index|constraint|check|fulltext)\b/i.test(low)) continue;
        const cm = /^[`"]?(\w+)[`"]?\s+([A-Za-z]+)/.exec(part);
        if (!cm) continue;
        const cname = cm[1];
        const ctype = cm[2].toLowerCase();
        if (low.includes("primary key")) pk.add(cname);
        const rm = /references\s+([`"\w.]+)/i.exec(part);
        if (rm) rels.push([tname, cname, rm[1].replace(/[`"]/g, "").split(".").pop()!]);
        cols.push([cname, ctype, low.includes("unique")]);
      }
      tables[tname] = { cols, pk };
    }
    if (!Object.keys(tables).length) throw xErr("NO_TABLES", "No CREATE TABLE statements were found.");
    const out = ["erDiagram"];
    const fk = new Set(rels.map(([t, c]) => `${t}\0${c}`));
    for (const [t, { cols, pk }] of Object.entries(tables)) {
      out.push(`  ${t} {`);
      for (const [c, ty, uq] of cols) {
        const keys = [...(pk.has(c) ? ["PK"] : []), ...(fk.has(`${t}\0${c}`) ? ["FK"] : []), ...(uq ? ["UK"] : [])];
        out.push(`    ${ty.replace(/[^A-Za-z0-9_]/g, "") || "text"} ${c}${keys.length ? ` ${keys.join(",")}` : ""}`);
      }
      out.push("  }");
    }
    for (const [t, c, ref] of rels) out.push(`  ${ref} ||--o{ ${t} : "${c}"`);
    return {
      answer: `${Object.keys(tables).length} table(s), ${rels.length} relationship(s)`,
      tables: Object.keys(tables).length,
      relationships: rels.length,
      mermaid: out.join("\n"),
    };
  },

  "db-connection-string-builder-parser": (p) => {
    const pyQuote = (s: string) =>
      encodeURIComponent(s).replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    if (p.mode === "build") {
      const [scheme, dport] = SCHEMES[p.db];
      const host = String(p.host).trim();
      if (!host || /[\s/@]/.test(host)) throw xErr("INVALID_HOST", "Enter a host name like db.example.com (no spaces, slashes or @).");
      const port = p.port || dport;
      const cred = p.user ? `${pyQuote(p.user)}${p.password ? `:${pyQuote(p.password)}` : ""}@` : "";
      const masked = p.user ? `${pyQuote(p.user)}${p.password ? ":****" : ""}@` : "";
      const path = String(p.database).trim() ? `/${pyQuote(String(p.database).trim())}` : "";
      const q = String(p.params).trim() ? `?${String(p.params).trim().replace(/^\?+/, "")}` : "";
      return {
        answer: `${DBNAMES[p.db]} URI built`,
        uri: `${scheme}://${cred}${host}:${port}${path}${q}`,
        maskedUri: `${scheme}://${masked}${host}:${port}${path}${q}`,
        port,
        note: "Special characters in the user and password are percent-encoded.",
      };
    }
    const u = String(p.uri).trim();
    const m = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?/.exec(u);
    if (!m || !m[2]) throw xErr("INVALID_URI", "The URI should look like scheme://user:password@host:port/database.");
    const scheme = m[1].toLowerCase();
    const auth = m[2];
    const path = m[3] ?? "";
    const query = m[4] ?? "";
    const at = auth.lastIndexOf("@");
    const userinfo = at >= 0 ? auth.slice(0, at) : "";
    const hostport = at >= 0 ? auth.slice(at + 1) : auth;
    const hpColon = hostport.lastIndexOf(":");
    let hostname = hostport;
    let port: number | null = null;
    if (hpColon >= 0 && !hostport.endsWith("]")) {
      hostname = hostport.slice(0, hpColon);
      const pStr = hostport.slice(hpColon + 1);
      if (pStr) {
        if (!/^\d+$/.test(pStr)) throw xErr("INVALID_URI", "The port is not a valid number.");
        port = Number(pStr);
        if (port < 0 || port > 65535) throw xErr("INVALID_URI", "The port is not a valid number.");
      }
    }
    if (!hostname) throw xErr("INVALID_URI", "The URI should look like scheme://user:password@host:port/database.");
    const uColon = userinfo.indexOf(":");
    const username = uColon >= 0 ? userinfo.slice(0, uColon) : userinfo;
    const password = uColon >= 0 ? userinfo.slice(uColon + 1) : "";
    let base = scheme.split("+")[0];
    if (base === "postgres") base = "postgresql";
    const kind = ({ postgresql: "PostgreSQL", mysql: "MySQL", mongodb: "MongoDB", redis: "Redis", rediss: "Redis (TLS)" } as Record<string, string>)[base] ?? base;
    const masked = password ? u.replace(`:${password}@`, ":****@") : u;
    const options = query
      ? query
          .split("&")
          .filter(Boolean)
          .map((kv) => {
            const eq = kv.indexOf("=");
            const k = eq >= 0 ? kv.slice(0, eq) : kv;
            const v = eq >= 0 ? kv.slice(eq + 1) : "";
            return { key: decodeURIComponent(k.replace(/\+/g, " ")), value: decodeURIComponent(v.replace(/\+/g, " ")) };
          })
      : [];
    return {
      answer: `${kind} URI for host ${hostname}`,
      database: kind,
      scheme,
      host: hostname,
      port: port || "(default)",
      user: decodeURIComponent(username),
      passwordSet: password ? "yes" : "no",
      databaseName: decodeURIComponent(path.replace(/^\/+/, "")),
      maskedUri: masked,
      options,
    };
  },

  "sql-explain-plan-formatter": (p) => {
    const raw = String(p.plan).trim();
    interface PlanNode {
      depth: number;
      label: string;
      cost: number;
      rows: number | null;
      seq: boolean;
    }
    const nodes: PlanNode[] = [];
    const walkPg = (node: any, depth: number) => {
      const t = node["Node Type"] ?? "?";
      const rel = node["Relation Name"];
      nodes.push({
        depth,
        label: t + (rel ? ` on ${rel}` : ""),
        cost: Number(node["Total Cost"] ?? 0),
        rows: node["Plan Rows"] ?? null,
        seq: t === "Seq Scan",
      });
      for (const c of node.Plans ?? []) walkPg(c, depth + 1);
    };
    const walkMy = (node: any, depth: number) => {
      if (Array.isArray(node)) node.forEach((v) => walkMy(v, depth));
      else if (node && typeof node === "object") {
        if (node.table && typeof node.table === "object") {
          const t = node.table;
          nodes.push({
            depth,
            label: `${t.access_type ?? "?"} on ${t.table_name ?? "?"}`,
            cost: Number(t.cost_info?.read_cost ?? 0),
            rows: t.rows_examined_per_scan ?? null,
            seq: t.access_type === "ALL",
          });
        }
        for (const [k, v] of Object.entries(node)) {
          if (k !== "table") walkMy(v, depth + (v && typeof v === "object" ? 1 : 0));
        }
      }
    };
    if (raw.startsWith("[") || raw.startsWith("{")) {
      let d: any;
      try {
        d = JSON.parse(raw);
      } catch {
        throw xErr("INVALID_JSON", "The JSON plan could not be read.");
      }
      if (Array.isArray(d) && d.length) d = d[0];
      if (d && typeof d === "object" && "Plan" in d) walkPg(d.Plan, 0);
      else if (d && typeof d === "object" && "query_block" in d) walkMy(d.query_block, 0);
      else throw xErr("UNKNOWN_PLAN", "This JSON is not a PostgreSQL or MySQL EXPLAIN plan.");
    } else {
      for (const ln of raw.split("\n")) {
        const s = ln.trim();
        if (!s || /^(Filter|Index Cond|Hash Cond|Join Filter|Sort Key|Planning|Execution|Rows Removed|Recheck Cond|Sort Method|Buffers)/.test(s)) continue;
        const m = /cost=(\d+(?:\.\d+)?)(?:\.\.(\d+(?:\.\d+)?))?\s+rows=(\d+)/.exec(ln);
        if (!m && !ln.includes("->") && nodes.length) continue;
        const label = s.replace(/^[-> ]+/, "").replace(/\s*\((?:cost|actual)=.*$/, "");
        nodes.push({
          depth: ln.length - ln.replace(/^ +/, "").length,
          label,
          cost: m ? Number(m[2] ?? m[1]) : 0.0,
          rows: m ? Number(m[3]) : null,
          seq: /seq scan|full table scan|table scan/i.test(ln),
        });
      }
      const ds = Array.from(new Set(nodes.map((n) => n.depth))).sort((a, b) => a - b);
      nodes.forEach((n) => {
        n.depth = ds.indexOf(n.depth);
      });
    }
    if (!nodes.length) throw xErr("NO_PLAN", "No plan steps were found. Paste the output of EXPLAIN.");
    const tree = nodes
      .map(
        (n) =>
          `${"  ".repeat(n.depth)}${n.depth ? "-> " : ""}${n.label}${n.rows !== null ? `  [cost ${gFmt(n.cost)}, rows ${n.rows}]` : ""}${n.seq ? "  <-- sequential scan" : ""}${n.cost > p.cost_limit ? "  <-- costly" : ""}`,
      )
      .join("\n");
    const flags = nodes
      .filter((n) => n.seq || n.cost > p.cost_limit)
      .map((n) => ({ step: n.label, problem: n.seq ? "sequential scan" : "high cost", cost: n.cost }));
    const seqCount = nodes.filter((n) => n.seq).length;
    const costlyCount = nodes.filter((n) => n.cost > p.cost_limit).length;
    return {
      answer: `${nodes.length} step(s), ${seqCount} sequential scan(s), ${costlyCount} costly step(s)`,
      steps: nodes.length,
      sequentialScans: seqCount,
      highestCost: Math.max(...nodes.map((n) => n.cost)),
      flags,
      tree,
    };
  },

  "redis-memory-ttl-estimator": (p) => {
    const { keys: k, key_bytes: kb, value_bytes: vb, elements: el, type: t } = p;
    const keyCost = kb + 16 + 56 + (p.ttl ? 32 : 0);
    let val: number;
    if (t === "string") val = vb + 16;
    else if (t === "hash" || t === "set") val = el > 128 ? 64 + el * (vb + 32) : 40 + el * (vb + 4);
    else if (t === "zset") val = el > 128 ? 64 + el * (vb + 48) : 48 + el * (vb + 12);
    else val = 48 + el * (vb + 11);
    const per = keyCost + val;
    const total = per * k;
    const d: Record<string, unknown> = {
      answer: `About ${humanBytes(total)} for ${k.toLocaleString("en-US")} ${t} key(s)`,
      bytesPerKey: rInt(per),
      totalBytes: rInt(total),
      totalHuman: humanBytes(total),
      withFragmentation1_5x: humanBytes(total * 1.5),
      note: "Estimates only. Real use depends on encoding (listpack, hashtable), allocator and Redis version. Measure with MEMORY USAGE on real keys.",
    };
    if (p.ttl) {
      d.keysExpiringPerSecond = rPy(k / p.ttl, 2);
      d.fullTurnover = p.ttl >= 60 ? `${Math.floor(p.ttl / 3600)}h ${Math.floor((p.ttl % 3600) / 60)}m` : `${p.ttl}s`;
    }
    return d;
  },

  "mongodb-query-aggregation-builder": (p) => {
    const coll = String(p.collection).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_.]{0,60}$/.test(coll)) throw xErr("INVALID_NAME", "The collection name should be letters, numbers, underscores or dots.");
    const rawFlt = String(p.filter ?? "").trim();
    let flt: Record<string, unknown> = {};
    if (rawFlt) {
      try {
        flt = JSON.parse(rawFlt);
      } catch {
        throw xErr("INVALID_JSON", 'The filter is not valid JSON. Use double quotes, like {"status": "active"}.');
      }
    }
    if (!flt || typeof flt !== "object" || Array.isArray(flt)) throw xErr("INVALID_JSON", "The filter must be a JSON object.");
    let sort: Record<string, number> | null = null;
    if (String(p.sort).trim()) {
      const m = /^\s*([\w.$]+)\s*:\s*(-?1)\s*$/.exec(String(p.sort));
      if (!m) throw xErr("INVALID_SORT", "Sort should look like total:-1 (1 = ascending, -1 = descending).");
      sort = { [m[1]]: Number(m[2]) };
    }
    const pyJson = (v: unknown): string => {
      if (v === null || typeof v !== "object") return JSON.stringify(v);
      if (Array.isArray(v)) return `[${v.map(pyJson).join(", ")}]`;
      return `{${Object.entries(v as Record<string, unknown>).map(([k, val]) => `${JSON.stringify(k)}: ${pyJson(val)}`).join(", ")}}`;
    };
    if (p.mode === "find") {
      const proj = Object.fromEntries(String(p.projection).split(",").map((c) => c.trim()).filter(Boolean).map((c) => [c, 1]));
      const cmd =
        `db.${coll}.find(${pyJson(flt)}${Object.keys(proj).length ? `, ${pyJson(proj)}` : ""})` +
        `${sort ? `.sort(${pyJson(sort)})` : ""}${p.limit ? `.limit(${p.limit})` : ""}`;
      return { answer: "find() query built", filter: JSON.stringify(flt, null, 2), mongosh: cmd };
    }
    const pipe: Record<string, unknown>[] = [];
    if (Object.keys(flt).length) pipe.push({ $match: flt });
    if (String(p.group_by).trim()) {
      const g: Record<string, unknown> = { _id: `$${String(p.group_by).trim()}`, count: { $sum: 1 } };
      if (String(p.sum_field).trim()) g.total = { $sum: `$${String(p.sum_field).trim()}` };
      pipe.push({ $group: g });
    }
    if (sort) pipe.push({ $sort: sort });
    if (p.limit) pipe.push({ $limit: p.limit });
    if (!pipe.length) throw xErr("EMPTY_PIPELINE", "Add a filter, a group field or a sort.");
    return {
      answer: `Pipeline with ${pipe.length} stage(s): ${pipe.map((s) => Object.keys(s)[0]).join(", ")}`,
      stages: pipe.length,
      pipelineJson: JSON.stringify(pipe, null, 2),
      mongosh: `db.${coll}.aggregate(${pyJson(pipe)})`,
    };
  },

  "sqlite-schema-diff-comparator": async (p, files) => {
    const readSchema = async (file: File) => {
      const db = await openSqlite(file);
      const sch: Record<string, { cols: Record<string, [string, boolean, unknown]>; idx: Record<string, [boolean, string[]]> }> = {};
      try {
        for (const t of sqliteTables(db)) {
          const cols: Record<string, [string, boolean, unknown]> = {};
          const ti = db.exec(`PRAGMA table_info(${qi(t, "sqlite")})`);
          if (ti.length) {
            for (const r of ti[0].values) cols[String(r[1])] = [String(r[2] ?? ""), Boolean(r[3]), r[5]];
          }
          const idx: Record<string, [boolean, string[]]> = {};
          const il = db.exec(`PRAGMA index_list(${qi(t, "sqlite")})`);
          if (il.length) {
            for (const r of il[0].values) {
              const iname = String(r[1]);
              const ii = db.exec(`PRAGMA index_info(${qi(iname, "sqlite")})`);
              const icols = ii.length ? ii[0].values.map((c) => String(c[2])) : [];
              idx[iname] = [Boolean(r[2]), icols];
            }
          }
          sch[t] = { cols, idx };
        }
      } finally {
        db.close();
      }
      return sch;
    };
    const a = await readSchema(files[0]);
    const b = await readSchema(files[1]);
    const diffs: { change: string; table: string; detail: string }[] = [];
    for (const t of Array.from(new Set([...Object.keys(a), ...Object.keys(b)])).sort()) {
      if (!(t in b)) diffs.push({ change: "table removed", table: t, detail: `${Object.keys(a[t].cols).length} column(s)` });
      else if (!(t in a)) diffs.push({ change: "table added", table: t, detail: `${Object.keys(b[t].cols).length} column(s)` });
      else {
        const ca = a[t].cols;
        const cb = b[t].cols;
        const ia = a[t].idx;
        const ib = b[t].idx;
        for (const c of Array.from(new Set([...Object.keys(ca), ...Object.keys(cb)])).sort()) {
          if (!(c in cb)) diffs.push({ change: "column removed", table: t, detail: `${c} ${ca[c][0]}` });
          else if (!(c in ca)) diffs.push({ change: "column added", table: t, detail: `${c} ${cb[c][0]}` });
          else if (ca[c][0] !== cb[c][0] || ca[c][1] !== cb[c][1] || ca[c][2] !== cb[c][2]) {
            diffs.push({
              change: "column changed",
              table: t,
              detail: `${c}: ${ca[c][0]}${ca[c][1] ? " NOT NULL" : ""} -> ${cb[c][0]}${cb[c][1] ? " NOT NULL" : ""}`,
            });
          }
        }
        for (const i of Array.from(new Set([...Object.keys(ia), ...Object.keys(ib)])).sort()) {
          if (!(i in ib)) diffs.push({ change: "index removed", table: t, detail: `${i} (${ia[i][1].join(", ")})` });
          else if (!(i in ia)) diffs.push({ change: "index added", table: t, detail: `${i} (${ib[i][1].join(", ")})` });
          else if (ia[i][0] !== ib[i][0] || ia[i][1].join(",") !== ib[i][1].join(",")) {
            diffs.push({ change: "index changed", table: t, detail: i });
          }
        }
        if (JSON.stringify(ca) === JSON.stringify(cb) && JSON.stringify(ia) === JSON.stringify(ib) && p.show_same) {
          diffs.push({ change: "identical", table: t, detail: `${Object.keys(ca).length} column(s)` });
        }
      }
    }
    const real = diffs.filter((d) => d.change !== "identical");
    return {
      answer: !real.length ? "The two schemas are identical" : `${real.length} difference(s) found`,
      differences: real.length,
      tablesOld: Object.keys(a).length,
      tablesNew: Object.keys(b).length,
      changes: diffs,
    };
  },

  "sql-mock-seed-data-generator": (p) => {
    const rng = new Rng(new PyRandom(p.seed), false);
    const cols: [string, string][] = [];
    const lns = linesOf(p.columns, 50);
    for (let i = 0; i < lns.length; i++) {
      const colon = lns[i].indexOf(":");
      const n = (colon >= 0 ? lns[i].slice(0, colon) : lns[i]).trim();
      const t = (colon >= 0 ? lns[i].slice(colon + 1) : "").trim().toLowerCase() || "text";
      if (!MOCK_TYPES.has(t) || !/^[A-Za-z_]\w{0,62}$/.test(n)) {
        throw xErr("INVALID_LINE", `Line ${i + 1} ('${lns[i].slice(0, 40)}') should be name:type with a known type.`);
      }
      cols.push([n, t]);
    }
    if (!cols.length) throw xErr("EMPTY_INPUT", "Please add at least one column.");
    const d = p.dialect;
    const rows: string[] = [];
    for (let r = 1; r <= p.rows; r++) {
      const first = rng.choice(FIRST_NAMES);
      const last = rng.choice(LAST_NAMES);
      const vals = cols.map(([, t]) => {
        if (t === "id") return String(r);
        if (t === "int") return String(rng.randint(1, 10000));
        if (t === "name") return sqlq(`${first} ${last}`);
        if (t === "email") return sqlq(`${first}.${last}${rng.randint(1, 99)}@example.com`.toLowerCase());
        if (t === "uuid") return sqlq(formatUuidV4(rng.getrandbits(128)));
        if (t === "date") return sqlq(iso(addDays({ y: 2024, m: 1, d: 1 }, rng.randint(0, 1000))));
        if (t === "price") return fN(rng.randint(100, 99999) / 100, 2);
        if (t === "bool") return d !== "sqlite" ? (rng.random() < 0.5 ? "TRUE" : "FALSE") : String(rng.randint(0, 1));
        if (t === "word") return sqlq(rng.choice(MOCK_WORDS));
        return sqlq(Array.from({ length: 4 }, () => rng.choice(MOCK_WORDS)).join(" "));
      });
      rows.push(`  (${vals.join(", ")})`);
    }
    const sql = `INSERT INTO ${qi(String(p.table).trim() || "data", d)} (${cols.map(([n]) => qi(n, d)).join(", ")}) VALUES\n${rows.join(",\n")};`;
    return { answer: `${p.rows} row(s) with seed ${p.seed}`, rows: p.rows, sql };
  },

  "sql-dialect-converter": (p) => {
    const src = p.from;
    const dst = p.to;
    let s = String(p.sql);
    const notes: string[] = [];
    if (src === dst) {
      notes.push("Source and target are the same, nothing to convert.");
    } else if (src === "mysql") {
      s = s.replace(/`/g, '"');
      s = s.replace(/\)\s*ENGINE\s*=\s*\w+[^;]*/gi, ")");
      s = s.replace(/\s+unsigned\b/gi, "");
      s = s.replace(/\btinyint\(1\)/gi, dst === "postgres" ? "BOOLEAN" : "INTEGER");
      s = s.replace(/\bdatetime\b/gi, dst === "postgres" ? "TIMESTAMP" : "TEXT");
      s = s.replace(/\b(?:longtext|mediumtext)\b/gi, "TEXT");
      s = s.replace(/\bdouble\b/gi, dst === "postgres" ? "DOUBLE PRECISION" : "REAL");
      if (dst === "postgres") {
        s = s.replace(/\bbigint(?:\(\d+\))?\s+(?:not null\s+)?auto_increment/gi, "BIGSERIAL");
        s = s.replace(/\bint(?:eger)?(?:\(\d+\))?\s+(?:not null\s+)?auto_increment/gi, "SERIAL");
      } else {
        s = s.replace(/\b(?:int|integer|bigint)(?:\(\d+\))?\s+(?:not null\s+)?auto_increment(?:\s+primary key)?/gi, "INTEGER PRIMARY KEY AUTOINCREMENT");
      }
      s = s.replace(/\bLIMIT\s+(\d+)\s*,\s*(\d+)/gi, "LIMIT $2 OFFSET $1");
      s = s.replace(/\bIFNULL\(/gi, "COALESCE(");
      notes.push("Check ENGINE, charset and unsigned handling by hand.");
    } else if (src === "postgres") {
      s = s.replace(/\bBIGSERIAL\b/gi, dst === "mysql" ? "BIGINT AUTO_INCREMENT" : "INTEGER PRIMARY KEY AUTOINCREMENT");
      s = s.replace(/\bSERIAL\b/gi, dst === "mysql" ? "INT AUTO_INCREMENT" : "INTEGER PRIMARY KEY AUTOINCREMENT");
      s = s.replace(/\bBOOLEAN\b/gi, dst === "mysql" ? "TINYINT(1)" : "INTEGER");
      s = s.replace(/\bTIMESTAMP(?:TZ)?\b/gi, dst === "mysql" ? "DATETIME" : "TEXT");
      s = s.replace(/\bJSONB\b/gi, dst === "mysql" ? "JSON" : "TEXT");
      s = s.replace(/\bUUID\b/gi, dst === "mysql" ? "CHAR(36)" : "TEXT");
      s = s.replace(/\bBYTEA\b/gi, "BLOB");
      s = s.replace(/\bDOUBLE PRECISION\b/gi, dst === "mysql" ? "DOUBLE" : "REAL");
      if (dst === "mysql") {
        s = s.replace(/\bLIMIT\s+(\d+)\s+OFFSET\s+(\d+)/gi, "LIMIT $2, $1").replace(/"/g, "`");
      }
      s = s.replace(/::\w+(?:\(\d+\))?/g, "");
      s = s.replace(/\bILIKE\b/gi, "LIKE");
      if (dst === "sqlite") s = s.replace(/\bnow\(\)/gi, "CURRENT_TIMESTAMP");
      notes.push("Casts (::type) were removed. Check arrays, JSONB operators and ILIKE by hand.");
    } else {
      s = s.replace(/\bINTEGER PRIMARY KEY AUTOINCREMENT\b/gi, dst === "postgres" ? "SERIAL PRIMARY KEY" : "INT AUTO_INCREMENT PRIMARY KEY");
      s = s.replace(/\bREAL\b/gi, dst === "postgres" ? "DOUBLE PRECISION" : "DOUBLE");
      if (dst === "mysql") s = s.replace(/"/g, "`");
      notes.push("SQLite types are loose. Check the converted column types.");
    }
    return {
      answer: `${DIALECT_NAMES[src]} -> ${DIALECT_NAMES[dst]}`,
      changed: s !== p.sql ? "yes" : "no",
      notes: notes.join("\n"),
      sql: s,
    };
  },

  "sql-index-advisor-checker": (p) => {
    const existing: Record<string, string[][]> = {};
    for (const m of String(p.ddl).matchAll(/create\s+(?:unique\s+)?index\s+\S+\s+on\s+([\w."`]+)\s*\(([\s\S]*?)\)/gi)) {
      const tname = m[1].replace(/[`"]/g, "");
      const cols = m[2].split(",").map((c) => c.trim().replace(/\s+(asc|desc)$/i, "").replace(/[`"\s]/g, ""));
      (existing[tname] ??= []).push(cols);
    }
    const qs = String(p.queries).split(/;\s*/).map((q) => q.trim()).filter(Boolean);
    if (!qs.length) throw xErr("EMPTY_INPUT", "Please paste at least one query.");
    const stop = new Set(["on", "where", "join", "left", "right", "inner", "outer", "order", "group", "limit", "using", "set", "and", "or"]);
    const sugg: Record<string, Set<string>> = {};
    for (const q of qs) {
      const q1 = q.replace(/\s+/g, " ");
      const aliases: Record<string, string> = {};
      let first: string | null = null;
      for (const m of q1.matchAll(/\b(?:from|join)\s+([\w.]+)(?:\s+(?:as\s+)?(\w+))?/gi)) {
        const tblName = m[1].split(".").pop()!;
        const al = m[2] && !stop.has(m[2].toLowerCase()) ? m[2] : null;
        aliases[(al ?? tblName).toLowerCase()] = tblName;
        aliases[tblName.toLowerCase()] = tblName;
        if (first === null) first = tblName;
      }
      const tbl = (a?: string) => (a ? aliases[a.toLowerCase()] : first);
      const eq: Record<string, string[]> = {};
      const rng: Record<string, string[]> = {};
      const order: Record<string, string[]> = {};
      const wm = /\bwhere\b([\s\S]*?)(?=\bgroup by\b|\border by\b|\blimit\b|$)/i.exec(q1);
      if (wm) {
        for (const m of wm[1].matchAll(/(?:(\w+)\.)?(\w+)\s*(<>|!=|>=|<=|=|>|<|\blike\b|\bin\b|\bbetween\b)/gi)) {
          const t = tbl(m[1]);
          if (t && !["and", "or", "not"].includes(m[2].toLowerCase())) {
            const dest = m[3] === "=" || m[3].toLowerCase() === "in" ? eq : rng;
            dest[t] ??= [];
            if (!dest[t].includes(m[2])) dest[t].push(m[2]);
          }
        }
      }
      for (const m of q1.matchAll(/\bon\s+(?:(\w+)\.)?(\w+)\s*=\s*(?:(\w+)\.)?(\w+)/gi)) {
        for (const [a, c] of [
          [m[1], m[2]],
          [m[3], m[4]],
        ]) {
          const t = tbl(a);
          if (t) {
            eq[t] ??= [];
            if (!eq[t].includes(c)) eq[t].push(c);
          }
        }
      }
      const om = /\border by\b([\s\S]*?)(?=\blimit\b|$)/i.exec(q1);
      if (om) {
        for (const part of om[1].split(",")) {
          const mm = /^\s*(?:(\w+)\.)?(\w+)/.exec(part);
          const t = mm ? tbl(mm[1]) : null;
          if (t && mm) (order[t] ??= []).push(mm[2]);
        }
      }
      for (const t of new Set([...Object.keys(eq), ...Object.keys(rng), ...Object.keys(order)])) {
        const cols = [...(eq[t] ?? [])];
        for (const c of [...(rng[t] ?? []).slice(0, 1), ...(order[t] ?? [])]) {
          if (!cols.includes(c)) cols.push(c);
        }
        if (cols.length) (sugg[t] ??= new Set()).add(cols.slice(0, 4).join("\0"));
      }
    }
    const rows: { table: string; suggestedIndex: string; status: string }[] = [];
    for (const t of Object.keys(sugg).sort()) {
      for (const key of Array.from(sugg[t]).sort()) {
        const cols = key.split("\0");
        const covered = (existing[t] ?? []).some((e) => cols.every((c, idx) => e[idx] === c));
        rows.push({
          table: t,
          suggestedIndex: `CREATE INDEX idx_${t}_${cols.join("_")} ON ${t} (${cols.join(", ")});`,
          status: covered ? "already covered by an existing index" : "suggested",
        });
      }
    }
    const newCount = rows.filter((r) => r.status === "suggested").length;
    return {
      answer: `${newCount} new index suggestion(s) from ${qs.length} query(ies)`,
      queries: qs.length,
      suggestions: rows,
      note: "Rules of thumb only. Test with EXPLAIN on real data, because every index slows writes and uses disk.",
    };
  },

  "sql-in-clause-list-formatter": (p) => {
    let items: string[] = [];
    for (const ln of String(p.items).split("\n")) {
      const parts = ln.includes(",") && !ln.includes("'") && !ln.includes('"') ? ln.split(",") : [ln];
      for (const raw of parts) {
        let x = raw.trim();
        if ((x[0] === "'" || x[0] === '"') && x[x.length - 1] === x[0] && x.length > 1) x = x.slice(1, -1);
        if (x) items.push(x);
      }
    }
    if (!items.length) throw xErr("EMPTY_INPUT", "Please add at least one item.");
    if (items.length > 50000) throw xErr("TOO_MANY_LINES", "Use up to 50,000 items.");
    const n0 = items.length;
    if (p.dedupe) items = Array.from(new Set(items));
    const lits = items.map((x) => {
      const isNum = /^-?\d+(\.\d+)?$/.test(x);
      if (p.quote === "never" || (p.quote === "auto" && isNum)) {
        if (!/^[\w.-]+$/.test(x)) throw xErr("UNSAFE_UNQUOTED", `'${x.slice(0, 20)}' needs quotes. Choose a quoting mode that quotes text.`);
        return x;
      }
      return `'${x.replace(/'/g, "''")}'`;
    });
    const chunks: string[][] = [];
    if (p.chunk) {
      for (let i = 0; i < lits.length; i += p.chunk) chunks.push(lits.slice(i, i + p.chunk));
    } else {
      chunks.push(lits);
    }
    const col = String(p.column).trim() || "id";
    let sql: string;
    if (p.style === "in") sql = `WHERE ${chunks.map((c) => `${col} IN (${c.join(", ")})`).join("\n   OR ")}`;
    else if (p.style === "values") sql = `VALUES\n${chunks.flatMap((c) => c.map((v) => `  (${v})`)).join(",\n")}`;
    else sql = chunks.map((c) => `(${c.join(", ")})`).join(",\n");
    return {
      answer: `${items.length} item(s) in ${chunks.length} list(s)`,
      items: items.length,
      duplicatesRemoved: n0 - items.length,
      lists: chunks.length,
      sql,
    };
  },

  "db-backup-restore-command-builder": (p) => {
    for (const k of ["host", "user", "database", "file"] as const) {
      const v = String(p[k]).trim();
      if (!v || !/^[A-Za-z0-9_.-]+$/.test(v)) {
        throw xErr("INVALID_NAME", `${k[0].toUpperCase()}${k.slice(1)} may only contain letters, numbers, dots, dashes and underscores.`);
      }
    }
    const h = String(p.host).trim();
    const u = String(p.user).trim();
    const d = String(p.database).trim();
    const f = String(p.file).trim();
    const so = p.schema_only;
    let bk: string;
    let rs: string;
    let env: string;
    if (p.db === "postgres") {
      const port = p.port || 5432;
      if (p.format === "custom") {
        bk = `pg_dump -h ${h} -p ${port} -U ${u} -Fc${so ? " --schema-only" : ""} -f ${f}.dump ${d}`;
        rs = `pg_restore -h ${h} -p ${port} -U ${u} -d ${d} --clean --if-exists ${f}.dump`;
      } else {
        bk = `pg_dump -h ${h} -p ${port} -U ${u}${so ? " --schema-only" : ""} -f ${f}.sql ${d}`;
        rs = `psql -h ${h} -p ${port} -U ${u} -d ${d} -f ${f}.sql`;
      }
      env = "Set PGPASSWORD or use ~/.pgpass so the password is not typed in the command.";
    } else if (p.db === "mysql") {
      const port = p.port || 3306;
      const base = `mysqldump -h ${h} -P ${port} -u ${u} -p --single-transaction --routines${so ? " --no-data" : ""} ${d}`;
      bk = base + (p.format === "custom" ? ` | gzip > ${f}.sql.gz` : ` > ${f}.sql`);
      rs = `${p.format === "custom" ? `gunzip < ${f}.sql.gz | ` : ""}mysql -h ${h} -P ${port} -u ${u} -p ${d}${p.format === "custom" ? "" : ` < ${f}.sql`}`;
      env = "-p asks for the password. Do not write it in the command.";
    } else {
      const port = p.port || 27017;
      bk = `mongodump --host ${h} --port ${port} -u ${u} --authenticationDatabase admin --db ${d}${p.format === "custom" ? ` --archive=${f}.gz --gzip` : ` --out ${f}`}`;
      rs = `mongorestore --host ${h} --port ${port} -u ${u} --authenticationDatabase admin ${p.format === "custom" ? `--archive=${f}.gz --gzip --drop` : `--drop ${f}`}`;
      env = "The Mongo tools prompt for the password. Do not write it in the command.";
    }
    return {
      answer: `Backup and restore commands for ${d}`,
      backup: bk,
      restore: rs,
      passwordNote: env,
      tip: "Test a restore on a spare server before you rely on a backup.",
    };
  },

  "database-storage-size-estimator": (p) => {
    const sizes: Record<string, number> = {};
    const lns = linesOf(p.columns, 300);
    for (let i = 0; i < lns.length; i++) {
      const m = /^(\S+)\s+([\s\S]+)$/.exec(lns[i].trim());
      if (!m) throw xErr("INVALID_LINE", `Line ${i + 1} ('${lns[i].slice(0, 40)}') should look like: name type`);
      sizes[m[1]] = colSize(m[2]);
    }
    if (!Object.keys(sizes).length) throw xErr("EMPTY_INPUT", "Please add at least one column.");
    const rows = p.rows_million * 1e6;
    const rowB = Object.values(sizes).reduce((a, b) => a + b, 0) + p.overhead;
    const table = (rows * rowB) / (p.fill / 100);
    const idxRows: { index: string; size: string }[] = [];
    let totalIdx = 0;
    for (const ln of linesOf(p.indexes, 50)) {
      const cs = ln.split(/[,\s]+/).map((c) => c.trim()).filter(Boolean);
      for (const c of cs) {
        if (!(c in sizes)) throw xErr("UNKNOWN_COLUMN", `Index column '${c.slice(0, 30)}' is not in your column list.`);
      }
      const ib = (rows * (cs.reduce((a, c) => a + sizes[c], 0) + 12)) / 0.7;
      totalIdx += ib;
      idxRows.push({ index: cs.join(", "), size: humanBytes(ib) });
    }
    return {
      answer: `About ${humanBytes(table + totalIdx)} for ${gFmt(p.rows_million)} million rows`,
      bytesPerRow: rPy(rowB, 1),
      tableSize: humanBytes(table),
      indexSize: humanBytes(totalIdx),
      totalSize: humanBytes(table + totalIdx),
      totalBytes: rInt(table + totalIdx),
      indexes: idxRows,
      note: "Planning estimate. Real size depends on the engine, compression, TOAST and bloat. Add room for backups and growth.",
    };
  },

  "jsonb-path-query-tester": (p) => {
    let data: unknown;
    try {
      data = JSON.parse(p.json);
    } catch {
      throw xErr("INVALID_JSON", "The JSON could not be read. Check commas, quotes and brackets.");
    }
    const res = jpEval(jpTokens(p.path), data);
    return {
      answer: `${res.length} match(es) for ${String(p.path).trim()}`,
      matches: res.length,
      firstMatch: res.length ? JSON.stringify(res[0]) : "(none)",
      results: JSON.stringify(res, null, 2),
    };
  },

  "sql-insert-to-json-csv-converter": (p) => {
    const src = String(p.sql);
    const headRx = /insert\s+(?:ignore\s+)?into\s+([\w.`"]+)\s*(?:\(([^)]*)\))?\s*values\s*/gi;
    const heads = Array.from(src.matchAll(headRx));
    if (!heads.length) throw xErr("NO_INSERTS", "No INSERT ... VALUES statements were found.");
    const rows: Record<string, unknown>[] = [];
    const colsAll: string[] = [];
    const tables = new Set<string>();
    for (const hm of heads) {
      tables.add(hm[1].replace(/[`"]/g, ""));
      const cols = hm[2] ? hm[2].split(",").map((c) => c.replace(/[`"\s]/g, "")) : null;
      let i = hm.index! + hm[0].length;
      const n = src.length;
      while (i < n) {
        while (i < n && " \t\r\n,".includes(src[i])) i++;
        if (i >= n || src[i] !== "(") break;
        let j = i + 1;
        let depth = 1;
        let q = false;
        while (j < n && depth) {
          const ch = src[j];
          if (q) {
            if (ch === "'" && j + 1 < n && src[j + 1] === "'") j++;
            else if (ch === "'") q = false;
          } else if (ch === "'") q = true;
          else if (ch === "(") depth++;
          else if (ch === ")") depth--;
          j++;
        }
        if (depth) throw xErr("INVALID_SQL", "A bracket is not closed in the VALUES list.");
        const vals = tokValues(src.slice(i + 1, j - 1));
        const names = cols ?? vals.map((_, k) => `col${k + 1}`);
        if (vals.length !== names.length) throw xErr("COLUMN_MISMATCH", `A row has ${vals.length} value(s) but ${names.length} column(s).`);
        rows.push(Object.fromEntries(names.map((nm, k) => [nm, vals[k]])));
        for (const c of names) {
          if (!colsAll.includes(c)) colsAll.push(c);
        }
        i = j;
        if (rows.length > 50000) throw xErr("TOO_MANY_LINES", "More than 50,000 rows.");
      }
    }
    if (!rows.length) throw xErr("NO_INSERTS", "No rows were found after VALUES.");
    let out: string;
    if (p.format === "csv") {
      out = csvEncode([colsAll, ...rows.map((r) => colsAll.map((c) => (r[c] === null || r[c] === undefined ? "" : r[c])))]);
    } else {
      out = JSON.stringify(rows, null, 2);
    }
    return {
      answer: `${rows.length} row(s) from ${tables.size} table(s)`,
      rows: rows.length,
      tables: Array.from(tables).sort().join(", "),
      columns: colsAll.join(", "),
      output: out,
    };
  },

  "sql-static-safety-lint-checker": (p) => {
    const sql = String(p.sql).replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, " ");
    const LINT: [RegExp, "high" | "medium" | "low", string | null][] = [
      [/\bdelete\s+from\s+[\w.`"]+\s*(?=;|$)/gi, "high", "DELETE without WHERE removes every row."],
      [/\bupdate\s+[\w.`"]+\s+set\s+(?:(?!\bwhere\b|;).)*(?=;|$)/gi, "high", "UPDATE without WHERE changes every row."],
      [/\bdrop\s+(table|database|schema|index|view)\b/gi, "high", "DROP permanently removes an object."],
      [/\btruncate\b/gi, "high", "TRUNCATE empties a table and cannot be rolled back in some databases."],
      [/'\s*\+\s*\w+|"\s*\+\s*\w+|\$\{[^}]+\}|'\s*\.\s*\$\w+|\|\|\s*\w+\s*\|\|/gi, "high", "Text is being joined into the query. This can allow SQL injection. Use parameters."],
      [/\bor\s+1\s*=\s*1\b|\bor\s+'1'\s*=\s*'1'/gi, "high", "OR 1=1 always matches every row and is a common injection pattern."],
      [/\bgrant\s+all\b/gi, "medium", "GRANT ALL gives too many privileges."],
      [/\bselect\s+(distinct\s+)?\*/gi, "medium", "SELECT * reads every column. List the columns you need."],
      [/\blike\s+'%[^']*'/gi, "medium", "A LIKE that starts with % cannot use a normal index."],
      [/\bnot\s+in\s*\(\s*select/gi, "medium", "NOT IN with a subquery returns nothing if the subquery has a NULL. Use NOT EXISTS."],
      [/\bselect\b[^;]*?\bfrom\b[^;]*?(?=;|$)/gi, "low", null],
      [/\border\s+by\s+rand(om)?\(\)/gi, "low", "ORDER BY RANDOM sorts the whole table and is slow on big tables."],
      [/\binsert\s+into\s+[\w.`"]+\s+values\b/gi, "low", "INSERT without a column list breaks when the table changes."],
    ];
    const lineAt = (idx: number) => (sql.slice(0, idx).match(/\n/g) ?? []).length + 1;
    const found: { line: number; severity: "high" | "medium" | "low"; problem: string; snippet: string }[] = [];
    for (const [rx, sev, msg] of LINT) {
      if (msg === null) {
        for (const st of sql.matchAll(/\bselect\b[^;]*/gi)) {
          const body = st[0];
          if (/\bfrom\b/i.test(body) && !/\b(where|limit|top|fetch|group\s+by|join)\b/i.test(body)) {
            found.push({
              line: lineAt(st.index!),
              severity: "low",
              problem: "No WHERE or LIMIT: this may read the whole table.",
              snippet: body.replace(/\s+/g, " ").slice(0, 60),
            });
          }
        }
        continue;
      }
      for (const m of sql.matchAll(rx)) {
        found.push({
          line: lineAt(m.index!),
          severity: sev,
          problem: msg,
          snippet: m[0].replace(/\s+/g, " ").slice(0, 60),
        });
      }
    }
    const rank = { high: 0, medium: 1, low: 2 };
    found.sort((a, b) => rank[a.severity] - rank[b.severity] || a.line - b.line);
    const c = {
      high: found.filter((r) => r.severity === "high").length,
      medium: found.filter((r) => r.severity === "medium").length,
      low: found.filter((r) => r.severity === "low").length,
    };
    return {
      answer: !found.length ? "No risky patterns found" : `${found.length} issue(s): ${c.high} high, ${c.medium} medium, ${c.low} low`,
      high: c.high,
      medium: c.medium,
      low: c.low,
      issues: found,
      note: "A pattern check only. It cannot know your data or prove a query is safe.",
    };
  },
});
