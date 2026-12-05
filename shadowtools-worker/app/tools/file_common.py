"""Shared helpers for the File & Archive Tools engines (file_archive / file_tabular / file_inspect / file_utils).

Rules every file engine follows:
* local and deterministic: no network, no AI, no shell, no eval/exec of anything inside an upload; Python standard library
  (+ the already-pinned openpyxl for .xlsx);
* an upload is untrusted: the extension is checked against the tool's list AND the content (magic bytes) must look like what
  the tool expects, so a renamed file fails with a clear message instead of an exception;
* archives are never extracted to disk. They are read member by member into memory, and every member is checked first:
  no `..` segment, no absolute / drive-letter / UNC path, no control characters, no symlink / hardlink / device node,
  at most MAX_ENTRIES entries, at most MAX_UNCOMPRESSED bytes in total and a compression-ratio guard (zip bombs);
* every output file name is ASCII-only and built from a sanitised stem + a fixed extension; archive member names are
  sanitised too (see clean_member_path);
* everything an archive tool hands back is a NEW archive that this module wrote itself, never the user's bytes."""
from __future__ import annotations

import gzip
import io
import json
import mimetypes
import os
import re
import stat
import tarfile
import unicodedata
import zipfile
import zlib
from dataclasses import dataclass

from ..errors import ToolError
from ..runner import Result
from ..validation import Limits

# ---------------------------------------------------------------------------------------------------------------- limits
MAX_ENTRIES = 1000                         # archive members
MAX_UNCOMPRESSED = 100 * 1024 * 1024       # total bytes an archive may expand to
MAX_RATIO = 250                            # expansion factor treated as a bomb ...
RATIO_FLOOR = 10 * 1024 * 1024             # ... but only once an archive has expanded past this many bytes
MAX_PATH_DEPTH = 32
MAX_PATH_LEN = 1024
MAX_SEGMENT_LEN = 200
MAX_INPUT_FILES = 50                       # files the "create archive" tools accept in one run
CHUNK = 64 * 1024

ANY = ["*"]                                # catalog `accept` wildcard: any extension (content is still checked by the engine)

ZIP_MAGIC = (b"PK\x03\x04", b"PK\x05\x06")
GZIP_MAGIC = b"\x1f\x8b"
SQLITE_MAGIC = b"SQLite format 3\x00"

JUNK_NAMES = {".ds_store", "thumbs.db", "desktop.ini"}


# ---------------------------------------------------------------------------------------------------------------- names
def human_size(n: int | float) -> str:
    n = float(n)
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if abs(n) < 1024 or unit == "TB":
            return f"{int(n)} B" if unit == "B" else f"{n:.2f} {unit}"
        n /= 1024
    return f"{n:.2f} TB"  # pragma: no cover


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


def is_junk(path: str) -> bool:
    parts = path.split("/")
    return parts[0] == "__MACOSX" or parts[-1].lower() in JUNK_NAMES or parts[-1].startswith("._")


_SERVE_AS_DOWNLOAD = {"text/html", "application/xhtml+xml", "image/svg+xml", "text/xml", "application/xml", "text/javascript", "application/javascript"}


def safe_mime(filename: str) -> str:
    """The MIME type to report for an extracted / decoded file. Anything a browser could run is reported as a plain download."""
    guess = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    return "application/octet-stream" if guess in _SERVE_AS_DOWNLOAD else guess


# ---------------------------------------------------------------------------------------------------------------- inputs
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


def json_bytes(obj) -> bytes:
    return json.dumps(obj, indent=2, ensure_ascii=False, default=str).encode("utf-8")


def json_result(obj, filename: str, limits: Limits, meta: dict | None = None) -> Result:
    return result(json_bytes(obj), filename, "application/json", meta, limits)


def text_result(text: str, filename: str, limits: Limits, meta: dict | None = None, mime: str = "text/plain") -> Result:
    return result(text.encode("utf-8"), filename, mime, meta, limits)


def is_zip(data: bytes) -> bool:
    return data[:4] in ZIP_MAGIC


def is_gzip(data: bytes) -> bool:
    return data[:2] == GZIP_MAGIC


def is_tar(data: bytes) -> bool:
    return len(data) >= 512 and data[257:262] == b"ustar"


def looks_binary(data: bytes) -> bool:
    head = data[:8192]
    if head[:2] in (b"\xff\xfe", b"\xfe\xff") or head[:3] == b"\xef\xbb\xbf":
        return False
    return b"\x00" in head


def ratio_text(unpacked: int, packed: int) -> float:
    return round(unpacked / max(packed, 1), 2)


# ---------------------------------------------------------------------------------------------------------------- members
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


def read_zip(data: bytes, *, skip_junk: bool = True) -> list[Member]:
    """Safely read every member of a ZIP into memory (see the module docstring for the rules)."""
    zf = open_zip(data)
    out: list[Member] = []
    used: set[str] = set()
    budget = MAX_UNCOMPRESSED
    with zf:
        infos = check_zip_headers(zf, len(data))
        for info in infos:
            problem = zip_entry_problem(info)
            if problem:
                raise ToolError("UNSAFE_ARCHIVE", problem, 422)
            name = clean_member_path(info.filename)
            if skip_junk and is_junk(name):
                continue
            if info.is_dir():
                if name.lower() not in used:
                    used.add(name.lower())
                    out.append(Member(name, None))
                continue
            name = unique_name(name, used)
            declared = info.file_size
            buf = bytearray()
            try:
                with zf.open(info) as fp:
                    while True:
                        chunk = fp.read(CHUNK)
                        if not chunk:
                            break
                        buf += chunk
                        if len(buf) > declared + 0 or len(buf) > budget:
                            raise _too_big()
            except ToolError:
                raise
            except (zipfile.BadZipFile, zlib.error, EOFError, OSError, NotImplementedError, RuntimeError, ValueError):
                raise ToolError("ARCHIVE_INVALID", "This ZIP archive is damaged (an entry could not be read).", 422) from None
            budget -= len(buf)
            out.append(Member(name, bytes(buf)))
    return out


class _CountingReader:
    """Wraps the decompressed stream of a gzip / tar.gz: counts bytes, and aborts on a size or ratio bomb while streaming."""

    def __init__(self, raw, source, max_out: int | None = None):
        self.raw, self.source, self.total = raw, source, 0
        self.max_out = MAX_UNCOMPRESSED if max_out is None else max_out

    def read(self, n: int = -1) -> bytes:
        data = self.raw.read(CHUNK if n is None or n < 0 else min(n, 1 << 20))
        self.total += len(data)
        if self.total > self.max_out:
            raise _too_big()
        if self.total > RATIO_FLOOR and self.total / max(self.source.tell(), 1) > MAX_RATIO:
            raise _bomb()
        return data


def inflate_gzip(data: bytes, max_out: int | None = None) -> bytes:
    if not is_gzip(data):
        raise ToolError("NOT_GZIP", "This file is not gzip-compressed (or it is damaged).", 422)
    src = io.BytesIO(data)
    reader = _CountingReader(gzip.GzipFile(fileobj=src, mode="rb"), src, max_out)
    out = bytearray()
    try:
        while True:
            chunk = reader.read(CHUNK)
            if not chunk:
                break
            out += chunk
    except ToolError:
        raise
    except (OSError, EOFError, zlib.error):
        raise ToolError("ARCHIVE_INVALID", "This gzip file is damaged and could not be read.", 422) from None
    return bytes(out)


def read_tar(data: bytes, *, skip_junk: bool = True) -> list[Member]:
    """Safely read a .tar.gz / .tgz / .tar into memory. Links, devices and fifos are refused outright."""
    if is_gzip(data):
        src = io.BytesIO(data)
        stream = _CountingReader(gzip.GzipFile(fileobj=src, mode="rb"), src)
    elif is_tar(data):
        plain = io.BytesIO(data)
        stream = _CountingReader(plain, plain)
    else:
        raise ToolError("NOT_TAR", "This file is not a .tar.gz, .tgz or .tar archive (or it is damaged).", 422)
    out: list[Member] = []
    used: set[str] = set()
    budget = MAX_UNCOMPRESSED
    count = 0
    try:
        with tarfile.open(fileobj=stream, mode="r|") as tf:  # type: ignore[call-overload]
            for ti in tf:
                count += 1
                if count > MAX_ENTRIES:
                    raise _too_big()
                if ti.issym() or ti.islnk():
                    raise ToolError("UNSAFE_ARCHIVE", "The archive contains a symbolic or hard link, which is not allowed.", 422)
                if not (ti.isreg() or ti.isdir()):
                    raise ToolError("UNSAFE_ARCHIVE", "The archive contains a special file (device, pipe or socket), which is not allowed.", 422)
                name = clean_member_path(ti.name)
                if ti.isdir():
                    if name.lower() not in used and not (skip_junk and is_junk(name)):
                        used.add(name.lower())
                        out.append(Member(name, None))
                    continue
                if ti.size > budget:
                    raise _too_big()
                fp = tf.extractfile(ti)
                buf = bytearray()
                while fp is not None:
                    chunk = fp.read(CHUNK)
                    if not chunk:
                        break
                    buf += chunk
                    if len(buf) > ti.size or len(buf) > budget:
                        raise _too_big()
                budget -= len(buf)
                if skip_junk and is_junk(name):
                    continue
                out.append(Member(unique_name(name, used), bytes(buf)))
    except ToolError:
        raise
    except (tarfile.TarError, OSError, EOFError, zlib.error, ValueError):
        raise ToolError("ARCHIVE_INVALID", "This archive is damaged and could not be read.", 422) from None
    return out


# ---------------------------------------------------------------------------------------------------------------- writers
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


def build_targz(members: list[Member], level: int = 6) -> bytes:
    raw = io.BytesIO()
    with gzip.GzipFile(fileobj=raw, mode="wb", compresslevel=max(1, level), mtime=0) as gz:
        with tarfile.open(fileobj=gz, mode="w", format=tarfile.PAX_FORMAT) as tf:
            for m in members:
                ti = tarfile.TarInfo(m.name)
                ti.mtime, ti.uid, ti.gid, ti.uname, ti.gname = 0, 0, 0, "", ""
                if m.data is None:
                    ti.type, ti.mode = tarfile.DIRTYPE, 0o755
                    tf.addfile(ti)
                else:
                    ti.size, ti.mode = len(m.data), 0o644
                    tf.addfile(ti, io.BytesIO(m.data))
    return raw.getvalue()


def members_summary(members: list[Member]) -> dict:
    files = [m for m in members if m.data is not None]
    names = [m.name if len(m.name) <= 40 else m.name[:37] + "..." for m in files[:8]]
    return {"files": len(files), "folders": len(members) - len(files), "bytes": sum(len(m.data or b"") for m in files), "preview": names}


def find_member(members: list[Member], entry: str) -> Member:
    try:
        wanted = clean_member_path(entry).lower()
    except ToolError:
        raise ToolError("ENTRY_NOT_FOUND", "That entry name is not valid.", 422) from None
    for m in members:
        if m.data is not None and m.name.lower() == wanted:
            return m
    raise ToolError("ENTRY_NOT_FOUND", "No file with that name was found in the archive. Check the exact path.", 422)


# ---------------------------------------------------------------------------------------------------------------- text
_BOMS = ((b"\xef\xbb\xbf", "utf-8-sig"), (b"\xff\xfe\x00\x00", "utf-32"), (b"\x00\x00\xfe\xff", "utf-32"), (b"\xff\xfe", "utf-16"), (b"\xfe\xff", "utf-16"))


def decode_text(data: bytes, encoding: str = "auto") -> tuple[str, str]:
    """Decode bytes to text. 'auto' = BOM, then strict UTF-8, then Windows-1252 (which also covers Latin-1). Returns (text, encoding used)."""
    enc = encoding
    if encoding == "auto":
        for bom, name in _BOMS:
            if data.startswith(bom):
                enc = name
                break
        else:
            try:
                return data.decode("utf-8"), "utf-8"
            except UnicodeDecodeError:
                enc = "cp1252"
    try:
        return data.decode(enc), enc
    except (UnicodeDecodeError, LookupError):
        if encoding == "auto" and enc == "cp1252":
            return data.decode("latin-1"), "latin-1"
        raise ToolError("ENCODING_ERROR", f"The file could not be read as {enc}. Pick the right encoding, or choose 'Auto-detect'.", 422) from None
