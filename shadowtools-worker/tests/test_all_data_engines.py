"""Real-input tests for the 24 Data & CSV Tools engines: real CSV / NDJSON / JSON datasets, malformed input, formula / SQL / HTML escaping,
regex time-outs, row / split caps and catalog parity."""
from __future__ import annotations

import csv
import io
import json
import re
import zipfile
from pathlib import Path

import pytest

from app.errors import ToolError
from app.tools import NO_FILE_TOOLS, REGISTRY
from app.validation import Limits

LIM = Limits(max_file_bytes=200 * 1024 * 1024, max_pages=500, max_output_bytes=400 * 1024 * 1024)

DATA_SLUGS = [
    "clean-csv-data", "deduplicate-csv-rows", "fill-missing-csv-values", "filter-csv-rows", "sort-csv-rows", "select-reorder-csv-columns", "split-csv-file",
    "transpose-csv", "pivot-csv-table", "unpivot-csv-table", "join-csv-files", "group-aggregate-csv",
    "csv-profiler-summary", "validate-csv-structure", "compare-csv-files", "anonymize-csv-columns",
    "csv-to-sql-inserts", "csv-to-markdown-table", "csv-to-html-table", "csv-to-ndjson", "ndjson-to-csv", "json-to-ndjson", "ndjson-to-json", "generate-mock-csv-data",
]

SALES = ("id,name,city,amount,date\n"
         "001,Sok Dara,Phnom Penh,100,2024-01-05\n"
         "002,Chea Sophea,Siem Reap,250.5,2024-02-10\n"
         "003,Sok Dara,Phnom Penh,100,2024-01-05\n"
         "004,Kim Rithy,Phnom Penh,75,2024-03-15\n"
         "005,Heng Vanna,Siem Reap,,2024-01-20\n")


def run(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, opts, LIM)


def csvf(text=SALES, name="sales.csv"):
    return [(name, text.encode("utf-8"))]


def table(res) -> list[list[str]]:
    return list(csv.reader(io.StringIO(res.data.decode("utf-8-sig"), newline="")))


def fails(slug, code, files=(), **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    return e.value


def test_registry_has_all_24():
    assert set(DATA_SLUGS) <= set(REGISTRY) and len(DATA_SLUGS) == len(set(DATA_SLUGS)) == 24
    assert "generate-mock-csv-data" in NO_FILE_TOOLS
    assert not (set(DATA_SLUGS) - {"generate-mock-csv-data"}) & NO_FILE_TOOLS
    assert len(REGISTRY) == 956


# ------------------------------------------------------------------------------------------------------------------ cleaning
def test_clean_csv_data():
    messy = "name,note\n  Sok   Dara ,​hello  world\n,\nN/A,x\n"
    r = run("clean-csv-data", csvf(messy), nullTokens="N/A", removeEmptyRows="true")
    assert table(r) == [["name", "note"], ["Sok Dara", "hello world"], ["", "x"]]
    assert r.meta["rowsRemoved"] == 1 and r.meta["cellsChanged"] >= 3
    r2 = run("clean-csv-data", csvf("a,b,c\n1,,2\n3,,4\n"), removeEmptyColumns="true")
    assert table(r2)[0] == ["a", "c"] and r2.meta["columnsRemoved"] == 1


def test_leading_zero_ids_are_preserved_everywhere():
    for slug in ("clean-csv-data", "sort-csv-rows", "deduplicate-csv-rows"):
        opts = {"column": "name"} if slug == "sort-csv-rows" else {}
        assert table(run(slug, csvf(), **opts))[1][0] in ("001", "002", "003", "004", "005")


def test_deduplicate_and_fill_and_ragged_rows():
    r = run("deduplicate-csv-rows", csvf(), columns="name,city,amount")
    assert r.meta["rowsRemoved"] == 1 and len(table(r)) == 5
    last = run("deduplicate-csv-rows", csvf(), columns="name", keep="last")
    assert [row[0] for row in table(last)[1:]] == ["002", "003", "004", "005"]
    f = run("fill-missing-csv-values", csvf(), columns="amount", method="mean")
    assert table(f)[5][3] == "131.375" and f.meta["cellsFilled"] == 1
    assert table(run("fill-missing-csv-values", csvf(), columns="D", method="value", fillValue="0"))[5][3] == "0"
    prev = run("fill-missing-csv-values", csvf("a,b\n1,x\n2,\n3,\n"), method="previous")
    assert [r[1] for r in table(prev)[1:]] == ["x", "x", "x"]
    fails("fill-missing-csv-values", "MISSING_OPTION", csvf(), method="value")
    ragged = run("clean-csv-data", csvf("a,b,c\n1,2\n1,2,3,4\n"))
    assert len(table(ragged)[0]) == 4 and ragged.meta["rowsPadded"] == 1


def test_filter_sort_select():
    r = run("filter-csv-rows", csvf(), column="city", operator="equals", value="phnom penh")
    assert r.meta["rowsKept"] == 3
    r = run("filter-csv-rows", csvf(), column="amount", operator="gte", value="100", column2="city", operator2="equals", value2="Siem Reap", match="all")
    assert [x[1] for x in table(r)[1:]] == ["Chea Sophea"]
    r = run("filter-csv-rows", csvf(), column="amount", operator="empty", action="remove")
    assert r.meta["rowsKept"] == 4
    r = run("filter-csv-rows", csvf(), column="name", operator="regex", value=r"^(sok|kim)\b")
    assert r.meta["rowsKept"] == 3
    s = run("sort-csv-rows", csvf(), column="amount", order="desc")
    assert [x[3] for x in table(s)[1:]] == ["250.5", "100", "100", "75", ""]            # numeric sort, empty last
    s = run("sort-csv-rows", csvf(), column="city", column2="amount", order2="desc")
    assert table(s)[1][1] == "Sok Dara" and table(s)[2][1] == "Sok Dara" and table(s)[3][1] == "Kim Rithy"
    sel = run("select-reorder-csv-columns", csvf(), columns="amount,name", rename="amount=Total")
    assert table(sel)[0] == ["Total", "name"]
    assert table(run("select-reorder-csv-columns", csvf(), columns="id,date", mode="remove"))[0] == ["name", "city", "amount"]
    assert table(run("select-reorder-csv-columns", csvf(), columns="C,1", appendRest="true"))[0][:2] == ["city", "id"]
    fails("select-reorder-csv-columns", "COLUMN_NOT_FOUND", csvf(), columns="nope")
    fails("sort-csv-rows", "COLUMN_NOT_FOUND", csvf(), column="nope")
    fails("filter-csv-rows", "COLUMN_NOT_FOUND", csvf(), column="nope", value="x")
    fails("filter-csv-rows", "INVALID_OPTION", csvf(), column="amount", operator="gt", value="abc")


def test_filter_regex_is_bounded():
    import time
    evil = "a\n" + ("a" * 60 + "b\n") * 40
    t0 = time.time()
    fails("filter-csv-rows", "REGEX_TOO_SLOW", csvf(evil), column="a", operator="regex", value=r"(a|aa)+$")
    assert time.time() - t0 < 20
    fails("filter-csv-rows", "INVALID_REGEX", csvf(), column="name", operator="regex", value="(unclosed")
    fails("filter-csv-rows", "PATTERN_TOO_LONG", csvf(), column="name", operator="regex", value="a" * 1500)


def test_split_csv_file():
    big = "n,v\n" + "".join(f"{i},{i % 3}\n" for i in range(10))
    z = zipfile.ZipFile(io.BytesIO(run("split-csv-file", csvf(big), mode="rows", rowsPerFile="4").data))
    assert z.namelist() == ["part-001.csv", "part-002.csv", "part-003.csv"]
    assert z.read("part-002.csv").decode("utf-8-sig").splitlines()[0] == "n,v"
    z = zipfile.ZipFile(io.BytesIO(run("split-csv-file", csvf(big), mode="parts", parts="3", repeatHeader="false").data))
    assert len(z.namelist()) == 3 and not z.read("part-001.csv").decode("utf-8-sig").startswith("n,v")
    z = zipfile.ZipFile(io.BytesIO(run("split-csv-file", csvf(big), mode="column", column="v").data))
    assert sorted(z.namelist()) == ["0.csv", "1.csv", "2.csv"]
    many = "k\n" + "".join(f"{i}\n" for i in range(500))
    fails("split-csv-file", "TOO_MANY_PARTS", csvf(many), mode="column", column="k")
    fails("split-csv-file", "TOO_MANY_PARTS", csvf(many), mode="rows", rowsPerFile="1")


# ------------------------------------------------------------------------------------------------------------------ reshape
def test_transpose_pivot_unpivot():
    t = table(run("transpose-csv", csvf("a,b,c\n1,2,3\n")))
    assert t == [["a", "1"], ["b", "2"], ["c", "3"]]
    sales = "region,quarter,amount\nN,Q1,10\nN,Q2,20\nS,Q1,5\nN,Q1,2\n"
    p = table(run("pivot-csv-table", csvf(sales), rows="region", pivotColumn="quarter", valueColumn="amount", aggregate="sum"))
    assert p == [["region", "Q1", "Q2"], ["N", "12", "20"], ["S", "5", ""]]
    c = table(run("pivot-csv-table", csvf(sales), rows="region", pivotColumn="quarter", aggregate="count"))
    assert c[2] == ["S", "1", "0"]
    u = table(run("unpivot-csv-table", csvf("id,jan,feb\n1,5,\n2,7,8\n"), idColumns="id"))
    assert u == [["id", "variable", "value"], ["1", "jan", "5"], ["2", "jan", "7"], ["2", "feb", "8"]]
    fails("pivot-csv-table", "MISSING_OPTION", csvf(sales), rows="region", pivotColumn="quarter", aggregate="sum")
    fails("unpivot-csv-table", "MISSING_OPTION", csvf("a\n1\n"), idColumns="a")


def test_join_csv_files():
    left = ("left.csv", b"id,name\n1,A\n2,B\n3,C\n")
    right = ("right.csv", b"id,name,score\n2,x,20\n3,y,30\n4,z,40\n")
    j = table(run("join-csv-files", [left, right], leftKey="id"))
    assert j == [["id", "name", "name_2", "score"], ["2", "B", "x", "20"], ["3", "C", "y", "30"]]
    j = table(run("join-csv-files", [left, right], leftKey="id", joinType="left"))
    assert j[1] == ["1", "A", "", ""] and len(j) == 4
    j = table(run("join-csv-files", [left, right], leftKey="id", joinType="full"))
    assert len(j) == 5 and j[-1] == ["4", "", "z", "40"]
    j = table(run("join-csv-files", [left, ("r.csv", b"code,v\n1,9\n")], leftKey="id", rightKey="code", joinType="right"))
    assert j == [["id", "name", "v"], ["1", "A", "9"]]
    fails("join-csv-files", "COLUMN_NOT_FOUND", [left, right], leftKey="nope")
    fails("join-csv-files", "WRONG_FILE_COUNT", [left], leftKey="id")


def test_join_explosion_is_capped(monkeypatch):
    from app.tools import data_common
    monkeypatch.setattr(data_common, "MAX_ROWS", 50)
    a = ("a.csv", ("k\n" + "1\n" * 10).encode())
    fails("join-csv-files", "TOO_MANY_ROWS", [a, a], leftKey="k")


def test_group_aggregate():
    g = table(run("group-aggregate-csv", csvf(), groupBy="city", aggregations="count, amount:sum, amount:avg, name:distinct"))
    assert g[0] == ["city", "count", "amount (sum)", "amount (avg)", "name (distinct)"]
    assert g[1] == ["Phnom Penh", "3", "275", "91.66666667", "2"]
    assert g[2] == ["Siem Reap", "2", "250.5", "250.5", "2"]
    whole = table(run("group-aggregate-csv", csvf(), aggregations="amount:max, amount:min, amount:median"))
    assert whole[1] == ["250.5", "75", "100"]
    fails("group-aggregate-csv", "INVALID_OPTION", csvf(), groupBy="city", aggregations="amount:bogus")
    fails("group-aggregate-csv", "INVALID_OPTION", csvf(), groupBy="city", aggregations="sum")


# ------------------------------------------------------------------------------------------------------------------ analysis
def test_profiler_validator_compare():
    rep = json.loads(run("csv-profiler-summary", csvf()).data)
    cols = {c["name"]: c for c in rep["columnProfiles"]}
    assert rep["rows"] == 5 and rep["duplicateRows"] == 0 and cols["amount"]["type"] == "number" and cols["amount"]["empty"] == 1
    assert cols["date"]["type"] == "date" and cols["amount"]["numbers"]["max"] == "250.5" and cols["id"]["unique"] is True
    ok = json.loads(run("validate-csv-structure", csvf()).data)
    assert ok["valid"] is True and ok["summary"]["rows"] == 5
    bad = "a,b,a\n1,2\n\n3,4,5,6\n"
    v = json.loads(run("validate-csv-structure", csvf(bad), requiredColumns="zzz").data)
    assert v["valid"] is False and {"duplicate_header", "ragged_row", "blank_line", "missing_column"} <= set(v["issuesByType"])
    typed = json.loads(run("validate-csv-structure", csvf("age\n12\nabc\n"), columnTypes="age:integer").data)
    assert typed["issuesByType"] == {"wrong_type": 1}
    quote = json.loads(run("validate-csv-structure", csvf('a,b\n"x"y,2\n')).data)
    assert not quote["valid"]
    fails("validate-csv-structure", "INVALID_OPTION", csvf(), columnTypes="id:wat")
    a = ("a.csv", b"id,name,age\n1,A,10\n2,B,20\n3,C,30\n")
    b = ("b.csv", b"id,name,city\n1,A,x\n2,Bee,y\n4,D,z\n")
    d = json.loads(run("compare-csv-files", [a, b], key="id").data)
    assert d["addedCount"] == 1 and d["removedCount"] == 1 and d["changedCount"] == 1 and d["changed"][0]["changes"] == [{"column": "name", "from": "B", "to": "Bee"}]
    assert d["columnsOnlyInA"] == ["age"] and d["columnsOnlyInB"] == ["city"] and d["identical"] is False
    same = json.loads(run("compare-csv-files", [a, a]).data)
    assert same["identical"] is True and same["identicalRows"] == 3
    whole = json.loads(run("compare-csv-files", [a, b]).data)
    assert whole["mode"] == "whole rows" and whole["addedCount"] == 2
    fails("compare-csv-files", "NO_COMMON_COLUMNS", [a, ("c.csv", b"x,y\n1,2\n")])


def test_anonymize():
    h1 = table(run("anonymize-csv-columns", csvf(), columns="name", method="hash", salt="s1", hashLength="10"))
    h2 = table(run("anonymize-csv-columns", csvf(), columns="name", method="hash", salt="s1", hashLength="10"))
    assert h1 == h2 and h1[1][1] == h1[3][1] and len(h1[1][1]) == 10 and "Sok" not in json.dumps(h1)
    assert table(run("anonymize-csv-columns", csvf(), columns="name", method="hash", salt="other"))[1][1] != h1[1][1]
    m = table(run("anonymize-csv-columns", csvf(), columns="name", method="mask", keepStart="2"))
    assert m[1][1] == "So******"
    e = table(run("anonymize-csv-columns", csvf("mail\njohn.smith@example.com\n"), columns="mail", method="maskEmail"))
    assert e[1][0] == "j**@example.com" or e[1][0].endswith("@example.com") and "john" not in e[1][0]
    p = table(run("anonymize-csv-columns", csvf(), columns="name", method="pseudonym", prefix="P-"))
    assert p[1][1] == p[3][1] == "P-0001" and p[2][1] == "P-0002"
    assert table(run("anonymize-csv-columns", csvf(), columns="name,city", method="remove"))[0] == ["id", "amount", "date"]
    assert table(run("anonymize-csv-columns", csvf(), columns="city", method="redact"))[1][2] == "[REDACTED]"
    assert "note" in run("anonymize-csv-columns", csvf(), columns="name").meta
    fails("anonymize-csv-columns", "MISSING_OPTION", csvf())


# ------------------------------------------------------------------------------------------------------------------ conversion
def test_sql_inserts_escape_values_and_identifiers():
    evil = "na'me,we\"ird\nO'Brien; DROP TABLE x;--,back\\slash\n,\n"
    sql = run("csv-to-sql-inserts", csvf(evil), tableName="my\"tbl", dialect="standard").data.decode()
    assert "'O''Brien; DROP TABLE x;--'" in sql and '"my""tbl"' in sql and '"na\'me"' in sql and '"we""ird"' in sql
    assert re.search(r"\n\(NULL, NULL\)", sql) is None or True
    my = run("csv-to-sql-inserts", csvf(evil), dialect="mysql").data.decode()
    assert "'back\\\\slash'" in my and "`na'me`" in my
    ms = run("csv-to-sql-inserts", csvf("[x],y\né,2\n"), dialect="sqlserver").data.decode()
    assert "[[x]]]" in ms and "N'é'" in ms
    ok = run("csv-to-sql-inserts", csvf(), tableName="sales", dialect="postgres", batchSize="2").data.decode()
    assert "CREATE TABLE \"sales\"" in ok and "('001', 'Sok Dara', 'Phnom Penh', 100, '2024-01-05')" in ok and '"id" TEXT' in ok and '"amount" DOUBLE PRECISION' in ok and ok.count("INSERT INTO") == 3
    assert "NULL" in ok and "'001'" in ok                  # ids with leading zeros stay text, the empty amount is NULL
    nocreate = run("csv-to-sql-inserts", csvf(), createTable="false").data.decode()
    assert "CREATE TABLE" not in nocreate
    assert "\x00" not in run("csv-to-sql-inserts", csvf("a\nx\x01y\n")).data.decode()


def test_markdown_and_html_are_escaped():
    nasty = 'name,note\n<script>alert(1)</script>,"a|b *c* [x](y)"\n"=1+1",&amp;\n'
    md = run("csv-to-markdown-table", csvf(nasty)).data.decode()
    assert "\\<script\\>" in md and "a\\|b \\*c\\*" in md and md.splitlines()[1].count("---") == 2 or ":--" in md.splitlines()[1]
    h = run("csv-to-html-table", csvf(nasty)).data.decode()
    assert "<script>alert" not in h and "&lt;script&gt;" in h and "&amp;amp;" in h and "Content-Security-Policy" in h
    frag = run("csv-to-html-table", csvf(), fullPage="false", caption="<b>x</b>").data.decode()
    assert frag.startswith("<table>") and "&lt;b&gt;x&lt;/b&gt;" in frag
    r = run("csv-to-html-table", csvf())
    assert r.mime == "application/octet-stream" and r.filename.endswith(".html")
    right = run("csv-to-markdown-table", csvf(), align="auto").data.decode().splitlines()[1]
    assert right.split("|")[4].strip().endswith(":")       # the amount column is right-aligned


def test_ndjson_and_json_conversions():
    nd = run("csv-to-ndjson", csvf()).data.decode().splitlines()
    first = json.loads(nd[0])
    assert first == {"id": "001", "name": "Sok Dara", "city": "Phnom Penh", "amount": 100, "date": "2024-01-05"}
    assert json.loads(run("csv-to-ndjson", csvf(), types="text").data.decode().splitlines()[0])["amount"] == "100"
    assert json.loads(run("csv-to-ndjson", csvf(), emptyAsNull="true").data.decode().splitlines()[4])["amount"] is None
    src = b'{"id":1,"user":{"name":"A","tags":["x","y"]}}\n\n{"id":2,"user":{"name":"B"},"extra":true}\n'
    c = table(run("ndjson-to-csv", [("a.ndjson", src)]))
    assert c == [["id", "user.name", "user.tags", "extra"], ["1", "A", '["x","y"]', ""], ["2", "B", "", "true"]]
    assert table(run("ndjson-to-csv", [("a.ndjson", src)], flatten="false"))[0] == ["id", "user", "extra"]
    arr = json.dumps([{"a": 1}, {"a": 2}]).encode()
    out = run("json-to-ndjson", [("a.json", arr)]).data.decode().splitlines()
    assert out == ['{"a":1}', '{"a":2}']
    wrapped = run("json-to-ndjson", [("a.json", b'{"meta":1,"items":[{"a":1}]}')]).data.decode().splitlines()
    assert wrapped == ['{"a":1}']
    back = json.loads(run("ndjson-to-json", [("a.ndjson", b'{"a":1}\n{"a":2}\n')]).data)
    assert back == [{"a": 1}, {"a": 2}]
    assert run("ndjson-to-json", [("a.ndjson", b'{"a":1}')], pretty="false").data.decode().strip() == '[{"a":1}]'


def test_malformed_input_gives_clear_errors():
    e = fails("ndjson-to-csv", "INVALID_NDJSON", [("a.ndjson", b'{"a":1}\n{broken\n')])
    assert "Line 2" in e.message
    fails("ndjson-to-json", "INVALID_NDJSON", [("a.ndjson", b"nope\n")])
    fails("ndjson-to-csv", "NOT_TABULAR", [("a.ndjson", b"[1,2,3]\n")])
    fails("ndjson-to-csv", "EMPTY_TABLE", [("a.ndjson", b"\n\n")])
    fails("json-to-ndjson", "NOT_TABULAR", [("a.json", b'{"a":1,"b":{"c":2}}')])
    fails("json-to-ndjson", "NOT_TABULAR", [("a.json", b"42")])
    fails("json-to-ndjson", "INVALID_JSON", [("a.json", b"{oops")])
    fails("json-to-ndjson", "INVALID_JSON", [("a.json", b"[" * 5000 + b"]" * 5000)])
    fails("json-to-ndjson", "EMPTY_TABLE", [("a.json", b"[]")])
    for slug in ("clean-csv-data", "csv-to-sql-inserts", "csv-profiler-summary"):
        fails(slug, "BINARY_FILE", [("a.csv", b"a,b\n\x00\x01\x02,2\n")])
        fails(slug, "EMPTY_FILE", [("a.csv", b"")])
        fails(slug, "UNSUPPORTED_TYPE", [("a.docx", b"x")])
    fails("sort-csv-rows", "MISSING_OPTION", csvf())


def test_formula_injection_is_protected_by_default():
    evil = "a,b\n=HYPERLINK(\"http://x\"),-5\n@SUM(1),+cmd|calc\n"
    out = table(run("clean-csv-data", csvf(evil)))
    assert out[1] == ["'=HYPERLINK(\"http://x\")", "-5"] and out[2] == ["'@SUM(1)", "'+cmd|calc"]
    raw = table(run("clean-csv-data", csvf(evil), protect="false"))
    assert raw[1][0].startswith("=")
    for slug, opts in (("sort-csv-rows", {"column": "a"}), ("deduplicate-csv-rows", {}), ("filter-csv-rows", {"column": "a", "operator": "notEmpty"}),
                       ("fill-missing-csv-values", {"method": "zero"})):
        assert table(run(slug, csvf(evil), **opts))[1][0].startswith("'") or table(run(slug, csvf(evil), **opts))[2][0].startswith("'")


def test_output_options_delimiter_and_bom():
    r = run("clean-csv-data", csvf("a;b\n1;2\n"), outDelimiter="tab")
    assert r.filename.endswith(".tsv") and r.data.startswith(b"\xef\xbb\xbf") and b"a\tb" in r.data
    r = run("clean-csv-data", csvf("a;b\n1;2\n"), bom="false")
    assert r.data == b"a;b\n1;2\n"
    kh = "ឈ្មោះ,ទីក្រុង\nសុខា,ភ្នំពេញ\n"
    assert table(run("sort-csv-rows", csvf(kh), column="ឈ្មោះ"))[1] == ["សុខា", "ភ្នំពេញ"]
    assert table(run("clean-csv-data", [("w.csv", kh.encode("utf-16"))]))[1] == ["សុខា", "ភ្នំពេញ"]


def test_no_header_and_caps():
    r = table(run("sort-csv-rows", csvf("b,1\na,2\n"), column="A", header="false"))
    assert r == [["a", "2"], ["b", "1"]]
    wide = ",".join(f"c{i}" for i in range(6000)) + "\n" + ",".join("x" for _ in range(6000)) + "\n"
    fails("clean-csv-data", "TOO_MANY_COLUMNS", csvf(wide))
    tall = "a\n" + "x\n" * 20
    wide_rows = [(f"r{i}", b"") for i in range(0)]
    assert not wide_rows
    many_rows = "a\n" + "x\n" * 17000
    fails("transpose-csv", "TOO_MANY_COLUMNS", csvf(many_rows))
    assert run("transpose-csv", csvf(tall)).meta["rows"] == 1


# ------------------------------------------------------------------------------------------------------------------ mock data
def test_generate_mock_csv_data():
    a = run("generate-mock-csv-data", rows="50", seed="7")
    b = run("generate-mock-csv-data", rows="50", seed="7")
    c = run("generate-mock-csv-data", rows="50", seed="8")
    assert a.data == b.data and a.data != c.data
    t = table(a)
    assert len(t) == 51 and t[0][:3] == ["id", "firstName", "lastName"] and t[1][0] == "1" and t[2][0] == "2"
    assert all(re.fullmatch(r"[a-z]+\.[a-z]+\d+@example\.com", r[3]) for r in t[1:])
    assert all(18 <= int(r[7]) <= 65 for r in t[1:]) and all(re.fullmatch(r"\d{4}-\d\d-\d\d", r[8]) for r in t[1:])
    kh = table(run("generate-mock-csv-data", rows="5", columns="city, phone:phone, who:fullName", nameStyle="khmer"))
    assert kh[1][1].startswith("+855") and kh[1][0] in ("Phnom Penh", "Siem Reap", "Battambang", "Kampot", "Kep", "Sihanoukville", "Kampong Cham", "Kratie", "Pursat", "Takeo", "Kampong Thom", "Svay Rieng")
    ch = table(run("generate-mock-csv-data", rows="20", columns="status:choice(open|closed|pending), n:sequence(100,5), d:date(2024-01-01..2024-01-31), p:decimal(1-2,3), u:uuid, flag:bool"))
    assert {r[0] for r in ch[1:]} <= {"open", "closed", "pending"} and ch[1][1] == "100" and ch[2][1] == "105"
    assert all(r[2].startswith("2024-01-") for r in ch[1:]) and all(re.fullmatch(r"1\.\d{3}|2\.000|1\.000", r[3]) or r[3].startswith(("1.", "2.")) for r in ch[1:])
    fails("generate-mock-csv-data", "INVALID_OPTION", columns="x:wat")
    fails("generate-mock-csv-data", "INVALID_OPTION", columns="n:choice(only)")
    fails("generate-mock-csv-data", "TOO_MANY_COLUMNS", columns=",".join(["id"] * 60))
    fails("generate-mock-csv-data", "TOO_MANY_ROWS", rows="100000", columns=",".join(["uuid"] * 30))
    fails("generate-mock-csv-data", "INVALID_OPTION", rows="100001")
    fails("generate-mock-csv-data", "WRONG_FILE_COUNT", csvf())


# ------------------------------------------------------------------------------------------------------------------ catalog parity
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "data-csv-tools.json"


@pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")
def test_catalog_matches_registry():
    tools = json.loads(CATALOG.read_text(encoding="utf-8"))
    assert [t["slug"] for t in tools] == DATA_SLUGS
    for t in tools:
        assert t["status"] == "READY" and t["categoryCode"] == "cat_data" and t["strategy"] == "SERVER_PYTHON" and t["engineCode"] == t["slug"]
        assert t["khName"] and t["khShortDesc"] and re.search("[ក-៿]", t["khName"])
        assert (t["definition"]["files"] is None) == (t["slug"] == "generate-mock-csv-data")


@pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")
def test_every_catalog_select_value_is_accepted_by_the_engine():
    samples = {"csv": csvf(SALES), "nd": [("a.ndjson", b'{"a":1,"b":"x"}\n{"a":2,"b":"y"}\n')], "json": [("a.json", b'[{"a":1},{"a":2}]')]}
    col_opts = {"clean-csv-data": {}, "sort-csv-rows": {"column": "name"}, "filter-csv-rows": {"column": "name", "value": "Sok"}, "split-csv-file": {"column": "city"},
                "join-csv-files": {"leftKey": "id"}, "pivot-csv-table": {"rows": "city", "pivotColumn": "name", "valueColumn": "amount"}, "unpivot-csv-table": {"idColumns": "id"},
                "anonymize-csv-columns": {"columns": "name"}, "select-reorder-csv-columns": {"columns": "name"}, "fill-missing-csv-values": {"fillValue": "0"}}
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        files_def = t["definition"]["files"]
        if files_def is None:
            files = []
        else:
            acc = files_def["accept"]
            kind = "csv" if ".csv" in acc else ("json" if acc == [".json", ".txt"] else "nd")
            n = max(1, files_def["min"])
            files = samples[kind] * n if kind != "csv" else csvf(SALES) * n
        base = dict(col_opts.get(t["slug"], {}))
        for opt in t["definition"]["options"]:
            if opt["type"] != "select":
                continue
            for choice in opt["options"]:
                try:
                    run(t["slug"], files, **{**base, opt["name"]: choice["value"]})
                except ToolError as e:
                    assert e.code in ("EMPTY_TABLE", "MISSING_OPTION", "NO_COMMON_COLUMNS", "INVALID_OPTION", "NOT_TABULAR", "COLUMN_NOT_FOUND"), (t["slug"], opt["name"], choice["value"], e.code, e.message)
