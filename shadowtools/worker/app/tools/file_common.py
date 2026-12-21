"""Bound ZIP inputs and create safe slide-image archives."""
from __future__ import annotations
import io
import os
import re
import stat
import unicodedata
import zipfile
from dataclasses import dataclass
from ..errors import ToolError
from ..runner import Result
from ..validation import Limits


MAX_ENTRIES = 1000                         # archive members
MAX_UNCOMPRESSED = 100 * 1024 * 1024       # total bytes an archive may expand to
MAX_RATIO = 250                            # expansion factor treated as a bomb ...
RATIO_FLOOR = 10 * 1024 * 1024             # ... but only once an archive has expanded past this many bytes
MAX_PATH_DEPTH = 32
MAX_PATH_LEN = 1024
MAX_SEGMENT_LEN = 200
ANY = ["*"]                                # catalog `accept` wildcard: any extension (content is still checked by the engine)
ZIP_MAGIC = (b"PK\x03\x04", b"PK\x05\x06")


def ascii_name(name: str | None, default: str = "file", max_len: int = 100) -> str:
    """A file name that is safe for a header, a path and a ZIP: ASCII letters, digits and `. _ -` only; never empty, never hidden."""
    base = os.path.basename((name or "").replace("\\", "/"))
    folded = unicodedata.normalize("NFKD", base).encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", folded)
    cleaned = re.sub(r"\.{2,}", ".", cleaned).strip("._-")
    return (cleaned[:max_len].strip("._-") or default)


def ascii_stem(name: str | None, default: str = "file") -> str:
    base = os.path.basename((name or "").replace("\\", "/"))
    return ascii_name(os.path.splitext(base)[0], default, 80)


def ext_of(name: str | None) -> str:
    return os.path.splitext(name or "")[1].lower()


def _clean_segment(seg: str) -> str:
    out = []
    for ch in seg:
        cat = unicodedata.category(ch)
        if cat[0] in "LNM" or ch in " ._-()+,[]@#&=~'":
            out.append(ch)
        else:
            out.append("_")
    s = "".join(out).lstrip(" ").rstrip(" .")  # a leading dot is kept (.gitignore), trailing dots / spaces are not valid on Windows
    return (s[:MAX_SEGMENT_LEN].rstrip(" .") or "_")


def clean_member_path(raw: str) -> str:
    """Validate and sanitise an archive member name. Raises UNSAFE_ARCHIVE for traversal / absolute paths / control characters."""
    if not isinstance(raw, str) or raw == "":
        raise ToolError("UNSAFE_ARCHIVE", "The archive contains an entry with an empty name.", 422)
    if any(ord(c) < 32 or ord(c) == 127 for c in raw):
        raise ToolError("UNSAFE_ARCHIVE", "The archive contains an entry name with control characters.", 422)
    p = raw.replace("\\", "/")
    if p.startswith("/") or re.match(r"^[A-Za-z]:", p):
        raise ToolError("UNSAFE_ARCHIVE", "The archive contains an absolute path (leading '/' or a drive letter), which is not allowed.", 422)
    parts = p.split("/")
    if any(s == ".." for s in parts):
        raise ToolError("UNSAFE_ARCHIVE", "The archive contains a path that climbs out of its folder ('..'), which is not allowed.", 422)
    parts = [s for s in parts if s not in ("", ".")]
    if not parts:
        raise ToolError("UNSAFE_ARCHIVE", "The archive contains an entry with an empty name.", 422)
    if len(parts) > MAX_PATH_DEPTH or len(p) > MAX_PATH_LEN:
        raise ToolError("UNSAFE_ARCHIVE", "The archive contains a path that is nested or long beyond the safe limit.", 422)
    return "/".join(_clean_segment(s) for s in parts)


def unique_name(name: str, used: set[str]) -> str:
    """Return `name`, or `name (2)`, `name (3)` ... if taken (compared case-insensitively). Records the result in `used`."""
    stem, ext = os.path.splitext(name)
    candidate, n = name, 1
    while candidate.lower() in used:
        n += 1
        candidate = f"{stem} ({n}){ext}"
    used.add(candidate.lower())
    return candidate


def need_inputs(files, n_min: int, n_max: int, accept: list[str], limits: Limits, *, label: str = "file") -> list[tuple[str, bytes]]:
    if not (n_min <= len(files) <= n_max):
        raise ToolError("WRONG_FILE_COUNT", f"Upload {n_min} {label}(s)." if n_min == n_max else f"Upload between {n_min} and {n_max} {label}s.")
    total = 0
    for name, data in files:
        ext = ext_of(name)
        if accept != ANY and ext not in accept:
            raise ToolError("UNSUPPORTED_TYPE", f"Unsupported file type '{ext or 'unknown'}'. Accepted: {', '.join(accept)}.", 415)
        if not data:
            raise ToolError("EMPTY_FILE", "The uploaded file is empty.")
        if len(data) > limits.max_file_bytes:
            raise ToolError("FILE_TOO_LARGE", f"File is larger than the {limits.max_file_bytes // (1024 * 1024)} MB limit.", 413)
        total += len(data)
    if total > limits.max_file_bytes * max(1, n_max):
        raise ToolError("FILE_TOO_LARGE", "The files are too large.", 413)
    return files


def result(data: bytes, filename: str, mime: str, meta: dict | None, limits: Limits) -> Result:
    if len(data) > limits.max_output_bytes:
        raise ToolError("RESULT_TOO_LARGE", "The result is larger than allowed.", 413)
    return Result(data, filename, mime, meta or {})


def is_zip(data: bytes) -> bool:
    return data[:4] in ZIP_MAGIC


@dataclass
class Member:
    name: str                 # clean, relative, '/'-separated; folders end without a slash
    data: bytes | None        # None = folder


def _too_big() -> ToolError:
    return ToolError("ARCHIVE_TOO_LARGE", f"The archive would expand beyond {MAX_UNCOMPRESSED // (1024 * 1024)} MB or hold more than {MAX_ENTRIES:,} entries, so it was not opened.", 413)


def _bomb() -> ToolError:
    return ToolError("UNSAFE_ARCHIVE", "This archive expands far more than a normal file would (it looks like a ZIP bomb), so it was not opened.", 422)


def zip_entry_problem(info: zipfile.ZipInfo) -> str | None:
    """A short reason when a ZIP entry is not a plain file / folder with a safe name, else None."""
    try:
        clean_member_path(info.filename)
    except ToolError as e:
        return e.message
    if info.flag_bits & 0x1:
        return "The entry is password-protected."
    if info.create_system == 3:  # made on Unix: the high 16 bits of external_attr hold st_mode
        fmt = stat.S_IFMT((info.external_attr >> 16) & 0xFFFF)
        if fmt == stat.S_IFLNK:
            return "The entry is a symbolic link."
        if fmt not in (0, stat.S_IFREG, stat.S_IFDIR):
            return "The entry is a special file (device, pipe or socket)."
    return None


def open_zip(data: bytes) -> zipfile.ZipFile:
    if not is_zip(data):
        raise ToolError("NOT_ZIP", "This file is not a ZIP archive (or it is damaged).", 422)
    try:
        return zipfile.ZipFile(io.BytesIO(data))
    except (zipfile.BadZipFile, zipfile.LargeZipFile, OSError, ValueError, EOFError, NotImplementedError, RuntimeError):
        raise ToolError("ARCHIVE_INVALID", "This ZIP archive is damaged and could not be read.", 422) from None


def check_zip_headers(zf: zipfile.ZipFile, compressed_len: int, max_uncompressed: int | None = None) -> list[zipfile.ZipInfo]:
    """Bomb checks that need only the central directory (nothing is decompressed). Returns the entries."""
    max_uncompressed = MAX_UNCOMPRESSED if max_uncompressed is None else max_uncompressed
    infos = zf.infolist()
    if len(infos) > MAX_ENTRIES:
        raise _too_big()
    total = sum(i.file_size for i in infos)
    if total > max_uncompressed:
        raise _too_big()
    for i in infos:
        if i.file_size > 1024 * 1024 and i.file_size / max(i.compress_size, 1) > MAX_RATIO:
            raise _bomb()
    if total > RATIO_FLOOR and total / max(compressed_len, 1) > MAX_RATIO:
        raise _bomb()
    return infos


_ZIP_EPOCH = (1980, 1, 1, 0, 0, 0)  # fixed timestamps: the same input always gives the same archive


def build_zip(members: list[Member], level: int = 6) -> bytes:
    buf = io.BytesIO()
    ctype = zipfile.ZIP_DEFLATED if level > 0 else zipfile.ZIP_STORED
    with zipfile.ZipFile(buf, "w") as z:
        for m in members:
            if m.data is None:
                zi = zipfile.ZipInfo(m.name + "/", _ZIP_EPOCH)
                zi.external_attr = ((stat.S_IFDIR | 0o755) << 16) | 0x10
                zi.create_system = 3
                z.writestr(zi, b"")
                continue
            zi = zipfile.ZipInfo(m.name, _ZIP_EPOCH)
            zi.external_attr = (stat.S_IFREG | 0o644) << 16
            zi.create_system = 3
            z.writestr(zi, m.data, compress_type=ctype, compresslevel=level if level > 0 else None)
    return buf.getvalue()
