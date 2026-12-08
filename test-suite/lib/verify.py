"""Structural verification of a tool output: open it with a real parser for its type and reject empty/corrupt/placeholder results."""
from __future__ import annotations

import csv
import gzip
import io
import json
import math
import re
import tarfile
import zipfile


class VerifyError(AssertionError):
    pass


IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".ico"}
TEXT_EXT = {".txt", ".md", ".html", ".htm", ".css", ".js", ".mjs", ".sql", ".xml", ".yaml", ".yml", ".toml", ".svg", ".ts", ".env", ".ics", ".vcf",
            ".py", ".sh", ".conf", ".ini", ".log", ".srt", ".vtt", ".pem", ".key", ".pub", ".tex", ".bib", ".rss", ".atom", ".webmanifest", ".htaccess",
            ".graphql", ".proto", ".dockerfile", ".service", ".timer", ".mmd", ".tsv", ".gitignore", ".rtf", ".kml", ".gpx", ".geojson", ".eml", ".ndjson", ".jsonl"}
BAD_TEXT = re.compile(r"Traceback \(most recent call last\)|\bundefined\b(?!\s*(behaviou?r|variable|value|is|reference))|\[object Object\]|\bNaN\b|lorem ipsum placeholder|TODO: implement", re.I)


def _ext(name: str) -> str:
    n = name.lower()
    for multi in (".tar.gz",):
        if n.endswith(multi):
            return multi
    i = n.rfind(".")
    return n[i:] if i >= 0 else ""


def _need(cond, msg):
    if not cond:
        raise VerifyError(msg)


def _no_nan(o, path="$"):
    if isinstance(o, float):
        _need(math.isfinite(o), f"JSON has a non-finite number at {path}")
    elif isinstance(o, dict):
        for k, v in o.items():
            _no_nan(v, f"{path}.{k}")
    elif isinstance(o, list):
        for i, v in enumerate(o[:5000]):
            _no_nan(v, f"{path}[{i}]")


def check_json(data: bytes) -> tuple[object, str]:
    txt = data.decode("utf-8")
    bad = []
    o = json.loads(txt, parse_constant=lambda c: bad.append(c) or 0.0)
    _need(not bad, f"JSON contains {bad[:1]}")
    _no_nan(o)
    _need(o not in (None, {}, [], ""), "JSON result is empty")
    if isinstance(o, dict):
        _need(any(v not in (None, "", [], {}) for v in o.values()), "every JSON field is empty")
    return o, f"JSON ok ({type(o).__name__}, {len(o) if hasattr(o, '__len__') else 1} entries)"


def check_text(data: bytes, ext: str) -> str:
    txt = data.decode("utf-8")
    _need(txt.strip(), "text output is empty")
    m = BAD_TEXT.search(txt)
    _need(not m, f"text output contains '{m.group(0) if m else ''}'")
    if ext in (".svg",):
        import lxml.etree as ET
        root = ET.fromstring(data, ET.XMLParser(resolve_entities=False, no_network=True))
        _need(root.tag.endswith("svg"), "SVG root is not <svg>")
        return f"SVG ok ({len(data)} bytes)"
    if ext in (".xml", ".rss", ".atom", ".kml", ".gpx"):
        import lxml.etree as ET
        ET.fromstring(data, ET.XMLParser(resolve_entities=False, no_network=True))
        return f"XML ok ({len(data)} bytes)"
    if ext in (".yaml", ".yml"):
        import yaml
        list(yaml.safe_load_all(txt))
    if ext in (".geojson",):
        check_json(data)
    if ext in (".ndjson", ".jsonl"):
        rows = [json.loads(l) for l in txt.splitlines() if l.strip()]
        _need(rows, "NDJSON has no rows")
        return f"NDJSON ok ({len(rows)} rows)"
    if ext == ".tsv":
        rows = list(csv.reader(io.StringIO(txt), delimiter="\t"))
        _need(len(rows) >= 1, "TSV has no rows")
    return f"text ok ({len(txt.splitlines())} lines)"


def check_csv(data: bytes) -> str:
    txt = data.decode("utf-8-sig")
    rows = [r for r in csv.reader(io.StringIO(txt)) if r]
    _need(rows, "CSV has no rows")
    return f"CSV ok ({len(rows)} rows x {max(len(r) for r in rows)} cols)"


def check_pdf(data: bytes, password: str | None = None) -> str:
    import pymupdf
    _need(data[:5] == b"%PDF-", "not a PDF (bad header)")
    doc = pymupdf.open("pdf", data)
    if doc.needs_pass:
        _need(password and doc.authenticate(password), "PDF is encrypted and the password does not open it")
    _need(doc.page_count > 0, "PDF has no pages")
    for p in doc:
        p.get_text()  # forces parsing of every page's content
        _need(p.rect.width > 0 and p.rect.height > 0, f"page {p.number + 1} has an empty size")
    n = doc.page_count
    doc.close()
    return f"PDF ok ({n} pages)"


def check_image(data: bytes, ext: str) -> str:
    from PIL import Image
    im = Image.open(io.BytesIO(data))
    fmt = im.format
    im.verify()
    im = Image.open(io.BytesIO(data))
    im.load()
    _need(im.width > 0 and im.height > 0, "image has zero size")
    want = {".png": "PNG", ".jpg": "JPEG", ".jpeg": "JPEG", ".webp": "WEBP", ".gif": "GIF", ".bmp": "BMP", ".tif": "TIFF", ".tiff": "TIFF", ".ico": "ICO"}.get(ext)
    _need(not want or fmt == want, f"file is named {ext} but is {fmt}")
    frames = getattr(im, "n_frames", 1)
    return f"{fmt} {im.width}x{im.height}" + (f" {frames} frames" if frames > 1 else "")


def check_zip(data: bytes, depth=0) -> str:
    z = zipfile.ZipFile(io.BytesIO(data))
    bad = z.testzip()
    _need(bad is None, f"ZIP member {bad} is corrupt")
    names = [n for n in z.namelist() if not n.endswith("/")]
    _need(names, "ZIP is empty")
    checked = 0
    for n in names[:25]:
        b = z.read(n)
        _need(b or n.endswith((".txt", ".gitkeep")), f"ZIP member {n} is empty")
        if depth < 1 and b:
            e = _ext(n)
            if e in (".pdf", *IMAGE_EXT, ".json", ".csv", ".docx", ".xlsx", ".pptx", ".zip"):
                inner(n, b, depth + 1)
                checked += 1
    return f"ZIP ok ({len(names)} files, {checked} opened and verified)"


def check_tar(data: bytes) -> str:
    t = tarfile.open(fileobj=io.BytesIO(data), mode="r:*")
    mem = [m for m in t.getmembers() if m.isfile()]
    _need(mem, "TAR is empty")
    for m in mem[:20]:
        t.extractfile(m).read()
    return f"TAR ok ({len(mem)} files)"


def check_office(data: bytes, ext: str) -> str:
    if ext == ".docx":
        import docx
        d = docx.Document(io.BytesIO(data))
        text = "\n".join(p.text for p in d.paragraphs) + "".join(c.text for t in d.tables for r in t.rows for c in r.cells)
        _need(text.strip() or d.inline_shapes, "DOCX has no text, tables or images")
        return f"DOCX ok ({len(d.paragraphs)} paragraphs, {len(d.tables)} tables)"
    if ext == ".xlsx":
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(data))
        cells = sum(1 for ws in wb.worksheets for row in ws.iter_rows(values_only=True) for v in row if v not in (None, ""))
        _need(cells, "XLSX has no cell values")
        return f"XLSX ok ({len(wb.worksheets)} sheets, {cells} cells)"
    if ext == ".pptx":
        import pptx
        p = pptx.Presentation(io.BytesIO(data))
        _need(len(p.slides), "PPTX has no slides")
        return f"PPTX ok ({len(p.slides)} slides)"
    if ext in (".odt", ".ods", ".odp"):
        z = zipfile.ZipFile(io.BytesIO(data))
        _need(z.read("mimetype").startswith(b"application/vnd.oasis.opendocument"), "ODF mimetype missing")
        z.read("content.xml")
        return f"{ext[1:].upper()} ok"
    raise VerifyError(f"unknown office type {ext}")


def check_font(data: bytes) -> str:
    from fontTools.ttLib import TTFont
    f = TTFont(io.BytesIO(data))
    _need(len(f.getGlyphOrder()) > 1, "font has no glyphs")
    return f"font ok ({len(f.getGlyphOrder())} glyphs, flavor={f.flavor or 'sfnt'})"


def inner(name: str, data: bytes, depth=1) -> str:
    e = _ext(name)
    if e == ".pdf":
        return check_pdf(data)
    if e in IMAGE_EXT:
        return check_image(data, e)
    if e == ".json":
        return check_json(data)[1]
    if e == ".csv":
        return check_csv(data)
    if e in (".docx", ".xlsx", ".pptx"):
        return check_office(data, e)
    if e == ".zip":
        return check_zip(data, depth)
    return "ok"


def verify_output(fname: str, mime: str, data: bytes, declared: str | None, password: str | None = None) -> list[str]:
    _need(data, "output is empty (0 bytes)")
    e = _ext(fname)
    mime = (mime or "").split(";")[0].strip().lower()
    out = []
    if e == ".pdf" or mime == "application/pdf":
        out.append(check_pdf(data, password))
    elif e in IMAGE_EXT or (mime.startswith("image/") and mime != "image/svg+xml"):
        out.append(check_image(data, e))
    elif e == ".zip" or mime == "application/zip":
        out.append(check_zip(data))
    elif e in (".tar.gz", ".tgz", ".tar"):
        out.append(check_tar(data))
    elif e == ".gz":
        raw = gzip.decompress(data)
        _need(raw, "gzip payload is empty")
        out.append(f"GZIP ok ({len(raw)} bytes inflated)")
    elif e in (".docx", ".xlsx", ".pptx", ".odt", ".ods", ".odp"):
        out.append(check_office(data, e))
    elif e in (".ttf", ".otf", ".woff", ".woff2"):
        out.append(check_font(data))
    elif e == ".json" or mime == "application/json":
        out.append(check_json(data)[1])
    elif e == ".csv" or mime == "text/csv":
        out.append(check_csv(data))
    elif e in TEXT_EXT or mime.startswith("text/") or mime in ("application/xml", "image/svg+xml", "application/javascript"):
        out.append(check_text(data, e))
    elif e in (".sqlite", ".db"):
        _need(data[:16] == b"SQLite format 3\x00", "not an SQLite database")
        out.append("SQLite ok")
    else:
        out.append(f"binary output ({len(data)} bytes, {mime or 'unknown type'})")
    if declared and declared not in ("file", "image") and e:
        allowed = {x.strip().lstrip(".") for x in declared.split("|")}
        aliases = {"jpg": {"jpeg"}, "tiff": {"tif"}, "tar.gz": {"tgz"}, "txt": {"text"}, "text": {"txt", "md", "html", "csv", "svg", "xml", "yaml", "sql", "css", "js"}}
        ok = e.lstrip(".") in allowed or any(e.lstrip(".") in aliases.get(a, set()) for a in allowed) or "text" in allowed
        out.append(("declared output " + declared + " matches ." + e.lstrip(".")) if ok else f"note: declared output {declared}, got .{e.lstrip('.')}")
    return out
