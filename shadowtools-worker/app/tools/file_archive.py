"""File & Archive Tools - group 1: archives and compression (9 tools).

create-zip-archive, extract-zip-archive, zip-inspector, create-tar-gz-archive, extract-tar-gz-archive,
gzip-compress-file, gzip-decompress-file, zip-to-tar-gz, tar-gz-to-zip.

Nothing is ever written to disk. Archives are read into memory under the limits in file_common (entry count, total size,
compression ratio) and every member name / type is checked first (zip-slip, absolute paths, links, devices)."""
from __future__ import annotations

import gzip
import io
import zipfile

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from .file_common import (
    ANY, MAX_ENTRIES, MAX_INPUT_FILES, MAX_RATIO, Member, ascii_name, ascii_stem, build_targz, build_zip, find_member, human_size, inflate_gzip, json_result, members_summary, need_inputs, open_zip,
    ratio_text, read_tar, read_zip, result, safe_mime, unique_name, zip_entry_problem, _clean_segment,
)

ZIP_MIME = "application/zip"
TGZ_MIME = "application/gzip"
LEVELS = ("0", "1", "6", "9")


def _level(o: Opts) -> int:
    return int(o.str("level", "6", choices=LEVELS) or "6")


def _archive_name(o: Opts, default: str, suffixes: tuple[str, ...]) -> str:
    raw = (o.str("archiveName", default, max_len=120) or default).strip()
    low = raw.lower()
    for s in suffixes:
        if low.endswith(s):
            raw = raw[: -len(s)]
            break
    return ascii_name(raw, default, 80)


def _members_from_uploads(files, limits) -> list[Member]:
    members: list[Member] = []
    used: set[str] = set()
    total = 0
    for fname, data in files:
        total += len(data)
        if total > fc.MAX_UNCOMPRESSED:
            raise ToolError("ARCHIVE_TOO_LARGE", f"The files add up to more than {fc.MAX_UNCOMPRESSED // (1024 * 1024)} MB, which is the most one archive can hold here.", 413)
        base = _clean_segment((fname or "file").replace("\\", "/").rsplit("/", 1)[-1])
        members.append(Member(unique_name(base, used), data))
    return members


# ------------------------------------------------------------------------------------------------------------- create
def create_zip_archive(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, MAX_INPUT_FILES, ANY, limits)
    members = _members_from_uploads(files, limits)
    out = build_zip(members, _level(o))
    name = _archive_name(o, "archive", (".zip",))
    meta = members_summary(members)
    meta.update({"sizeAfter": len(out), "note": "File dates are not stored, so the same files always give the same ZIP."})
    return result(out, f"{name}.zip", ZIP_MIME, meta, limits)


def create_tar_gz_archive(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, MAX_INPUT_FILES, ANY, limits)
    members = _members_from_uploads(files, limits)
    out = build_targz(members, _level(o))
    name = _archive_name(o, "archive", (".tar.gz", ".tgz", ".tar"))
    meta = members_summary(members)
    meta.update({"sizeAfter": len(out), "note": "File dates and owners are not stored, so the same files always give the same archive."})
    return result(out, f"{name}.tar.gz", TGZ_MIME, meta, limits)


# ------------------------------------------------------------------------------------------------------------- extract
def _extract(members: list[Member], o: Opts, source_name: str, limits, level: int):
    entry = o.str("entry", None, max_len=500)
    if entry:
        m = find_member(members, entry)
        fname = ascii_name(m.name.rsplit("/", 1)[-1], "file")
        return result(m.data or b"", fname, safe_mime(fname), {"files": 1, "bytes": len(m.data or b"")}, limits)
    if not any(m.data is not None for m in members):
        raise ToolError("ARCHIVE_EMPTY", "This archive has no files in it.", 422)
    out = build_zip(members, level)
    meta = members_summary(members)
    meta["sizeAfter"] = len(out)
    return result(out, f"{ascii_stem(source_name, 'archive')}-extracted.zip", ZIP_MIME, meta, limits)


def extract_zip_archive(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, [".zip"], limits)
    name, data = files[0]
    members = read_zip(data, skip_junk=o.bool("skipJunk", True))
    return _extract(members, o, name, limits, _level(o))


def extract_tar_gz_archive(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, [".gz", ".tgz", ".tar"], limits)
    name, data = files[0]
    members = read_tar(data, skip_junk=o.bool("skipJunk", True))
    base = name[:-7] if name.lower().endswith(".tar.gz") else name
    return _extract(members, o, base, limits, _level(o))


# ------------------------------------------------------------------------------------------------------------- convert
def zip_to_tar_gz(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, [".zip"], limits)
    name, data = files[0]
    members = read_zip(data, skip_junk=o.bool("skipJunk", True))
    if not any(m.data is not None for m in members):
        raise ToolError("ARCHIVE_EMPTY", "This ZIP has no files in it.", 422)
    out = build_targz(members, _level(o))
    meta = members_summary(members)
    meta["sizeAfter"] = len(out)
    return result(out, f"{ascii_stem(name, 'archive')}.tar.gz", TGZ_MIME, meta, limits)


def tar_gz_to_zip(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, [".gz", ".tgz", ".tar"], limits)
    name, data = files[0]
    members = read_tar(data, skip_junk=o.bool("skipJunk", True))
    if not any(m.data is not None for m in members):
        raise ToolError("ARCHIVE_EMPTY", "This archive has no files in it.", 422)
    out = build_zip(members, _level(o))
    base = name[:-7] if name.lower().endswith(".tar.gz") else name
    meta = members_summary(members)
    meta["sizeAfter"] = len(out)
    return result(out, f"{ascii_stem(base, 'archive')}.zip", ZIP_MIME, meta, limits)


# ------------------------------------------------------------------------------------------------------------- gzip
def gzip_compress_file(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, ANY, limits)
    name, data = files[0]
    if len(data) > fc.MAX_UNCOMPRESSED:
        raise ToolError("FILE_TOO_LARGE", f"Files up to {fc.MAX_UNCOMPRESSED // (1024 * 1024)} MB can be compressed here.", 413)
    level = int(o.str("level", "6", choices=("1", "6", "9")) or "6")
    inner = ascii_name(name, "file")
    buf = io.BytesIO()
    with gzip.GzipFile(filename=inner, fileobj=buf, mode="wb", compresslevel=level, mtime=0) as gz:
        gz.write(data)
    out = buf.getvalue()
    meta = {"sizeBefore": len(data), "sizeAfter": len(out), "savedPercent": round(100 * (1 - len(out) / len(data)), 1)}
    return result(out, f"{inner}.gz", TGZ_MIME, meta, limits)


def gzip_decompress_file(files, extra, options, limits):
    need_inputs(files, 1, 1, [".gz", ".tgz"], limits)
    name, data = files[0]
    out = inflate_gzip(data)
    low = name.lower()
    if low.endswith(".tgz"):
        inner = ascii_name(name[:-4], "archive") + ".tar"
    elif low.endswith(".gz") and len(name) > 3:
        inner = ascii_name(name[:-3], "decompressed")
    else:
        inner = "decompressed"
    if "." not in inner:
        inner += ".out"
    return result(out, inner, safe_mime(inner), {"sizeBefore": len(data), "sizeAfter": len(out)}, limits)


# ------------------------------------------------------------------------------------------------------------- inspect
_METHODS = {zipfile.ZIP_STORED: "stored", zipfile.ZIP_DEFLATED: "deflated", zipfile.ZIP_BZIP2: "bzip2", zipfile.ZIP_LZMA: "lzma"}


def zip_inspector(files, extra, options, limits):
    """Reads only the ZIP's table of contents - nothing is decompressed - so it is safe on any ZIP, including hostile ones."""
    o = Opts(options)
    need_inputs(files, 1, 1, [".zip"], limits)
    name, data = files[0]
    show = o.int("showEntries", 200, 1, MAX_ENTRIES) or 200
    zf = open_zip(data)
    with zf:
        infos = zf.infolist()
        if len(infos) > 100_000:
            raise ToolError("ARCHIVE_TOO_LARGE", "This ZIP lists too many entries to inspect.", 413)
        rows, problems, folders, encrypted = [], [], 0, 0
        total_unpacked = total_packed = 0
        for i in infos:
            problem = zip_entry_problem(i)
            kind = "folder" if i.is_dir() else "file"
            if problem and "symbolic link" in problem:
                kind = "link"
            elif problem and "special file" in problem:
                kind = "special"
            folders += 1 if i.is_dir() else 0
            encrypted += 1 if i.flag_bits & 0x1 else 0
            total_unpacked += i.file_size
            total_packed += i.compress_size
            if problem and "password" not in problem:
                problems.append(f"{i.filename[:80]}: {problem}")
            if len(rows) < show:
                rows.append({
                    "path": i.filename[:200], "type": kind, "bytes": i.file_size, "packed": i.compress_size,
                    "ratio": ratio_text(i.file_size, i.compress_size) if i.file_size else 0,
                    "modified": "%04d-%02d-%02d %02d:%02d" % i.date_time[:5], "method": _METHODS.get(i.compress_type, f"method {i.compress_type}"),
                    "encrypted": bool(i.flag_bits & 0x1), "crc32": f"{i.CRC:08x}", **({"problem": problem} if problem else {}),
                })
        reasons = list(problems[:5])
        if len(infos) > MAX_ENTRIES:
            reasons.append(f"It has {len(infos):,} entries (more than {MAX_ENTRIES:,}).")
        if total_unpacked > fc.MAX_UNCOMPRESSED:
            reasons.append(f"It expands to {human_size(total_unpacked)} (more than {fc.MAX_UNCOMPRESSED // (1024 * 1024)} MB).")
        if total_unpacked > 10 * 1024 * 1024 and total_unpacked / max(len(data), 1) > MAX_RATIO:
            reasons.append("It expands far more than a normal file would (ZIP bomb).")
        if len(problems) > 5:
            reasons.append(f"...and {len(problems) - 5} more unsafe entries.")
        report = {
            "file": ascii_name(name), "verdict": "Safe to extract" if not reasons else "Do not extract: " + " ".join(reasons),
            "safe": not reasons, "entries": len(infos), "files": len(infos) - folders, "folders": folders,
            "sizeBytes": len(data), "uncompressedBytes": total_unpacked, "uncompressedHuman": human_size(total_unpacked),
            "ratio": ratio_text(total_unpacked, len(data)), "passwordProtectedEntries": encrypted,
            "comment": zf.comment.decode("utf-8", "replace")[:300] if zf.comment else "",
            "listed": len(rows), "truncated": len(infos) > len(rows), "list": rows,
        }
    meta = {"entries": report["entries"], "safe": report["safe"]}
    return json_result(report, f"{ascii_stem(name, 'archive')}-contents.json", limits, meta)
