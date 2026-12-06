from __future__ import annotations

import io
import json
import os
import posixpath
import zipfile

from ..errors import ToolError
from ..runner import Result
from ..validation import Limits, check_upload, open_pdf

PDF_MIME = "application/pdf"


def stem(name: str) -> str:
    base = os.path.splitext(os.path.basename(name or "file"))[0]
    safe = "".join(c if c.isalnum() or c in "-_ ." else "_" for c in base).strip(" ._") or "file"
    return safe[:80]


def need_files(files, n_min: int, n_max: int, accept: list[str], limits: Limits):
    if not (n_min <= len(files) <= n_max):
        raise ToolError("WRONG_FILE_COUNT", f"Upload {n_min} file(s)." if n_min == n_max else f"Upload between {n_min} and {n_max} files.")
    total = 0
    for name, data in files:
        check_upload(name, data, accept, limits)
        total += len(data)
    if total > limits.max_file_bytes * max(1, n_max):
        raise ToolError("FILE_TOO_LARGE", "The files are too large.", 413)
    return files


def pdf_in(files, limits: Limits, password: str | None = None):
    need_files(files, 1, 1, [".pdf"], limits)
    return open_pdf(files[0][1], limits, password)


def save_pdf(doc, *, garbage: int = 3) -> bytes:
    return doc.tobytes(garbage=garbage, deflate=True)


def pdf_result(data: bytes, filename: str, limits: Limits, meta: dict | None = None) -> Result:
    if len(data) > limits.max_output_bytes:
        raise ToolError("RESULT_TOO_LARGE", "The result is larger than allowed.", 413)
    return Result(data, filename, PDF_MIME, meta or {})


def zip_result(entries: list[tuple[str, bytes]], filename: str, limits: Limits) -> Result:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n, d in entries:
            z.writestr(n, d)
    data = buf.getvalue()
    if len(data) > limits.max_output_bytes:
        raise ToolError("RESULT_TOO_LARGE", "The result is larger than allowed.", 413)
    return Result(data, filename, "application/zip", {"files": len(entries)})


# ── Multi-file batches ────────────────────────────────────────────────────────
MAX_BATCH_FILES = 100


def safe_entry_name(name: str) -> str:
    """Zip-slip guard: only plain relative paths survive (no drive letters, absolute paths or '..' segments)."""
    parts = [p for p in posixpath.normpath((name or "").replace("\\", "/")).split("/") if p not in ("", ".", "..") and ":" not in p]
    cleaned = "/".join("".join(c for c in p if c.isalnum() or c in "-_ .()") .strip(" .") or "file" for p in parts)
    return cleaned[:200] or "file"


def unique_name(name: str, used: set[str]) -> str:
    """Disambiguates colliding output names: report.pdf, report_2.pdf, report_3.pdf (case-insensitive)."""
    base, ext = os.path.splitext(name)
    candidate, n = name, 1
    while candidate.lower() in used:
        n += 1
        candidate = f"{base}_{n}{ext}"
    used.add(candidate.lower())
    return candidate


def _unique_stem(name: str, used: set[str]) -> str:
    base, n = stem(name), 1
    candidate = base
    while candidate.lower() in used:
        n += 1
        candidate = f"{base}_{n}"
    used.add(candidate.lower())
    return candidate


def _slim_meta(meta: dict | None) -> dict:
    """Per-file meta kept in the batch report: short scalars only, so 100 items still fit a response header."""
    out = {}
    for k, v in (meta or {}).items():
        if isinstance(v, (int, float, bool)) or (isinstance(v, str) and len(v) <= 80):
            out[k] = v
        if len(out) >= 8:
            break
    return out


def multi_file(fn, *, accept: list[str] | None = None, mode: str = "zip", folders: bool = False, zip_name: str | None = None):
    """Wraps a single-input tool so it also accepts a batch. With one file the tool runs untouched (native output). With
    several, every file is processed on its own and the outputs are returned as ONE zip (mode='zip': files get unique
    names; archive outputs are unpacked into a per-input folder; folders=True always uses a per-input folder) or ONE
    combined JSON report (mode='json'). A file that fails is reported in meta.items and skipped; if all fail, the first
    error is raised. meta = {filesCount, succeeded, failed, items:[{input, output, inputBytes, sizeBytes, status, count, meta, error}]}."""
    def run(files, extra, options, limits: Limits) -> Result:
        if len(files) <= 1:
            return fn(files, extra, options, limits)
        if len(files) > MAX_BATCH_FILES:
            raise ToolError("WRONG_FILE_COUNT", f"Upload at most {MAX_BATCH_FILES} files at once.")
        if accept:
            for name, data in files:
                check_upload(name, data, accept, limits)
        items: list[dict] = []
        entries: list[tuple[str, bytes]] = []
        reports: list[dict] = []
        used_names: set[str] = set()
        used_stems: set[str] = set()
        total_out = 0
        first_error: ToolError | None = None
        sums = {"sizeBefore": 0, "sizeAfter": 0}
        for name, data in files:
            item = {"input": name, "inputBytes": len(data), "status": "ok"}
            try:
                res = fn([(name, data)], extra, options, limits)
            except ToolError as e:
                first_error = first_error or e
                item.update(status="failed", error=e.message, errorCode=e.code)
                items.append(item)
                if mode == "json":
                    reports.append({"filename": name, "error": e.message, "errorCode": e.code})
                continue
            total_out += len(res.data)
            if total_out > limits.max_output_bytes:
                raise ToolError("RESULT_TOO_LARGE", "The combined result is larger than allowed.", 413)
            item["sizeBytes"] = len(res.data)
            item["meta"] = _slim_meta(res.meta)
            for k in sums:
                if isinstance(res.meta.get(k), (int, float)):
                    sums[k] += res.meta[k]
            if mode == "json":
                try:
                    reports.append({"filename": name, "result": json.loads(res.data.decode("utf-8"))})
                except Exception:
                    reports.append({"filename": name, "error": "Unreadable result", "errorCode": "PROCESSING_FAILED"})
                item["output"] = res.filename
            elif res.mime == "application/zip" or folders:
                folder = _unique_stem(name, used_stems)
                if res.mime == "application/zip":
                    with zipfile.ZipFile(io.BytesIO(res.data)) as z:
                        infos = [i for i in z.infolist() if not i.is_dir()]
                        if sum(i.file_size for i in infos) > limits.max_output_bytes:
                            raise ToolError("RESULT_TOO_LARGE", "The combined result is larger than allowed.", 413)
                        sub: set[str] = set()
                        for i in infos:
                            entries.append((f"{folder}/{unique_name(safe_entry_name(i.filename), sub)}", z.read(i)))
                    item["count"] = len(infos)
                else:
                    entries.append((f"{folder}/{safe_entry_name(res.filename)}", res.data))
                    item["count"] = 1
                item["output"] = folder + "/"
            else:
                out = unique_name(safe_entry_name(res.filename), used_names)
                entries.append((out, res.data))
                item["output"] = out
            items.append(item)
        ok = [i for i in items if i["status"] == "ok"]
        if not ok:
            assert first_error is not None
            raise first_error
        if len(json.dumps(items, separators=(",", ":"))) > 24_000:  # keep X-Result-Meta well below header limits
            for i in items:
                i.pop("meta", None)
                if len(i.get("error", "")) > 120:
                    i["error"] = i["error"][:117] + "..."
        meta: dict = {"filesCount": len(files), "filesProcessed": len(ok), "succeeded": len(ok), "failed": len(items) - len(ok), "items": items}
        if sums["sizeBefore"]:
            meta.update(sizeBefore=sums["sizeBefore"], sizeAfter=sums["sizeAfter"],
                        savedPercent=round(100 * (sums["sizeBefore"] - sums["sizeAfter"]) / sums["sizeBefore"], 1))
        if mode == "json":
            doc = {"files": reports, "summary": {"total": len(files), "succeeded": len(ok), "failed": len(items) - len(ok)}}
            data = json.dumps(doc, indent=2, ensure_ascii=False).encode("utf-8")
            if len(data) > limits.max_output_bytes:
                raise ToolError("RESULT_TOO_LARGE", "The result is larger than allowed.", 413)
            return Result(data, zip_name or getattr(fn, "__name__", "batch").replace("_", "-") + "-report.json", "application/json", meta)
        z = zip_result(entries, zip_name or getattr(fn, "__name__", "batch").replace("_", "-") + "-batch.zip", limits)
        z.meta = {**meta, "files": len(entries)}
        return z
    run.__name__ = getattr(fn, "__name__", "run")
    return run
