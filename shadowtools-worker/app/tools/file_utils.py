"""File & Archive Tools - group 4: chunking, encoding and utilities (7 tools).

split-file-into-chunks, merge-file-chunks, file-to-base64, base64-file-decoder, line-ending-converter, file-encoding-converter,
sqlite-db-inspector.

The SQLite inspector never executes anything a user wrote: it opens a private copy of the database strictly read-only
(`file:...?mode=ro`), checks the magic header first, runs only its own fixed SELECT statements under an authorizer that denies
everything except reads, caps previews at 100 rows per table and stops any query that runs for too long."""
from __future__ import annotations

import base64
import binascii
import hashlib
import json
import math
import mimetypes
import os
import re
import sqlite3
import tempfile
import time
import urllib.parse

from ..errors import ToolError
from ..options import Opts
from .file_common import (
    ANY, SQLITE_MAGIC, Member, ascii_name, ascii_stem, build_zip, decode_text, ext_of, human_size, json_result, looks_binary, need_inputs, result,
    safe_mime, text_result,
)
from .file_inspect import detect

MAX_PARTS = 200
MIN_CHUNK = 1024
MAX_B64_INPUT = 15 * 1024 * 1024
MANIFEST_FORMAT = "shadowtools-split-v1"
PREVIEW_CAP = 100
MAX_SQLITE_OBJECTS = 200
SQLITE_TIME_BUDGET_S = 8.0


# ------------------------------------------------------------------------------------------------------------- chunks
def split_file_into_chunks(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, ANY, limits)
    name, data = files[0]
    if o.str("mode", "size", choices=("size", "parts")) == "parts":
        n = o.int("parts", 3, 2, MAX_PARTS) or 3
        size = max(MIN_CHUNK, math.ceil(len(data) / n))
    else:
        unit = 1024 * 1024 if o.str("unit", "MB", choices=("KB", "MB")) == "MB" else 1024
        size = int((o.num("chunkSize", 5, 0.001, 4096) or 5) * unit)
        size = max(size, MIN_CHUNK)
    pieces = [data[i:i + size] for i in range(0, len(data), size)]
    if len(pieces) < 2:
        raise ToolError("FILE_TOO_SMALL", "This file is smaller than one chunk, so there is nothing to split. Choose a smaller chunk size.", 422)
    if len(pieces) > MAX_PARTS:
        raise ToolError("TOO_MANY_PARTS", f"That would make {len(pieces):,} chunks. The most is {MAX_PARTS}. Choose a bigger chunk size.", 422)
    base = ascii_name(name, "file")
    members, parts = [], []
    for i, p in enumerate(pieces, 1):
        pname = f"{base}.part{i:03d}"
        members.append(Member(pname, p))
        parts.append({"name": pname, "bytes": len(p), "sha256": hashlib.sha256(p).hexdigest()})
    manifest = {"format": MANIFEST_FORMAT, "original": base, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "parts": parts}
    members.append(Member(f"{base}.manifest.json", json.dumps(manifest, indent=2).encode()))
    out = build_zip(members, 0)
    meta = {"parts": len(pieces), "chunkBytes": size, "bytes": len(data), "note": "Upload every .part file (and the .manifest.json file) to the Merge File Chunks tool to put the file back together and verify it."}
    return result(out, f"{ascii_stem(name, 'file')}-chunks.zip", "application/zip", meta, limits)


_NATURAL = re.compile(r"(\d+)")
_PART_SUFFIX = re.compile(r"^(.*?)[._-]?(?:part|chunk|piece)?[._-]?(\d{1,4})$", re.IGNORECASE)


def _natural_key(name: str):
    return [int(t) if t.isdigit() else t.lower() for t in _NATURAL.split(name)]


def merge_file_chunks(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 2, MAX_PARTS + 1, ANY, limits)
    named = [(ascii_name(n, "chunk"), n, d) for n, d in files]
    manifest = None
    pieces = []
    for safe, orig, data in named:
        if safe.lower().endswith(".manifest.json") and manifest is None:
            try:
                doc = json.loads(data.decode("utf-8"))
                if isinstance(doc, dict) and doc.get("format") == MANIFEST_FORMAT and isinstance(doc.get("parts"), list):
                    manifest = doc
                    continue
            except (ValueError, UnicodeDecodeError, RecursionError):
                pass
        pieces.append((safe, data))
    verified = False
    if manifest is not None:
        by_name = {n: d for n, d in pieces}
        ordered = []
        for p in manifest["parts"][:MAX_PARTS]:
            pn = p.get("name") if isinstance(p, dict) else None
            if not isinstance(pn, str) or pn not in by_name:
                raise ToolError("CHUNK_MISSING", f"The chunk '{str(pn)[:80]}' listed in the manifest was not uploaded.", 422)
            d = by_name[pn]
            if len(d) != p.get("bytes") or hashlib.sha256(d).hexdigest() != p.get("sha256"):
                raise ToolError("CHUNK_CORRUPT", f"The chunk '{pn[:80]}' is different from the one that was split (it is damaged or incomplete).", 422)
            ordered.append((pn, d))
        extras = set(by_name) - {n for n, _ in ordered}
        if extras:
            raise ToolError("CHUNK_UNEXPECTED", f"'{sorted(extras)[0][:80]}' is not listed in the manifest. Remove it and try again.", 422)
        joined = b"".join(d for _, d in ordered)
        if len(joined) != manifest.get("bytes") or hashlib.sha256(joined).hexdigest() != manifest.get("sha256"):
            raise ToolError("CHUNK_CORRUPT", "The merged file does not match the original checksum, so it was not produced.", 422)
        verified = True
        out_name = ascii_name(str(manifest.get("original") or ""), "merged")
    else:
        if len(pieces) < 2:
            raise ToolError("WRONG_FILE_COUNT", "Upload at least two chunks.", 422)
        ordered = sorted(pieces, key=lambda x: _natural_key(x[0])) if o.str("order", "name", choices=("name", "upload")) == "name" else pieces
        suffixes = [_PART_SUFFIX.match(n) for n, _ in ordered]
        out_name = "merged.bin"
        if all(suffixes) and len({m.group(1).lower() for m in suffixes if m}) == 1:
            nums = [int(m.group(2)) for m in suffixes if m]
            if o.str("order", "name") == "name":
                missing = [x for x in range(nums[0], nums[-1] + 1) if x not in set(nums)]
                if missing or len(set(nums)) != len(nums):
                    raise ToolError("CHUNK_MISSING", f"The chunk numbers have a gap or a repeat (for example {missing[0] if missing else nums[0]}). Upload every part.", 422)
            stem = suffixes[0].group(1).rstrip("._-")  # type: ignore[union-attr]
            out_name = ascii_name(stem, "merged") if stem else "merged.bin"
        joined = b"".join(d for _, d in ordered)
    custom = o.str("outputName", None, max_len=120)
    if custom:
        out_name = ascii_name(custom, out_name)
    if len(joined) > limits.max_output_bytes:
        raise ToolError("RESULT_TOO_LARGE", "The merged file is larger than allowed.", 413)
    meta = {"parts": len(ordered), "sizeAfter": len(joined), "verified": verified}
    return result(joined, out_name, safe_mime(out_name), meta, limits)


# ------------------------------------------------------------------------------------------------------------- base64
def file_to_base64(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, ANY, limits)
    name, data = files[0]
    if len(data) > MAX_B64_INPUT:
        raise ToolError("FILE_TOO_LARGE", f"Files up to {MAX_B64_INPUT // (1024 * 1024)} MB can be converted to Base64 here.", 413)
    urlsafe = o.bool("urlSafe", False)
    enc = (base64.urlsafe_b64encode(data) if urlsafe else base64.b64encode(data)).decode("ascii")
    fmt = o.str("format", "plain", choices=("plain", "datauri", "wrapped")) or "plain"
    if fmt == "wrapped":
        enc = "\n".join(enc[i:i + 76] for i in range(0, len(enc), 76))
    elif fmt == "datauri":
        mime = detect(name, data)["mime"] or "application/octet-stream"
        enc = f"data:{mime};base64,{enc}"
    meta = {"fileBytes": len(data), "base64Chars": len(enc)}
    return text_result(enc + "\n", f"{ascii_stem(name, 'file')}-base64.txt", limits, meta)


_B64_CHARS = re.compile(r"^[A-Za-z0-9+/]*={0,2}$")


def base64_file_decoder(files, extra, options, limits):
    o = Opts(options)
    raw = (o.str("input", None, required=True, max_len=2_100_000) or "").strip()
    mime_hint = None
    if raw[:5].lower() == "data:":
        head, sep, body = raw.partition(",")
        if not sep or ";base64" not in head.lower():
            raise ToolError("INVALID_OPTION", "Only Base64 data URIs (data:...;base64,...) are supported.", 422)
        mime_hint = head[5:].split(";")[0].strip().lower() or None
        raw = body
    cleaned = re.sub(r"\s+", "", raw).replace("-", "+").replace("_", "/")
    if not cleaned or not _B64_CHARS.match(cleaned) or len(cleaned.rstrip("=")) % 4 == 1:
        raise ToolError("INVALID_BASE64", "That text is not valid Base64.", 422)
    cleaned += "=" * (-len(cleaned) % 4)
    if len(cleaned) * 3 // 4 > min(limits.max_file_bytes, 15 * 1024 * 1024):
        raise ToolError("FILE_TOO_LARGE", f"The decoded file would be larger than the {min(limits.max_file_bytes, 15 * 1024 * 1024) // (1024 * 1024)} MB limit.", 413)
    try:
        data = base64.b64decode(cleaned, validate=True)
    except (binascii.Error, ValueError):
        raise ToolError("INVALID_BASE64", "That text is not valid Base64.", 422) from None
    if not data:
        raise ToolError("INVALID_BASE64", "That Base64 decodes to nothing.", 422)
    given = o.str("filename", None, max_len=120)
    info = detect("file", data)
    guessed_ext = info["typicalExtension"] or (mimetypes.guess_extension(mime_hint) if mime_hint else None) or ".bin"
    if given:
        fname = ascii_name(given, "decoded")
        if "." not in fname:
            fname += guessed_ext
    else:
        ext = guessed_ext
        if ext in (".html", ".htm", ".svg", ".xml", ".js", ".sh", ".py", ".rb", ".pl"):
            ext = ".txt"  # decoded markup or scripts are handed back as plain text, never as something that could be opened and run
        fname = f"decoded{ext}"
    meta = {"bytes": len(data), "type": info["type"]}
    return result(data, fname, safe_mime(fname), meta, limits)


# ------------------------------------------------------------------------------------------------------------- text files
_EOL = re.compile(rb"\r\n|\r|\n")
_EOL_STR = re.compile(r"\r\n|\r|\n")
EOL_BYTES = {"lf": b"\n", "crlf": b"\r\n", "cr": b"\r"}


def line_ending_converter(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, ANY, limits)
    name, data = files[0]
    if looks_binary(data):
        raise ToolError("BINARY_FILE", "This looks like a binary file, not a text file, so its line endings were left alone.", 415)
    target = o.str("to", "lf", choices=tuple(EOL_BYTES)) or "lf"
    final = o.str("finalNewline", "keep", choices=("keep", "add", "remove")) or "keep"
    nl = EOL_BYTES[target]
    crlf = data.count(b"\r\n")
    counts = {"crlf": crlf, "lf": data.count(b"\n") - crlf, "cr": data.count(b"\r") - crlf}
    bom = b""
    wide = None
    body = data
    if data.startswith(b"\xff\xfe") or data.startswith(b"\xfe\xff"):  # UTF-16: line breaks are two bytes wide, so work on the text
        wide = "utf-16-le" if data[:2] == b"\xff\xfe" else "utf-16-be"
        bom, body = data[:2], data[2:]
        try:
            text = body.decode(wide)
        except UnicodeDecodeError:
            raise ToolError("ENCODING_ERROR", "This UTF-16 file is damaged.", 422) from None
        crlf = text.count("\r\n")
        counts = {"crlf": crlf, "lf": text.count("\n") - crlf, "cr": text.count("\r") - crlf}
        text = _EOL_STR.sub(nl.decode(), text)
        if final == "add" and text and not text.endswith(nl.decode()):
            text += nl.decode()
        elif final == "remove":
            text = text.rstrip("\r\n")
        converted = bom + text.encode(wide)
    else:
        converted = _EOL.sub(lambda m: nl, body)
        if final == "add" and converted and not converted.endswith(nl):
            converted += nl
        elif final == "remove":
            converted = converted.rstrip(b"\r\n")
    fname = ascii_name(name, "file")
    guessed = safe_mime(fname)
    meta = {"crlf": counts["crlf"], "lf": counts["lf"], "cr": counts["cr"], "to": target.upper()}
    return result(converted, fname, "text/plain" if guessed == "application/octet-stream" else guessed, meta, limits)


FROM_ENCODINGS = {
    "auto": "auto", "utf-8": "utf-8", "utf-16": "utf-16", "utf-16le": "utf-16-le", "utf-16be": "utf-16-be", "utf-32": "utf-32", "windows-1252": "cp1252", "iso-8859-1": "latin-1",
    "iso-8859-15": "iso8859-15", "windows-1250": "cp1250", "windows-1251": "cp1251", "windows-874": "cp874", "shift-jis": "shift_jis", "euc-jp": "euc_jp", "euc-kr": "euc_kr",
    "gb18030": "gb18030", "big5": "big5", "ascii": "ascii",
}
TO_ENCODINGS = {
    "utf-8": "utf-8", "utf-8-bom": "utf-8-sig", "utf-16": "utf-16", "utf-16be": "utf-16-be", "utf-32": "utf-32", "windows-1252": "cp1252", "iso-8859-1": "latin-1",
    "iso-8859-15": "iso8859-15", "windows-1250": "cp1250", "windows-1251": "cp1251", "windows-874": "cp874", "shift-jis": "shift_jis", "euc-kr": "euc_kr", "gb18030": "gb18030",
    "big5": "big5", "ascii": "ascii",
}


def file_encoding_converter(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, ANY, limits)
    name, data = files[0]
    src_key = o.str("from", "auto", choices=tuple(FROM_ENCODINGS)) or "auto"
    dst_key = o.str("to", "utf-8", choices=tuple(TO_ENCODINGS)) or "utf-8"
    on_error = o.str("onError", "strict", choices=("strict", "replace")) or "strict"
    wide_bom = data[:2] in (b"\xff\xfe", b"\xfe\xff") or data[:3] == b"\xef\xbb\xbf" or data[:4] in (b"\xff\xfe\x00\x00", b"\x00\x00\xfe\xff")
    if looks_binary(data) and not wide_bom and src_key not in ("utf-16", "utf-16le", "utf-16be", "utf-32"):
        raise ToolError("BINARY_FILE", "This looks like a binary file, not a text file.", 415)
    if src_key == "auto":
        text, detected = decode_text(data, "auto")
    else:
        codec = FROM_ENCODINGS[src_key]
        try:
            text = data.decode(codec, errors="replace" if on_error == "replace" else "strict")
        except UnicodeDecodeError as e:
            raise ToolError("ENCODING_ERROR", f"The file is not valid {src_key.upper()} (a character at byte {e.start:,} cannot be read). Pick another encoding, or choose 'Replace'.", 422) from None
        detected = codec
    if detected == "utf-8-sig" or text.startswith("﻿"):
        text = text.lstrip("﻿")
    codec_out = TO_ENCODINGS[dst_key]
    try:
        out = text.encode(codec_out, errors="replace" if on_error == "replace" else "strict")
    except UnicodeEncodeError as e:
        bad = text[e.start]
        raise ToolError("ENCODING_ERROR", f"The character '{bad}' (U+{ord(bad):04X}) cannot be written as {dst_key.upper()}. Choose UTF-8, or tick 'Replace'.", 422) from None
    replaced = 0
    if on_error == "replace" and codec_out not in ("utf-8", "utf-8-sig", "utf-16", "utf-16-be", "utf-32", "gb18030"):
        back = out.decode(codec_out, errors="replace")
        replaced = max(0, back.count("?") - text.count("?"))
    tag = re.sub(r"[^a-z0-9]", "", dst_key)
    ext = ext_of(name)
    if not re.fullmatch(r"\.[a-z0-9]{1,8}", ext):
        ext = ".txt"
    fname = f"{ascii_stem(name, 'file')}-{tag}{ext}"
    meta = {"from": detected, "to": codec_out, "characters": len(text), "replaced": replaced}
    return result(out, fname, "text/plain", meta, limits)


# ------------------------------------------------------------------------------------------------------------- sqlite
_ENCODINGS = {1: "UTF-8", 2: "UTF-16le", 3: "UTF-16be"}
# sqlite authorizer action codes: SELECT, READ, FUNCTION, RECURSIVE are the only ones the previews may use
_ALLOWED_ACTIONS = {21, 20, 31, 33}


def open_readonly(path: str) -> sqlite3.Connection:
    """Open a database file strictly read-only. `mode=ro` makes every write fail; `immutable=1` stops SQLite from creating -wal / -shm files."""
    uri = "file:" + urllib.parse.quote(path) + "?mode=ro&immutable=1"
    conn = sqlite3.connect(uri, uri=True, timeout=1.0, isolation_level=None)
    conn.execute("PRAGMA query_only = ON")
    try:
        conn.execute("PRAGMA trusted_schema = OFF")  # views / triggers in a hostile database may not call application functions
    except sqlite3.Error:  # pragma: no cover - very old SQLite
        pass
    return conn


def _quote_ident(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def _cell(v):
    if isinstance(v, (bytes, bytearray, memoryview)):
        b = bytes(v)
        return f"<blob {len(b):,} bytes: {b[:16].hex()}{'...' if len(b) > 16 else ''}>"
    if isinstance(v, float) and not math.isfinite(v):
        return str(v)
    if isinstance(v, str) and len(v) > 200:
        return v[:200] + "..."
    return v


def _header_info(data: bytes) -> dict:
    page = int.from_bytes(data[16:18], "big")
    page = 65536 if page == 1 else page
    return {
        "pageSize": page, "pageCount": int.from_bytes(data[28:32], "big"), "textEncoding": _ENCODINGS.get(int.from_bytes(data[56:60], "big"), "unknown"),
        "userVersion": int.from_bytes(data[60:64], "big", signed=True), "applicationId": int.from_bytes(data[68:72], "big"),
        "journalMode": "WAL" if data[18] == 2 else "rollback journal",
    }


def sqlite_db_inspector(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, [".sqlite", ".sqlite3", ".db", ".db3"], limits)
    name, data = files[0]
    if len(data) < 512 or not data.startswith(SQLITE_MAGIC):
        raise ToolError("NOT_SQLITE", "This is not a SQLite database file (its header is wrong).", 415)
    header = _header_info(data)
    if header["pageSize"] < 512 or header["pageSize"] > 65536 or header["pageSize"] & (header["pageSize"] - 1):
        raise ToolError("SQLITE_INVALID", "This SQLite database is damaged (its page size is not valid).", 422)
    preview_rows = o.int("previewRows", 10, 0, PREVIEW_CAP)
    preview_rows = 10 if preview_rows is None else preview_rows
    include_sql = o.bool("includeSql", False)
    warnings: list[str] = []
    if len(data) % header["pageSize"]:
        warnings.append("The file size is not a whole number of pages, so the database may be cut short.")

    with tempfile.TemporaryDirectory(prefix="stdb-") as tmp:
        path = os.path.join(tmp, "db.sqlite")
        with open(path, "wb") as fh:
            fh.write(data)
        conn = None
        try:
            conn = open_readonly(path)
            deadline = time.monotonic() + SQLITE_TIME_BUDGET_S
            conn.set_progress_handler(lambda: 1 if time.monotonic() > deadline else 0, 20_000)
            quick = conn.execute("PRAGMA quick_check(1)").fetchone()
            if quick and quick[0] != "ok":
                warnings.append(f"Integrity check: {str(quick[0])[:160]}")
            objects = conn.execute("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY type, name").fetchall()
            tables_meta = []
            for typ, oname, tbl, sql in objects:
                if typ not in ("table", "view"):
                    continue
                if len(tables_meta) >= MAX_SQLITE_OBJECTS:
                    warnings.append(f"Only the first {MAX_SQLITE_OBJECTS} tables and views are shown.")
                    break
                cols = [
                    {"name": c[1], "type": c[2] or "", "notNull": bool(c[3]), "primaryKey": bool(c[5])}
                    for c in conn.execute("SELECT cid, name, type, \"notnull\", dflt_value, pk FROM pragma_table_info(?)", (oname,)).fetchall()
                ]
                fks = [f"{f[3]} -> {f[2]}.{f[4]}" for f in conn.execute("SELECT id, seq, \"table\", \"from\", \"to\" FROM pragma_foreign_key_list(?)", (oname,)).fetchall()] if typ == "table" else []
                idx = [i[1] for i in conn.execute("SELECT seq, name FROM pragma_index_list(?)", (oname,)).fetchall()] if typ == "table" else []
                tables_meta.append((typ, oname, sql, cols, fks, idx))
            indexes = [{"name": n, "table": t, "sql": s} if include_sql else {"name": n, "table": t} for ty, n, t, s in objects if ty == "index"]
            triggers = [{"name": n, "table": t} for ty, n, t, s in objects if ty == "trigger"]
            conn.set_authorizer(lambda action, *_: sqlite3.SQLITE_OK if action in _ALLOWED_ACTIONS else sqlite3.SQLITE_DENY)  # reads only from here on
            summary, previews = [], {}
            for typ, oname, sql, cols, fks, idx in tables_meta:
                q = _quote_ident(oname)
                try:
                    count = conn.execute(f"SELECT COUNT(*) FROM {q}").fetchone()[0]
                except sqlite3.Error:
                    count = None
                row = {
                    "name": oname, "type": typ, "rows": count, "columns": ", ".join(f"{c['name']} {c['type']}".strip() + (" PK" if c["primaryKey"] else "") for c in cols),
                    "indexes": ", ".join(idx), "foreignKeys": "; ".join(fks),
                }
                if include_sql and sql:
                    row["sql"] = sql[:2000]
                summary.append(row)
                if preview_rows:
                    try:
                        cur = conn.execute(f"SELECT * FROM {q} LIMIT ?", (preview_rows,))
                        previews[oname] = {"columns": [d[0] for d in cur.description], "rows": [[_cell(v) for v in r] for r in cur.fetchall()]}
                    except sqlite3.Error as e:
                        previews[oname] = {"columns": [], "rows": [], "error": "Could not read this table (" + ("it took too long" if "interrupt" in str(e).lower() else "it uses a feature that is not available here") + ")."}
        except sqlite3.DatabaseError:
            raise ToolError("SQLITE_INVALID", "This SQLite database is damaged and could not be read.", 422) from None
        finally:
            if conn is not None:
                conn.close()

    report = {
        "file": ascii_name(name), "sizeBytes": len(data), "sizeHuman": human_size(len(data)), **header,
        "tables": sum(1 for r in summary if r["type"] == "table"), "views": sum(1 for r in summary if r["type"] == "view"),
        "indexCount": len(indexes), "triggerCount": len(triggers), "warnings": warnings,
        "objects": summary, "previews": previews, "indexes": indexes, "triggers": triggers,
    }
    meta = {"tables": report["tables"], "views": report["views"]}
    return json_result(report, f"{ascii_stem(name, 'database')}-inspection.json", limits, meta)
