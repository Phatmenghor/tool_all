"""Real-input tests for the 20 Database Tools: read-only SQLite safety and exact SQL known answers."""
from __future__ import annotations

import json
import os
import sqlite3
import tempfile

import pytest

import xcat
from app.errors import ToolError
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("db")}


def _mkdb(extra=False) -> bytes:
    with tempfile.TemporaryDirectory() as t:
        p = os.path.join(t, "a.db")
        c = sqlite3.connect(p)
        c.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, age INT)")
        c.executemany("INSERT INTO users (name, age) VALUES (?, ?)", [(f"u{i}", 20 + i) for i in range(1500)])
        c.execute("CREATE INDEX idx_users_name ON users(name)")
        if extra:
            c.execute("CREATE TABLE logs (id INTEGER, msg TEXT)")
            c.execute("ALTER TABLE users ADD COLUMN email TEXT")
        c.commit()
        c.close()
        return open(p, "rb").read()


DB1, DB2 = _mkdb(), _mkdb(True)
_SAMPLES = {s: [("a.db", DB1)] for s in _META if _META[s]["files"]}
_SAMPLES["sqlite-schema-diff-comparator"] = [("a.db", DB1), ("b.db", DB2)]


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json", r.mime
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)


def test_query_runner():
    d = jcall("sqlite-readonly-query-runner", [("a.db", DB1)], query="SELECT count(*) AS n FROM users", limit=10)
    assert d["rowCount"] == 1 and d["columns"] == "n"
    d = jcall("sqlite-readonly-query-runner", [("a.db", DB1)], query="SELECT id FROM users", limit=1000)
    assert d["rowCount"] == 1000 and d["truncated"] == "yes"
    for bad in ("DELETE FROM users", "DROP TABLE users", "PRAGMA writable_schema=1", "SELECT 1; SELECT 2", "ATTACH DATABASE 'x' AS y"):
        fails("sqlite-readonly-query-runner", "QUERY_NOT_ALLOWED" if not bad.startswith("SELECT 1") else "MULTIPLE_STATEMENTS", [("a.db", DB1)], query=bad)
    fails("sqlite-readonly-query-runner", "INVALID_DATABASE", [("a.db", b"not a database at all, just text....")], query="SELECT 1")
    r = call("sqlite-readonly-query-runner", [("a.db", DB1)], query="SELECT name FROM users ORDER BY id LIMIT 3", format="csv")
    assert r.data.decode("utf-8-sig").splitlines() == ["name", "u0", "u1", "u2"]


def test_exporter():
    d = jcall("sqlite-table-exporter", [("a.db", DB1)], table="")
    assert d["tables"][0]["table"] == "users" and d["tables"][0]["rows"] == 1500
    fails("sqlite-table-exporter", "TABLE_NOT_FOUND", [("a.db", DB1)], table="nope")
    r = call("sqlite-table-exporter", [("a.db", DB1)], table="users", limit=5, format="json")
    assert len(json.loads(r.data)) == 5


def test_schema_diff():
    d = jcall("sqlite-schema-diff-comparator", [("a.db", DB1), ("b.db", DB2)])
    kinds = {(c["change"], c["table"]) for c in d["changes"]}
    assert ("table added", "logs") in kinds and ("column added", "users") in kinds
    assert jcall("sqlite-schema-diff-comparator", [("a.db", DB1), ("b.db", DB1)])["differences"] == 0


def test_ddl_builder():
    d = jcall("sql-create-table-ddl-builder")
    assert "BIGSERIAL" in d["ddl"] and "PRIMARY KEY (id)" in d["ddl"] and d["ddl"].endswith(";")
    d = jcall("sql-create-table-ddl-builder", dialect="mysql")
    assert "AUTO_INCREMENT" in d["ddl"] and "InnoDB" in d["ddl"]
    d = jcall("sql-create-table-ddl-builder", dialect="sqlite")
    assert "INTEGER PRIMARY KEY AUTOINCREMENT" in d["ddl"]
    fails("sql-create-table-ddl-builder", "UNKNOWN_TYPE", columns="a | wibble")


def test_ddl_runs_in_sqlite():
    d = jcall("sql-create-table-ddl-builder", dialect="sqlite")
    sqlite3.connect(":memory:").execute(d["ddl"])


def test_json_csv_to_sql():
    d = jcall("json-csv-to-sql-ddl-inserts")
    assert d["rows"] == 2 and d["inserts"] == 1
    types = {t["column"]: t["type"] for t in d["guessedTypes"]}
    assert types == {"id": "int", "name": "text", "price": "float", "created": "date"}
    con = sqlite3.connect(":memory:")
    d = jcall("json-csv-to-sql-ddl-inserts", dialect="sqlite")
    con.executescript(d["sql"])
    assert con.execute("SELECT count(*) FROM products").fetchone()[0] == 2
    d = jcall("json-csv-to-sql-ddl-inserts", data='[{"a": "it\'s"}]')
    assert "'it''s'" in d["sql"]


def test_minifier():
    d = jcall("sql-minifier-compressor")
    assert d["sql"] == "SELECT id,name FROM users WHERE note = 'two   spaces  stay' AND active = 1;", d["sql"]


def test_erd():
    d = jcall("sql-ddl-to-mermaid-erd")
    assert d["tables"] == 3 and d["relationships"] == 2
    assert "users ||--o{ orders" in d["mermaid"] and "items" in d["mermaid"]
    fails("sql-ddl-to-mermaid-erd", "NO_TABLES", ddl="select 1")


def test_connection_string():
    d = jcall("db-connection-string-builder-parser")
    assert d["uri"] == "postgresql://app:p%40ss%3Aw%2Frd@db.example.com:5432/shop?sslmode=require", d["uri"]
    assert "p%40ss" not in d["maskedUri"] and "****" in d["maskedUri"]
    d = jcall("db-connection-string-builder-parser", mode="parse")
    assert d["host"] == "db.example.com" and d["port"] == 5432 and d["user"] == "app" and d["databaseName"] == "shop"
    fails("db-connection-string-builder-parser", "INVALID_URI", mode="parse", uri="nonsense")
    fails("db-connection-string-builder-parser", "INVALID_HOST", host="a b")


def test_explain():
    d = jcall("sql-explain-plan-formatter")
    assert d["steps"] == 3 and d["sequentialScans"] == 1 and "<-- sequential scan" in d["tree"]
    pj = json.dumps([{"Plan": {"Node Type": "Seq Scan", "Relation Name": "t", "Total Cost": 500, "Plan Rows": 9}}])
    d = jcall("sql-explain-plan-formatter", plan=pj)
    assert d["sequentialScans"] == 1 and d["highestCost"] == 500
    fails("sql-explain-plan-formatter", "UNKNOWN_PLAN", plan='{"a": 1}')


def test_redis():
    d = jcall("redis-memory-ttl-estimator", type="string", keys=1000, key_bytes=10, value_bytes=100, ttl=100)
    assert d["bytesPerKey"] == 10 + 16 + 56 + 32 + 100 + 16 and d["keysExpiringPerSecond"] == 10.0


def test_mongo():
    d = jcall("mongodb-query-aggregation-builder")
    assert d["stages"] == 4 and "$group" in d["pipelineJson"] and d["mongosh"].startswith("db.orders.aggregate(")
    d = jcall("mongodb-query-aggregation-builder", mode="find", sort="name:1")
    assert d["mongosh"].startswith("db.orders.find(") and ".sort(" in d["mongosh"]
    fails("mongodb-query-aggregation-builder", "INVALID_JSON", filter="{bad")
    fails("mongodb-query-aggregation-builder", "INVALID_SORT", sort="x")


def test_seed_repeatable():
    a, b = jcall("sql-mock-seed-data-generator"), jcall("sql-mock-seed-data-generator")
    assert a["sql"] == b["sql"] and a["rows"] == 10
    assert jcall("sql-mock-seed-data-generator", seed=7)["sql"] != a["sql"]
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE customers (id, name, email, balance, joined, active)")
    con.execute(jcall("sql-mock-seed-data-generator", dialect="sqlite")["sql"])
    assert con.execute("SELECT count(*) FROM customers").fetchone()[0] == 10


def test_dialect():
    d = jcall("sql-dialect-converter")
    assert "SERIAL PRIMARY KEY" in d["sql"] or "SERIAL" in d["sql"]
    assert "BOOLEAN" in d["sql"] and "TIMESTAMP" in d["sql"] and "LIMIT 10 OFFSET 20" in d["sql"] and "`" not in d["sql"] and "ENGINE" not in d["sql"]
    d = jcall("sql-dialect-converter", **{"from": "postgres", "to": "mysql"}, sql="SELECT id FROM t LIMIT 10 OFFSET 20")
    assert "LIMIT 20, 10" in d["sql"]


def test_index_advisor():
    d = jcall("sql-index-advisor-checker")
    sug = {r["suggestedIndex"]: r["status"] for r in d["suggestions"]}
    assert "CREATE INDEX idx_orders_status_created_at ON orders (status, created_at);" not in sug  # equality cols come first
    assert any("orders (user_id, status, created_at)" in s for s in sug), sug
    assert any("users (email" in s for s in sug), sug
    assert sug["CREATE INDEX idx_orders_user_id ON orders (user_id);"].startswith("already covered")


def test_in_clause():
    d = jcall("sql-in-clause-list-formatter")
    assert d["duplicatesRemoved"] == 1 and d["sql"] == "WHERE id IN (101, 102, 103, 'O''Brien')", d["sql"]
    d = jcall("sql-in-clause-list-formatter", chunk=2)
    assert d["lists"] == 2 and " OR " in d["sql"]
    fails("sql-in-clause-list-formatter", "UNSAFE_UNQUOTED", quote="never")


def test_backup_commands():
    d = jcall("db-backup-restore-command-builder")
    assert d["backup"] == "pg_dump -h localhost -p 5432 -U app -Fc -f shop-backup.dump shop"
    assert "pg_restore" in d["restore"]
    fails("db-backup-restore-command-builder", "INVALID_NAME", host="a;b")


def test_storage():
    d = jcall("database-storage-size-estimator", rows_million=1.0, columns="id bigint\nname varchar(100)", indexes="id", overhead=28, fill=100)
    assert d["bytesPerRow"] == 8 + 61 + 28 and d["totalBytes"] > 97000000
    fails("database-storage-size-estimator", "UNKNOWN_COLUMN", indexes="zzz")


def test_jsonpath():
    d = jcall("jsonb-path-query-tester")
    assert d["matches"] == 2 and json.loads(d["results"]) == ["Book", "Bag"]
    assert jcall("jsonb-path-query-tester", path="$..price")["matches"] == 3
    assert json.loads(jcall("jsonb-path-query-tester", path="$.store.items[0:2].name")["results"]) == ["Pen", "Book"]
    fails("jsonb-path-query-tester", "INVALID_PATH", path="store")
    fails("jsonb-path-query-tester", "INVALID_JSON", json="{")


def test_insert_to_json():
    d = jcall("sql-insert-to-json-csv-converter")
    rows = json.loads(d["output"])
    assert d["rows"] == 3 and rows[0] == {"id": 1, "name": "Dara", "note": "it's ok"} and rows[1]["note"] is None
    d = jcall("sql-insert-to-json-csv-converter", format="csv")
    assert d["output"].splitlines()[0] == "id,name,note"
    fails("sql-insert-to-json-csv-converter", "NO_INSERTS", sql="select 1")
    fails("sql-insert-to-json-csv-converter", "COLUMN_MISMATCH", sql="INSERT INTO t (a, b) VALUES (1);")


def test_lint():
    d = jcall("sql-static-safety-lint-checker")
    assert d["high"] >= 3 and d["medium"] >= 2
    assert jcall("sql-static-safety-lint-checker", sql="SELECT id FROM t WHERE id = 1 LIMIT 1;")["issues"] == []


xcat.install(globals(), "db", "db", "cat_db", "database-tools", 20, ("db_tools",), _SAMPLES)
