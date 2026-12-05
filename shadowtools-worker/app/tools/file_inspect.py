"""File & Archive Tools - group 3: file inspection, checksums and comparison (6 tools).

file-hash-generator, file-checksum-verifier, file-type-detector, file-size-analyzer, compare-two-files, hex-file-viewer.

Files are only ever READ as bytes: nothing is opened by an application, executed, or extracted to disk. The type detector looks at
magic bytes (never at the file name) and flags content that does not match its extension."""
from __future__ import annotations

import difflib
import hashlib
import hmac
import io
import json
import re
import zipfile
import zlib
from collections import Counter

from ..errors import ToolError
from ..options import Opts
from .file_common import (
    ANY, ascii_stem, decode_text, ext_of, human_size, is_gzip, is_tar, is_zip, json_result, looks_binary, need_inputs,
    ratio_text, read_tar, text_result,
)

HASH_LABELS = {"md5": "MD5", "sha1": "SHA-1", "sha256": "SHA-256", "sha512": "SHA-512", "sha3-256": "SHA3-256", "blake2b": "BLAKE2b", "crc32": "CRC32"}
HASH_CHOICES = ("all",) + tuple(HASH_LABELS)
MAX_HEX_BYTES = 256 * 1024
MAX_DIFF_LINES = 3000


def _digest(algo: str, data: bytes) -> str:
    if algo == "crc32":
        return f"{zlib.crc32(data) & 0xFFFFFFFF:08x}"
    if algo == "md5":
        return hashlib.md5(data, usedforsecurity=False).hexdigest()
    if algo == "sha1":
        return hashlib.sha1(data, usedforsecurity=False).hexdigest()
    if algo == "sha3-256":
        return hashlib.sha3_256(data).hexdigest()
    return hashlib.new(algo, data).hexdigest()


def _show_name(name: str) -> str:
    """A name that is safe to print inside a text report: no path, no control characters, no line breaks."""
    base = (name or "file").replace("\\", "/").rsplit("/", 1)[-1]
    return "".join("_" if ord(c) < 32 or ord(c) == 127 else c for c in base)[:200] or "file"


# ------------------------------------------------------------------------------------------------------------- hashes
def file_hash_generator(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 10, ANY, limits)
    algo = o.str("algorithm", "sha256", choices=HASH_CHOICES) or "sha256"
    upper = o.bool("uppercase", False)
    fmt = (lambda s: s.upper()) if upper else (lambda s: s)
    lines: list[str] = []
    if algo == "all":
        for name, data in files:
            lines.append(f"{_show_name(name)}  ({len(data):,} bytes)")
            for a, label in HASH_LABELS.items():
                lines.append(f"  {label:<8} {fmt(_digest(a, data))}")
            lines.append("")
        lines.pop()
    else:  # one line per file, the format `sha256sum` and friends print and verify
        for name, data in files:
            lines.append(f"{fmt(_digest(algo, data))}  {_show_name(name)}")
    meta = {"files": len(files), "algorithm": HASH_LABELS.get(algo, "all")}
    return text_result("\n".join(lines) + "\n", "hashes.txt", limits, meta)


_HEX = re.compile(r"\b[0-9a-fA-F]{8,128}\b")
_CANDIDATES = {8: ("crc32",), 32: ("md5",), 40: ("sha1",), 64: ("sha256", "sha3-256"), 128: ("sha512", "blake2b")}


def file_checksum_verifier(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, ANY, limits)
    name, data = files[0]
    raw = o.str("expected", None, required=True, max_len=2000) or ""
    m = _HEX.search(raw)
    if not m or len(m.group(0)) not in _CANDIDATES:
        raise ToolError("INVALID_CHECKSUM", "Paste a checksum written in hexadecimal (an MD5, SHA-1, SHA-256 or SHA-512 value, or a line from a .sha256 file).", 422)
    expected = m.group(0).lower()
    chosen = o.str("algorithm", "auto", choices=("auto",) + tuple(HASH_LABELS)) or "auto"
    candidates = _CANDIDATES[len(expected)] if chosen == "auto" else (chosen,)
    if chosen != "auto" and chosen not in _CANDIDATES[len(expected)]:
        raise ToolError("INVALID_CHECKSUM", f"A {HASH_LABELS[chosen]} value has a different length from the checksum you pasted.", 422)
    actual = {a: _digest(a, data) for a in candidates}
    matched = next((a for a, d in actual.items() if hmac.compare_digest(d, expected)), None)
    first = candidates[0]
    report = {
        "match": matched is not None,
        "verdict": f"MATCH: this file is exactly the one the {HASH_LABELS[matched]} checksum was made from." if matched else "NO MATCH: this file is different from the one the checksum was made from. Do not trust it.",
        "algorithm": HASH_LABELS[matched or first] if len(candidates) == 1 or matched else " / ".join(HASH_LABELS[c] for c in candidates),
        "expected": expected,
        "actual": actual[matched] if matched else (actual[first] if len(actual) == 1 else actual),
        "file": _show_name(name),
        "sizeBytes": len(data),
    }
    return json_result(report, "checksum-result.json", limits, {"match": report["match"]})


# ------------------------------------------------------------------------------------------------------------- file type
# (offset, signature, label, mime, extensions, category)
_SIGS: list[tuple[int, bytes, str, str, tuple[str, ...], str]] = [
    (0, b"\x89PNG\r\n\x1a\n", "PNG image", "image/png", (".png",), "image"),
    (0, b"\xff\xd8\xff", "JPEG image", "image/jpeg", (".jpg", ".jpeg", ".jpe"), "image"),
    (0, b"GIF87a", "GIF image", "image/gif", (".gif",), "image"),
    (0, b"GIF89a", "GIF image", "image/gif", (".gif",), "image"),
    (0, b"II*\x00", "TIFF image", "image/tiff", (".tif", ".tiff"), "image"),
    (0, b"MM\x00*", "TIFF image", "image/tiff", (".tif", ".tiff"), "image"),
    (0, b"\x00\x00\x01\x00", "ICO icon", "image/x-icon", (".ico",), "image"),
    (0, b"8BPS", "Photoshop document", "image/vnd.adobe.photoshop", (".psd",), "image"),
    (0, b"%PDF-", "PDF document", "application/pdf", (".pdf",), "document"),
    (0, b"{\\rtf", "Rich Text document", "application/rtf", (".rtf",), "document"),
    (0, b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", "Legacy Microsoft Office file (Word / Excel / PowerPoint 97-2003)", "application/x-ole-storage", (".doc", ".xls", ".ppt", ".msi", ".msg"), "document"),
    (0, b"\x1f\x8b", "Gzip-compressed data", "application/gzip", (".gz", ".tgz"), "archive"),
    (0, b"BZh", "Bzip2-compressed data", "application/x-bzip2", (".bz2",), "archive"),
    (0, b"\xfd7zXZ\x00", "XZ-compressed data", "application/x-xz", (".xz",), "archive"),
    (0, b"7z\xbc\xaf\x27\x1c", "7-Zip archive", "application/x-7z-compressed", (".7z",), "archive"),
    (0, b"Rar!\x1a\x07", "RAR archive", "application/vnd.rar", (".rar",), "archive"),
    (0, b"\x28\xb5\x2f\xfd", "Zstandard-compressed data", "application/zstd", (".zst",), "archive"),
    (257, b"ustar", "TAR archive", "application/x-tar", (".tar",), "archive"),
    (0, b"SQLite format 3\x00", "SQLite database", "application/vnd.sqlite3", (".sqlite", ".sqlite3", ".db", ".db3"), "database"),
    (0, b"\x7fELF", "Linux / Unix executable (ELF)", "application/x-executable", (".elf", ".so", ".o", ".bin", ".out"), "executable"),
    (0, b"\xfe\xed\xfa\xce", "macOS executable (Mach-O)", "application/x-mach-binary", (".dylib", ".o", ".bin"), "executable"),
    (0, b"\xfe\xed\xfa\xcf", "macOS executable (Mach-O)", "application/x-mach-binary", (".dylib", ".o", ".bin"), "executable"),
    (0, b"\xce\xfa\xed\xfe", "macOS executable (Mach-O)", "application/x-mach-binary", (".dylib", ".o", ".bin"), "executable"),
    (0, b"\xcf\xfa\xed\xfe", "macOS executable (Mach-O)", "application/x-mach-binary", (".dylib", ".o", ".bin"), "executable"),
    (0, b"MZ", "Windows program (EXE / DLL)", "application/vnd.microsoft.portable-executable", (".exe", ".dll", ".sys", ".scr"), "executable"),
    (0, b"ID3", "MP3 audio", "audio/mpeg", (".mp3",), "audio"),
    (0, b"\xff\xfb", "MP3 audio", "audio/mpeg", (".mp3",), "audio"),
    (0, b"\xff\xf3", "MP3 audio", "audio/mpeg", (".mp3",), "audio"),
    (0, b"\xff\xf2", "MP3 audio", "audio/mpeg", (".mp3",), "audio"),
    (0, b"OggS", "Ogg media", "application/ogg", (".ogg", ".oga", ".ogv", ".opus"), "audio"),
    (0, b"fLaC", "FLAC audio", "audio/flac", (".flac",), "audio"),
    (0, b"MThd", "MIDI music", "audio/midi", (".mid", ".midi"), "audio"),
    (0, b"\x1a\x45\xdf\xa3", "Matroska / WebM video", "video/x-matroska", (".mkv", ".webm", ".mka"), "video"),
    (0, b"wOFF", "WOFF font", "font/woff", (".woff",), "font"),
    (0, b"wOF2", "WOFF2 font", "font/woff2", (".woff2",), "font"),
    (0, b"OTTO", "OpenType font", "font/otf", (".otf",), "font"),
    (0, b"\x00\x01\x00\x00\x00", "TrueType font", "font/ttf", (".ttf",), "font"),
]

_ZIP_KINDS = [
    ("word/", "Word document (DOCX)", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", (".docx", ".docm", ".dotx")),
    ("xl/", "Excel workbook (XLSX)", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", (".xlsx", ".xlsm", ".xltx")),
    ("ppt/", "PowerPoint presentation (PPTX)", "application/vnd.openxmlformats-officedocument.presentationml.presentation", (".pptx", ".pptm", ".potx")),
]
_MIMETYPE_KINDS = {
    b"application/epub+zip": ("EPUB e-book", "application/epub+zip", (".epub",)),
    b"application/vnd.oasis.opendocument.text": ("OpenDocument text (ODT)", "application/vnd.oasis.opendocument.text", (".odt", ".ott")),
    b"application/vnd.oasis.opendocument.spreadsheet": ("OpenDocument spreadsheet (ODS)", "application/vnd.oasis.opendocument.spreadsheet", (".ods", ".ots")),
    b"application/vnd.oasis.opendocument.presentation": ("OpenDocument presentation (ODP)", "application/vnd.oasis.opendocument.presentation", (".odp", ".otp")),
    b"application/vnd.oasis.opendocument.graphics": ("OpenDocument drawing (ODG)", "application/vnd.oasis.opendocument.graphics", (".odg",)),
}
_TEXT_EXTS = {".txt", ".text", ".csv", ".tsv", ".json", ".md", ".markdown", ".log", ".xml", ".html", ".htm", ".svg", ".css", ".js", ".mjs", ".ts", ".py", ".java",
              ".c", ".h", ".cpp", ".sql", ".ini", ".cfg", ".conf", ".yml", ".yaml", ".toml", ".sh", ".bat", ".ps1", ".php", ".rb", ".go", ".rs", ".env", ".properties",
              ".srt", ".vtt", ".tex", ".rtf", ".diff", ".patch", ".gitignore"}


def _zip_kind(data: bytes) -> tuple[str, str, tuple[str, ...], dict]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            names = zf.namelist()
            s = set(names)
            details = {"entries": len(names)}
            if "mimetype" in s:
                try:
                    with zf.open("mimetype") as fp:
                        kind = _MIMETYPE_KINDS.get(fp.read(100).strip())
                    if kind:
                        return kind[0], kind[1], kind[2], details
                except Exception:
                    pass
            if "[Content_Types].xml" in s:
                for prefix, label, mime, exts in _ZIP_KINDS:
                    if any(n.startswith(prefix) for n in names):
                        return label, mime, exts, details
            if "AndroidManifest.xml" in s:
                return "Android app (APK)", "application/vnd.android.package-archive", (".apk",), details
            if "META-INF/MANIFEST.MF" in s:
                return "Java archive (JAR)", "application/java-archive", (".jar", ".war", ".ear"), details
            return "ZIP archive", "application/zip", (".zip",), details
    except Exception:
        return "ZIP archive (damaged table of contents)", "application/zip", (".zip",), {}


def _utf8_ok(sample: bytes) -> bool:
    for cut in range(0, 4):  # the sample may end in the middle of a multi-byte character
        try:
            (sample[: len(sample) - cut] if cut else sample).decode("utf-8")
            return True
        except UnicodeDecodeError:
            continue
    return False


def _text_kind(data: bytes) -> tuple[str, str, tuple[str, ...], str, dict] | None:
    head = data[:65536]
    for bom, enc in ((b"\xef\xbb\xbf", "UTF-8 with BOM"), (b"\xff\xfe\x00\x00", "UTF-32 LE"), (b"\x00\x00\xfe\xff", "UTF-32 BE"), (b"\xff\xfe", "UTF-16 LE"), (b"\xfe\xff", "UTF-16 BE")):
        if head.startswith(bom):
            return f"Text file ({enc})", "text/plain", (".txt",), "text", {"encoding": enc}
    if b"\x00" in head[:8192]:
        return None
    if _utf8_ok(head):
        enc = "UTF-8" if any(b > 127 for b in head) else "ASCII"
    else:
        ctrl = sum(1 for b in head if b < 9 or 13 < b < 32)
        if ctrl > max(8, len(head) // 50):
            return None
        enc = "a legacy 8-bit encoding (probably Windows-1252)"
    stripped = head.lstrip(b"\xef\xbb\xbf \t\r\n")
    low = stripped[:600].lower()
    if low.startswith(b"<?xml"):
        label, mime, exts = ("SVG image (XML)", "image/svg+xml", (".svg",)) if b"<svg" in low else ("XML document", "application/xml", (".xml",))
    elif b"<svg" in low[:300]:
        label, mime, exts = "SVG image", "image/svg+xml", (".svg",)
    elif low.startswith((b"<!doctype html", b"<html")):
        label, mime, exts = "HTML page", "text/html", (".html", ".htm")
    elif stripped[:1] in (b"{", b"[") and len(data) <= 5 * 1024 * 1024 and _is_json(data):
        label, mime, exts = "JSON data", "application/json", (".json",)
    elif stripped.startswith(b"#!"):
        label, mime, exts = "Script (starts with #!)", "text/x-script", (".sh", ".py", ".pl", ".rb")
    else:
        lines = [ln for ln in head.splitlines()[:6] if ln.strip()]
        csv_like = len(lines) >= 2 and all(ln.count(b",") == lines[0].count(b",") >= 1 for ln in lines)
        label, mime, exts = ("Comma-separated text (CSV)", "text/csv", (".csv",)) if csv_like else ("Plain text", "text/plain", (".txt",))
    return f"{label}", mime, exts, "text", {"encoding": enc}


def _is_json(data: bytes) -> bool:
    try:
        json.loads(data.decode("utf-8-sig"))
        return True
    except (ValueError, RecursionError):
        return False


def detect(name: str, data: bytes) -> dict:
    head = data[:2048]
    label = mime = None
    exts: tuple[str, ...] = ()
    category = "unknown"
    details: dict = {}
    if len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        label, mime, exts, category = "WebP image", "image/webp", (".webp",), "image"
    elif len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        label, mime, exts, category = "WAV audio", "audio/wav", (".wav",), "audio"
    elif len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"AVI ":
        label, mime, exts, category = "AVI video", "video/x-msvideo", (".avi",), "video"
    elif len(head) >= 12 and head[4:8] == b"ftyp":
        brand = head[8:12]
        if brand in (b"heic", b"heix", b"mif1", b"msf1", b"hevc"):
            label, mime, exts, category = "HEIC image", "image/heic", (".heic", ".heif"), "image"
        elif brand in (b"M4A ", b"M4B "):
            label, mime, exts, category = "M4A audio", "audio/mp4", (".m4a", ".m4b"), "audio"
        elif brand == b"qt  ":
            label, mime, exts, category = "QuickTime video", "video/quicktime", (".mov",), "video"
        else:
            label, mime, exts, category = "MP4 video", "video/mp4", (".mp4", ".m4v", ".3gp"), "video"
    elif head[:2] == b"BM" and len(head) >= 14 and head[6:10] == b"\x00\x00\x00\x00":
        label, mime, exts, category = "BMP image", "image/bmp", (".bmp",), "image"
    elif head[:4] == b"\xca\xfe\xba\xbe":
        if len(head) >= 8 and int.from_bytes(head[4:8], "big") >= 45:
            label, mime, exts, category = "Java class file", "application/java-vm", (".class",), "executable"
        else:
            label, mime, exts, category = "macOS universal executable", "application/x-mach-binary", (".bin",), "executable"
    elif head[:1024].find(b"%PDF-") > 0 and head[:1024].find(b"%PDF-") < 1024:
        label, mime, exts, category = "PDF document", "application/pdf", (".pdf",), "document"
    else:
        for off, sig, lab, mm, ee, cat in _SIGS:
            if head[off: off + len(sig)] == sig:
                label, mime, exts, category = lab, mm, ee, cat
                break
        if label is None and is_tar(data):
            label, mime, exts, category = "TAR archive", "application/x-tar", (".tar",), "archive"
    if label is None and is_zip(data):
        label, mime, exts, details = _zip_kind(data)
        category = "archive" if label.startswith(("ZIP", "Java", "Android")) else "document"
    if label and is_gzip(data):
        try:
            inner = zlib.decompressobj(31).decompress(data[:4096], 600)
            if is_tar(b"\x00" * 257 + inner[257:262] + b"\x00" * 300) or inner[257:262] == b"ustar":
                label, exts, details = "TAR archive, gzip-compressed (.tar.gz)", (".gz", ".tgz"), {"inner": "tar"}
        except Exception:
            pass
    if label is None:
        t = _text_kind(data)
        if t:
            label, mime, exts, category, details = t
        else:
            label, mime, exts, category = "Unknown binary data", "application/octet-stream", (), "unknown"

    declared = ext_of(name)
    if not declared:
        matches: bool | None = None
    elif category == "text" or (label.startswith(("Text", "Plain", "XML", "HTML", "JSON", "SVG", "Comma", "Script"))):
        matches = declared in _TEXT_EXTS or declared in exts
    elif not exts:
        matches = None
    else:
        matches = declared in exts or (label.startswith("TAR archive, gzip") and declared in (".gz", ".tgz"))
    warning = None
    if matches is False:
        warning = f"The name says '{declared}' but the content looks like: {label}."
        if category == "executable":
            warning = f"Careful: this is a program ({label}) but the name says '{declared}'. Do not open it unless you trust the source."
    elif category == "executable":
        warning = "This is a program. Only run programs you trust."
    return {
        "file": _show_name(name), "sizeBytes": len(data), "sizeHuman": human_size(len(data)), "type": label, "mime": mime, "category": category,
        "typicalExtension": exts[0] if exts else None, "declaredExtension": declared or None, "extensionMatches": matches, "warning": warning,
        "details": details or None, "firstBytesHex": head[:16].hex(" "),
    }


def file_type_detector(files, extra, options, limits):
    need_inputs(files, 1, 10, ANY, limits)
    results = [detect(n, d) for n, d in files]
    if len(results) == 1:
        report = results[0]
        meta = {"type": report["type"], "mismatch": report["extensionMatches"] is False}
    else:
        report = {"count": len(results), "mismatches": sum(1 for r in results if r["extensionMatches"] is False), "files": results}
        meta = {"files": len(results), "mismatches": report["mismatches"]}
    return json_result(report, "file-type.json", limits, meta)


# ------------------------------------------------------------------------------------------------------------- size
def _archive_view(name: str, data: bytes, top: int) -> dict | None:
    sizes: list[tuple[str, int, int]] = []  # (path, size, packed)
    if is_zip(data):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                infos = zf.infolist()
                if len(infos) > 100_000:
                    return {"error": "This archive lists too many entries to analyse."}
                sizes = [(i.filename[:200], i.file_size, i.compress_size) for i in infos if not i.is_dir()]
                folders = sum(1 for i in infos if i.is_dir())
        except Exception:
            return {"error": "This ZIP archive is damaged."}
    elif is_gzip(data) or is_tar(data):
        try:
            members = read_tar(data, skip_junk=False)
        except ToolError as e:
            return {"error": e.message}
        sizes = [(m.name, len(m.data or b""), 0) for m in members if m.data is not None]
        folders = sum(1 for m in members if m.data is None)
        if not sizes:
            return None
    else:
        return None
    total = sum(s for _, s, _ in sizes)
    by_ext: Counter = Counter()
    count_ext: Counter = Counter()
    for p, s, _ in sizes:
        e = ext_of(p) or "(none)"
        by_ext[e] += s
        count_ext[e] += 1
    return {
        "entries": len(sizes) + folders, "files": len(sizes), "folders": folders, "uncompressedBytes": total, "uncompressedHuman": human_size(total),
        "ratio": ratio_text(total, len(data)),
        "byExtension": [{"extension": e, "files": count_ext[e], "bytes": b, "human": human_size(b), "percent": round(100 * b / total, 1) if total else 0} for e, b in by_ext.most_common(15)],
        "largest": [{"path": p, "bytes": s, "human": human_size(s), "percent": round(100 * s / total, 1) if total else 0} for p, s, _ in sorted(sizes, key=lambda x: -x[1])[:top]],
    }


def file_size_analyzer(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 20, ANY, limits)
    top = o.int("top", 10, 1, 50) or 10
    rows, total, total_gz = [], 0, 0
    for name, data in files:
        gz = len(zlib.compress(data, 6)) + 18  # a gzip file is a deflate stream plus an 18-byte envelope
        total += len(data)
        total_gz += gz
        row: dict = {
            "file": _show_name(name), "bytes": len(data), "human": human_size(len(data)), "kilobytes": round(len(data) / 1024, 2), "megabytes": round(len(data) / 1048576, 4),
            "gzipEstimateBytes": gz, "gzipEstimateHuman": human_size(gz), "gzipSavedPercent": round(100 * (1 - gz / len(data)), 1) if len(data) else 0,
            "type": detect(name, data)["type"],
        }
        if not looks_binary(data):
            row["lines"] = data.count(b"\n") + (0 if data.endswith(b"\n") else 1)
        view = _archive_view(name, data, top)
        if view:
            row["contents"] = view
        rows.append(row)
    report = {"files": len(rows), "totalBytes": total, "totalHuman": human_size(total), "totalGzipEstimateBytes": total_gz, "totalGzipEstimateHuman": human_size(total_gz), "list": rows}
    return json_result(report, "size-report.json", limits, {"files": len(rows), "totalBytes": total})


# ------------------------------------------------------------------------------------------------------------- compare
def _first_diff(a: bytes, b: bytes) -> int | None:
    n = min(len(a), len(b))
    step = 65536
    for i in range(0, n, step):
        if a[i:i + step] != b[i:i + step]:
            for j in range(i, min(i + step, n)):
                if a[j] != b[j]:
                    return j
    return None if len(a) == len(b) else n


def _norm(lines: list[str], ws: bool, case: bool) -> list[str]:
    if ws:
        lines = [" ".join(ln.split()) for ln in lines]
    if case:
        lines = [ln.lower() for ln in lines]
    return lines


def compare_two_files(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 2, 2, ANY, limits)
    (na, a), (nb, b) = files
    ws, case = o.bool("ignoreWhitespace", False), o.bool("ignoreCase", False)
    context = o.int("context", 3, 0, 10) or 0
    head = [f"A: {_show_name(na)}  ({len(a):,} bytes, SHA-256 {hashlib.sha256(a).hexdigest()[:16]}...)",
            f"B: {_show_name(nb)}  ({len(b):,} bytes, SHA-256 {hashlib.sha256(b).hexdigest()[:16]}...)", ""]
    if a == b:
        return text_result("\n".join(head + ["RESULT: IDENTICAL. Both files are exactly the same, byte for byte."]) + "\n", "comparison.txt", limits,
                           {"identical": True, "sizeA": len(a), "sizeB": len(b)})
    meta = {"identical": False, "sizeA": len(a), "sizeB": len(b)}
    if looks_binary(a) or looks_binary(b):
        pos = _first_diff(a, b)
        sample = min(len(a), len(b), 8 * 1024 * 1024)
        differing = sum(1 for x, y in zip(a[:sample], b[:sample]) if x != y)
        lines = head + ["RESULT: DIFFERENT (binary files).",
                        f"Size difference: {abs(len(a) - len(b)):,} bytes ({'B is larger' if len(b) > len(a) else 'A is larger' if len(a) > len(b) else 'same size'}).",
                        f"First difference at byte offset {pos:,} (0x{pos:X})." if pos is not None else "",
                        f"Different bytes in the first {sample:,} bytes: {differing:,}."]
        meta.update({"firstDifferenceOffset": pos, "differentBytes": differing})
        return text_result("\n".join(x for x in lines if x is not None) + "\n", "comparison.txt", limits, meta)
    ta, _ = decode_text(a, "auto")
    tb, _ = decode_text(b, "auto")
    la, lb = _norm(ta.splitlines(), ws, case), _norm(tb.splitlines(), ws, case)
    if la == lb:
        notes = ", ".join(x for x, f in (("whitespace", ws), ("upper/lower case", case), ("line endings", True)) if f)
        meta["identical"] = True
        return text_result("\n".join(head + [f"RESULT: IDENTICAL once {notes} are ignored. The bytes differ only in those."]) + "\n", "comparison.txt", limits, meta)
    if len(la) + len(lb) > 40_000:
        first = next((i for i, (x, y) in enumerate(zip(la, lb)) if x != y), min(len(la), len(lb)))
        lines = head + ["RESULT: DIFFERENT.", f"These files have {len(la):,} and {len(lb):,} lines, which is too long for a line-by-line diff here.",
                        f"The first difference is on line {first + 1:,}.", f"A: {la[first][:200] if first < len(la) else '(end of file)'}", f"B: {lb[first][:200] if first < len(lb) else '(end of file)'}"]
        meta["firstDifferentLine"] = first + 1
        return text_result("\n".join(lines) + "\n", "comparison.txt", limits, meta)
    added = removed = 0
    shown: list[str] = []
    for ln in difflib.unified_diff(la, lb, fromfile=_show_name(na), tofile=_show_name(nb), n=context, lineterm=""):
        if ln.startswith("+") and not ln.startswith("+++"):
            added += 1
        elif ln.startswith("-") and not ln.startswith("---"):
            removed += 1
        if len(shown) < MAX_DIFF_LINES:
            shown.append(ln[:400])
    extra_lines = ["", f"... the diff is longer than {MAX_DIFF_LINES:,} lines, so the rest is not shown."] if len(shown) >= MAX_DIFF_LINES else []
    summary = f"RESULT: DIFFERENT. {added:,} line(s) added in B, {removed:,} line(s) removed from A."
    if ws or case:
        summary += " (" + ", ".join(x for x, f in (("whitespace ignored", ws), ("case ignored", case)) if f) + ")"
    meta.update({"linesAdded": added, "linesRemoved": removed})
    return text_result("\n".join(head + [summary, ""] + shown + extra_lines) + "\n", "comparison.txt", limits, meta)


# ------------------------------------------------------------------------------------------------------------- hex
def hex_dump(data: bytes, start: int, per_row: int, ascii_col: bool, header: bool) -> str:
    width = max(8, len(f"{start + len(data):x}"))
    out: list[str] = []
    if header:
        cols = " ".join(f"{i:02x}" + (" " if i % 8 == 7 and i != per_row - 1 else "") for i in range(per_row))
        out.append(f"{'offset':<{width}}  {cols}")
    for i in range(0, len(data), per_row):
        row = data[i:i + per_row]
        parts = []
        for j in range(per_row):
            parts.append(f"{row[j]:02x}" if j < len(row) else "  ")
            if j % 8 == 7 and j != per_row - 1:
                parts.append("")
        line = f"{start + i:0{width}x}  " + " ".join(parts)
        if ascii_col:
            line += "  |" + "".join(chr(c) if 32 <= c < 127 else "." for c in row) + "|"
        out.append(line.rstrip())
    return "\n".join(out)


def hex_file_viewer(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, ANY, limits)
    name, data = files[0]
    start = o.int("offset", 0, 0, len(data) - 1 if len(data) else 0) or 0
    length = o.int("length", 4096, 1, MAX_HEX_BYTES) or 4096
    per_row = int(o.str("bytesPerRow", "16", choices=("8", "16", "32")) or "16")
    chunk = data[start:start + length]
    text = hex_dump(chunk, start, per_row, o.bool("showAscii", True), o.bool("header", True))
    tail = f"\n\n[showing bytes {start:,} to {start + len(chunk) - 1:,} of {len(data):,}]" if len(chunk) < len(data) else ""
    meta = {"fileBytes": len(data), "shown": len(chunk), "from": start}
    return text_result(text + tail + "\n", f"{ascii_stem(name, 'file')}-hex.txt", limits, meta)
