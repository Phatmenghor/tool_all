"""Category 32: Database Tools (cat_db). 20 tools on the standard library (sqlite3, csv, json, re) and openpyxl; no network access at all.
SQLite uploads are copied into a TemporaryDirectory and opened read-only with PRAGMA query_only = ON (no ATTACH, no load_extension, row cap 1,000)."""
from __future__ import annotations

import csv
import io
import json
import os
import random
import re
import sqlite3
import tempfile
from datetime import date, timedelta
from urllib.parse import parse_qsl, quote, unquote, urlsplit

from . import xkit
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "db"
xkit.group_limits(CAT, {
    "sqlite": "Upload a .sqlite, .sqlite3 or .db file. It is opened read-only in a temporary folder and deleted afterwards. Only SELECT, WITH and EXPLAIN are allowed and at most 1,000 rows are returned.",
    "sql": "Paste up to a few hundred kilobytes of SQL or data. The tool only reads what you paste and never connects to a database. Check the result on a test database before you use it for real.",
    "design": "Enter plain numbers and names. Sizes and memory use are estimates for planning and real databases will differ.",
})
ROW_CAP = 1000
SQLITE_EXT = [".sqlite", ".sqlite3", ".db"]
DB_FILE = xkit.files_spec("SQLite database", SQLITE_EXT, 1, 1, None)
DB_FILES2 = xkit.files_spec("Two SQLite databases (old first, new second)", SQLITE_EXT, 2, 2, None)
DIALECTS = [("postgres", "PostgreSQL"), ("mysql", "MySQL"), ("sqlite", "SQLite")]


# ------------------------------------------------------------------ helpers
def _qi(name: str, dialect: str = "postgres") -> str:
    q = "`" if dialect == "mysql" else '"'
    return f"{q}{name.replace(q, q + q)}{q}"


def _sqlq(v) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("'", "''") + "'"


def _open_db(data: bytes, tmp: str, strict: bool = False):
    if data[:16] != b"SQLite format 3\x00":
        raise err("INVALID_DATABASE", "This does not look like a SQLite database file. A renamed file is refused.")
    path = os.path.join(tmp, "upload.db")
    with open(path, "wb") as fh:
        fh.write(data)
    try:
        con = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=2)
        con.execute("PRAGMA query_only = ON")
        con.execute("SELECT count(*) FROM sqlite_master").fetchone()
    except sqlite3.Error:
        raise err("INVALID_DATABASE", "The database could not be opened. The file may be damaged or encrypted.") from None
    try:
        con.enable_load_extension(False)
    except (AttributeError, sqlite3.Error):
        pass
    ops = {"n": 0}
    if strict:
        ok = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION, sqlite3.SQLITE_RECURSIVE}

        def auth(action, a1, a2, db, trig):
            if action == sqlite3.SQLITE_FUNCTION and str(a2).lower() in ("load_extension", "writefile", "readfile"):
                return sqlite3.SQLITE_DENY
            return sqlite3.SQLITE_OK if action in ok else sqlite3.SQLITE_DENY
        con.set_authorizer(auth)

    def progress():
        ops["n"] += 1
        return 1 if ops["n"] > 3000 else 0
    con.set_progress_handler(progress, 10000)
    return con


def _tables(con):
    return [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]


def _rows_csv(cols, rows) -> bytes:
    b = io.StringIO()
    w = csv.writer(b)
    w.writerow(cols)
    for r in rows:
        w.writerow(["" if v is None else (v.hex() if isinstance(v, bytes) else v) for v in r])
    return b.getvalue().encode("utf-8-sig")


def _plain(v):
    return v.hex() if isinstance(v, (bytes, bytearray)) else v


# ------------------------------------------------------------------ 1
@tool(CAT, "sqlite-readonly-query-runner", "sqlite", "SQLite Read-Only Query Runner", "ឧបករណ៍ដំណើរការសំណួរ SQLite បែបអានតែប៉ុណ្ណោះ",
      "Run a safe SELECT, WITH or EXPLAIN query on an uploaded SQLite file. The file is opened read-only, nothing can be changed, and results are limited to 1,000 rows as JSON or CSV.",
      "ដំណើរការសំណួរ SELECT WITH ឬ EXPLAIN ដោយសុវត្ថិភាពលើឯកសារ SQLite ដែលបានផ្ទុកឡើង។ ឯកសារបើកបែបអានតែប៉ុណ្ណោះ មិនអាចកែអ្វីបានទេ ហើយលទ្ធផលកំណត់ត្រឹម 1,000 ជួរជា JSON ឬ CSV។",
      [area("query", "Query (SELECT, WITH or EXPLAIN only)", "SELECT name, type FROM sqlite_master ORDER BY name"), num("limit", "Most rows to return", 100, 1, ROW_CAP), sel("format", "Result format", "json", [("json", "Table on screen (JSON)"), ("csv", "CSV file")])], DB_FILE, "json|csv")
def sqlite_readonly_query_runner(p, files_in, limits):
    q = re.sub(r"--[^\n]*|/\*.*?\*/", " ", p["query"], flags=re.S).strip().rstrip(";").strip()
    if not q:
        raise err("EMPTY_INPUT", "Please type a query.")
    if ";" in q:
        raise err("MULTIPLE_STATEMENTS", "Run one statement at a time (remove the extra semicolons).")
    if not re.match(r"(?is)^(select|with|explain)\b", q):
        raise err("QUERY_NOT_ALLOWED", "Only SELECT, WITH and EXPLAIN queries are allowed. This tool never changes a database.")
    with tempfile.TemporaryDirectory() as tmp:
        con = _open_db(files_in[0][1], tmp, strict=True)
        try:
            cur = con.execute(q)
            cols = [d[0] for d in cur.description or []]
            rows = cur.fetchmany(p["limit"] + 1)
        except sqlite3.Error as e:
            raise err("QUERY_ERROR", f"The query failed: {str(e)[:160]}") from None
        finally:
            con.close()
    more = len(rows) > p["limit"]
    rows = rows[:p["limit"]]
    if p["format"] == "csv":
        return binary(p, _rows_csv(cols, rows), "query-result.csv", "text/csv", limits, {"rows": len(rows), "truncated": more})
    return rep(p, {"answer": f"{len(rows)} row(s){' (more rows exist, limit reached)' if more else ''}", "rowCount": len(rows), "truncated": "yes" if more else "no", "columns": ", ".join(cols), "rows": [{c: _plain(v) for c, v in zip(cols, r)} for r in rows]}, limits)


# ------------------------------------------------------------------ 2
_TYPE_MAP = {
    "int": {"postgres": "INTEGER", "mysql": "INT", "sqlite": "INTEGER"}, "bigint": {"postgres": "BIGINT", "mysql": "BIGINT", "sqlite": "INTEGER"}, "smallint": {"postgres": "SMALLINT", "mysql": "SMALLINT", "sqlite": "INTEGER"},
    "text": {"postgres": "TEXT", "mysql": "TEXT", "sqlite": "TEXT"}, "bool": {"postgres": "BOOLEAN", "mysql": "TINYINT(1)", "sqlite": "INTEGER"}, "date": {"postgres": "DATE", "mysql": "DATE", "sqlite": "TEXT"},
    "timestamp": {"postgres": "TIMESTAMP", "mysql": "DATETIME", "sqlite": "TEXT"}, "float": {"postgres": "DOUBLE PRECISION", "mysql": "DOUBLE", "sqlite": "REAL"}, "uuid": {"postgres": "UUID", "mysql": "CHAR(36)", "sqlite": "TEXT"},
    "json": {"postgres": "JSONB", "mysql": "JSON", "sqlite": "TEXT"}, "blob": {"postgres": "BYTEA", "mysql": "BLOB", "sqlite": "BLOB"},
}


def _map_type(t: str, d: str) -> str:
    t = t.strip().lower()
    m = re.fullmatch(r"(varchar|char|string)\((\d+)\)", t)
    if m:
        return {"postgres": f"VARCHAR({m.group(2)})", "mysql": f"VARCHAR({m.group(2)})", "sqlite": "TEXT"}[d]
    m = re.fullmatch(r"(decimal|numeric|money)(?:\((\d+)(?:,\s*(\d+))?\))?", t)
    if m:
        pr = f"({m.group(2) or 12},{m.group(3) or 2})"
        return {"postgres": f"NUMERIC{pr}", "mysql": f"DECIMAL{pr}", "sqlite": "NUMERIC"}[d]
    t = {"integer": "int", "boolean": "bool", "datetime": "timestamp", "double": "float", "real": "float"}.get(t, t)
    if t in _TYPE_MAP:
        return _TYPE_MAP[t][d]
    raise err("UNKNOWN_TYPE", f"The type '{t[:20]}' is not known. Use int, bigint, text, varchar(n), bool, date, timestamp, float, decimal(p,s), uuid, json or blob.")


@tool(CAT, "sql-create-table-ddl-builder", "design", "CREATE TABLE DDL Builder", "ឧបករណ៍បង្កើត CREATE TABLE DDL",
      "Write a CREATE TABLE statement for PostgreSQL, MySQL or SQLite from a simple list of columns, with primary key, auto-increment, NOT NULL, UNIQUE and defaults.",
      "សរសេរ CREATE TABLE សម្រាប់ PostgreSQL MySQL ឬ SQLite ពីបញ្ជីជួរឈរសាមញ្ញ ជាមួយ primary key auto-increment NOT NULL UNIQUE និងតម្លៃលំនាំដើម។",
      [sel("dialect", "Database", "postgres", DIALECTS), text("table", "Table name", "users", "users", "users"),
       area("columns", "Columns (name | type | flags: pk, auto, notnull, unique, default=value)", "id | bigint | pk, auto\nemail | varchar(255) | notnull, unique\nname | text\nactive | bool | notnull, default=true\ncreated_at | timestamp | notnull, default=now"), boolean("quote", "Quote the names", False)])
def sql_create_table_ddl_builder(p, files_in, limits):
    d, name = p["dialect"], p["table"].strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,62}", name):
        raise err("INVALID_NAME", "The table name must be letters, numbers and underscores, and not start with a number.")
    Q = (lambda x: _qi(x, d)) if p["quote"] else (lambda x: x)
    cols, pks = [], []
    for i, ln in enumerate(lines_of(p["columns"], cap=200), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 2 or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,62}", parts[0]):
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') should look like: name | type | flags")
        flags = [f.strip().lower() for f in (parts[2].split(",") if len(parts) > 2 else []) if f.strip()]
        typ = _map_type(parts[1], d)
        auto = "auto" in flags
        sql = f"  {Q(parts[0])} "
        lite_pk = auto and d == "sqlite"
        if auto and d == "postgres":
            sql += "BIGSERIAL" if typ == "BIGINT" else "SERIAL"
        elif lite_pk:
            sql += "INTEGER PRIMARY KEY AUTOINCREMENT"
        else:
            sql += typ + (" AUTO_INCREMENT" if auto and d == "mysql" else "")
        if "pk" in flags and not lite_pk:
            pks.append(parts[0])
        if ("notnull" in flags or "pk" in flags) and not lite_pk:
            sql += " NOT NULL"
        if "unique" in flags:
            sql += " UNIQUE"
        for f in flags:
            if f.startswith("default="):
                v = f[8:]
                if v.lower() in ("now", "current_timestamp"):
                    sql += " DEFAULT CURRENT_TIMESTAMP"
                elif re.fullmatch(r"-?\d+(\.\d+)?|true|false|null", v, re.I):
                    sql += f" DEFAULT {v.upper() if v.lower() in ('true', 'false', 'null') else v}"
                else:
                    sql += " DEFAULT " + _sqlq(v)
        cols.append(sql)
    if not cols:
        raise err("EMPTY_INPUT", "Please add at least one column.")
    body = ",\n".join(cols + ([f"  PRIMARY KEY ({', '.join(Q(c) for c in pks)})"] if pks else []))
    ddl = f"CREATE TABLE {Q(name)} (\n{body}\n)" + (" ENGINE=InnoDB DEFAULT CHARSET=utf8mb4" if d == "mysql" else "") + ";"
    return rep(p, {"answer": f"CREATE TABLE with {len(cols)} column(s) for {dict(DIALECTS)[d]}", "columns": len(cols), "ddl": ddl}, limits)


# ------------------------------------------------------------------ 3
@tool(CAT, "sqlite-table-exporter", "sqlite", "SQLite Table Exporter", "ឧបករណ៍នាំចេញតារាង SQLite",
      "Export one table from an uploaded SQLite file to CSV, JSON or Excel. Leave the table name empty to see the list of tables. The file is read-only and exports are limited to 1,000 rows.",
      "នាំចេញតារាងមួយពីឯកសារ SQLite ទៅ CSV JSON ឬ Excel។ ទុកឈ្មោះតារាងទទេដើម្បីមើលបញ្ជីតារាង។ ឯកសារអានតែប៉ុណ្ណោះ ហើយការនាំចេញកំណត់ត្រឹម 1,000 ជួរ។",
      [text("table", "Table name (empty = list tables)", "", "customers", "sqlite_master"), num("limit", "Most rows to export", 1000, 1, ROW_CAP), sel("format", "Export as", "csv", [("csv", "CSV"), ("json", "JSON"), ("xlsx", "Excel (.xlsx)")])], DB_FILE, "csv|json|xlsx")
def sqlite_table_exporter(p, files_in, limits):
    with tempfile.TemporaryDirectory() as tmp:
        con = _open_db(files_in[0][1], tmp)
        try:
            names = _tables(con)
            t = p["table"].strip()
            if not t:
                return rep(p, {"answer": f"{len(names)} table(s) in this database", "tables": [{"table": n, "rows": con.execute(f"SELECT count(*) FROM {_qi(n, 'sqlite')}").fetchone()[0]} for n in names]}, limits)
            if t not in names and t != "sqlite_master":
                raise err("TABLE_NOT_FOUND", f"There is no table named '{t[:40]}'. Tables: {', '.join(names[:20]) or '(none)'}.")
            cur = con.execute(f"SELECT * FROM {_qi(t, 'sqlite')} LIMIT ?", (p["limit"],))
            cols = [d[0] for d in cur.description]
            rows = cur.fetchall()
        except sqlite3.Error as e:
            raise err("QUERY_ERROR", f"The table could not be read: {str(e)[:120]}") from None
        finally:
            con.close()
    meta = {"table": t, "rows": len(rows)}
    if p["format"] == "csv":
        return binary(p, _rows_csv(cols, rows), f"{t}.csv", "text/csv", limits, meta)
    if p["format"] == "json":
        return binary(p, json.dumps([{c: _plain(v) for c, v in zip(cols, r)} for r in rows], indent=2, ensure_ascii=False, default=str).encode(), f"{t}.json", "application/json", limits, meta)
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = t[:31]
    ws.append(cols)
    for r in rows:
        ws.append([_plain(v) if isinstance(_plain(v), (int, float, str, type(None))) else str(v) for v in r])
    from .xlsx_style import style_table_sheet
    style_table_sheet(ws)
    b = io.BytesIO()
    wb.save(b)
    return binary(p, b.getvalue(), f"{t}.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", limits, meta)


# ------------------------------------------------------------------ 4
def _infer(vals):
    vs = [v for v in vals if v is not None and v != ""]
    if not vs:
        return "text"
    if all(isinstance(v, bool) or str(v).lower() in ("true", "false") for v in vs):
        return "bool"
    if all((isinstance(v, int) and not isinstance(v, bool)) or re.fullmatch(r"-?\d{1,18}", str(v)) for v in vs):
        return "int"
    if all((isinstance(v, (int, float)) and not isinstance(v, bool)) or re.fullmatch(r"-?\d+\.\d+", str(v)) for v in vs):
        return "float"
    if all(re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(v)) for v in vs):
        return "date"
    if all(re.fullmatch(r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?.*", str(v)) for v in vs):
        return "timestamp"
    return "text"


def _table_rows(raw: str):
    s = raw.strip()
    if not s:
        raise err("EMPTY_INPUT", "Please paste JSON or CSV data.")
    if s[0] in "[{":
        try:
            d = json.loads(s)
        except ValueError:
            raise err("INVALID_JSON", "The JSON could not be read. Check commas and quotes.") from None
        d = [d] if isinstance(d, dict) else d
        if not isinstance(d, list) or not d or not all(isinstance(r, dict) for r in d):
            raise err("INVALID_JSON", "Use a JSON array of objects, like [{\"id\": 1}].")
        cols = []
        for r in d:
            for k in r:
                if k not in cols:
                    cols.append(k)
        return cols, [[(json.dumps(r.get(c)) if isinstance(r.get(c), (dict, list)) else r.get(c)) for c in cols] for r in d]
    rd = list(csv.reader(io.StringIO(s)))
    if len(rd) < 2:
        raise err("INVALID_CSV", "CSV needs a header line and at least one data line.")
    cols = [c.strip() for c in rd[0]]
    return cols, [[(v if v != "" else None) for v in (r + [""] * len(cols))[:len(cols)]] for r in rd[1:] if any(x.strip() for x in r)]


def _ident(s: str) -> str:
    s = re.sub(r"\W+", "_", str(s).strip()).strip("_").lower() or "col"
    return "c_" + s if s[0].isdigit() else s


@tool(CAT, "json-csv-to-sql-ddl-inserts", "sql", "JSON/CSV to SQL CREATE TABLE & INSERTs", "ឧបករណ៍បំលែង JSON/CSV ទៅ SQL CREATE TABLE និង INSERT",
      "Paste JSON (array of objects) or CSV and get a CREATE TABLE with guessed column types plus batched INSERT statements for PostgreSQL, MySQL or SQLite.",
      "បិទភ្ជាប់ JSON (អារេនៃ object) ឬ CSV ហើយទទួលបាន CREATE TABLE ជាមួយប្រភេទជួរឈរដែលទាយ និង INSERT ជាបាច់សម្រាប់ PostgreSQL MySQL ឬ SQLite។",
      [area("data", "JSON array or CSV with a header line", "id,name,price,created\n1,Pen,1.50,2026-01-05\n2,Book,12.00,2026-02-10"), text("table", "Table name", "products", "products", "products"), sel("dialect", "Database", "postgres", DIALECTS), num("batch", "Rows per INSERT", 100, 1, 1000)])
def json_csv_to_sql_ddl_inserts(p, files_in, limits):
    cols, rows = _table_rows(p["data"])
    if len(rows) > 20000 or len(cols) > 200:
        raise err("TOO_MUCH_DATA", "Use up to 20,000 rows and 200 columns.")
    d, t = p["dialect"], _ident(p["table"])
    names = [_ident(c) for c in cols]
    types = [_infer([r[i] for r in rows]) for i in range(len(cols))]
    ddl = "CREATE TABLE " + _qi(t, d) + " (\n" + ",\n".join(f"  {_qi(n, d)} {_map_type(ty, d)}" for n, ty in zip(names, types)) + "\n);"

    def lit(v, ty):
        if v is None or v == "":
            return "NULL"
        if ty in ("int", "float"):
            return str(v)
        if ty == "bool":
            return ("TRUE" if str(v).lower() == "true" else "FALSE") if d != "sqlite" else ("1" if str(v).lower() == "true" else "0")
        return _sqlq(v)
    ins = []
    head = f"INSERT INTO {_qi(t, d)} ({', '.join(_qi(n, d) for n in names)}) VALUES\n"
    for i in range(0, len(rows), p["batch"]):
        ins.append(head + ",\n".join("  (" + ", ".join(lit(v, ty) for v, ty in zip(r, types)) + ")" for r in rows[i:i + p["batch"]]) + ";")
    return rep(p, {"answer": f"{len(cols)} column(s), {len(rows)} row(s), {len(ins)} INSERT statement(s)", "columns": len(cols), "rows": len(rows), "inserts": len(ins), "guessedTypes": [{"column": n, "type": ty} for n, ty in zip(names, types)], "sql": ddl + "\n\n" + "\n\n".join(ins)}, limits)


# ------------------------------------------------------------------ 5
def _minify(sql: str) -> str:
    out, i, n, pend = [], 0, len(sql), False
    while i < n:
        c = sql[i]
        if c in "'\"`":
            j = i + 1
            while j < n:
                if sql[j] == c:
                    if j + 1 < n and sql[j + 1] == c:
                        j += 2
                        continue
                    break
                j += 1
            if pend and out and out[-1][-1:] not in "(,":
                out.append(" ")
            pend = False
            out.append(sql[i:j + 1])
            i = j + 1
        elif sql.startswith("--", i):
            j = sql.find("\n", i)
            i = n if j < 0 else j
            pend = True
        elif sql.startswith("/*", i):
            j = sql.find("*/", i + 2)
            i = n if j < 0 else j + 2
            pend = True
        elif c.isspace():
            pend = True
            i += 1
        else:
            if pend and out and out[-1][-1:] not in "(,;" and c not in "),;":
                out.append(" ")
            pend = False
            out.append(c)
            i += 1
    return "".join(out).strip()


@tool(CAT, "sql-minifier-compressor", "sql", "SQL Minifier & Compressor", "ឧបករណ៍បង្រួម SQL",
      "Remove comments and extra spaces from SQL while keeping text in quotes exactly as written.",
      "លុបមតិយោបល់ និងចន្លោះលើសចេញពី SQL ខណៈរក្សាអត្ថបទក្នុងសញ្ញាសម្រង់ឱ្យដូចដើម។",
      [area("sql", "SQL", "-- list active users\nSELECT  id,  name   -- columns\nFROM   users\nWHERE  note = 'two   spaces  stay'\n  AND  active = 1;")])
def sql_minifier_compressor(p, files_in, limits):
    src = p["sql"]
    out = _minify(src)
    return rep(p, {"answer": f"{len(src)} -> {len(out)} characters ({(1 - len(out) / max(1, len(src))) * 100:.0f}% smaller)", "beforeChars": len(src), "afterChars": len(out), "sql": out}, limits)


# ------------------------------------------------------------------ 6
def _split_top(s: str):
    parts, depth, cur, q = [], 0, "", ""
    for ch in s:
        if q:
            cur += ch
            if ch == q:
                q = ""
            continue
        if ch in "'\"`":
            q = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif ch == "," and depth == 0:
            parts.append(cur.strip())
            cur = ""
            continue
        cur += ch
    if cur.strip():
        parts.append(cur.strip())
    return parts


def _table_bodies(sql: str):
    for m in re.finditer(r"(?is)create\s+table\s+(?:if\s+not\s+exists\s+)?([`\"\[\]\w.]+)\s*\(", sql):
        depth, i = 1, m.end()
        while i < len(sql) and depth:
            depth += (sql[i] == "(") - (sql[i] == ")")
            i += 1
        yield re.sub(r'[`"\[\]]', "", m.group(1)).split(".")[-1], sql[m.end():i - 1]


def _parse_ddl(sql: str):
    sql = re.sub(r"--[^\n]*|/\*.*?\*/", " ", sql, flags=re.S)
    tables, rels = {}, []
    for tname, body in _table_bodies(sql):
        cols, pk = [], set()
        for part in _split_top(body):
            low = part.lower()
            mm = re.match(r"(?is)(?:constraint\s+\S+\s+)?primary\s+key\s*\((.*?)\)", part)
            if mm:
                pk |= {re.sub(r'[`"\s]', "", c) for c in mm.group(1).split(",")}
                continue
            mm = re.match(r"(?is)(?:constraint\s+\S+\s+)?foreign\s+key\s*\((.*?)\)\s*references\s+([`\"\w.]+)", part)
            if mm:
                for c in mm.group(1).split(","):
                    rels.append((tname, re.sub(r'[`"\s]', "", c), re.sub(r'[`"]', "", mm.group(2)).split(".")[-1]))
                continue
            if re.match(r"(?i)(unique|key|index|constraint|check|fulltext)\b", low):
                continue
            mm = re.match(r'(?s)[`"]?(\w+)[`"]?\s+([A-Za-z]+)', part)
            if not mm:
                continue
            cname, ctype = mm.group(1), mm.group(2).lower()
            if "primary key" in low:
                pk.add(cname)
            r = re.search(r"(?i)references\s+([`\"\w.]+)", part)
            if r:
                rels.append((tname, cname, re.sub(r'[`"]', "", r.group(1)).split(".")[-1]))
            cols.append((cname, ctype, "unique" in low))
        tables[tname] = (cols, pk)
    return tables, rels


@tool(CAT, "sql-ddl-to-mermaid-erd", "design", "SQL DDL to Mermaid ER Diagram", "ឧបករណ៍បំលែង SQL DDL ទៅដ្យាក្រាម ER Mermaid",
      "Turn CREATE TABLE statements into a Mermaid erDiagram. Primary keys and foreign keys (REFERENCES or FOREIGN KEY) become relationships you can paste into any Mermaid viewer.",
      "បំលែង CREATE TABLE ទៅជា erDiagram របស់ Mermaid។ Primary key និង foreign key (REFERENCES ឬ FOREIGN KEY) ក្លាយជាទំនាក់ទំនងដែលអ្នកអាចបិទភ្ជាប់ក្នុង Mermaid។",
      [area("ddl", "CREATE TABLE statements", "CREATE TABLE users (id INT PRIMARY KEY, email VARCHAR(255) UNIQUE);\nCREATE TABLE orders (id INT PRIMARY KEY, user_id INT REFERENCES users(id), total DECIMAL(10,2));\nCREATE TABLE items (id INT, order_id INT, PRIMARY KEY (id), FOREIGN KEY (order_id) REFERENCES orders(id));")])
def sql_ddl_to_mermaid_erd(p, files_in, limits):
    tables, rels = _parse_ddl(p["ddl"])
    if not tables:
        raise err("NO_TABLES", "No CREATE TABLE statements were found.")
    out = ["erDiagram"]
    fk = {(t, c) for t, c, _ in rels}
    for t, (cols, pk) in tables.items():
        out.append(f"  {t} {{")
        for c, ty, uq in cols:
            keys = [k for k, on in (("PK", c in pk), ("FK", (t, c) in fk), ("UK", uq)) if on]
            out.append(f"    {re.sub(r'[^A-Za-z0-9_]', '', ty) or 'text'} {c}" + (f" {','.join(keys)}" if keys else ""))
        out.append("  }")
    for t, c, ref in rels:
        out.append(f'  {ref} ||--o{{ {t} : "{c}"')
    return rep(p, {"answer": f"{len(tables)} table(s), {len(rels)} relationship(s)", "tables": len(tables), "relationships": len(rels), "mermaid": "\n".join(out)}, limits)


# ------------------------------------------------------------------ 7
_SCHEMES = {"postgres": ("postgresql", 5432), "mysql": ("mysql", 3306), "mongodb": ("mongodb", 27017), "redis": ("redis", 6379)}
_DBNAMES = {"postgres": "PostgreSQL", "mysql": "MySQL", "mongodb": "MongoDB", "redis": "Redis"}


@tool(CAT, "db-connection-string-builder-parser", "design", "Database Connection String Builder & Parser", "ឧបករណ៍បង្កើត និងបំបែក Connection String មូលដ្ឋានទិន្នន័យ",
      "Build a PostgreSQL, MySQL, MongoDB or Redis connection URI from its parts, or split a URI into host, port, user and database. The password is hidden in the summary.",
      "បង្កើត URI តភ្ជាប់ PostgreSQL MySQL MongoDB ឬ Redis ពីផ្នែកនីមួយៗ ឬបំបែក URI ទៅជា host port user និងមូលដ្ឋានទិន្នន័យ។ ពាក្យសម្ងាត់ត្រូវបានលាក់ក្នុងសង្ខេប។",
      [sel("mode", "What to do", "build", [("build", "Build a URI from parts"), ("parse", "Parse a URI")]), sel("db", "Database (build)", "postgres", list(_DBNAMES.items())),
       text("host", "Host", "db.example.com", "db.example.com", "db.example.com"), num("port", "Port (0 = default)", 0, 0, 65535), text("user", "User", "app", "app", "app"), text("password", "Password", "p@ss:w/rd", "secret", "p@ss:w/rd"),
       text("database", "Database name", "shop", "shop", "shop"), text("params", "Extra options (key=value&key=value)", "sslmode=require", "sslmode=require", "sslmode=require"), text("uri", "URI to parse (parse mode)", "postgresql://app:secret@db.example.com:5432/shop?sslmode=require", "postgresql://user:pass@host:5432/db", "postgresql://app:secret@db.example.com:5432/shop?sslmode=require")])
def db_connection_string_builder_parser(p, files_in, limits):
    if p["mode"] == "build":
        scheme, dport = _SCHEMES[p["db"]]
        host = p["host"].strip()
        if not host or re.search(r"[\s/@]", host):
            raise err("INVALID_HOST", "Enter a host name like db.example.com (no spaces, slashes or @).")
        port = p["port"] or dport
        cred = (quote(p["user"], safe="") + (":" + quote(p["password"], safe="") if p["password"] else "") + "@") if p["user"] else ""
        masked = (quote(p["user"], safe="") + (":****" if p["password"] else "") + "@") if p["user"] else ""
        path = "/" + quote(p["database"].strip(), safe="") if p["database"].strip() else ""
        q = ("?" + p["params"].strip().lstrip("?")) if p["params"].strip() else ""
        return rep(p, {"answer": f"{_DBNAMES[p['db']]} URI built", "uri": f"{scheme}://{cred}{host}:{port}{path}{q}", "maskedUri": f"{scheme}://{masked}{host}:{port}{path}{q}", "port": port, "note": "Special characters in the user and password are percent-encoded."}, limits)
    u = p["uri"].strip()
    sp = urlsplit(u)
    if not sp.scheme or not sp.hostname:
        raise err("INVALID_URI", "The URI should look like scheme://user:password@host:port/database.")
    base = sp.scheme.split("+")[0]
    if base == "postgres":
        base = "postgresql"
    kind = {"postgresql": "PostgreSQL", "mysql": "MySQL", "mongodb": "MongoDB", "redis": "Redis", "rediss": "Redis (TLS)"}.get(base, base)
    try:
        port = sp.port
    except ValueError:
        raise err("INVALID_URI", "The port is not a valid number.") from None
    masked = u.replace(":" + sp.password + "@", ":****@", 1) if sp.password else u
    return rep(p, {"answer": f"{kind} URI for host {sp.hostname}", "database": kind, "scheme": sp.scheme, "host": sp.hostname, "port": port or "(default)", "user": unquote(sp.username or ""), "passwordSet": "yes" if sp.password else "no", "databaseName": unquote(sp.path.lstrip("/")), "maskedUri": masked,
                   "options": [{"key": k, "value": v} for k, v in parse_qsl(sp.query)]}, limits)


# ------------------------------------------------------------------ 8
def _walk_pg(node, depth, out):
    t = node.get("Node Type", "?")
    rel = node.get("Relation Name")
    out.append({"depth": depth, "label": t + (f" on {rel}" if rel else ""), "cost": float(node.get("Total Cost", 0)), "rows": node.get("Plan Rows"), "seq": t == "Seq Scan"})
    for c in node.get("Plans", []) or []:
        _walk_pg(c, depth + 1, out)


def _walk_my(node, depth, out):
    if isinstance(node, dict):
        if isinstance(node.get("table"), dict):
            t = node["table"]
            out.append({"depth": depth, "label": f"{t.get('access_type', '?')} on {t.get('table_name', '?')}", "cost": float((t.get("cost_info") or {}).get("read_cost", 0) or 0), "rows": t.get("rows_examined_per_scan"), "seq": t.get("access_type") == "ALL"})
        for k, v in node.items():
            if k != "table":
                _walk_my(v, depth + (1 if isinstance(v, (dict, list)) else 0), out)
    elif isinstance(node, list):
        for v in node:
            _walk_my(v, depth, out)


@tool(CAT, "sql-explain-plan-formatter", "sql", "SQL EXPLAIN Plan Formatter", "ឧបករណ៍ធ្វើទ្រង់ទ្រាយ SQL EXPLAIN Plan",
      "Paste a PostgreSQL or MySQL EXPLAIN plan (text or JSON) to see it as a clean indented tree, with sequential scans and expensive steps highlighted.",
      "បិទភ្ជាប់ EXPLAIN plan របស់ PostgreSQL ឬ MySQL (អត្ថបទ ឬ JSON) ដើម្បីមើលជាដើមឈើបង្រួញរៀបរយ ជាមួយការគូសបញ្ជាក់ sequential scan និងជំហានថ្លៃ។",
      [area("plan", "EXPLAIN output", "Nested Loop  (cost=0.29..120.50 rows=10 width=64)\n  ->  Seq Scan on orders  (cost=0.00..95.00 rows=1000 width=32)\n        Filter: (total > 100)\n  ->  Index Scan using users_pkey on users  (cost=0.29..0.35 rows=1 width=32)\n        Index Cond: (id = orders.user_id)"), num("cost_limit", "Flag steps with a cost above", 100.0, 1, 100000000)])
def sql_explain_plan_formatter(p, files_in, limits):
    raw = p["plan"].strip()
    nodes = []
    if raw[:1] in ("[", "{"):
        try:
            d = json.loads(raw)
        except ValueError:
            raise err("INVALID_JSON", "The JSON plan could not be read.") from None
        d = d[0] if isinstance(d, list) and d else d
        if isinstance(d, dict) and "Plan" in d:
            _walk_pg(d["Plan"], 0, nodes)
        elif isinstance(d, dict) and "query_block" in d:
            _walk_my(d["query_block"], 0, nodes)
        else:
            raise err("UNKNOWN_PLAN", "This JSON is not a PostgreSQL or MySQL EXPLAIN plan.")
    else:
        for ln in raw.split("\n"):
            s = ln.strip()
            if not s or re.match(r"^(Filter|Index Cond|Hash Cond|Join Filter|Sort Key|Planning|Execution|Rows Removed|Recheck Cond|Sort Method|Buffers)", s):
                continue
            m = re.search(r"cost=(\d+(?:\.\d+)?)(?:\.\.(\d+(?:\.\d+)?))?\s+rows=(\d+)", ln)
            if not m and "->" not in ln and nodes:
                continue
            label = re.sub(r"\s*\((?:cost|actual)=.*", "", s.lstrip("->").strip())
            nodes.append({"depth": len(ln) - len(ln.lstrip(" ")), "label": label, "cost": float(m.group(2) or m.group(1)) if m else 0.0, "rows": int(m.group(3)) if m else None, "seq": bool(re.search(r"(?i)seq scan|full table scan|table scan", ln))})
        ds = sorted({n["depth"] for n in nodes})
        for n in nodes:
            n["depth"] = ds.index(n["depth"])
    if not nodes:
        raise err("NO_PLAN", "No plan steps were found. Paste the output of EXPLAIN.")
    tree = "\n".join("  " * n["depth"] + ("-> " if n["depth"] else "") + n["label"] + (f"  [cost {n['cost']:g}, rows {n['rows']}]" if n["rows"] is not None else "") + ("  <-- sequential scan" if n["seq"] else "") + ("  <-- costly" if n["cost"] > p["cost_limit"] else "") for n in nodes)
    flags = [{"step": n["label"], "problem": "sequential scan" if n["seq"] else "high cost", "cost": n["cost"]} for n in nodes if n["seq"] or n["cost"] > p["cost_limit"]]
    return rep(p, {"answer": f"{len(nodes)} step(s), {sum(1 for n in nodes if n['seq'])} sequential scan(s), {sum(1 for n in nodes if n['cost'] > p['cost_limit'])} costly step(s)", "steps": len(nodes), "sequentialScans": sum(1 for n in nodes if n["seq"]), "highestCost": max(n["cost"] for n in nodes), "flags": flags, "tree": tree}, limits)


# ------------------------------------------------------------------ 9
def _human(b: float) -> str:
    for u in ("B", "KB", "MB", "GB", "TB"):
        if b < 1024 or u == "TB":
            return f"{b:.2f} {u}" if u != "B" else f"{b:.0f} B"
        b /= 1024
    return ""


@tool(CAT, "redis-memory-ttl-estimator", "design", "Redis Memory & TTL Estimator", "ឧបករណ៍ប៉ាន់ស្មានអង្គចងចាំ Redis និង TTL",
      "Estimate how much RAM a number of Redis strings, hashes, sets, sorted sets or lists will use, and work out the expiry time and expiry rate for a TTL.",
      "ប៉ាន់ស្មាន RAM ដែល Redis string hash set sorted set ឬ list ចំនួនមួយនឹងប្រើ ហើយគណនាម៉ោងផុតកំណត់ និងអត្រាផុតកំណត់សម្រាប់ TTL។",
      [sel("type", "Data type", "string", [("string", "String"), ("hash", "Hash"), ("set", "Set"), ("zset", "Sorted set"), ("list", "List")]), num("keys", "Number of keys", 1000000, 1, 1000000000), num("key_bytes", "Average key length (bytes)", 24, 1, 1000), num("value_bytes", "Average value or field+value size (bytes)", 100, 1, 10000000),
       num("elements", "Elements per key (hash, set, zset, list)", 10, 1, 1000000), num("ttl", "TTL in seconds (0 = no expiry)", 3600, 0, 315360000)])
def redis_memory_ttl_estimator(p, files_in, limits):
    k, kb, vb, el, t = p["keys"], p["key_bytes"], p["value_bytes"], p["elements"], p["type"]
    key_cost = kb + 16 + 56 + (32 if p["ttl"] else 0)
    if t == "string":
        val = vb + 16
    elif t in ("hash", "set"):
        val = 64 + el * (vb + 32) if el > 128 else 40 + el * (vb + 4)
    elif t == "zset":
        val = 64 + el * (vb + 48) if el > 128 else 48 + el * (vb + 12)
    else:
        val = 48 + el * (vb + 11)
    per = key_cost + val
    total = per * k
    d = {"answer": f"About {_human(total)} for {k:,} {t} key(s)", "bytesPerKey": round(per), "totalBytes": round(total), "totalHuman": _human(total), "withFragmentation1_5x": _human(total * 1.5),
         "note": "Estimates only. Real use depends on encoding (listpack, hashtable), allocator and Redis version. Measure with MEMORY USAGE on real keys."}
    if p["ttl"]:
        d["keysExpiringPerSecond"] = round(k / p["ttl"], 2)
        d["fullTurnover"] = f"{p['ttl'] // 3600}h {p['ttl'] % 3600 // 60}m" if p["ttl"] >= 60 else f"{p['ttl']}s"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 10
def _json_field(raw, label, default=None):
    raw = (raw or "").strip()
    if not raw:
        return default
    try:
        return json.loads(raw)
    except ValueError:
        raise err("INVALID_JSON", f"{label} is not valid JSON. Use double quotes, like {{\"status\": \"active\"}}.") from None


@tool(CAT, "mongodb-query-aggregation-builder", "design", "MongoDB Query & Aggregation Builder", "ឧបករណ៍បង្កើត MongoDB Query និង Aggregation",
      "Build a MongoDB find() query or an aggregation pipeline ($match, $group, $sort, $limit) from simple fields and see the JSON and the mongosh command.",
      "បង្កើត MongoDB find() ឬ aggregation pipeline ($match $group $sort $limit) ពីវាលសាមញ្ញ ហើយមើល JSON និងពាក្យបញ្ជា mongosh។",
      [sel("mode", "Build", "aggregate", [("find", "find() query"), ("aggregate", "Aggregation pipeline")]), text("collection", "Collection", "orders", "orders", "orders"), text("filter", "Filter / $match (JSON)", '{"status": "paid", "total": {"$gte": 10}}', '{"status": "paid"}', '{"status": "paid", "total": {"$gte": 10}}'),
       text("group_by", "Group by field (aggregation)", "customerId", "customerId", "customerId"), text("sum_field", "Sum this field (aggregation)", "total", "total", "total"), text("sort", "Sort (field:1 or field:-1)", "total:-1", "total:-1", "total:-1"),
       text("projection", "Projection for find (comma separated fields)", "", "name,email", "name,email"), num("limit", "Limit (0 = none)", 10, 0, 100000)])
def mongodb_query_aggregation_builder(p, files_in, limits):
    coll = p["collection"].strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.]{0,60}", coll):
        raise err("INVALID_NAME", "The collection name should be letters, numbers, underscores or dots.")
    flt = _json_field(p["filter"], "The filter", {})
    if not isinstance(flt, dict):
        raise err("INVALID_JSON", "The filter must be a JSON object.")
    sort = None
    if p["sort"].strip():
        m = re.fullmatch(r"\s*([\w.$]+)\s*:\s*(-?1)\s*", p["sort"])
        if not m:
            raise err("INVALID_SORT", "Sort should look like total:-1 (1 = ascending, -1 = descending).")
        sort = {m.group(1): int(m.group(2))}
    if p["mode"] == "find":
        proj = {c.strip(): 1 for c in p["projection"].split(",") if c.strip()}
        cmd = f"db.{coll}.find({json.dumps(flt)}" + (f", {json.dumps(proj)}" if proj else "") + ")" + (f".sort({json.dumps(sort)})" if sort else "") + (f".limit({p['limit']})" if p["limit"] else "")
        return rep(p, {"answer": "find() query built", "filter": json.dumps(flt, indent=2), "mongosh": cmd}, limits)
    pipe = []
    if flt:
        pipe.append({"$match": flt})
    if p["group_by"].strip():
        g = {"_id": "$" + p["group_by"].strip(), "count": {"$sum": 1}}
        if p["sum_field"].strip():
            g["total"] = {"$sum": "$" + p["sum_field"].strip()}
        pipe.append({"$group": g})
    if sort:
        pipe.append({"$sort": sort})
    if p["limit"]:
        pipe.append({"$limit": p["limit"]})
    if not pipe:
        raise err("EMPTY_PIPELINE", "Add a filter, a group field or a sort.")
    return rep(p, {"answer": f"Pipeline with {len(pipe)} stage(s): {', '.join(next(iter(s)) for s in pipe)}", "stages": len(pipe), "pipelineJson": json.dumps(pipe, indent=2), "mongosh": f"db.{coll}.aggregate({json.dumps(pipe)})"}, limits)


# ------------------------------------------------------------------ 11
def _schema(con):
    sch = {}
    for t in _tables(con):
        cols = {r[1]: (r[2], bool(r[3]), r[5]) for r in con.execute(f"PRAGMA table_info({_qi(t, 'sqlite')})")}
        idx = {}
        for r in con.execute(f"PRAGMA index_list({_qi(t, 'sqlite')})"):
            idx[r[1]] = (bool(r[2]), tuple(c[2] for c in con.execute(f"PRAGMA index_info({_qi(r[1], 'sqlite')})")))
        sch[t] = (cols, idx)
    return sch


@tool(CAT, "sqlite-schema-diff-comparator", "sqlite", "SQLite Schema Diff Comparator", "ឧបករណ៍ប្រៀបធៀបរចនាសម្ព័ន្ធ SQLite",
      "Compare two uploaded SQLite files and list added or removed tables, added, removed or changed columns, and added or removed indexes. Only the structure is read, never the data.",
      "ប្រៀបធៀបឯកសារ SQLite ពីរ ហើយរាយតារាង ជួរឈរ និង index ដែលបានបន្ថែម លុប ឬផ្លាស់ប្តូរ។ អានតែរចនាសម្ព័ន្ធ មិនអានទិន្នន័យទេ។",
      [boolean("show_same", "Also list tables that are identical", False)], DB_FILES2, "json")
def sqlite_schema_diff_comparator(p, files_in, limits):
    with tempfile.TemporaryDirectory() as tmp:
        scs = []
        for i, (_, data) in enumerate(files_in):
            sub = os.path.join(tmp, str(i))
            os.makedirs(sub)
            con = _open_db(data, sub)
            try:
                scs.append(_schema(con))
            finally:
                con.close()
    a, b = scs
    diffs = []
    for t in sorted(set(a) | set(b)):
        if t not in b:
            diffs.append({"change": "table removed", "table": t, "detail": f"{len(a[t][0])} column(s)"})
        elif t not in a:
            diffs.append({"change": "table added", "table": t, "detail": f"{len(b[t][0])} column(s)"})
        else:
            (ca, ia), (cb, ib) = a[t], b[t]
            for c in sorted(set(ca) | set(cb)):
                if c not in cb:
                    diffs.append({"change": "column removed", "table": t, "detail": f"{c} {ca[c][0]}"})
                elif c not in ca:
                    diffs.append({"change": "column added", "table": t, "detail": f"{c} {cb[c][0]}"})
                elif ca[c] != cb[c]:
                    diffs.append({"change": "column changed", "table": t, "detail": f"{c}: {ca[c][0]}{' NOT NULL' if ca[c][1] else ''} -> {cb[c][0]}{' NOT NULL' if cb[c][1] else ''}"})
            for i in sorted(set(ia) | set(ib)):
                if i not in ib:
                    diffs.append({"change": "index removed", "table": t, "detail": f"{i} ({', '.join(map(str, ia[i][1]))})"})
                elif i not in ia:
                    diffs.append({"change": "index added", "table": t, "detail": f"{i} ({', '.join(map(str, ib[i][1]))})"})
                elif ia[i] != ib[i]:
                    diffs.append({"change": "index changed", "table": t, "detail": i})
            if ca == cb and ia == ib and p["show_same"]:
                diffs.append({"change": "identical", "table": t, "detail": f"{len(ca)} column(s)"})
    real = [d for d in diffs if d["change"] != "identical"]
    return rep(p, {"answer": "The two schemas are identical" if not real else f"{len(real)} difference(s) found", "differences": len(real), "tablesOld": len(a), "tablesNew": len(b), "changes": diffs}, limits)


# ------------------------------------------------------------------ 12
_FIRST = ["Sok", "Dara", "Vanna", "Sophea", "Chantha", "Rith", "Nary", "Bopha", "Kosal", "Sreyleak", "Alex", "Maria", "John", "Lina", "Omar", "Mei"]
_LAST = ["Chan", "Kim", "Lim", "Heng", "Pich", "Sam", "Tan", "Nguyen", "Smith", "Garcia", "Khan", "Lee"]
_WORDS = "alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa quebec romeo sierra tango".split()
_MOCK_TYPES = ("id", "int", "name", "email", "uuid", "date", "price", "bool", "word", "text")


@tool(CAT, "sql-mock-seed-data-generator", "sql", "SQL Mock Seed Data Generator", "ឧបករណ៍បង្កើតទិន្នន័យគំរូ SQL Seed",
      "Generate repeatable INSERT statements with fake names, emails, numbers, UUIDs, dates and prices. The same seed always gives the same rows.",
      "បង្កើត INSERT ដែលអាចធ្វើឡើងវិញបានជាមួយឈ្មោះ អ៊ីមែល លេខ UUID កាលបរិច្ឆេទ និងតម្លៃក្លែងក្លាយ។ Seed ដដែលផ្តល់ជួរដដែលជានិច្ច។",
      [text("table", "Table name", "customers", "customers", "customers"), area("columns", "Columns (name:type). Types: id, int, name, email, uuid, date, price, bool, word, text", "id:id\nname:name\nemail:email\nbalance:price\njoined:date\nactive:bool"), num("rows", "Number of rows", 10, 1, 1000), num("seed", "Seed number", 42, 0, 1000000), sel("dialect", "Database", "postgres", DIALECTS)])
def sql_mock_seed_data_generator(p, files_in, limits):
    import uuid
    rnd = random.Random(p["seed"])
    cols = []
    for i, ln in enumerate(lines_of(p["columns"], cap=50), 1):
        n, _, t = ln.partition(":")
        t = t.strip().lower() or "text"
        if t not in _MOCK_TYPES or not re.fullmatch(r"[A-Za-z_]\w{0,62}", n.strip()):
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') should be name:type with a known type.")
        cols.append((n.strip(), t))
    if not cols:
        raise err("EMPTY_INPUT", "Please add at least one column.")
    d = p["dialect"]
    rows = []
    for r in range(1, p["rows"] + 1):
        first, last = rnd.choice(_FIRST), rnd.choice(_LAST)
        vals = []
        for _, t in cols:
            if t == "id":
                vals.append(str(r))
            elif t == "int":
                vals.append(str(rnd.randint(1, 10000)))
            elif t == "name":
                vals.append(_sqlq(f"{first} {last}"))
            elif t == "email":
                vals.append(_sqlq(f"{first}.{last}{rnd.randint(1, 99)}@example.com".lower()))
            elif t == "uuid":
                vals.append(_sqlq(str(uuid.UUID(int=rnd.getrandbits(128), version=4))))
            elif t == "date":
                vals.append(_sqlq((date(2024, 1, 1) + timedelta(days=rnd.randint(0, 1000))).isoformat()))
            elif t == "price":
                vals.append(f"{rnd.randint(100, 99999) / 100:.2f}")
            elif t == "bool":
                vals.append(("TRUE" if rnd.random() < 0.5 else "FALSE") if d != "sqlite" else str(rnd.randint(0, 1)))
            elif t == "word":
                vals.append(_sqlq(rnd.choice(_WORDS)))
            else:
                vals.append(_sqlq(" ".join(rnd.choice(_WORDS) for _ in range(4))))
        rows.append("  (" + ", ".join(vals) + ")")
    sql = f"INSERT INTO {_qi(p['table'].strip() or 'data', d)} ({', '.join(_qi(n, d) for n, _ in cols)}) VALUES\n" + ",\n".join(rows) + ";"
    return rep(p, {"answer": f"{p['rows']} row(s) with seed {p['seed']}", "rows": p["rows"], "sql": sql}, limits)


# ------------------------------------------------------------------ 13
def _convert(sql: str, src: str, dst: str):
    notes = []
    s = sql
    if src == dst:
        return s, ["Source and target are the same, nothing to convert."]
    if src == "mysql":
        s = s.replace("`", '"')
        s = re.sub(r"(?i)\)\s*ENGINE\s*=\s*\w+[^;]*", ")", s)
        s = re.sub(r"(?i)\s+unsigned\b", "", s)
        s = re.sub(r"(?i)\btinyint\(1\)", "BOOLEAN" if dst == "postgres" else "INTEGER", s)
        s = re.sub(r"(?i)\bdatetime\b", "TIMESTAMP" if dst == "postgres" else "TEXT", s)
        s = re.sub(r"(?i)\b(?:longtext|mediumtext)\b", "TEXT", s)
        s = re.sub(r"(?i)\bdouble\b", "DOUBLE PRECISION" if dst == "postgres" else "REAL", s)
        if dst == "postgres":
            s = re.sub(r"(?i)\bbigint(?:\(\d+\))?\s+(?:not null\s+)?auto_increment", "BIGSERIAL", s)
            s = re.sub(r"(?i)\bint(?:eger)?(?:\(\d+\))?\s+(?:not null\s+)?auto_increment", "SERIAL", s)
        else:
            s = re.sub(r"(?i)\b(?:int|integer|bigint)(?:\(\d+\))?\s+(?:not null\s+)?auto_increment(?:\s+primary key)?", "INTEGER PRIMARY KEY AUTOINCREMENT", s)
        s = re.sub(r"(?i)\bLIMIT\s+(\d+)\s*,\s*(\d+)", r"LIMIT \2 OFFSET \1", s)
        s = re.sub(r"(?i)\bIFNULL\(", "COALESCE(", s)
        notes.append("Check ENGINE, charset and unsigned handling by hand.")
    elif src == "postgres":
        s = re.sub(r"(?i)\bBIGSERIAL\b", "BIGINT AUTO_INCREMENT" if dst == "mysql" else "INTEGER PRIMARY KEY AUTOINCREMENT", s)
        s = re.sub(r"(?i)\bSERIAL\b", "INT AUTO_INCREMENT" if dst == "mysql" else "INTEGER PRIMARY KEY AUTOINCREMENT", s)
        s = re.sub(r"(?i)\bBOOLEAN\b", "TINYINT(1)" if dst == "mysql" else "INTEGER", s)
        s = re.sub(r"(?i)\bTIMESTAMP(?:TZ)?\b", "DATETIME" if dst == "mysql" else "TEXT", s)
        s = re.sub(r"(?i)\bJSONB\b", "JSON" if dst == "mysql" else "TEXT", s)
        s = re.sub(r"(?i)\bUUID\b", "CHAR(36)" if dst == "mysql" else "TEXT", s)
        s = re.sub(r"(?i)\bBYTEA\b", "BLOB", s)
        s = re.sub(r"(?i)\bDOUBLE PRECISION\b", "DOUBLE" if dst == "mysql" else "REAL", s)
        if dst == "mysql":
            s = re.sub(r"(?i)\bLIMIT\s+(\d+)\s+OFFSET\s+(\d+)", r"LIMIT \2, \1", s).replace('"', "`")
        s = re.sub(r"::\w+(?:\(\d+\))?", "", s)
        s = re.sub(r"(?i)\bILIKE\b", "LIKE", s)
        if dst == "sqlite":
            s = re.sub(r"(?i)\bnow\(\)", "CURRENT_TIMESTAMP", s)
        notes.append("Casts (::type) were removed. Check arrays, JSONB operators and ILIKE by hand.")
    else:
        s = re.sub(r"(?i)\bINTEGER PRIMARY KEY AUTOINCREMENT\b", "SERIAL PRIMARY KEY" if dst == "postgres" else "INT AUTO_INCREMENT PRIMARY KEY", s)
        s = re.sub(r"(?i)\bREAL\b", "DOUBLE PRECISION" if dst == "postgres" else "DOUBLE", s)
        if dst == "mysql":
            s = s.replace('"', "`")
        notes.append("SQLite types are loose. Check the converted column types.")
    return s, notes


@tool(CAT, "sql-dialect-converter", "sql", "SQL Dialect Converter", "ឧបករណ៍បំលែង SQL រវាង MySQL PostgreSQL និង SQLite",
      "Convert common DDL and queries between MySQL, PostgreSQL and SQLite: auto-increment keys, quote style, types and LIMIT/OFFSET.",
      "បំលែង DDL និងសំណួរទូទៅរវាង MySQL PostgreSQL និង SQLite៖ auto-increment ស្ទីលសញ្ញាសម្រង់ ប្រភេទទិន្នន័យ និង LIMIT/OFFSET។",
      [sel("from", "Convert from", "mysql", DIALECTS), sel("to", "Convert to", "postgres", DIALECTS), area("sql", "SQL", "CREATE TABLE `users` (\n  `id` INT AUTO_INCREMENT PRIMARY KEY,\n  `active` TINYINT(1) NOT NULL,\n  `created` DATETIME\n) ENGINE=InnoDB;\nSELECT `id` FROM `users` LIMIT 20, 10;")])
def sql_dialect_converter(p, files_in, limits):
    out, notes = _convert(p["sql"], p["from"], p["to"])
    return rep(p, {"answer": f"{dict(DIALECTS)[p['from']]} -> {dict(DIALECTS)[p['to']]}", "changed": "yes" if out != p["sql"] else "no", "notes": "\n".join(notes), "sql": out}, limits)


# ------------------------------------------------------------------ 14
@tool(CAT, "sql-index-advisor-checker", "sql", "SQL Index Advisor", "ឧបករណ៍ណែនាំ Index សម្រាប់ SQL",
      "Read your SELECT queries (WHERE, JOIN, ORDER BY) and suggest composite indexes: equality columns first, then range, then sort. Existing indexes in your DDL are respected.",
      "អានសំណួរ SELECT របស់អ្នក (WHERE JOIN ORDER BY) ហើយណែនាំ composite index៖ ជួរស្មើមុន បន្ទាប់ជួរចន្លោះ រួចតម្រៀប។ Index ដែលមានក្នុង DDL ត្រូវបានគោរព។",
      [area("queries", "SELECT queries (end each with a semicolon)", "SELECT * FROM orders WHERE user_id = 5 AND status = 'paid' AND created_at > '2026-01-01' ORDER BY created_at DESC;\nSELECT o.id FROM orders o JOIN users u ON u.id = o.user_id WHERE u.email = 'a@b.com';"),
       area("ddl", "Existing CREATE INDEX statements (optional)", "CREATE INDEX idx_orders_user ON orders (user_id);", required=False)])
def sql_index_advisor_checker(p, files_in, limits):
    existing = {}
    for m in re.finditer(r"(?is)create\s+(?:unique\s+)?index\s+\S+\s+on\s+([\w.\"`]+)\s*\((.*?)\)", p["ddl"]):
        existing.setdefault(re.sub(r'[`"]', "", m.group(1)), []).append([re.sub(r'[`"\s]', "", re.sub(r"(?i)\s+(asc|desc)$", "", c.strip())) for c in m.group(2).split(",")])
    qs = [q.strip() for q in re.split(r";\s*", p["queries"]) if q.strip()]
    if not qs:
        raise err("EMPTY_INPUT", "Please paste at least one query.")
    stop = {"on", "where", "join", "left", "right", "inner", "outer", "order", "group", "limit", "using", "set", "and", "or"}
    sugg = {}
    for q in qs:
        q1 = re.sub(r"\s+", " ", q)
        aliases = {}
        for m in re.finditer(r"(?i)\b(?:from|join)\s+([\w.]+)(?:\s+(?:as\s+)?(\w+))?", q1):
            tbl_name = m.group(1).split(".")[-1]
            al = m.group(2) if m.group(2) and m.group(2).lower() not in stop else None
            aliases[(al or tbl_name).lower()] = tbl_name
            aliases[tbl_name.lower()] = tbl_name
        first = next(iter(aliases.values()), None)
        eq, rng, order = {}, {}, {}

        def tbl(a):
            return aliases.get(a.lower()) if a else first
        wm = re.search(r"(?i)\bwhere\b(.*?)(?=\bgroup by\b|\border by\b|\blimit\b|$)", q1)
        for m in re.finditer(r"(?i)(?:(\w+)\.)?(\w+)\s*(<>|!=|>=|<=|=|>|<|\blike\b|\bin\b|\bbetween\b)", wm.group(1) if wm else ""):
            t = tbl(m.group(1))
            if t and m.group(2).lower() not in ("and", "or", "not"):
                dest = eq if m.group(3) in ("=",) or m.group(3).lower() == "in" else rng
                if m.group(2) not in dest.setdefault(t, []):
                    dest[t].append(m.group(2))
        for m in re.finditer(r"(?i)\bon\s+(?:(\w+)\.)?(\w+)\s*=\s*(?:(\w+)\.)?(\w+)", q1):
            for a, c in ((m.group(1), m.group(2)), (m.group(3), m.group(4))):
                t = tbl(a)
                if t and c not in eq.setdefault(t, []):
                    eq[t].append(c)
        om = re.search(r"(?i)\border by\b(.*?)(?=\blimit\b|$)", q1)
        for part in (om.group(1).split(",") if om else []):
            mm = re.match(r"\s*(?:(\w+)\.)?(\w+)", part)
            t = tbl(mm.group(1)) if mm else None
            if t:
                order.setdefault(t, []).append(mm.group(2))
        for t in set(eq) | set(rng) | set(order):
            cols = list(eq.get(t, []))
            for c in rng.get(t, [])[:1] + order.get(t, []):
                if c not in cols:
                    cols.append(c)
            if cols:
                sugg.setdefault(t, set()).add(tuple(cols[:4]))
    rows = []
    for t, sets in sorted(sugg.items()):
        for cols in sorted(sets):
            covered = any(e[:len(cols)] == list(cols) for e in existing.get(t, []))
            rows.append({"table": t, "suggestedIndex": f"CREATE INDEX idx_{t}_{'_'.join(cols)} ON {t} ({', '.join(cols)});", "status": "already covered by an existing index" if covered else "suggested"})
    return rep(p, {"answer": f"{sum(1 for r in rows if r['status'] == 'suggested')} new index suggestion(s) from {len(qs)} query(ies)", "queries": len(qs), "suggestions": rows, "note": "Rules of thumb only. Test with EXPLAIN on real data, because every index slows writes and uses disk."}, limits)


# ------------------------------------------------------------------ 15
@tool(CAT, "sql-in-clause-list-formatter", "sql", "SQL IN Clause List Formatter", "ឧបករណ៍ធ្វើទ្រង់ទ្រាយបញ្ជី SQL IN",
      "Turn a messy list of IDs or words (one per line, or separated by commas) into a safely quoted SQL IN (...) list or VALUES list, with duplicates removed and optional chunking.",
      "បំលែងបញ្ជី ID ឬពាក្យរញ៉េរញ៉ៃ (មួយក្នុងមួយបន្ទាត់ ឬបំបែកដោយក្បៀស) ទៅជាបញ្ជី SQL IN (...) ឬ VALUES ដែលដាក់សញ្ញាសម្រង់ដោយសុវត្ថិភាព លុបស្ទួន និងបំបែកជាបំណែក។",
      [area("items", "Items (one per line, or comma separated)", "101\n102\n103\n103\nO'Brien"), sel("style", "Output style", "in", [("in", "WHERE col IN (...)"), ("values", "VALUES (...), (...)"), ("list", "Plain list (...)")]), sel("quote", "Quoting", "auto", [("auto", "Numbers bare, text quoted"), ("always", "Quote everything"), ("never", "Quote nothing")]),
       text("column", "Column name (IN style)", "id", "id", "id"), num("chunk", "Items per list (0 = one list)", 0, 0, 10000), boolean("dedupe", "Remove duplicates", True)])
def sql_in_clause_list_formatter(p, files_in, limits):
    items = []
    for ln in p["items"].split("\n"):
        parts = ln.split(",") if "," in ln and "'" not in ln and '"' not in ln else [ln]
        for x in parts:
            x = x.strip()
            if x[:1] in ("'", '"') and x[-1:] == x[:1] and len(x) > 1:
                x = x[1:-1]
            if x:
                items.append(x)
    if not items:
        raise err("EMPTY_INPUT", "Please add at least one item.")
    if len(items) > 50000:
        raise err("TOO_MANY_LINES", "Use up to 50,000 items.")
    n0 = len(items)
    if p["dedupe"]:
        items = list(dict.fromkeys(items))

    def lit(x):
        isnum = re.fullmatch(r"-?\d+(\.\d+)?", x) is not None
        if p["quote"] == "never" or (p["quote"] == "auto" and isnum):
            if not re.fullmatch(r"[\w.\-]+", x):
                raise err("UNSAFE_UNQUOTED", f"'{x[:20]}' needs quotes. Choose a quoting mode that quotes text.")
            return x
        return "'" + x.replace("'", "''") + "'"
    lits = [lit(x) for x in items]
    chunks = [lits[i:i + p["chunk"]] for i in range(0, len(lits), p["chunk"])] if p["chunk"] else [lits]
    col = p["column"].strip() or "id"
    if p["style"] == "in":
        sql = "WHERE " + "\n   OR ".join(f"{col} IN ({', '.join(c)})" for c in chunks)
    elif p["style"] == "values":
        sql = "VALUES\n" + ",\n".join(f"  ({v})" for c in chunks for v in c)
    else:
        sql = ",\n".join("(" + ", ".join(c) + ")" for c in chunks)
    return rep(p, {"answer": f"{len(items)} item(s) in {len(chunks)} list(s)", "items": len(items), "duplicatesRemoved": n0 - len(items), "lists": len(chunks), "sql": sql}, limits)


# ------------------------------------------------------------------ 16
@tool(CAT, "db-backup-restore-command-builder", "design", "Database Backup & Restore Command Builder", "ឧបករណ៍បង្កើតពាក្យបញ្ជាបម្រុងទុក និងស្ដារមូលដ្ឋានទិន្នន័យ",
      "Write pg_dump / pg_restore, mysqldump / mysql or mongodump / mongorestore commands from your host, user and database. Passwords are never put in the command.",
      "សរសេរពាក្យបញ្ជា pg_dump / pg_restore mysqldump / mysql ឬ mongodump / mongorestore ពី host user និងមូលដ្ឋានទិន្នន័យរបស់អ្នក។ ពាក្យសម្ងាត់មិនដាក់ក្នុងពាក្យបញ្ជាទេ។",
      [sel("db", "Database", "postgres", [("postgres", "PostgreSQL"), ("mysql", "MySQL / MariaDB"), ("mongodb", "MongoDB")]), text("host", "Host", "localhost", "localhost", "localhost"), num("port", "Port (0 = default)", 0, 0, 65535), text("user", "User", "app", "app", "app"), text("database", "Database name", "shop", "shop", "shop"),
       sel("format", "Backup format", "custom", [("custom", "Compressed (custom / gzip)"), ("plain", "Plain SQL / folder")]), boolean("schema_only", "Structure only (no data)", False), text("file", "Backup file name (no spaces)", "shop-backup", "shop-backup", "shop-backup")])
def db_backup_restore_command_builder(p, files_in, limits):
    for k in ("host", "user", "database", "file"):
        if not p[k].strip() or not re.fullmatch(r"[A-Za-z0-9_.\-]+", p[k].strip()):
            raise err("INVALID_NAME", f"{k.capitalize()} may only contain letters, numbers, dots, dashes and underscores.")
    h, u, d, f = p["host"].strip(), p["user"].strip(), p["database"].strip(), p["file"].strip()
    so = p["schema_only"]
    if p["db"] == "postgres":
        port = p["port"] or 5432
        if p["format"] == "custom":
            bk = f"pg_dump -h {h} -p {port} -U {u} -Fc{' --schema-only' if so else ''} -f {f}.dump {d}"
            rs = f"pg_restore -h {h} -p {port} -U {u} -d {d} --clean --if-exists {f}.dump"
        else:
            bk = f"pg_dump -h {h} -p {port} -U {u}{' --schema-only' if so else ''} -f {f}.sql {d}"
            rs = f"psql -h {h} -p {port} -U {u} -d {d} -f {f}.sql"
        env = "Set PGPASSWORD or use ~/.pgpass so the password is not typed in the command."
    elif p["db"] == "mysql":
        port = p["port"] or 3306
        base = f"mysqldump -h {h} -P {port} -u {u} -p --single-transaction --routines{' --no-data' if so else ''} {d}"
        bk = base + (f" | gzip > {f}.sql.gz" if p["format"] == "custom" else f" > {f}.sql")
        rs = (f"gunzip < {f}.sql.gz | " if p["format"] == "custom" else "") + f"mysql -h {h} -P {port} -u {u} -p {d}" + ("" if p["format"] == "custom" else f" < {f}.sql")
        env = "-p asks for the password. Do not write it in the command."
    else:
        port = p["port"] or 27017
        bk = f"mongodump --host {h} --port {port} -u {u} --authenticationDatabase admin --db {d}" + (f" --archive={f}.gz --gzip" if p["format"] == "custom" else f" --out {f}")
        rs = f"mongorestore --host {h} --port {port} -u {u} --authenticationDatabase admin " + (f"--archive={f}.gz --gzip --drop" if p["format"] == "custom" else f"--drop {f}")
        env = "The Mongo tools prompt for the password. Do not write it in the command."
    return rep(p, {"answer": f"Backup and restore commands for {d}", "backup": bk, "restore": rs, "passwordNote": env, "tip": "Test a restore on a spare server before you rely on a backup."}, limits)


# ------------------------------------------------------------------ 17
_SIZES = {"smallint": 2, "int": 4, "integer": 4, "bigint": 8, "serial": 4, "bigserial": 8, "bool": 1, "boolean": 1, "float": 8, "double": 8, "real": 4, "date": 4, "timestamp": 8, "timestamptz": 8, "uuid": 16, "text": 60, "json": 200, "jsonb": 200, "numeric": 12, "decimal": 12}


def _col_size(t: str) -> float:
    t = t.strip().lower()
    m = re.fullmatch(r"(?:var)?char\((\d+)\)", t)
    if m:
        return min(int(m.group(1)), 400) * 0.6 + 1
    base = re.sub(r"\(.*", "", t)
    if base in _SIZES:
        return float(_SIZES[base])
    raise err("UNKNOWN_TYPE", f"The type '{t[:20]}' is not known. Try int, bigint, varchar(n), text, uuid, timestamp, date, numeric, bool.")


@tool(CAT, "database-storage-size-estimator", "design", "Database Storage Size Estimator", "ឧបករណ៍ប៉ាន់ស្មានទំហំផ្ទុកមូលដ្ឋានទិន្នន័យ",
      "Estimate the disk size of a table and its indexes for a number of million rows from the column types, with row overhead and a fill factor.",
      "ប៉ាន់ស្មានទំហំថាសនៃតារាង និង index សម្រាប់ចំនួនជាលានជួរ ពីប្រភេទជួរឈរ ជាមួយ overhead ក្នុងជួរ និង fill factor។",
      [area("columns", "Columns (name type)", "id bigint\nemail varchar(255)\nname varchar(100)\nbalance numeric\ncreated_at timestamp"), area("indexes", "Indexes (one per line: column names)", "id\nemail", required=False), num("rows_million", "Rows (millions)", 10.0, 0.001, 100000), num("overhead", "Row overhead (bytes)", 28, 0, 200), num("fill", "Page fill (%)", 80, 30, 100)])
def database_storage_size_estimator(p, files_in, limits):
    sizes = {}
    for i, ln in enumerate(lines_of(p["columns"], cap=300), 1):
        parts = ln.split(None, 1)
        if len(parts) != 2:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') should look like: name type")
        sizes[parts[0]] = _col_size(parts[1])
    if not sizes:
        raise err("EMPTY_INPUT", "Please add at least one column.")
    rows = p["rows_million"] * 1e6
    row_b = sum(sizes.values()) + p["overhead"]
    table = rows * row_b / (p["fill"] / 100)
    idx_rows, total_idx = [], 0.0
    for ln in lines_of(p["indexes"], cap=50):
        cs = [c.strip() for c in re.split(r"[,\s]+", ln) if c.strip()]
        for c in cs:
            if c not in sizes:
                raise err("UNKNOWN_COLUMN", f"Index column '{c[:30]}' is not in your column list.")
        ib = rows * (sum(sizes[c] for c in cs) + 12) / 0.7
        total_idx += ib
        idx_rows.append({"index": ", ".join(cs), "size": _human(ib)})
    return rep(p, {"answer": f"About {_human(table + total_idx)} for {p['rows_million']:g} million rows", "bytesPerRow": round(row_b, 1), "tableSize": _human(table), "indexSize": _human(total_idx), "totalSize": _human(table + total_idx), "totalBytes": round(table + total_idx), "indexes": idx_rows,
                   "note": "Planning estimate. Real size depends on the engine, compression, TOAST and bloat. Add room for backups and growth."}, limits)


# ------------------------------------------------------------------ 18
def _jp_tokens(path: str):
    s = path.strip()
    if not s.startswith("$"):
        raise err("INVALID_PATH", "The path must start with $, for example $.items[0].name")
    i, toks = 1, []
    while i < len(s):
        if s.startswith("..", i):
            toks.append(("rec", None))
            i += 2
            if i < len(s) and s[i] not in "[.":
                m = re.match(r"[\w\-*]+", s[i:])
                if not m:
                    raise err("INVALID_PATH", "Bad name after '..'.")
                toks.append(("key", m.group(0)) if m.group(0) != "*" else ("wild", None))
                i += len(m.group(0))
        elif s[i] == ".":
            m = re.match(r"\.([\w\-]+|\*)", s[i:])
            if not m:
                raise err("INVALID_PATH", f"Unexpected text at position {i}.")
            toks.append(("key", m.group(1)) if m.group(1) != "*" else ("wild", None))
            i += len(m.group(0))
        elif s[i] == "[":
            depth, j = 0, -1
            for k in range(i, len(s)):
                depth += s[k] == "["
                depth -= s[k] == "]"
                if depth == 0:
                    j = k
                    break
            if j < 0:
                raise err("INVALID_PATH", "A [ is not closed.")
            inner = s[i + 1:j].strip()
            if inner == "*":
                toks.append(("wild", None))
            elif re.fullmatch(r"-?\d+", inner):
                toks.append(("idx", int(inner)))
            elif re.fullmatch(r"(-?\d*):(-?\d*)", inner):
                a, b = inner.split(":")
                toks.append(("slice", (int(a) if a else None, int(b) if b else None)))
            elif re.fullmatch(r"'[^']*'|\"[^\"]*\"", inner):
                toks.append(("key", inner[1:-1]))
            elif inner.startswith("?(") and inner.endswith(")"):
                toks.append(("filter", inner[2:-1].strip()))
            else:
                raise err("INVALID_PATH", f"Cannot understand [{inner[:30]}].")
            i = j + 1
        else:
            raise err("INVALID_PATH", f"Unexpected text at position {i}.")
    return toks


def _cmp_val(tok: str, node):
    tok = tok.strip()
    if tok.startswith("@"):
        cur = node
        for part in re.findall(r"[\w\-]+", tok[1:]):
            cur = cur.get(part) if isinstance(cur, dict) else None
        return cur
    try:
        return json.loads(tok.replace("'", '"'))
    except ValueError:
        raise err("INVALID_PATH", f"Cannot read the value '{tok[:20]}' in the filter.") from None


def _filter_ok(expr: str, node) -> bool:
    for orp in re.split(r"\s*\|\|\s*", expr):
        good = True
        for term in re.split(r"\s*&&\s*", orp):
            m = re.fullmatch(r"\s*(@[\w.\-]*)\s*(==|!=|>=|<=|>|<)\s*(.+?)\s*", term)
            if not m:
                good = good and (bool(_cmp_val(term, node)) if term.strip().startswith("@") else False)
                continue
            a, b = _cmp_val(m.group(1), node), _cmp_val(m.group(3), node)
            try:
                r = {"==": a == b, "!=": a != b, ">": a > b, "<": a < b, ">=": a >= b, "<=": a <= b}[m.group(2)]
            except TypeError:
                r = False
            good = good and r
        if good:
            return True
    return False


def _jp_eval(toks, data):
    cur = [data]
    for kind, arg in toks:
        nxt = []
        for n in cur:
            if kind == "key":
                if isinstance(n, dict) and arg in n:
                    nxt.append(n[arg])
            elif kind == "idx":
                if isinstance(n, list) and -len(n) <= arg < len(n):
                    nxt.append(n[arg])
            elif kind == "wild":
                nxt += list(n.values()) if isinstance(n, dict) else (list(n) if isinstance(n, list) else [])
            elif kind == "slice":
                if isinstance(n, list):
                    nxt += n[arg[0]:arg[1]]
            elif kind == "filter":
                if isinstance(n, list):
                    nxt += [x for x in n if _filter_ok(arg, x)]
            elif kind == "rec":
                stack = [n]
                while stack:
                    x = stack.pop(0)
                    nxt.append(x)
                    stack += list(x.values()) if isinstance(x, dict) else (list(x) if isinstance(x, list) else [])
        cur = nxt
        if len(cur) > 5000:
            raise err("TOO_MANY_MATCHES", "More than 5,000 matches. Use a narrower path.")
    return cur


@tool(CAT, "jsonb-path-query-tester", "sql", "JSONPath & JSONB Path Query Tester", "ឧបករណ៍សាកល្បង JSONPath និង JSONB Path",
      "Test JSONPath expressions such as $.items[*].name, $..price, $.users[?(@.age > 18)] or slices on pasted JSON, and see every match with the result count.",
      "សាកល្បង JSONPath ដូចជា $.items[*].name $..price $.users[?(@.age > 18)] ឬ slice លើ JSON ដែលបានបិទភ្ជាប់ ហើយមើលលទ្ធផលដែលត្រូវគ្នា និងចំនួន។",
      [area("json", "JSON", '{"store": {"items": [{"name": "Pen", "price": 1.5, "tags": ["a"]}, {"name": "Book", "price": 12, "tags": []}, {"name": "Bag", "price": 30}]}}'), text("path", "Path", "$.store.items[?(@.price > 5)].name", "$.items[*].name", "$.store.items[?(@.price > 5)].name")])
def jsonb_path_query_tester(p, files_in, limits):
    try:
        data = json.loads(p["json"])
    except ValueError:
        raise err("INVALID_JSON", "The JSON could not be read. Check commas, quotes and brackets.") from None
    res = _jp_eval(_jp_tokens(p["path"]), data)
    return rep(p, {"answer": f"{len(res)} match(es) for {p['path'].strip()}", "matches": len(res), "firstMatch": json.dumps(res[0], ensure_ascii=False) if res else "(none)", "results": json.dumps(res, indent=2, ensure_ascii=False)}, limits)


# ------------------------------------------------------------------ 19
def _tok_values(s: str):
    out, i, n = [], 0, len(s)
    while i < n:
        c = s[i]
        if c in " \t\r\n,":
            i += 1
        elif c == "'":
            j, buf = i + 1, ""
            closed = False
            while j < n:
                if s[j] == "'" and j + 1 < n and s[j + 1] == "'":
                    buf += "'"
                    j += 2
                elif s[j] == "\\" and j + 1 < n:
                    buf += s[j + 1]
                    j += 2
                elif s[j] == "'":
                    closed = True
                    break
                else:
                    buf += s[j]
                    j += 1
            if not closed:
                raise err("INVALID_SQL", "A quote is not closed in the VALUES list.")
            out.append(buf)
            i = j + 1
        else:
            v = re.match(r"[^,\s)]+", s[i:]).group(0)
            u = v.upper()
            out.append(None if u == "NULL" else True if u == "TRUE" else False if u == "FALSE" else int(v) if re.fullmatch(r"-?\d+", v) else float(v) if re.fullmatch(r"-?\d*\.\d+(e[+-]?\d+)?", v, re.I) else v)
            i += len(v)
    return out


@tool(CAT, "sql-insert-to-json-csv-converter", "sql", "SQL INSERT to JSON/CSV Converter", "ឧបករណ៍បំលែង SQL INSERT ទៅ JSON/CSV",
      "Read INSERT INTO table (columns) VALUES (...), (...) statements and turn the rows back into JSON or CSV.",
      "អាន INSERT INTO table (columns) VALUES (...), (...) ហើយបំលែងជួរត្រឡប់ទៅជា JSON ឬ CSV។",
      [area("sql", "INSERT statements", "INSERT INTO users (id, name, note) VALUES (1, 'Dara', 'it''s ok'), (2, 'Sok', NULL);\nINSERT INTO users (id, name, note) VALUES (3, 'Maria', 'x');"), sel("format", "Output", "json", [("json", "JSON"), ("csv", "CSV")])])
def sql_insert_to_json_csv_converter(p, files_in, limits):
    rows, cols_all, tables = [], [], set()
    src = p["sql"]
    heads = list(re.finditer(r"(?is)insert\s+(?:ignore\s+)?into\s+([\w.`\"]+)\s*(?:\(([^)]*)\))?\s*values\s*", src))
    if not heads:
        raise err("NO_INSERTS", "No INSERT ... VALUES statements were found.")
    for hm in heads:
        tables.add(re.sub(r'[`"]', "", hm.group(1)))
        cols = [re.sub(r'[`"\s]', "", c) for c in hm.group(2).split(",")] if hm.group(2) else None
        i, n = hm.end(), len(src)
        while i < n:
            while i < n and src[i] in " \t\r\n,":
                i += 1
            if i >= n or src[i] != "(":
                break
            j, depth, q = i + 1, 1, False
            while j < n and depth:
                ch = src[j]
                if q:
                    if ch == "'" and j + 1 < n and src[j + 1] == "'":
                        j += 1
                    elif ch == "'":
                        q = False
                elif ch == "'":
                    q = True
                elif ch == "(":
                    depth += 1
                elif ch == ")":
                    depth -= 1
                j += 1
            if depth:
                raise err("INVALID_SQL", "A bracket is not closed in the VALUES list.")
            vals = _tok_values(src[i + 1:j - 1])
            names = cols or [f"col{k + 1}" for k in range(len(vals))]
            if len(vals) != len(names):
                raise err("COLUMN_MISMATCH", f"A row has {len(vals)} value(s) but {len(names)} column(s).")
            rows.append(dict(zip(names, vals)))
            for c in names:
                if c not in cols_all:
                    cols_all.append(c)
            i = j
            if len(rows) > 50000:
                raise err("TOO_MANY_LINES", "More than 50,000 rows.")
    if not rows:
        raise err("NO_INSERTS", "No rows were found after VALUES.")
    if p["format"] == "csv":
        b = io.StringIO()
        w = csv.writer(b)
        w.writerow(cols_all)
        for r in rows:
            w.writerow(["" if r.get(c) is None else r.get(c) for c in cols_all])
        out = b.getvalue()
    else:
        out = json.dumps(rows, indent=2, ensure_ascii=False)
    return rep(p, {"answer": f"{len(rows)} row(s) from {len(tables)} table(s)", "rows": len(rows), "tables": ", ".join(sorted(tables)), "columns": ", ".join(cols_all), "output": out}, limits)


# ------------------------------------------------------------------ 20
_LINT = [
    (r"(?is)\bdelete\s+from\s+[\w.`\"]+\s*(?=;|$)", "high", "DELETE without WHERE removes every row."),
    (r"(?is)\bupdate\s+[\w.`\"]+\s+set\s+(?:(?!\bwhere\b|;).)*(?=;|$)", "high", "UPDATE without WHERE changes every row."),
    (r"(?is)\bdrop\s+(table|database|schema|index|view)\b", "high", "DROP permanently removes an object."),
    (r"(?is)\btruncate\b", "high", "TRUNCATE empties a table and cannot be rolled back in some databases."),
    (r"(?is)'\s*\+\s*\w+|\"\s*\+\s*\w+|\$\{[^}]+\}|'\s*\.\s*\$\w+|\|\|\s*\w+\s*\|\|", "high", "Text is being joined into the query. This can allow SQL injection. Use parameters."),
    (r"(?is)\bor\s+1\s*=\s*1\b|\bor\s+'1'\s*=\s*'1'", "high", "OR 1=1 always matches every row and is a common injection pattern."),
    (r"(?is)\bgrant\s+all\b", "medium", "GRANT ALL gives too many privileges."),
    (r"(?is)\bselect\s+(distinct\s+)?\*", "medium", "SELECT * reads every column. List the columns you need."),
    (r"(?is)\blike\s+'%[^']*'", "medium", "A LIKE that starts with % cannot use a normal index."),
    (r"(?is)\bnot\s+in\s*\(\s*select", "medium", "NOT IN with a subquery returns nothing if the subquery has a NULL. Use NOT EXISTS."),
    (r"(?is)\bselect\b[^;]*?\bfrom\b[^;]*?(?=;|$)(?<!limit)", "low", None),
    (r"(?is)\border\s+by\s+rand(om)?\(\)", "low", "ORDER BY RANDOM sorts the whole table and is slow on big tables."),
    (r"(?is)\binsert\s+into\s+[\w.`\"]+\s+values\b", "low", "INSERT without a column list breaks when the table changes."),
]


@tool(CAT, "sql-static-safety-lint-checker", "sql", "SQL Safety Lint Checker", "ឧបករណ៍ពិនិត្យសុវត្ថិភាព SQL",
      "Scan pasted SQL for risky patterns: DELETE or UPDATE without WHERE, DROP, TRUNCATE, SELECT *, string-joined queries and other common problems, with a severity for each.",
      "ស្កេន SQL ដែលបានបិទភ្ជាប់រកគំរូគ្រោះថ្នាក់៖ DELETE ឬ UPDATE គ្មាន WHERE DROP TRUNCATE SELECT * សំណួរភ្ជាប់អត្ថបទ និងបញ្ហាទូទៅផ្សេងៗ ជាមួយកម្រិតធ្ងន់ធ្ងរ។",
      [area("sql", "SQL to check", "DELETE FROM orders;\nUPDATE users SET active = 0;\nSELECT * FROM users WHERE name LIKE '%son';\nSELECT id FROM users WHERE id = ' + userId;")])
def sql_static_safety_lint_checker(p, files_in, limits):
    sql = re.sub(r"--[^\n]*|/\*.*?\*/", " ", p["sql"], flags=re.S)
    found = []
    for rx, sev, msg in _LINT:
        if msg is None:
            for st in re.finditer(r"(?is)\bselect\b[^;]*", sql):
                body = st.group(0)
                if re.search(r"(?is)\bfrom\b", body) and not re.search(r"(?is)\b(where|limit|top|fetch|group\s+by|join)\b", body):
                    found.append({"line": sql.count("\n", 0, st.start()) + 1, "severity": "low", "problem": "No WHERE or LIMIT: this may read the whole table.", "snippet": re.sub(r"\s+", " ", body)[:60]})
            continue
        for m in re.finditer(rx, sql):
            found.append({"line": sql.count("\n", 0, m.start()) + 1, "severity": sev, "problem": msg, "snippet": re.sub(r"\s+", " ", m.group(0))[:60]})
    found.sort(key=lambda r: ({"high": 0, "medium": 1, "low": 2}[r["severity"]], r["line"]))
    c = {s: sum(1 for r in found if r["severity"] == s) for s in ("high", "medium", "low")}
    return rep(p, {"answer": "No risky patterns found" if not found else f"{len(found)} issue(s): {c['high']} high, {c['medium']} medium, {c['low']} low", "high": c["high"], "medium": c["medium"], "low": c["low"], "issues": found, "note": "A pattern check only. It cannot know your data or prove a query is safe."}, limits)
