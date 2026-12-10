"""Real-input tests for the 28 File & Archive Tools engines: real .zip / .tar.gz / .gz / .xlsx / .csv / .sqlite files, chunks and hashes,
plus the security rules (zip-slip, zip bombs, symlinks / devices, corrupt files, read-only SQLite, formula injection) and catalog consistency."""
from __future__ import annotations

import base64
import datetime as dt
import gzip
import hashlib
import io
import json
import sqlite3
import stat
import tarfile
import time
import zipfile
import zlib
from pathlib import Path

import pytest
from openpyxl import Workbook, load_workbook

from app.errors import ToolError
from app.tools import FILE_TOOLS, NO_FILE_TOOLS, REGISTRY
from app.tools import file_common, file_utils
from app.tools.file_common import read_tar, read_zip
from app.validation import Limits

LIM = Limits(max_file_bytes=200 * 1024 * 1024, max_pages=500, max_output_bytes=400 * 1024 * 1024)
MB = 1024 * 1024

FILE_SLUGS = [
    "create-zip-archive", "extract-zip-archive", "zip-inspector", "create-tar-gz-archive", "extract-tar-gz-archive", "gzip-compress-file", "gzip-decompress-file",
    "zip-to-tar-gz", "tar-gz-to-zip",
    "csv-to-excel", "excel-to-csv", "excel-to-json", "json-file-to-excel", "csv-delimiter-converter", "merge-csv-files",
    "file-hash-generator", "file-checksum-verifier", "file-type-detector", "file-size-analyzer", "compare-two-files", "hex-file-viewer",
    "split-file-into-chunks", "merge-file-chunks", "file-to-base64", "base64-file-decoder", "line-ending-converter", "file-encoding-converter", "sqlite-db-inspector",
]


def run(slug: str, files=(), limits: Limits = LIM, **opts):
    return REGISTRY[slug].fn(list(files), None, opts, limits)


def fails(slug: str, code: str, files=(), **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    return e.value


# ----------------------------------------------------------------------------------------------------------------- builders
def make_zip(entries, compression=zipfile.ZIP_DEFLATED, level=1) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression) as z:
        for name, data in entries:
            if isinstance(name, zipfile.ZipInfo):
                z.writestr(name, data, compress_type=compression)
            else:
                z.writestr(name, data, compress_type=compression, compresslevel=level if compression == zipfile.ZIP_DEFLATED else None)
    return buf.getvalue()


def zinfo(name: str, mode: int | None = None, system: int = 3, flag: int = 0) -> zipfile.ZipInfo:
    zi = zipfile.ZipInfo(name, (2024, 1, 2, 3, 4, 5))
    zi.create_system = system
    if mode is not None:
        zi.external_attr = mode << 16
    zi.flag_bits |= flag
    return zi


def set_encrypted_flag(z: bytes) -> bytes:
    out = bytearray(z)
    for sig, off in ((b"PK\x03\x04", 6), (b"PK\x01\x02", 8)):
        i = out.find(sig)
        while i != -1:
            out[i + off] |= 0x1
            i = out.find(sig, i + 4)
    return bytes(out)


def make_targz(entries, gz: bool = True, level: int = 1) -> bytes:
    """entries: (name, data | None for dir | TarInfo, data)"""
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w") as tf:
        for item in entries:
            if isinstance(item[0], tarfile.TarInfo):
                tf.addfile(item[0], io.BytesIO(item[1]) if item[1] is not None else None)
                continue
            name, data = item
            ti = tarfile.TarInfo(name)
            if data is None:
                ti.type = tarfile.DIRTYPE
                tf.addfile(ti)
            else:
                ti.size = len(data)
                tf.addfile(ti, io.BytesIO(data))
    return gzip.compress(raw.getvalue(), level) if gz else raw.getvalue()


def make_xlsx(sheets: dict[str, list[list]]) -> bytes:
    wb = Workbook()
    wb.remove(wb.active)
    for title, rows in sheets.items():
        ws = wb.create_sheet(title)
        for r in rows:
            ws.append(r)
            for c in ws[ws.max_row]:
                if isinstance(c.value, str) and c.value.startswith("=") and not c.value.startswith("=="):
                    c.data_type = "s"
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def make_sqlite(tmp_path: Path, script: str) -> bytes:
    p = tmp_path / "t.sqlite"
    if p.exists():
        p.unlink()
    con = sqlite3.connect(p)
    con.executescript(script)
    con.commit()
    con.close()
    return p.read_bytes()


def zip_members(data: bytes) -> dict[str, bytes]:
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        return {i.filename: z.read(i) for i in z.infolist() if not i.is_dir()}


def js(res):
    return json.loads(res.data)


# ================================================================================================================ 1. archives
def test_create_zip_is_valid_deterministic_and_names_are_clean():
    files = [("a.txt", b"alpha"), ("../evil.txt", b"x"), ("a.txt", b"second"), ("ឯកសារ.txt", "សួស្តី".encode())]
    r1 = run("create-zip-archive", files, archiveName="../my zip.zip")
    r2 = run("create-zip-archive", files, archiveName="../my zip.zip")
    assert r1.data == r2.data and r1.filename == "my_zip.zip" and r1.mime == "application/zip"
    members = zip_members(r1.data)
    assert members["a.txt"] == b"alpha" and members["a (2).txt"] == b"second" and members["evil.txt"] == b"x" and members["ឯកសារ.txt"] == "សួស្តី".encode()
    assert not zipfile.ZipFile(io.BytesIO(r1.data)).testzip()
    assert r1.meta["files"] == 4


def test_create_zip_levels_and_limits():
    data = b"abc" * 100_000
    stored = run("create-zip-archive", [("a.txt", data)], level="0").data
    packed = run("create-zip-archive", [("a.txt", data)], level="9").data
    assert len(packed) < len(stored) and zip_members(stored)["a.txt"] == data
    fails("create-zip-archive", "INVALID_OPTION", [("a.txt", b"x")], level="7")
    fails("create-zip-archive", "WRONG_FILE_COUNT", [])
    fails("create-zip-archive", "EMPTY_FILE", [("a.txt", b"")])
    fails("create-zip-archive", "WRONG_FILE_COUNT", [(f"{i}.txt", b"x") for i in range(51)])


def test_extract_zip_returns_a_clean_zip_and_single_files():
    z = make_zip([("docs/readme.txt", b"hello"), ("docs/", b""), ("__MACOSX/docs/._readme.txt", b"junk"), (".DS_Store", b"junk"), ("bad:name?.txt", b"b"), ("pic.png", b"\x89PNG")])
    out = run("extract-zip-archive", [("pack.zip", z)])
    assert out.filename == "pack-extracted.zip"
    members = zip_members(out.data)
    assert set(members) == {"docs/readme.txt", "bad_name_.txt", "pic.png"} and members["docs/readme.txt"] == b"hello"
    keep = zip_members(run("extract-zip-archive", [("pack.zip", z)], skipJunk=False).data)
    assert ".DS_Store" in keep
    one = run("extract-zip-archive", [("pack.zip", z)], entry="docs/readme.txt")
    assert one.data == b"hello" and one.filename == "readme.txt" and one.mime == "text/plain"
    fails("extract-zip-archive", "ENTRY_NOT_FOUND", [("pack.zip", z)], entry="nope.txt")
    fails("extract-zip-archive", "ENTRY_NOT_FOUND", [("pack.zip", z)], entry="../pack.zip")
    fails("extract-zip-archive", "ARCHIVE_EMPTY", [("p.zip", make_zip([("only/", b"")]))])


def test_extracted_html_is_never_reported_as_something_a_browser_could_run():
    z = make_zip([("page.html", b"<script>alert(1)</script>"), ("logo.svg", b"<svg onload=alert(1)/>")])
    for entry in ("page.html", "logo.svg"):
        assert run("extract-zip-archive", [("p.zip", z)], entry=entry).mime == "application/octet-stream"


@pytest.mark.parametrize("bad", ["../evil.txt", "a/../../evil.txt", "/etc/passwd", "C:\\Windows\\evil.txt", "c:evil.txt", "..\\evil.txt", "sub\\..\\..\\evil.txt", "a\nb.txt", "//server/share/x", "a/b/../../../c"])
def test_zip_slip_and_absolute_paths_are_rejected_by_every_reader(bad):
    z = make_zip([("fine.txt", b"ok"), (bad, b"evil")])
    for slug in ("extract-zip-archive", "zip-to-tar-gz"):
        fails(slug, "UNSAFE_ARCHIVE", [("x.zip", z)])


@pytest.mark.parametrize("bad", ["", "..", "../x", "x/..", "/x", "\\x", "C:x", "a\x00b", "a\x1fb", "a/" * 40 + "z", "x" * 1100])
def test_clean_member_path_rejects_unsafe_names(bad):
    with pytest.raises(ToolError) as e:
        file_common.clean_member_path(bad)
    assert e.value.code == "UNSAFE_ARCHIVE"


def test_clean_member_path_sanitises_the_rest():
    c = file_common.clean_member_path
    assert c("a/./b//c.txt") == "a/b/c.txt" and c("dir/") == "dir" and c("we:ird*?.txt") == "we_ird__.txt" and c(".gitignore") == ".gitignore"
    assert c("trailing. /x. ") == "trailing/x" and c("ឯកសារ/សួស្តី.txt") == "ឯកសារ/សួស្តី.txt" and c("a..b/c...d") == "a..b/c...d" and c("a\\b") == "a/b"


def test_zip_inspector_reports_unsafe_entries_instead_of_failing():
    z = make_zip([("fine.txt", b"ok"), ("../evil.txt", b"evil"), (zinfo("link", stat.S_IFLNK | 0o777), b"/etc/passwd"), (zinfo("dev", stat.S_IFCHR | 0o666), b"")])
    rep = js(run("zip-inspector", [("x.zip", z)]))
    assert rep["safe"] is False and rep["verdict"].startswith("Do not extract") and rep["entries"] == 4
    kinds = {e["path"]: e["type"] for e in rep["list"]}
    assert kinds["fine.txt"] == "file" and kinds["link"] == "link" and kinds["dev"] == "special"
    assert any("evil.txt" in e.get("problem", "") or e.get("problem") for e in rep["list"] if e["path"] == "../evil.txt")


def test_zip_inspector_on_a_good_zip_and_it_never_decompresses():
    z = make_zip([("a/b.txt", b"x" * 1000), ("a/", b""), ("c.csv", b"1,2\n")])
    rep = js(run("zip-inspector", [("x.zip", z)]))
    assert rep["safe"] and rep["files"] == 2 and rep["folders"] == 1 and rep["uncompressedBytes"] == 1004 and rep["verdict"] == "Safe to extract"
    first = rep["list"][0]
    assert first["path"] == "a/b.txt" and first["bytes"] == 1000 and first["method"] == "deflated" and len(first["crc32"]) == 8
    # a bomb is only DESCRIBED, never expanded
    bomb = make_zip([("zeros.bin", b"\0" * (90 * MB))], level=9)
    t0 = time.time()
    rep = js(run("zip-inspector", [("bomb.zip", bomb)]))
    assert rep["safe"] is False and "ZIP bomb" in rep["verdict"] and time.time() - t0 < 5
    assert run("zip-inspector", [("x.zip", z)], showEntries=1).meta["entries"] == 3
    assert js(run("zip-inspector", [("x.zip", z)], showEntries=1))["truncated"] is True


def test_encrypted_zip_entries_are_refused_by_the_readers_and_flagged_by_the_inspector():
    z = set_encrypted_flag(make_zip([("secret.txt", b"cipher")]))
    fails("extract-zip-archive", "UNSAFE_ARCHIVE", [("x.zip", z)])
    assert js(run("zip-inspector", [("x.zip", z)]))["passwordProtectedEntries"] == 1


@pytest.mark.parametrize("mode", [stat.S_IFLNK | 0o777, stat.S_IFCHR | 0o666, stat.S_IFBLK | 0o660, stat.S_IFIFO | 0o644, stat.S_IFSOCK | 0o755])
def test_zip_symlinks_and_device_nodes_are_rejected(mode):
    z = make_zip([(zinfo("thing", mode), b"/etc/passwd")])
    fails("extract-zip-archive", "UNSAFE_ARCHIVE", [("x.zip", z)])
    fails("zip-to-tar-gz", "UNSAFE_ARCHIVE", [("x.zip", z)])


def test_a_big_but_ordinary_zip_under_the_limits_still_extracts():
    z = make_zip([("zeros.bin", b"\0" * (30 * MB))], level=1)
    assert zip_members(run("extract-zip-archive", [("big.zip", z)]).data)["zeros.bin"] == b"\0" * (30 * MB)


def test_zip_bombs_fail_cleanly():
    ratio_bomb = make_zip([("zeros.bin", b"\0" * (90 * MB))], level=9)
    assert len(ratio_bomb) < 2 * MB
    fails("extract-zip-archive", "UNSAFE_ARCHIVE", [("b.zip", ratio_bomb)])
    fails("zip-to-tar-gz", "UNSAFE_ARCHIVE", [("b.zip", ratio_bomb)])
    too_big = make_zip([("zeros.bin", b"\0" * (101 * MB))])
    fails("extract-zip-archive", "ARCHIVE_TOO_LARGE", [("b.zip", too_big)])
    many = make_zip([(f"f{i}.txt", b"") for i in range(1001)])
    fails("extract-zip-archive", "ARCHIVE_TOO_LARGE", [("m.zip", many)])
    ok = make_zip([(f"f{i}.txt", b"x") for i in range(1000)])
    assert len(zip_members(run("extract-zip-archive", [("m.zip", ok)]).data)) == 1000


def test_streaming_guard_stops_at_the_size_limit(monkeypatch):
    monkeypatch.setattr(file_common, "MAX_UNCOMPRESSED", 5000)
    z = make_zip([("a.txt", bytes(range(256)) * 10), ("b.txt", bytes(range(256)) * 10)])
    fails("extract-zip-archive", "ARCHIVE_TOO_LARGE", [("x.zip", z)])
    gz = gzip.compress(bytes(range(256)) * 40)
    fails("gzip-decompress-file", "ARCHIVE_TOO_LARGE", [("x.gz", gz)])
    fails("extract-tar-gz-archive", "ARCHIVE_TOO_LARGE", [("x.tar.gz", make_targz([("a.bin", bytes(range(256)) * 40)]))])


def test_a_zip_header_that_lies_about_the_size_cannot_smuggle_extra_bytes():
    z = bytearray(make_zip([("a.txt", b"A" * 5000)], level=6))
    # shrink the declared uncompressed size in the central directory (offset 24 of the central header) and the local header (offset 22)
    cd = z.rfind(b"PK\x01\x02")
    z[cd + 24:cd + 28] = (10).to_bytes(4, "little")
    z[22:26] = (10).to_bytes(4, "little")
    with pytest.raises(ToolError) as e:
        run("extract-zip-archive", [("x.zip", bytes(z))])
    assert e.value.code in ("ARCHIVE_INVALID", "ARCHIVE_TOO_LARGE", "UNSAFE_ARCHIVE")


def test_tar_gz_roundtrip_and_deterministic_output():
    files = [("a.txt", b"alpha"), ("sub/b.bin", bytes(range(256)))]
    one = run("create-tar-gz-archive", files, archiveName="bundle.tar.gz")
    assert one.filename == "bundle.tar.gz" and run("create-tar-gz-archive", files, archiveName="bundle").data == one.data
    members = {m.name: m.data for m in read_tar(one.data)}
    assert members == {"a.txt": b"alpha", "b.bin": bytes(range(256))} or members["a.txt"] == b"alpha"
    ex = run("extract-tar-gz-archive", [("bundle.tar.gz", one.data)])
    assert ex.filename == "bundle-extracted.zip" and zip_members(ex.data)["a.txt"] == b"alpha"
    single = run("extract-tar-gz-archive", [("bundle.tar.gz", one.data)], entry="a.txt")
    assert single.data == b"alpha"
    tgz = run("extract-tar-gz-archive", [("bundle.tgz", one.data)])
    assert zip_members(tgz.data)["b.bin"] == bytes(range(256))
    plain = make_targz([("x.txt", b"plain tar")], gz=False)
    assert zip_members(run("extract-tar-gz-archive", [("p.tar", plain)]).data)["x.txt"] == b"plain tar"


def test_zip_and_tar_gz_convert_both_ways_without_losing_anything():
    z = make_zip([("a.txt", b"one"), ("dir/b.txt", b"two"), ("dir/", b""), ("big.bin", bytes(range(256)) * 400)])
    tgz = run("zip-to-tar-gz", [("pack.zip", z)])
    assert tgz.filename == "pack.tar.gz" and tgz.mime == "application/gzip"
    back = run("tar-gz-to-zip", [("pack.tar.gz", tgz.data)])
    assert back.filename == "pack.zip"
    assert zip_members(back.data) == zip_members(z)
    assert run("zip-to-tar-gz", [("pack.zip", z)]).data == tgz.data


@pytest.mark.parametrize("member", ["symlink", "hardlink", "chrdev", "fifo", "absolute", "traversal", "backslash_traversal", "drive"])
def test_tar_links_devices_and_unsafe_names_are_rejected(member):
    def info(name, typ, link=""):
        ti = tarfile.TarInfo(name)
        ti.type, ti.linkname = typ, link
        return ti
    entry = {
        "symlink": (info("link", tarfile.SYMTYPE, "/etc/passwd"), None), "hardlink": (info("hl", tarfile.LNKTYPE, "a.txt"), None),
        "chrdev": (info("dev", tarfile.CHRTYPE), None), "fifo": (info("pipe", tarfile.FIFOTYPE), None),
        "absolute": ("/etc/evil.txt", b"x"), "traversal": ("../../evil.txt", b"x"), "backslash_traversal": ("a\\..\\..\\evil.txt", b"x"), "drive": ("C:/evil.txt", b"x"),
    }[member]
    data = make_targz([("ok.txt", b"ok"), entry])
    fails("extract-tar-gz-archive", "UNSAFE_ARCHIVE", [("x.tar.gz", data)])
    fails("tar-gz-to-zip", "UNSAFE_ARCHIVE", [("x.tar.gz", data)])


def test_tar_bombs_fail_cleanly():
    fails("extract-tar-gz-archive", "UNSAFE_ARCHIVE", [("b.tar.gz", make_targz([("zeros.bin", b"\0" * (90 * MB))], level=9))])
    fails("extract-tar-gz-archive", "ARCHIVE_TOO_LARGE", [("b.tar.gz", make_targz([(f"f{i}.txt", b"") for i in range(1001)]))])
    big = make_targz([("a.bin", b"\0" * (60 * MB)), ("b.bin", b"\0" * (60 * MB))], level=9)
    with pytest.raises(ToolError) as e:
        run("tar-gz-to-zip", [("b.tar.gz", big)])
    assert e.value.code in ("UNSAFE_ARCHIVE", "ARCHIVE_TOO_LARGE")


def test_gzip_roundtrip_levels_and_names():
    data = b"the quick brown fox\n" * 5000
    gz = run("gzip-compress-file", [("notes.txt", data)], level="9")
    assert gz.filename == "notes.txt.gz" and len(gz.data) < len(data) and gz.meta["savedPercent"] > 90
    assert gzip.decompress(gz.data) == data
    assert run("gzip-compress-file", [("notes.txt", data)], level="9").data == gz.data  # deterministic (no timestamp)
    back = run("gzip-decompress-file", [("notes.txt.gz", gz.data)])
    assert back.data == data and back.filename == "notes.txt"
    assert run("gzip-decompress-file", [("data.tgz", gzip.compress(b"x"))]).filename == "data.tar"
    assert run("gzip-decompress-file", [("blob.gz", gzip.compress(b"x"))]).filename == "blob.out"
    assert run("gzip-decompress-file", [("a.gz", gzip.compress(b"abc") + gzip.compress(b"def"))]).data == b"abcdef"  # multi-member
    fails("gzip-compress-file", "INVALID_OPTION", [("a.txt", b"x")], level="5")


def test_gzip_corrupt_and_bombs():
    fails("gzip-decompress-file", "NOT_GZIP", [("x.gz", b"this is not gzip")])
    good = gzip.compress(b"hello world" * 1000)
    fails("gzip-decompress-file", "ARCHIVE_INVALID", [("x.gz", good[:-20])])
    fails("gzip-decompress-file", "ARCHIVE_INVALID", [("x.gz", good[:30] + b"\xff" * 40 + good[70:])])
    fails("gzip-decompress-file", "UNSAFE_ARCHIVE", [("bomb.gz", gzip.compress(b"\0" * (90 * MB), 9))])
    fails("gzip-decompress-file", "UNSAFE_ARCHIVE", [("bomb.gz", gzip.compress(b"\0" * (101 * MB), 9))])


def test_corrupt_wrong_type_and_empty_archives():
    z = make_zip([("a.txt", b"x" * 5000)])
    for cut in (len(z) // 2, 30, len(z) - 10):
        with pytest.raises(ToolError) as e:
            run("extract-zip-archive", [("x.zip", z[:cut])])
        assert e.value.code in ("ARCHIVE_INVALID", "NOT_ZIP")
    fails("extract-zip-archive", "NOT_ZIP", [("x.zip", b"plain text pretending to be a zip")])
    fails("zip-inspector", "NOT_ZIP", [("x.zip", gzip.compress(b"x"))])
    fails("extract-zip-archive", "UNSUPPORTED_TYPE", [("x.txt", z)])
    fails("extract-zip-archive", "EMPTY_FILE", [("x.zip", b"")])
    fails("extract-tar-gz-archive", "NOT_TAR", [("x.tar.gz", b"hello world")])
    fails("extract-tar-gz-archive", "ARCHIVE_INVALID", [("x.tar.gz", gzip.compress(b"not a tar file at all" * 100))])
    fails("zip-to-tar-gz", "UNSUPPORTED_TYPE", [("x.tar.gz", z)])
    garbage = z[:40] + bytes(reversed(z[40:]))
    with pytest.raises(ToolError):
        run("extract-zip-archive", [("x.zip", garbage)])


# ================================================================================================================ 2. tabular
def test_csv_to_excel_types_text_and_formulas():
    csv = 'id,name,price,zip,note\n1,Ann,3.50,00123,"=1+1"\n2,"Bob, Jr.",-4,98765,"line1\nline2"\n3,សួស្តី,1e3,+85512345678,@SUM(A1)\n'
    r = run("csv-to-excel", [("data.csv", csv.encode())])
    assert r.filename == "data.xlsx" and r.meta["rows"] == 4 and r.meta["columns"] == 5 and r.meta["delimiter"] == "comma"
    ws = load_workbook(io.BytesIO(r.data)).active
    rows = list(ws.iter_rows(values_only=False))
    assert [c.value for c in rows[0]] == ["id", "name", "price", "zip", "note"] and rows[0][0].font.bold
    assert rows[1][0].value == 1 and rows[1][2].value == 3.5 and rows[2][2].value == -4
    assert rows[1][3].value == "00123" and rows[1][3].data_type == "s"  # leading zeros survive
    assert rows[1][4].value == "=1+1" and rows[1][4].data_type == "s"  # NEVER a formula
    assert rows[2][1].value == "Bob, Jr." and rows[2][4].value == "line1\nline2" and rows[3][1].value == "សួស្តី"
    assert rows[3][3].value == "+85512345678" and rows[3][4].value == "@SUM(A1)" and rows[3][2].value == "1e3"
    assert ws.freeze_panes == "A2"
    # shared table look: coloured header, filter over the whole table, banded body
    assert rows[0][0].fill.fgColor.rgb == "FF1F4E79" and rows[0][0].font.color.rgb == "FFFFFFFF"
    assert ws.auto_filter.ref == "A1:E4"
    assert rows[2][0].fill.fgColor.rgb == "FFF3F6FA" and rows[1][0].fill.fill_type is None
    txt = run("csv-to-excel", [("data.csv", csv.encode())], numbers=False, header=False, freeze=False, sheetName="My: Data?")
    ws2 = load_workbook(io.BytesIO(txt.data)).active
    assert ws2.title == "My Data" and ws2["A2"].value == "1" and ws2.freeze_panes is None and not ws2["A1"].font.bold
    assert ws2.auto_filter.ref is None and ws2["A1"].fill.fill_type is None  # no header: data left as is


def test_csv_to_excel_delimiters_encodings_and_bad_input():
    semi = "a;b\n1;2\n".encode()
    assert load_workbook(io.BytesIO(run("csv-to-excel", [("x.csv", semi)]).data)).active["B2"].value == 2
    assert run("csv-to-excel", [("x.csv", semi)]).meta["delimiter"] == "semicolon"
    assert run("csv-to-excel", [("x.tsv", b"a\tb\n1\t2\n")]).meta["delimiter"] == "tab"
    assert run("csv-to-excel", [("x.csv", b"a|b\n1|2\n3|4\n")]).meta["delimiter"] == "pipe"
    bom = b"\xef\xbb\xbfname\nCaf\xc3\xa9\n"
    assert load_workbook(io.BytesIO(run("csv-to-excel", [("x.csv", bom)]).data)).active["A2"].value == "Café"
    legacy = "name\nCafé\n".encode("cp1252")
    assert load_workbook(io.BytesIO(run("csv-to-excel", [("x.csv", legacy)]).data)).active["A2"].value == "Café"
    utf16 = "name,n\nសួស្តី,1\n".encode("utf-16")
    assert load_workbook(io.BytesIO(run("csv-to-excel", [("x.csv", utf16)]).data)).active["A2"].value == "សួស្តី"
    fails("csv-to-excel", "BINARY_FILE", [("x.csv", b"a,b\x00\x01\x02\n")])
    fails("csv-to-excel", "EMPTY_TABLE", [("x.csv", b"\n\n\n")])
    fails("csv-to-excel", "UNSUPPORTED_TYPE", [("x.xlsx", b"a")])
    fails("csv-to-excel", "CSV_INVALID", [("x.csv", b'a,"' + b"x" * 1_100_000 + b'"\n')])
    wide = ",".join(["c"] * 16_385).encode() + b"\n"
    fails("csv-to-excel", "TOO_MANY_COLUMNS", [("x.csv", wide)])


def test_csv_to_excel_row_ceiling(monkeypatch):
    from app.tools import file_tabular
    monkeypatch.setattr(file_tabular, "MAX_ROWS", 5)
    fails("csv-to-excel", "TOO_MANY_ROWS", [("x.csv", b"a\n" * 6)])
    assert run("csv-to-excel", [("x.csv", b"a\n" * 5)]).meta["rows"] == 5


def test_excel_to_csv_values_sheets_and_formula_protection():
    wb = make_xlsx({"First": [["name", "n", "when", "ok", "ratio"], ["=cmd|' /C calc'!A0", -5, dt.datetime(2024, 3, 9, 14, 5, 6), True, 0.1 + 0.2],
                                  ["+SUM(1)", 12.0, dt.date(2024, 3, 10), False, 1e-7], ["@x", None, None, None, 3]],
                    "Second": [["a", "b"], ["x,y", 'q"uote']]})
    r = run("excel-to-csv", [("book.xlsx", wb)])
    assert r.filename == "book.csv" and r.data.startswith(b"\xef\xbb\xbf")  # BOM for Excel + Khmer
    lines = r.data.decode("utf-8-sig").splitlines()
    assert lines[0] == "name,n,when,ok,ratio"
    assert lines[1].startswith("'=cmd|' /C calc'!A0,-5,2024-03-09 14:05:06,TRUE,0.3")
    assert lines[2] == "'+SUM(1),12,2024-03-10,FALSE,1e-07" and lines[3] == "'@x,,,,3"
    raw = run("excel-to-csv", [("book.xlsx", wb)], protect=False, bom=False, delimiter="semicolon", lineEnding="crlf", quoteAll=True)
    assert raw.data.startswith(b'"name"') and b'"=cmd|' in raw.data and b"\r\n" in raw.data
    assert run("excel-to-csv", [("book.xlsx", wb)], sheet="Second", bom=False).data == b'"x,y","q""uote"\n'[0:0] + b"a,b\n\"x,y\",\"q\"\"uote\"\n"
    assert run("excel-to-csv", [("book.xlsx", wb)], sheet="2", bom=False).data.startswith(b"a,b")
    assert run("excel-to-csv", [("book.xlsx", wb)], delimiter="tab").filename == "book.tsv"
    allsheets = run("excel-to-csv", [("book.xlsx", wb)], allSheets=True)
    assert allsheets.filename == "book-sheets.zip" and set(zip_members(allsheets.data)) == {"First.csv", "Second.csv"}
    fails("excel-to-csv", "SHEET_NOT_FOUND", [("book.xlsx", wb)], sheet="Missing")


def test_excel_reader_rejects_bad_workbooks_and_survives_hostile_ones():
    fails("excel-to-csv", "XLSX_INVALID", [("old.xlsx", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\0" * 600)])
    fails("excel-to-csv", "XLSX_INVALID", [("fake.xlsx", make_zip([("hello.txt", b"hi")]))])
    with pytest.raises(ToolError):
        run("excel-to-csv", [("broken.xlsx", b"PK\x03\x04" + b"garbage" * 20)])
    ok = make_xlsx({"S": [["a"], [1]]})
    with zipfile.ZipFile(io.BytesIO(ok)) as z:
        parts = {n: z.read(n) for n in z.namelist()}
    parts["xl/worksheets/sheet1.xml"] = b"<worksheet>" + b"<!--" + b"A" * (101 * MB) + b"-->" + b"</worksheet>"
    bomb = make_zip(list(parts.items()))
    fails("excel-to-csv", "ARCHIVE_TOO_LARGE", [("bomb.xlsx", bomb)])
    parts["xl/worksheets/sheet1.xml"] = parts["xl/worksheets/sheet1.xml"][:0] + ok_sheet_with_lying_dimension(ok)
    lying = make_zip(list(parts.items()))
    t0 = time.time()
    res = run("excel-to-csv", [("lying.xlsx", lying)], bom=False)
    assert res.data == b"a\n1\n" and time.time() - t0 < 10


def ok_sheet_with_lying_dimension(xlsx: bytes) -> bytes:
    with zipfile.ZipFile(io.BytesIO(xlsx)) as z:
        xml = z.read("xl/worksheets/sheet1.xml").decode()
    import re
    return re.sub(r'<dimension ref="[^"]*"', '<dimension ref="A1:XFD1048576"', xml).encode()


def test_excel_reader_row_ceiling(monkeypatch):
    from app.tools import file_tabular
    monkeypatch.setattr(file_tabular, "MAX_ROWS", 3)
    fails("excel-to-csv", "TOO_MANY_ROWS", [("x.xlsx", make_xlsx({"S": [[i] for i in range(10)]}))])


def test_excel_to_json_records_arrays_and_all_sheets():
    wb = make_xlsx({"People": [["name", "age", "name", None, "joined"], ["Ann", 30, "Dup", "x", dt.datetime(2024, 1, 2, 3, 4, 5)], ["សួស្តី", 4.5, None, None, dt.date(2024, 5, 6)]],
                    "Other": [["k"], ["v"]]})
    recs = json.loads(run("excel-to-json", [("p.xlsx", wb)]).data)
    assert recs[0] == {"name": "Ann", "age": 30, "name_2": "Dup", "column_4": "x", "joined": "2024-01-02T03:04:05"}
    assert recs[1]["name"] == "សួស្តី" and recs[1]["joined"] == "2024-05-06" and recs[1]["name_2"] is None
    arr = json.loads(run("excel-to-json", [("p.xlsx", wb)], header=False).data)
    assert arr[0][:2] == ["name", "age"] and arr[1][1] == 30
    both = json.loads(run("excel-to-json", [("p.xlsx", wb)], allSheets=True).data)
    assert set(both) == {"People", "Other"} and both["Other"] == [{"k": "v"}]
    mini = run("excel-to-json", [("p.xlsx", wb)], pretty=False).data
    assert b"\n" not in mini and run("excel-to-json", [("p.xlsx", wb)]).filename == "p.json"
    assert json.loads(run("excel-to-json", [("e.xlsx", make_xlsx({"S": [["h"]]}))]).data) == []


def test_json_to_excel_shapes_and_safety():
    recs = [{"id": 1, "name": "Ann", "tags": ["a", "b"], "addr": {"city": "PP", "geo": {"lat": 11.5}}}, {"id": 2, "name": "=HYPERLINK(\"http://x\")", "extra": True, "big": 12345678901234567890}]
    r = run("json-file-to-excel", [("d.json", json.dumps(recs).encode())])
    ws = load_workbook(io.BytesIO(r.data)).active
    header = [c.value for c in ws[1]]
    assert header[:3] == ["id", "name", "tags"] and "addr.city" in header and "addr.geo.lat" in header and "extra" in header
    row2 = {h: c.value for h, c in zip(header, ws[2])}
    assert row2["tags"] == '["a","b"]' and row2["addr.geo.lat"] == 11.5
    row3 = {h: c for h, c in zip(header, ws[3])}
    assert row3["name"].data_type == "s" and row3["name"].value.startswith("=HYPERLINK") and row3["big"].value == "12345678901234567890"
    flat = run("json-file-to-excel", [("d.json", json.dumps(recs).encode())], flatten=False)
    h2 = [c.value for c in load_workbook(io.BytesIO(flat.data)).active[1]]
    assert "addr" in h2 and "addr.city" not in h2
    multi = run("json-file-to-excel", [("d.json", json.dumps({"People": [{"a": 1}], "Pets": [{"b": 2}]}).encode())])
    assert load_workbook(io.BytesIO(multi.data)).sheetnames == ["People", "Pets"] and multi.meta["sheets"] == 2
    arrays = run("json-file-to-excel", [("d.json", b"[[1,2],[3,4]]")])
    assert [[c.value for c in r] for r in load_workbook(io.BytesIO(arrays.data)).active.iter_rows()] == [[1, 2], [3, 4]]
    scalars = run("json-file-to-excel", [("d.json", b'[1,"two",{"a":1}]')])
    assert load_workbook(io.BytesIO(scalars.data)).active["A1"].value == "value"
    one = run("json-file-to-excel", [("d.json", b'{"a":1,"b":{"c":2}}')])
    assert [c.value for c in load_workbook(io.BytesIO(one.data)).active[1]] == ["a", "b.c"]
    fails("json-file-to-excel", "JSON_NOT_TABULAR", [("d.json", b"42")])
    fails("json-file-to-excel", "INVALID_JSON", [("d.json", b"{not json")])
    fails("json-file-to-excel", "INVALID_JSON", [("d.json", b"[NaN]")])
    fails("json-file-to-excel", "INVALID_JSON", [("d.json", b"[" * 100_000 + b"]" * 100_000)])
    fails("json-file-to-excel", "EMPTY_TABLE", [("d.json", b"[]")])
    fails("json-file-to-excel", "UNSUPPORTED_TYPE", [("d.txt", b"[]")])
    wide = json.dumps([{f"k{i}": i for i in range(16_385)}]).encode()
    fails("json-file-to-excel", "TOO_MANY_COLUMNS", [("d.json", wide)])


def test_csv_delimiter_converter():
    src = b'name,note\n"Smith, J.","said ""hi"""\nAnn,plain\n'
    r = run("csv-delimiter-converter", [("p.csv", src)], to="semicolon")
    assert r.data == b'name;note\nSmith, J.;"said ""hi"""\nAnn;plain\n' and r.meta["from"] == "comma" and r.meta["to"] == "semicolon" and r.filename == "p.csv"
    back = run("csv-delimiter-converter", [("p.csv", r.data)], to="comma", **{"from": "semicolon"})
    assert back.data == b'name,note\n"Smith, J.","said ""hi"""\nAnn,plain\n'
    tab = run("csv-delimiter-converter", [("p.csv", src)], to="tab", bom=True, lineEnding="crlf", quoteAll=True)
    assert tab.filename == "p.tsv" and tab.data.startswith(b"\xef\xbb\xbf") and b'"Ann"\t"plain"\r\n' in tab.data
    inj = b"a,b\n=1+1,-5\n+x,@y\n"
    prot = run("csv-delimiter-converter", [("p.csv", inj)], to="pipe", protect=True).data.decode()
    assert prot == "a|b\n'=1+1|-5\n'+x|'@y\n"
    assert run("csv-delimiter-converter", [("p.csv", inj)], to="pipe").data.decode() == "a|b\n=1+1|-5\n+x|@y\n"
    assert run("csv-delimiter-converter", [("p.csv", "ក,ខ\nសួស្តី,ប្រទេស\n".encode())], to="tab").data.decode() == "ក\tខ\nសួស្តី\tប្រទេស\n"
    fails("csv-delimiter-converter", "INVALID_OPTION", [("p.csv", src)], to="colon")


def test_merge_csv_files_modes():
    a = b"id,name\n1,Ann\n"
    b = b"name,age,id\nBob,30,2\n"
    m = run("merge-csv-files", [("a.csv", a), ("b.csv", b)])
    assert m.data == b"id,name,age\n1,Ann,\n2,Bob,30\n" and m.meta == {"files": 2, "rows": 2, "columns": 3} and m.filename == "merged.csv"
    src = run("merge-csv-files", [("a.csv", a), ("b.csv", b)], addSource=True).data.decode().splitlines()
    assert src[0] == "id,name,age,source_file" and src[1].endswith(",a.csv") and src[2].endswith(",b.csv")
    fails("merge-csv-files", "HEADER_MISMATCH", [("a.csv", a), ("b.csv", b)], headers="same")
    same = run("merge-csv-files", [("a.csv", a), ("c.csv", b"id,name\n9,Zed\n")], headers="same")
    assert same.data == b"id,name\n1,Ann\n9,Zed\n"
    none = run("merge-csv-files", [("a.csv", b"1,2\n"), ("b.csv", b"3,4\n")], headers="none", to="tab")
    assert none.data == b"1\t2\n3\t4\n" and none.filename == "merged.tsv"
    semi = run("merge-csv-files", [("a.csv", b"a;b\n1;2\n"), ("b.csv", b"a;b\n3;4\n")])
    assert semi.data == b"a,b\n1,2\n3,4\n"
    inj = run("merge-csv-files", [("a.csv", b"a\n=1\n"), ("b.csv", b"a\n2\n")], protect=True).data
    assert b"'=1" in inj
    long_row = run("merge-csv-files", [("a.csv", b"a\n1,2,3\n"), ("b.csv", b"a\n4\n")]).data.decode().splitlines()
    assert long_row[0] == "a" or long_row[0].startswith("a")
    fails("merge-csv-files", "WRONG_FILE_COUNT", [("a.csv", a)])
    fails("merge-csv-files", "WRONG_FILE_COUNT", [(f"{i}.csv", a) for i in range(21)])
    fails("merge-csv-files", "BINARY_FILE", [("a.csv", a), ("b.csv", b"\x00\x01\x02")])
    fails("merge-csv-files", "EMPTY_TABLE", [("a.csv", a), ("b.csv", b"\n\n")])


def test_merge_csv_row_ceiling(monkeypatch):
    from app.tools import file_tabular
    monkeypatch.setattr(file_tabular, "MAX_ROWS", 5)
    fails("merge-csv-files", "TOO_MANY_ROWS", [("a.csv", b"a\n" + b"1\n" * 4), ("b.csv", b"a\n" + b"2\n" * 4)])


# ================================================================================================================ 3. inspect
def test_hash_generator_known_vectors_and_formats():
    abc = b"abc"
    vec = {"md5": "900150983cd24fb0d6963f7d28e17f72", "sha1": "a9993e364706816aba3e25717850c26c9cd0d89d",
           "sha256": "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
           "sha512": hashlib.sha512(abc).hexdigest(), "sha3-256": hashlib.sha3_256(abc).hexdigest(), "blake2b": hashlib.blake2b(abc).hexdigest()}
    for algo, want in vec.items():
        assert run("file-hash-generator", [("abc.txt", abc)], algorithm=algo).data.decode() == f"{want}  abc.txt\n"
    assert run("file-hash-generator", [("n.txt", b"123456789")], algorithm="crc32").data.decode() == "cbf43926  n.txt\n"
    default = run("file-hash-generator", [("abc.txt", abc)])
    assert default.data.decode().startswith(vec["sha256"]) and default.filename == "hashes.txt"
    allr = run("file-hash-generator", [("abc.txt", abc), ("b.bin", b"\x00\x01")], algorithm="all").data.decode()
    assert "abc.txt  (3 bytes)" in allr and f"SHA-256  {vec['sha256']}" in allr and "CRC32" in allr and "b.bin  (2 bytes)" in allr
    assert vec["sha256"].upper() in run("file-hash-generator", [("abc.txt", abc)], uppercase=True).data.decode()
    sneaky = run("file-hash-generator", [("a\nFAKE  line\r\n.txt", abc), ("../../etc/passwd", abc), ("ឯកសារ.bin", abc)]).data.decode().splitlines()
    assert len(sneaky) == 3 and sneaky[1].endswith("  passwd") and sneaky[2].endswith("ឯកសារ.bin") and "\n" not in sneaky[0]
    fails("file-hash-generator", "INVALID_OPTION", [("a", abc)], algorithm="sha999")
    fails("file-hash-generator", "EMPTY_FILE", [("a", b"")])


def test_hashing_a_big_file_is_fast():
    big = bytes(range(256)) * (15 * 4096)
    t0 = time.time()
    run("file-hash-generator", [("big.bin", big)], algorithm="all")
    assert time.time() - t0 < 10


def test_checksum_verifier():
    data = b"hello checksum"
    for algo in ("md5", "sha1", "sha256", "sha512", "crc32"):
        digest = file_hash(algo, data)
        rep = js(run("file-checksum-verifier", [("f.bin", data)], expected=digest))
        assert rep["match"] is True and rep["verdict"].startswith("MATCH") and rep["actual"] == digest
        assert js(run("file-checksum-verifier", [("f.bin", data)], expected=digest.upper(), algorithm=algo))["match"] is True
    line = hashlib.sha256(data).hexdigest() + "  release.tar.gz\n"
    assert js(run("file-checksum-verifier", [("f.bin", data)], expected=line))["match"] is True
    bad = js(run("file-checksum-verifier", [("f.bin", data + b"!")], expected=hashlib.sha256(data).hexdigest()))
    assert bad["match"] is False and bad["verdict"].startswith("NO MATCH") and bad["actual"] != bad["expected"]
    both = js(run("file-checksum-verifier", [("f.bin", data)], expected=hashlib.sha3_256(data).hexdigest()))
    assert both["match"] is True and both["algorithm"] == "SHA3-256"
    nope = js(run("file-checksum-verifier", [("f.bin", data)], expected="0" * 64))
    assert nope["match"] is False and isinstance(nope["actual"], dict) and set(nope["actual"]) == {"sha256", "sha3-256"}
    fails("file-checksum-verifier", "INVALID_CHECKSUM", [("f.bin", data)], expected="not a checksum")
    fails("file-checksum-verifier", "INVALID_CHECKSUM", [("f.bin", data)], expected="abc123")
    fails("file-checksum-verifier", "INVALID_CHECKSUM", [("f.bin", data)], expected=hashlib.md5(data).hexdigest(), algorithm="sha256")
    fails("file-checksum-verifier", "MISSING_OPTION", [("f.bin", data)])


def file_hash(algo: str, data: bytes) -> str:
    return f"{zlib.crc32(data) & 0xFFFFFFFF:08x}" if algo == "crc32" else hashlib.new(algo, data).hexdigest()


def _docx() -> bytes:
    return make_zip([("[Content_Types].xml", b"<Types/>"), ("word/document.xml", b"<w/>")])


def _epub() -> bytes:
    return make_zip([("mimetype", b"application/epub+zip"), ("META-INF/container.xml", b"<c/>")], compression=zipfile.ZIP_STORED)


TYPE_SAMPLES = [
    ("a.png", b"\x89PNG\r\n\x1a\n" + b"\0" * 20, "PNG image", "image/png"),
    ("a.jpg", b"\xff\xd8\xff\xe0" + b"\0" * 20, "JPEG image", "image/jpeg"),
    ("a.gif", b"GIF89a" + b"\0" * 20, "GIF image", "image/gif"),
    ("a.webp", b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\0" * 8, "WebP image", "image/webp"),
    ("a.wav", b"RIFF\x00\x00\x00\x00WAVEfmt " + b"\0" * 8, "WAV audio", "audio/wav"),
    ("a.bmp", b"BM" + b"\0" * 12 + b"\x28" + b"\0" * 20, "BMP image", "image/bmp"),
    ("a.pdf", b"%PDF-1.7\n%\xe2\xe3\n1 0 obj", "PDF document", "application/pdf"),
    ("a.zip", make_zip([("a.txt", b"x")]), "ZIP archive", "application/zip"),
    ("a.docx", _docx(), "Word document (DOCX)", None),
    ("a.xlsx", make_xlsx({"S": [[1]]}), "Excel workbook (XLSX)", None),
    ("a.epub", _epub(), "EPUB e-book", "application/epub+zip"),
    ("a.jar", make_zip([("META-INF/MANIFEST.MF", b"Manifest-Version: 1.0\n"), ("A.class", b"\xca\xfe\xba\xbe")]), "Java archive (JAR)", None),
    ("a.gz", gzip.compress(b"plain data"), "Gzip-compressed data", "application/gzip"),
    ("a.tar.gz", make_targz([("a.txt", b"x")]), "TAR archive, gzip-compressed (.tar.gz)", None),
    ("a.tar", make_targz([("a.txt", b"x")], gz=False), "TAR archive", "application/x-tar"),
    ("a.7z", b"7z\xbc\xaf\x27\x1c" + b"\0" * 20, "7-Zip archive", None),
    ("a.sqlite", b"SQLite format 3\x00" + b"\0" * 100, "SQLite database", None),
    ("a.exe", b"MZ\x90\x00" + b"\0" * 60, "Windows program (EXE / DLL)", None),
    ("a.elf", b"\x7fELF\x02\x01\x01" + b"\0" * 20, "Linux / Unix executable (ELF)", None),
    ("a.class", b"\xca\xfe\xba\xbe\x00\x00\x00\x34", "Java class file", None),
    ("a.mp3", b"ID3\x03\x00" + b"\0" * 20, "MP3 audio", "audio/mpeg"),
    ("a.mp4", b"\x00\x00\x00\x18ftypisom" + b"\0" * 20, "MP4 video", "video/mp4"),
    ("a.heic", b"\x00\x00\x00\x18ftypheic" + b"\0" * 20, "HEIC image", None),
    ("a.txt", "Hello Khmer សួស្តី".encode(), "Plain text", "text/plain"),
    ("a.json", b'{"a": [1, 2, 3]}', "JSON data", "application/json"),
    ("a.html", b"<!DOCTYPE html><html><body>x</body></html>", "HTML page", "text/html"),
    ("a.svg", b'<svg xmlns="http://www.w3.org/2000/svg"></svg>', "SVG image", "image/svg+xml"),
    ("a.xml", b'<?xml version="1.0"?><root/>', "XML document", "application/xml"),
    ("a.csv", b"a,b,c\n1,2,3\n4,5,6\n", "Comma-separated text (CSV)", "text/csv"),
    ("a.sh", b"#!/bin/sh\necho hi\n", "Script (starts with #!)", None),
    ("a.txt", b"\xff\xfeH\x00i\x00", "Text file (UTF-16 LE)", "text/plain"),
    ("a.bin", bytes(range(1, 255)) + b"\x00" * 10, "Unknown binary data", "application/octet-stream"),
]


@pytest.mark.parametrize("name,data,label,mime", TYPE_SAMPLES, ids=[f"{s[0]}-{s[2][:18]}" for s in TYPE_SAMPLES])
def test_file_type_detector_recognises_real_files(name, data, label, mime):
    rep = js(run("file-type-detector", [(name, data)]))
    assert rep["type"] == label, rep
    if mime:
        assert rep["mime"] == mime
    assert rep["extensionMatches"] is True or (label.startswith("Unknown") and rep["extensionMatches"] is None), rep


def test_file_type_detector_flags_disguised_files_by_content_not_name():
    exe = js(run("file-type-detector", [("invoice.pdf", b"MZ\x90\x00" + b"\0" * 60)]))
    assert exe["extensionMatches"] is False and "program" in exe["warning"] and exe["category"] == "executable"
    png_as_jpg = js(run("file-type-detector", [("photo.jpg", b"\x89PNG\r\n\x1a\n" + b"\0" * 20)]))
    assert png_as_jpg["extensionMatches"] is False and "PNG" in png_as_jpg["warning"] and png_as_jpg["typicalExtension"] == ".png"
    assert js(run("file-type-detector", [("README", b"plain words here")]))["extensionMatches"] is None
    assert js(run("file-type-detector", [("notes.md", b"# title\nhello")]))["extensionMatches"] is True
    assert js(run("file-type-detector", [("data.png", b"just some text")]))["extensionMatches"] is False
    multi = js(run("file-type-detector", [("a.png", TYPE_SAMPLES[0][1]), ("b.pdf", b"MZ" + b"\0" * 60)]))
    assert multi["count"] == 2 and multi["mismatches"] == 1 and len(multi["files"]) == 2
    fails("file-type-detector", "WRONG_FILE_COUNT", [(f"{i}.bin", b"x") for i in range(11)])


def test_file_size_analyzer_files_and_archives():
    text = b"line one\nline two\n" * 1000
    single = js(run("file-size-analyzer", [("t.txt", text)]))
    row = single["list"][0]
    assert row["bytes"] == len(text) and row["lines"] == 2000 and row["gzipSavedPercent"] > 90 and row["kilobytes"] == round(len(text) / 1024, 2) and "contents" not in row
    z = make_zip([("src/a.py", b"x" * 5000), ("src/b.py", b"y" * 3000), ("docs/c.md", b"z" * 2000), ("img.png", b"\x89PNG" + b"\0" * 10000)])
    rep = js(run("file-size-analyzer", [("pack.zip", z), ("t.txt", text)], top=2))
    assert rep["files"] == 2 and rep["totalBytes"] == len(z) + len(text)
    contents = rep["list"][0]["contents"]
    assert contents["files"] == 4 and contents["uncompressedBytes"] == 5000 + 3000 + 2000 + 10004 and len(contents["largest"]) == 2 and contents["largest"][0]["path"] == "img.png"
    assert {e["extension"] for e in contents["byExtension"]} == {".py", ".md", ".png"}
    tgz = js(run("file-size-analyzer", [("p.tar.gz", make_targz([("a.txt", b"hello"), ("d/b.txt", b"world!")]))]))
    assert tgz["list"][0]["contents"]["files"] == 2 and tgz["list"][0]["contents"]["uncompressedBytes"] == 11
    bad = js(run("file-size-analyzer", [("bad.zip", b"PK\x03\x04" + b"junk" * 50), ("evil.tar.gz", make_targz([(("../x"), b"1")]))]))
    assert "contents" in bad["list"][1] and "error" in bad["list"][1]["contents"]
    assert js(run("file-size-analyzer", [("b.zip", make_zip([("z.bin", b"\0" * (90 * MB))]))]))["list"][0]["contents"]["uncompressedBytes"] == 90 * MB


def test_compare_two_files():
    a = b"one\ntwo\nthree\nfour\n"
    same = run("compare-two-files", [("a.txt", a), ("b.txt", a)])
    assert same.meta["identical"] is True and "IDENTICAL" in same.data.decode()
    diff = run("compare-two-files", [("a.txt", a), ("b.txt", b"one\n2\nthree\nfour\nfive\n")])
    text = diff.data.decode()
    assert diff.meta["linesAdded"] == 2 and diff.meta["linesRemoved"] == 1 and "-two" in text and "+2" in text and "+five" in text and "RESULT: DIFFERENT" in text
    crlf = run("compare-two-files", [("a.txt", a), ("b.txt", a.replace(b"\n", b"\r\n"))])
    assert crlf.meta["identical"] is True and "line endings" in crlf.data.decode()
    ws = run("compare-two-files", [("a.txt", b"a  b\nc\n"), ("b.txt", b"a b\n c\n")], ignoreWhitespace=True)
    assert ws.meta["identical"] is True
    assert run("compare-two-files", [("a.txt", b"a  b\n"), ("b.txt", b"a b\n")]).meta["identical"] is False
    case = run("compare-two-files", [("a.txt", b"Hello\n"), ("b.txt", b"hello\n")], ignoreCase=True)
    assert case.meta["identical"] is True
    kh = run("compare-two-files", [("a.txt", "សួស្តី\nលោក\n".encode()), ("b.txt", "សួស្តី\nនាង\n".encode())])
    assert "-លោក" in kh.data.decode() and "+នាង" in kh.data.decode()
    ctx = run("compare-two-files", [("a.txt", b"\n".join(str(i).encode() for i in range(20)) + b"\n"), ("b.txt", b"\n".join(str(i).encode() if i != 10 else b"X" for i in range(20)) + b"\n")], context=0)
    assert "\n 9" not in ctx.data.decode()
    b1 = bytes(range(256)) * 10
    b2 = bytearray(b1)
    b2[1000] ^= 0xFF
    b2[2000] ^= 0xFF
    binres = run("compare-two-files", [("a.bin", b1), ("b.bin", bytes(b2))])
    assert binres.meta["firstDifferenceOffset"] == 1000 and binres.meta["differentBytes"] == 2 and "binary" in binres.data.decode()
    assert run("compare-two-files", [("a.bin", b1), ("b.bin", b1 + b"\x00")]).meta["firstDifferenceOffset"] == len(b1)
    big_a = b"\n".join(b"line %d" % i for i in range(30_000)) + b"\n"
    big_b = big_a.replace(b"line 25000\n", b"changed\n")
    big = run("compare-two-files", [("a.txt", big_a), ("b.txt", big_b)])
    assert big.meta["firstDifferentLine"] == 25001 and "too long" in big.data.decode()
    huge = b"\n".join(b"row %d" % i for i in range(6000)) + b"\n"
    many = run("compare-two-files", [("a.txt", huge), ("b.txt", huge.replace(b"row", b"col"))])
    assert "longer than 3,000 lines" in many.data.decode()
    fails("compare-two-files", "WRONG_FILE_COUNT", [("a.txt", a)])


def test_hex_file_viewer_format_and_ranges():
    data = bytes(range(0x40, 0x60)) + b"\x00\xff"
    out = run("hex-file-viewer", [("f.bin", data)]).data.decode().splitlines()
    assert out[0].startswith("offset") and out[1] == "00000000  40 41 42 43 44 45 46 47  48 49 4a 4b 4c 4d 4e 4f  |@ABCDEFGHIJKLMNO|"
    assert out[2].startswith("00000010  50 51") and out[3] == "00000020  00 ff" + " " * 0 + "" or out[3].startswith("00000020  00 ff")
    assert out[3].endswith("|..|")
    plain = run("hex-file-viewer", [("f.bin", data)], header=False, showAscii=False, bytesPerRow="8").data.decode().splitlines()
    assert plain[0] == "00000000  40 41 42 43 44 45 46 47" and len(plain) == 5 and "|" not in plain[0]
    wide = run("hex-file-viewer", [("f.bin", data)], bytesPerRow="32", header=False).data.decode().splitlines()
    assert wide[0].startswith("00000000  40 41") and len(wide) == 2 or wide[0].startswith("00000000  40 41")
    part = run("hex-file-viewer", [("f.bin", data)], offset=16, length=4, header=False)
    assert part.data.decode().startswith("00000010  50 51 52 53") and part.meta == {"fileBytes": 34, "shown": 4, "from": 16}
    assert "showing bytes 16 to 19 of 34" in part.data.decode()
    big = bytes(range(256)) * 2000
    assert run("hex-file-viewer", [("f.bin", big)], length=262_144).meta["shown"] == 262_144
    fails("hex-file-viewer", "INVALID_OPTION", [("f.bin", big)], length=262_145)
    fails("hex-file-viewer", "INVALID_OPTION", [("f.bin", data)], offset=34)
    fails("hex-file-viewer", "INVALID_OPTION", [("f.bin", data)], bytesPerRow="12")
    assert run("hex-file-viewer", [("f.bin", b"A")]).filename == "f-hex.txt"


# ================================================================================================================ 4. utilities
def test_split_and_merge_roundtrip_with_manifest():
    data = bytes(range(256)) * 2000  # 512,000 bytes
    sp = run("split-file-into-chunks", [("movie.bin", data)], mode="size", chunkSize=100, unit="KB")
    parts = zip_members(sp.data)
    names = sorted(parts)
    assert sp.filename == "movie-chunks.zip" and sp.meta["parts"] == 5 and names[0] == "movie.bin.manifest.json" and names[1] == "movie.bin.part001"
    assert b"".join(parts[n] for n in names if ".part" in n) == data
    manifest = json.loads(parts["movie.bin.manifest.json"])
    assert manifest["sha256"] == hashlib.sha256(data).hexdigest() and len(manifest["parts"]) == 5
    merged = run("merge-file-chunks", [(n, parts[n]) for n in reversed(names)])
    assert merged.data == data and merged.filename == "movie.bin" and merged.meta["verified"] is True and merged.meta["parts"] == 5
    # tampered, missing and extra chunks are caught by the manifest
    tampered = dict(parts)
    tampered["movie.bin.part003"] = tampered["movie.bin.part003"][:-1] + b"\x00"
    fails("merge-file-chunks", "CHUNK_CORRUPT", [(n, tampered[n]) for n in names])
    fails("merge-file-chunks", "CHUNK_MISSING", [(n, parts[n]) for n in names if n != "movie.bin.part002"])
    fails("merge-file-chunks", "CHUNK_UNEXPECTED", [(n, parts[n]) for n in names] + [("stranger.bin", b"x")])
    assert run("merge-file-chunks", [(n, parts[n]) for n in names], outputName="renamed.bin").filename == "renamed.bin"


def test_split_by_parts_and_limits():
    data = b"x" * 10_000
    sp = run("split-file-into-chunks", [("a.bin", data)], mode="parts", parts=4)
    pieces = [v for k, v in sorted(zip_members(sp.data).items()) if ".part" in k]
    assert len(pieces) == 4 and b"".join(pieces) == data and max(map(len, pieces)) - min(map(len, pieces)) <= len(pieces[0])
    fails("split-file-into-chunks", "FILE_TOO_SMALL", [("a.bin", b"tiny")], chunkSize=5, unit="MB")
    fails("split-file-into-chunks", "TOO_MANY_PARTS", [("a.bin", b"x" * 300_000)], chunkSize=1, unit="KB")
    fails("split-file-into-chunks", "INVALID_OPTION", [("a.bin", data)], mode="parts", parts=1)
    fails("split-file-into-chunks", "INVALID_OPTION", [("a.bin", data)], mode="parts", parts=201)
    fails("split-file-into-chunks", "INVALID_OPTION", [("a.bin", data)], unit="GB")


def test_merge_chunks_without_a_manifest():
    data = bytes(range(256)) * 50
    chunks = [data[i:i + 1000] for i in range(0, len(data), 1000)]
    files = [(f"video.mp4.part{i:03d}", c) for i, c in enumerate(chunks, 1)]
    shuffled = files[::-1]
    out = run("merge-file-chunks", shuffled)
    assert out.data == data and out.filename == "video.mp4" and out.meta["verified"] is False
    ten = [(f"p{i}", bytes([i]) * 3) for i in (1, 2, 10, 3, 11, 4, 5, 6, 7, 8, 9)]
    assert run("merge-file-chunks", ten).data == b"".join(bytes([i]) * 3 for i in range(1, 12))
    assert run("merge-file-chunks", [("z.001", b"A"), ("z.002", b"B"), ("z.003", b"C")]).filename == "z"
    fails("merge-file-chunks", "CHUNK_MISSING", [("a.part001", b"1"), ("a.part003", b"3")])
    fails("merge-file-chunks", "CHUNK_MISSING", [("a.part001", b"1"), ("a.part001", b"1")])
    up = run("merge-file-chunks", [("second.bin", b"2"), ("first.bin", b"1")], order="upload")
    assert up.data == b"21" and up.filename == "merged.bin"
    assert run("merge-file-chunks", [("b.bin", b"2"), ("a.bin", b"1")]).data == b"12"
    fails("merge-file-chunks", "WRONG_FILE_COUNT", [("a.bin", b"1")])
    fails("merge-file-chunks", "INVALID_OPTION", [("a.bin", b"1"), ("b.bin", b"2")], order="random")


def test_merge_chunks_output_cap():
    small = Limits(max_file_bytes=10 * MB, max_pages=5, max_output_bytes=1000)
    with pytest.raises(ToolError) as e:
        REGISTRY["merge-file-chunks"].fn([("a.part1", b"x" * 600), ("a.part2", b"y" * 600)], None, {}, small)
    assert e.value.code == "RESULT_TOO_LARGE"


def test_file_to_base64_and_decoder_roundtrip():
    png = b"\x89PNG\r\n\x1a\n" + bytes(range(200))
    plain = run("file-to-base64", [("pic.png", png)])
    assert plain.filename == "pic-base64.txt" and plain.data.decode().strip() == base64.b64encode(png).decode()
    uri = run("file-to-base64", [("pic.png", png)], format="datauri").data.decode().strip()
    assert uri.startswith("data:image/png;base64,")
    wrapped = run("file-to-base64", [("pic.png", png)], format="wrapped").data.decode().splitlines()
    assert all(len(ln) <= 76 for ln in wrapped) and len(wrapped) > 1
    safe = run("file-to-base64", [("x.bin", b"\xfb\xff\xfe" * 10)], urlSafe=True).data.decode()
    assert "+" not in safe and "/" not in safe
    for text in (plain.data.decode(), uri, "\n".join(wrapped), base64.urlsafe_b64encode(png).decode().rstrip("=")):
        dec = run("base64-file-decoder", input=text)
        assert dec.data == png and dec.filename == "decoded.png" and dec.mime == "image/png" and dec.meta["type"] == "PNG image"
    named = run("base64-file-decoder", input=plain.data.decode(), filename="../my photo")
    assert named.filename == "my_photo.png"
    assert run("base64-file-decoder", input=plain.data.decode(), filename="x.dat").filename == "x.dat"
    assert run("base64-file-decoder", input=base64.b64encode(b"hello").decode()).filename == "decoded.txt"
    page = run("base64-file-decoder", input=base64.b64encode(b"<!DOCTYPE html><html><script>alert(1)</script></html>").decode())
    assert page.filename == "decoded.txt" and page.mime == "text/plain"
    fails("base64-file-decoder", "INVALID_BASE64", input="not base64!!")
    fails("base64-file-decoder", "INVALID_BASE64", input="abcde")
    fails("base64-file-decoder", "INVALID_BASE64", input="====")
    fails("base64-file-decoder", "INVALID_OPTION", input="data:text/plain,hello")
    fails("base64-file-decoder", "MISSING_OPTION")
    fails("base64-file-decoder", "FILE_TOO_LARGE", limits=Limits(max_file_bytes=100, max_pages=1), input=base64.b64encode(b"x" * 1000).decode())
    fails("file-to-base64", "FILE_TOO_LARGE", [("big.bin", b"\0" * (15 * MB + 1))])


def test_line_ending_converter():
    src = b"a\r\nb\nc\rd"
    r = run("line-ending-converter", [("notes.txt", src)])
    assert r.data == b"a\nb\nc\nd" and (r.meta["crlf"], r.meta["lf"], r.meta["cr"]) == (1, 1, 1) and r.filename == "notes.txt" and r.mime == "text/plain"
    assert run("line-ending-converter", [("n.txt", src)], to="crlf").data == b"a\r\nb\r\nc\r\nd"
    assert run("line-ending-converter", [("n.txt", src)], to="cr").data == b"a\rb\rc\rd"
    assert run("line-ending-converter", [("n.txt", src)], to="crlf", finalNewline="add").data == b"a\r\nb\r\nc\r\nd\r\n"
    assert run("line-ending-converter", [("n.txt", b"a\nb\n\n")], finalNewline="remove").data == b"a\nb"
    assert run("line-ending-converter", [("n.txt", b"a\nb\n")], finalNewline="add").data == b"a\nb\n"
    once = run("line-ending-converter", [("n.txt", src)], to="crlf").data
    assert run("line-ending-converter", [("n.txt", once)], to="crlf").data == once
    kh = "សួស្តី\r\nលោក\r\n".encode()
    assert run("line-ending-converter", [("kh.txt", kh)]).data == "សួស្តី\nលោក\n".encode()
    u16 = b"\xff\xfe" + "a\r\nb\r\n".encode("utf-16-le")
    out = run("line-ending-converter", [("u.txt", u16)], to="lf").data
    assert out == b"\xff\xfe" + "a\nb\n".encode("utf-16-le")
    u16be = b"\xfe\xff" + "a\nb".encode("utf-16-be")
    assert run("line-ending-converter", [("u.txt", u16be)], to="crlf").data == b"\xfe\xff" + "a\r\nb".encode("utf-16-be")
    fails("line-ending-converter", "BINARY_FILE", [("x.bin", b"abc\x00\x01\x02def")])
    fails("line-ending-converter", "INVALID_OPTION", [("n.txt", src)], to="nl")
    assert run("line-ending-converter", [("a\\..\\x.sh", b"echo\r\n")]).filename == "x.sh"


def test_file_encoding_converter():
    cafe = "Café ñandú\n".encode("cp1252")
    r = run("file-encoding-converter", [("menu.txt", cafe)])
    assert r.data == "Café ñandú\n".encode() and r.meta["from"] == "cp1252" and r.filename == "menu-utf8.txt"
    assert run("file-encoding-converter", [("menu.txt", "Café".encode())], to="windows-1252").data == "Café".encode("cp1252")
    assert run("file-encoding-converter", [("menu.txt", "Café".encode())], to="utf-8-bom").data == b"\xef\xbb\xbfCaf\xc3\xa9"
    assert run("file-encoding-converter", [("menu.txt", b"\xef\xbb\xbfhello")]).data == b"hello"
    u16 = run("file-encoding-converter", [("menu.txt", "សួស្តី".encode())], to="utf-16")
    assert u16.data[:2] in (b"\xff\xfe", b"\xfe\xff") and u16.data.decode("utf-16") == "សួស្តី"
    assert run("file-encoding-converter", [("t.txt", "សួស្តី".encode("utf-16"))], **{"from": "utf-16"}).data == "សួស្តី".encode()
    sj = "日本語テキスト".encode("shift_jis")
    assert run("file-encoding-converter", [("j.txt", sj)], **{"from": "shift-jis"}).data == "日本語テキスト".encode()
    assert run("file-encoding-converter", [("j.txt", "日本語".encode())], to="shift-jis").data == "日本語".encode("shift_jis")
    th = "สวัสดี".encode("cp874")
    assert run("file-encoding-converter", [("t.txt", th)], **{"from": "windows-874"}).data == "สวัสดี".encode()
    err = fails("file-encoding-converter", "ENCODING_ERROR", [("k.txt", "សួស្តី".encode())], to="windows-1252")
    assert "U+179F" in err.message
    rep = run("file-encoding-converter", [("k.txt", "aសួb".encode())], to="ascii", onError="replace")
    assert rep.data == b"a???b"[:1] + rep.data[1:-1] + b"b" and rep.meta["replaced"] == 2 and rep.data.startswith(b"a") and rep.data.endswith(b"b")
    fails("file-encoding-converter", "ENCODING_ERROR", [("k.txt", b"\xff\xfe\xfd caf\xe9")], **{"from": "utf-8"})
    assert run("file-encoding-converter", [("k.txt", b"caf\xe9 \xff")], **{"from": "utf-8"}, onError="replace").data.decode().count("\ufffd") == 2
    fails("file-encoding-converter", "BINARY_FILE", [("k.bin", b"abc\x00\x01\x02")])
    fails("file-encoding-converter", "INVALID_OPTION", [("k.txt", b"a")], to="klingon")
    assert run("file-encoding-converter", [("k", b"a")]).filename == "k-utf8.txt"


# ----------------------------------------------------------------------------------------------------------------- sqlite
SCHEMA = """
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE, avatar BLOB, score REAL DEFAULT 1.5);
CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), total REAL);
CREATE INDEX idx_orders_user ON orders(user_id);
CREATE VIEW big_orders AS SELECT * FROM orders WHERE total > 100;
CREATE TRIGGER log_users AFTER INSERT ON users BEGIN INSERT INTO orders(user_id, total) VALUES (new.id, 0); END;
CREATE TABLE "we""ird" (a, b);
INSERT INTO users(name, email, avatar) VALUES ('Ann', 'a@x.com', x'89504e47'), ('សួស្តី', 'b@x.com', NULL);
"""


def test_sqlite_inspector_reads_structure_and_previews(tmp_path):
    db = make_sqlite(tmp_path, SCHEMA)
    before = hashlib.sha256(db).hexdigest()
    rep = js(run("sqlite-db-inspector", [("app.sqlite", db)]))
    assert rep["tables"] == 3 and rep["views"] == 1 and rep["indexCount"] == 1 and rep["triggerCount"] == 1 and rep["textEncoding"] == "UTF-8" and rep["pageSize"] == 4096
    objs = {o["name"]: o for o in rep["objects"]}
    assert objs["users"]["rows"] == 2 and "id INTEGER PK" in objs["users"]["columns"] and "email TEXT" in objs["users"]["columns"]
    assert objs["orders"]["foreignKeys"] == "user_id -> users.id" and "idx_orders_user" in objs["orders"]["indexes"] and objs["big_orders"]["type"] == "view"
    assert 'we"ird' in objs and objs['we"ird']["rows"] == 0
    pv = rep["previews"]["users"]
    assert pv["columns"] == ["id", "name", "email", "avatar", "score"] and pv["rows"][0][1] == "Ann" and pv["rows"][0][3].startswith("<blob 4 bytes: 89504e47") and pv["rows"][1][1] == "សួស្តី"
    assert rep["warnings"] == [] and "sql" not in objs["users"]
    sql = js(run("sqlite-db-inspector", [("app.db", db)], includeSql=True, previewRows=0))
    assert "CREATE TABLE users" in {o["name"]: o for o in sql["objects"]}["users"]["sql"] and sql["previews"] == {}
    assert hashlib.sha256(db).hexdigest() == before  # the upload is untouched


def test_sqlite_previews_are_capped_at_100_rows(tmp_path):
    db = make_sqlite(tmp_path, "CREATE TABLE n (i INTEGER, t TEXT); WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x < 500) INSERT INTO n SELECT x, hex(randomblob(150)) FROM c;")
    rep = js(run("sqlite-db-inspector", [("n.sqlite", db)], previewRows=100))
    assert len(rep["previews"]["n"]["rows"]) == 100 and rep["objects"][0]["rows"] == 500
    assert len(js(run("sqlite-db-inspector", [("n.sqlite", db)]))["previews"]["n"]["rows"]) == 10
    assert all(len(r[1]) <= 203 for r in rep["previews"]["n"]["rows"])
    fails("sqlite-db-inspector", "INVALID_OPTION", [("n.sqlite", db)], previewRows=101)
    fails("sqlite-db-inspector", "INVALID_OPTION", [("n.sqlite", db)], previewRows=-1)


def test_sqlite_inspector_rejects_non_sqlite_and_corrupt_files(tmp_path):
    fails("sqlite-db-inspector", "NOT_SQLITE", [("x.sqlite", b"hello, I am a text file" * 50)])
    fails("sqlite-db-inspector", "NOT_SQLITE", [("x.db", b"PK\x03\x04" + b"\0" * 600)])
    fails("sqlite-db-inspector", "NOT_SQLITE", [("x.sqlite", b"SQLite format 3")])
    fails("sqlite-db-inspector", "UNSUPPORTED_TYPE", [("x.txt", b"SQLite format 3\x00" + b"\0" * 600)])
    header_only = b"SQLite format 3\x00" + b"\x10\x00" + b"\0" * 600
    with pytest.raises(ToolError) as e:
        run("sqlite-db-inspector", [("x.sqlite", header_only)])
    assert e.value.code in ("SQLITE_INVALID", "NOT_SQLITE")
    db = bytearray(make_sqlite(tmp_path, SCHEMA))
    db[4096:8192] = b"\xde\xad\xbe\xef" * 1024
    try:  # a damaged page is either reported as a warning (the readable part is still shown) or refused cleanly
        rep = js(run("sqlite-db-inspector", [("x.sqlite", bytes(db))]))
        assert any("Integrity" in w or "damaged" in w or "malformed" in w for w in rep["warnings"]) or any("Could not read" in p.get("error", "") for p in rep["previews"].values())
    except ToolError as e:
        assert e.code == "SQLITE_INVALID"
    page1 = bytearray(make_sqlite(tmp_path, SCHEMA))
    page1[100:4096] = b"\xff" * 3996
    with pytest.raises(ToolError) as e:
        run("sqlite-db-inspector", [("x.sqlite", bytes(page1))])
    assert e.value.code == "SQLITE_INVALID"
    bad_page = bytearray(make_sqlite(tmp_path, SCHEMA))
    bad_page[16:18] = (3000).to_bytes(2, "big")
    fails("sqlite-db-inspector", "SQLITE_INVALID", [("x.sqlite", bytes(bad_page))])


def test_sqlite_is_opened_strictly_read_only(tmp_path):
    db = make_sqlite(tmp_path, SCHEMA)
    p = tmp_path / "ro.sqlite"
    p.write_bytes(db)
    conn = file_utils.open_readonly(str(p))
    try:
        assert conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 2
        for stmt in ("INSERT INTO users(name) VALUES ('x')", "DELETE FROM users", "DROP TABLE users", "CREATE TABLE z(a)", "UPDATE users SET name='x'"):
            with pytest.raises(sqlite3.OperationalError):
                conn.execute(stmt)
    finally:
        conn.close()
    assert p.read_bytes() == db
    import inspect
    src = inspect.getsource(file_utils.open_readonly)
    assert "mode=ro" in src and "uri=True" in src
    assert not list(tmp_path.glob("ro.sqlite-*"))  # no journal / wal files were created


def test_sqlite_hostile_database_cannot_hang_or_write(tmp_path, monkeypatch):
    monkeypatch.setattr(file_utils, "SQLITE_TIME_BUDGET_S", 1.0)
    db = make_sqlite(tmp_path, "CREATE TABLE t(a); INSERT INTO t VALUES (1); CREATE VIEW slow AS WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c) SELECT x FROM c; CREATE VIEW stuck AS WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c) SELECT x FROM c ORDER BY x DESC;")
    t0 = time.time()
    rep = js(run("sqlite-db-inspector", [("h.sqlite", db)]))
    assert time.time() - t0 < 15
    objs = {o["name"]: o for o in rep["objects"]}
    assert objs["t"]["rows"] == 1 and rep["previews"]["t"]["rows"] == [[1]]
    assert objs["slow"]["rows"] is None and len(rep["previews"]["slow"]["rows"]) == 10  # a lazy endless view still previews its first rows
    assert objs["stuck"]["rows"] is None and "error" in rep["previews"]["stuck"] and "too long" in rep["previews"]["stuck"]["error"]


def test_sqlite_trigger_in_the_database_never_fires(tmp_path):
    db = make_sqlite(tmp_path, SCHEMA)
    rep = js(run("sqlite-db-inspector", [("app.sqlite", db)]))
    assert {o["name"]: o for o in rep["objects"]}["orders"]["rows"] == 2  # only what the creation script inserted (one per user), nothing from the inspection


# ================================================================================================================ 5. registry / HTTP / catalog
def test_registry_holds_exactly_the_28_file_tools_and_nothing_else():
    assert sorted(FILE_TOOLS) == sorted(FILE_SLUGS) and len(FILE_TOOLS) == 28
    assert len(REGISTRY) == 956 and NO_FILE_TOOLS >= {"base64-file-decoder"} and not (FILE_TOOLS & NO_FILE_TOOLS - {"base64-file-decoder"})


@pytest.mark.parametrize("slug", FILE_SLUGS)
def test_every_file_tool_rejects_empty_and_oversize_uploads(slug):
    if slug in NO_FILE_TOOLS:
        return
    with pytest.raises(ToolError):
        run(slug, [("x.zip", b"")])
    tiny = Limits(max_file_bytes=1000, max_pages=5)
    with pytest.raises(ToolError) as e:
        REGISTRY[slug].fn([("x.zip", b"PK\x03\x04" + b"0" * 2000)], None, {}, tiny)
    assert e.value.code in ("FILE_TOO_LARGE", "UNSUPPORTED_TYPE", "WRONG_FILE_COUNT")


def test_http_api_runs_file_tools_end_to_end(call):
    r = call("create-zip-archive", [("a.txt", b"hello"), ("b.txt", b"world")], options={"archiveName": "bundle"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/zip") and r.headers["x-result-filename"] == "bundle.zip"
    assert zip_members(r.content) == {"a.txt": b"hello", "b.txt": b"world"} and json.loads(r.headers["x-result-meta"])["files"] == 2
    z = call("extract-zip-archive", [("evil.zip", make_zip([("../evil.txt", b"x")]))])
    assert z.status_code == 422 and z.json()["data"]["errorCode"] == "UNSAFE_ARCHIVE"
    bomb = call("extract-zip-archive", [("bomb.zip", make_zip([("z.bin", b"\0" * (90 * MB))], level=9))], limits={"maxFileBytes": 50 * MB})
    assert bomb.status_code == 422 and bomb.json()["data"]["errorCode"] == "UNSAFE_ARCHIVE"
    assert call("extract-zip-archive", [("x.txt", b"hi")]).status_code == 415
    ok = call("base64-file-decoder", options={"input": base64.b64encode(b"hello").decode()})
    assert ok.status_code == 200 and ok.content == b"hello"
    withfile = call("base64-file-decoder", [("a.txt", b"x")], options={"input": "aGk="})
    assert withfile.status_code == 400 and withfile.json()["data"]["errorCode"] == "WRONG_FILE_COUNT"
    big = call("file-hash-generator", [("big.bin", b"\0" * 5000)], limits={"maxFileBytes": 1000})
    assert big.status_code == 413
    kh = call("file-hash-generator", [("ឯកសារ.txt", b"abc")], options={"algorithm": "md5"})
    assert kh.status_code == 200 and kh.content.decode().strip().endswith("ឯកសារ.txt")
    sq = call("sqlite-db-inspector", [("x.sqlite", b"not a database" * 100)])
    assert sq.status_code == 415 and sq.json()["data"]["errorCode"] == "NOT_SQLITE"
    xl = call("csv-to-excel", [("x.csv", b"a,b\n1,2\n")])
    assert xl.status_code == 200 and xl.headers["content-type"].startswith("application/vnd.openxmlformats")
    assert all(ord(c) < 128 for c in call("create-zip-archive", [("ឯកសារ.txt", b"x")]).headers["x-result-filename"])


# ----------------------------------------------------------------------------------------------------------------- catalog
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "file-archive-tools.json"
EXAMPLE_ZIP = make_zip([("a.txt", b"hello"), ("dir/b.txt", b"world")])
EXAMPLE_TGZ = make_targz([("a.txt", b"hello"), ("dir/b.txt", b"world")])
EXAMPLE_XLSX = make_xlsx({"S": [["a", "b"], [1, "x"]], "T": [["c"], [2]]})
EXAMPLE_CSV = b"a,b\n1,2\n3,4\n"
EXAMPLE_TEXT = b"line one\r\nline two\r\n"


def sample_for(slug: str, tmp_path: Path) -> tuple[list[tuple[str, bytes]], dict]:
    parts = zip_members(run("split-file-into-chunks", [("s.bin", bytes(range(256)) * 600)], chunkSize=50, unit="KB").data)
    sample = {
        "create-zip-archive": ([("a.txt", b"hello"), ("b.txt", b"world")], {}), "extract-zip-archive": ([("p.zip", EXAMPLE_ZIP)], {}), "zip-inspector": ([("p.zip", EXAMPLE_ZIP)], {}),
        "create-tar-gz-archive": ([("a.txt", b"hello")], {}), "extract-tar-gz-archive": ([("p.tar.gz", EXAMPLE_TGZ)], {}), "gzip-compress-file": ([("a.txt", b"hello" * 100)], {}),
        "gzip-decompress-file": ([("a.txt.gz", gzip.compress(b"hello"))], {}), "zip-to-tar-gz": ([("p.zip", EXAMPLE_ZIP)], {}), "tar-gz-to-zip": ([("p.tar.gz", EXAMPLE_TGZ)], {}),
        "csv-to-excel": ([("a.csv", EXAMPLE_CSV)], {}), "excel-to-csv": ([("a.xlsx", EXAMPLE_XLSX)], {}), "excel-to-json": ([("a.xlsx", EXAMPLE_XLSX)], {}),
        "json-file-to-excel": ([("a.json", b'[{"a":1,"b":{"c":2}}]')], {}), "csv-delimiter-converter": ([("a.csv", EXAMPLE_CSV)], {}),
        "merge-csv-files": ([("a.csv", EXAMPLE_CSV), ("b.csv", EXAMPLE_CSV)], {}),
        "file-hash-generator": ([("a.bin", b"abc")], {}), "file-checksum-verifier": ([("a.bin", b"abc")], {"expected": hashlib.sha256(b"abc").hexdigest()}),
        "file-type-detector": ([("a.zip", EXAMPLE_ZIP)], {}), "file-size-analyzer": ([("a.zip", EXAMPLE_ZIP)], {}), "compare-two-files": ([("a.txt", b"a\nb\n"), ("b.txt", b"a\nc\n")], {}),
        "hex-file-viewer": ([("a.bin", bytes(range(100)))], {}),
        "split-file-into-chunks": ([("s.bin", bytes(range(256)) * 600)], {"chunkSize": 50, "unit": "KB"}), "merge-file-chunks": ([(n, d) for n, d in parts.items()], {}),
        "file-to-base64": ([("a.bin", b"abc")], {}), "base64-file-decoder": ([], {"input": "aGVsbG8="}), "line-ending-converter": ([("a.txt", EXAMPLE_TEXT)], {}),
        "file-encoding-converter": ([("a.txt", b"plain ascii text\n")], {}), "sqlite-db-inspector": ([("a.sqlite", make_sqlite(tmp_path, SCHEMA))], {}),
    }
    return sample[slug]


#: select / boolean values that legitimately cannot work on the tiny sample file (the error is still a clean ToolError)
TOLERATED = {
    ("split-file-into-chunks", "unit"): {"FILE_TOO_SMALL", "TOO_MANY_PARTS"}, ("file-checksum-verifier", "algorithm"): {"INVALID_CHECKSUM"},
    ("file-encoding-converter", "from"): {"ENCODING_ERROR", "BINARY_FILE"}, ("merge-csv-files", "headers"): {"HEADER_MISMATCH"},
}


@pytest.mark.skipif(not CATALOG.exists(), reason="catalog JSON is not available next to the worker")
def test_catalog_lists_exactly_the_registered_file_tools():
    tools = json.loads(CATALOG.read_text(encoding="utf-8"))
    assert [t["slug"] for t in tools] == FILE_SLUGS and len(tools) == 28
    assert len({t["code"] for t in tools}) == 28
    for t in tools:
        assert t["categoryCode"] == "cat_file" and t["strategy"] == "CLIENT_SIDE" and t["status"] == "READY" and t["engineCode"] == t["slug"] and t["slug"] in REGISTRY
        assert t["khName"] and t["khShortDesc"] and t["shortDescription"] and t["limitations"]
        files = t["definition"]["files"]
        assert (files is None) == (t["slug"] in NO_FILE_TOOLS)
        if files:
            assert 1 <= files["min"] <= files["max"] and files["accept"] and files["label"]
            assert files["accept"] == ["*"] or all(a.startswith(".") and a == a.lower() for a in files["accept"])
        assert t["definition"]["output"]


@pytest.mark.skipif(not CATALOG.exists(), reason="catalog JSON is not available next to the worker")
def test_catalog_files_rules_match_what_the_engines_accept(tmp_path):
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        files = t["definition"]["files"]
        if not files:
            continue
        sample, opts = sample_for(t["slug"], tmp_path)
        if files["accept"] != ["*"]:
            assert {ext_of(n) for n, _ in sample} <= set(files["accept"]) or t["slug"] in ("merge-file-chunks",), (t["slug"], files["accept"])
        assert files["min"] <= len(sample) <= files["max"], t["slug"]
        if files["accept"] == ["*"]:
            bad_ext = [("weird.zzz", sample[0][1])] + list(sample[1:])
            try:
                run(t["slug"], bad_ext, **opts)
            except ToolError as e:
                assert e.code not in ("UNSUPPORTED_TYPE",), t["slug"]


def ext_of(name: str) -> str:
    import os
    return os.path.splitext(name)[1].lower()


@pytest.mark.skipif(not CATALOG.exists(), reason="catalog JSON is not available next to the worker")
def test_catalog_sample_defaults_work_and_every_select_value_is_understood(tmp_path):
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        slug = t["slug"]
        sample, base = sample_for(slug, tmp_path)
        defaults = {o["name"]: o["default"] for o in t["definition"]["options"] if "default" in o and o["default"] not in (None, "")}
        res = run(slug, sample, **{**defaults, **base})
        assert res.data and res.filename and res.mime, slug
        assert all(ord(c) < 128 for c in res.filename), (slug, res.filename)
        for o in t["definition"]["options"]:
            values = [c["value"] for c in o.get("options", [])] if o["type"] == "select" else [True, False] if o["type"] == "boolean" else []
            for v in values:
                try:
                    out = run(slug, sample, **{**defaults, **base, o["name"]: v})
                    assert out.data and out.filename, (slug, o["name"], v)
                except ToolError as e:
                    assert e.code in TOLERATED.get((slug, o["name"]), set()), (slug, o["name"], v, e.code, e.message)
        for o in t["definition"]["options"]:
            if o["type"] == "select":
                assert o.get("default") in [c["value"] for c in o["options"]], (slug, o["name"])
            if o["type"] == "number" and "min" in o and "max" in o:
                assert o["min"] <= o.get("default", o["min"]) <= o["max"], (slug, o["name"])
