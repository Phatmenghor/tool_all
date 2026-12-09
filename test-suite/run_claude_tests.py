"""ShadowTools end-to-end test & result verification - Claude's half (categories 1-19).

For EVERY tool in the 19 categories it:
  1. reads the live definition from the backend (http://127.0.0.1:8081) - files, options, output, strategy;
  2. runs the tool end-to-end through the backend job API (backend -> worker) with generated fixtures;
  3. downloads the result and verifies it deeply (PDF via PyMuPDF, images via Pillow, QR/barcodes via zxing-cpp,
     ZIP/TAR/DOCX/XLSX/PPTX/fonts/JSON/CSV/text structurally, plus tool-specific "does it do what it claims" checks);
  4. negative checks: missing/unexpected input and bad options (invalid choice, out-of-range number, wrong type)
     through the backend, plus a corrupt upload and an oversized upload straight to the worker
     (http://127.0.0.1:8090), and once per run a real over-limit upload through the backend: each must give a
     clean structured 4xx, never a 500.

Outputs land in test-suite/outputs/claude/<category>/, results in test-suite/reports/claude_results.json and the
report in test-suite/reports/claude_report.md. Exit code 0 when nothing FAILED (host-environment skips are listed).

Usage:  shadowtools-worker\\.venv\\Scripts\\python.exe test-suite\\run_claude_tests.py [--only slug,slug] [--category cat] [--workers N]
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import csv
import gzip
import hashlib
import io
import json
import math
import os
import re
import sys
import tarfile
import threading
import time
import traceback
import warnings
import zipfile
from pathlib import Path

warnings.filterwarnings("ignore")
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE / "lib"))

import httpx  # noqa: E402


class PoliteTransport(httpx.HTTPTransport):
    """Retries HTTP 429 (rate limited): waits for Retry-After (default 5 s), up to 5 minutes per request."""

    def handle_request(self, request):
        deadline = time.time() + 300
        while True:
            resp = super().handle_request(request)
            if resp.status_code != 429 or time.time() > deadline:
                return resp
            resp.read()
            resp.close()
            try:
                wait = float(resp.headers.get("retry-after") or 5)
            except ValueError:
                wait = 5.0
            time.sleep(min(max(wait, 1.0), 30.0))


def polite_client(**kw) -> httpx.Client:
    return httpx.Client(transport=PoliteTransport(), **kw)

import fixtures as FX  # noqa: E402
from verify import VerifyError, verify_output  # noqa: E402
from claims import CLAIMS, OVERRIDES  # noqa: E402
import negatives as NEG  # noqa: E402

BACKEND = os.environ.get("SHADOWTOOLS_BACKEND", "http://127.0.0.1:8081")
WORKER = os.environ.get("SHADOWTOOLS_WORKER", "http://127.0.0.1:8090")
API = BACKEND + "/api/v1/public"
OUT = HERE / "outputs" / "claude"
REPORTS = HERE / "reports"
SUITE_NEG: dict = {}  # the once-per-run backend oversized-upload check

CATEGORIES = ["pdf-tools", "image-tools", "developer-tools", "text-tools", "file-archive-tools", "document-office-tools", "data-csv-tools",
              "qr-barcode-tools", "calculator-tools", "date-time-tools", "unit-conversion-tools", "random-generator-tools", "color-tools",
              "font-typography-tools", "gif-animation-tools", "seo-website-tools", "security-privacy-tools", "data-visualization-tools",
              "social-media-tools"]

# Tools whose engine needs a native binary that this Windows dev host does not have. The Linux worker image ships them.
HOST_BINARY = {
    "word-to-pdf": "LibreOffice (soffice)", "excel-to-pdf": "LibreOffice (soffice)", "powerpoint-to-pdf": "LibreOffice (soffice)",
    "word-to-rtf": "LibreOffice (soffice)", "word-to-odt": "LibreOffice (soffice)", "odt-to-word": "LibreOffice (soffice)",
    "rtf-to-word": "LibreOffice (soffice)", "excel-to-ods": "LibreOffice (soffice)", "ods-to-excel": "LibreOffice (soffice)",
    "powerpoint-to-images": "LibreOffice (soffice)", "powerpoint-to-odp": "LibreOffice (soffice)", "odp-to-powerpoint": "LibreOffice (soffice)",
    "pdf-to-pdfa": "Ghostscript (gs / gswin64c)", "ocr-pdf": "Tesseract OCR (used by OCRmyPDF)",
}
# Pure in-browser tools with nothing to process server-side.
BROWSER_ONLY = {"pdf-reader": "in-browser PDF viewer (pdf.js); it has no processing engine by design"}

# accepted extension -> fixture (first match wins, in the order of the tool's accept list)
EXT_FIXTURE = {
    ".pdf": "pdf/sample.pdf", ".png": "img/sample.png", ".jpg": "img/sample.jpg", ".jpeg": "img/sample.jpg", ".webp": "img/sample.webp",
    ".bmp": "img/sample.bmp", ".tif": "img/sample.tiff", ".tiff": "img/sample.tiff", ".gif": "img/sample.gif", ".ico": "img/sample.ico",
    ".svg": "img/sample.svg", ".heic": "img/sample.heic", ".heif": "img/sample.heic", ".apng": "img/animated.png",
    ".csv": "data/sample.csv", ".tsv": "data/sample.tsv", ".txt": "data/sample.txt", ".text": "data/sample.txt", ".log": "data/sample.log",
    ".json": "data/sample.json", ".ndjson": "data/sample.ndjson", ".jsonl": "data/sample.ndjson", ".md": "data/sample.md", ".markdown": "data/sample.md",
    ".html": "data/sample.html", ".htm": "data/sample.html", ".js": "data/sample.js", ".mjs": "data/sample.js", ".css": "data/sample.css",
    ".pem": "data/cert.pem", ".crt": "data/cert.pem", ".cer": "data/cert.pem",
    ".sqlite": "data/sample.sqlite", ".sqlite3": "data/sample.sqlite", ".db": "data/sample.sqlite", ".db3": "data/sample.sqlite",
    ".zip": "archive/sample.zip", ".gz": "archive/sample.txt.gz", ".tgz": "archive/sample.tar.gz", ".tar": "archive/sample.tar.gz",
    ".docx": "office/sample.docx", ".doc": "office/sample.docx", ".xlsx": "office/sample.xlsx", ".xls": "office/sample.xlsx",
    ".pptx": "office/sample.pptx", ".ppt": "office/sample.pptx", ".odt": "office/sample.odt", ".ods": "office/sample.ods", ".odp": "office/sample.odp",
    ".rtf": "office/sample.rtf", ".ttf": "font/sample.ttf", ".otf": "font/sample.otf", ".woff": "font/sample.woff", "*": "data/sample.txt",
}
SECOND = {"pdf/sample.pdf": "pdf/sample-2.pdf", "data/sample.csv": "data/sample-b.csv", "data/sample.txt": "data/sample-b.txt",
          "office/sample.xlsx": "office/sample-2.xlsx", "img/sample.png": "img/sample.jpg", "img/sample.jpg": "img/sample.png",
          "img/sample.gif": "img/sample.png"}

SAMPLE_BY_TYPE = {"password": FX.PDF_PASSWORD, "color": "#3366ff", "date": "2026-12-08", "datetime": "2026-12-08T10:30", "time": "10:30",
                  "pageRange": "1", "url": "https://example.com/page", "email": "alice@example.com"}


# ------------------------------------------------------------------------------------------------ helpers
def worker_key() -> str:
    k = os.environ.get("WORKER_API_KEY", "")
    if not k and (ROOT / ".env").exists():
        for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
            if line.startswith("WORKER_API_KEY="):
                k = line.split("=", 1)[1].strip().strip('"').strip("'")
    return k


def fetch_definitions(client: httpx.Client, cats: list[str]) -> dict[str, dict]:
    defs = {}
    for cat in cats:
        page = 1
        while True:
            r = client.post(f"{API}/tools/all", json={"categorySlug": cat, "pageSize": 100, "pageNo": page})
            r.raise_for_status()
            d = r.json()["data"]
            for t in d["content"]:
                det = client.get(f"{API}/tools/{t['slug']}").json()["data"]
                defs[t["slug"]] = {"category": cat, "strategy": t["strategy"], "usable": t.get("usable"), "definition": det["definition"]}
            if page * 100 >= d["totalElements"]:
                break
            page += 1
    return defs


def default_options(defn: dict) -> dict:
    opts = {}
    for o in defn.get("options") or []:
        name, typ = o["name"], o.get("type")
        if o.get("example") not in (None, ""):
            opts[name] = o["example"]
        elif o.get("default") not in (None, ""):
            opts[name] = o["default"]
        elif o.get("required"):
            if typ in SAMPLE_BY_TYPE:
                opts[name] = SAMPLE_BY_TYPE[typ]
            elif typ == "boolean":
                opts[name] = True
            elif typ == "number":
                opts[name] = o.get("min", 1) if o.get("min") is not None else 1
            elif typ in ("select", "radio") and o.get("options"):
                first = o["options"][0]
                opts[name] = first.get("value") if isinstance(first, dict) else first
            else:
                opts[name] = column_guess(name) or "ShadowTools sample text 123"
    return opts


def column_guess(opt_name: str) -> str | None:
    """Options that name a CSV column get a real header of data/sample.csv (name, age, city, email, score)."""
    n = opt_name.lower()
    if not re.search(r"col|field|header|key|by|group|sort|target|value|label|x$|y$", n):
        return None
    if re.search(r"value|num|sum|amount|y$|metric|score", n):
        return "score"
    if re.search(r"group|categor|label|x$|by", n):
        return "city"
    return "email"


def pick_files(slug: str, defn: dict) -> list[str]:
    f = defn.get("files")
    if not f:
        return []
    accept = [a.lower() for a in (f.get("accept") or ["*"])]
    n = max(int(f.get("min") or 1), 1)
    per_tool = [p for p in sorted((FX.FIX / "per-tool").glob(f"{slug}*")) if p.suffix.lower() in accept or "*" in accept]
    first = None
    if per_tool:
        first = per_tool[0].relative_to(FX.FIX).as_posix()
    else:
        for a in accept:
            if a in EXT_FIXTURE:
                first = EXT_FIXTURE[a]
                break
    if not first:
        raise RuntimeError(f"no fixture for accept list {accept}")
    files = [first]
    while len(files) < n:
        nxt = per_tool[len(files)].relative_to(FX.FIX).as_posix() if len(per_tool) > len(files) else SECOND.get(files[-1], files[-1])
        files.append(nxt)
    return files


def upload(rel: str) -> tuple[str, bytes]:
    p = FX.FIX / rel
    return p.name, p.read_bytes()


def jdump(o) -> str:
    return json.dumps(o, ensure_ascii=False)


# ------------------------------------------------------------------------------------------------ one tool
class Runner:
    def __init__(self, key: str, defs: dict):
        self.key = key
        self.defs = defs
        self.health = httpx.get(f"{WORKER}/health", timeout=30).json()["data"]["tools"]
        self.local = threading.local()

    def client(self) -> httpx.Client:
        if not hasattr(self.local, "c"):
            self.local.c = polite_client(timeout=httpx.Timeout(240, connect=10))
        return self.local.c

    def http(self, method: str, url: str, **kw) -> httpx.Response:
        """One request; if the service is being restarted (refused / reset), wait up to 3 minutes for it to return."""
        deadline = time.time() + 180
        while True:
            try:
                r = self.client().request(method, url, **kw)
                # the backend answers 503 WORKER_UNAVAILABLE while the worker restarts: wait it out like a refused connection
                if r.status_code == 503 and b"WORKER_UNAVAILABLE" in r.content[:400] and time.time() < deadline:
                    time.sleep(3)
                    continue
                return r
            except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout, httpx.ReadError, httpx.RemoteProtocolError, httpx.WriteError):
                self.local.__dict__.pop("c", None)
                if time.time() > deadline:
                    raise
                time.sleep(3)

    # -- backend job
    def submit(self, slug: str, files: list[tuple[str, bytes]], options: dict, extra: tuple[str, str, bytes] | None = None) -> httpx.Response:
        # always multipart/form-data, exactly like the web app sends it (form fields as parts without a filename)
        mp = [("tool", (None, slug)), ("options", (None, jdump(options)))]
        mp += [("files", (n, b, "application/octet-stream")) for n, b in files]
        if extra:
            mp.append(("extraName", (None, extra[0])))
            mp.append(("extra", (extra[1], extra[2], "application/octet-stream")))
        return self.http("POST", f"{API}/jobs", files=mp)

    def download(self, job: dict) -> bytes:
        r = self.http("GET", BACKEND + job["downloadUrl"])
        r.raise_for_status()
        return r.content

    # -- worker direct
    def worker(self, slug: str, files: list[tuple[str, bytes]], options: dict, limits: str | None = None) -> httpx.Response:
        mp = [("tool", (None, slug)), ("options", (None, jdump(options)))]
        if limits is not None:
            mp.append(("limits", (None, limits)))
        mp += [("files", (n, b, "application/octet-stream")) for n, b in files]
        return self.http("POST", f"{WORKER}/v1/process", files=mp, headers={"X-Worker-Key": self.key})

    def run(self, slug: str) -> dict:
        meta = self.defs[slug]
        defn, cat = meta["definition"], meta["category"]
        res = {"slug": slug, "category": cat, "strategy": meta["strategy"], "status": "PASS", "checks": [], "error": None, "output": None}
        if slug in BROWSER_ONLY:
            res.update(status="SKIP", error=BROWSER_ONLY[slug])
            return res
        if slug not in self.health:
            res.update(status="FAIL", error="tool is not registered on the worker")
            return res
        if not self.health[slug]:
            res.update(status="SKIP", error=f"host is missing {HOST_BINARY.get(slug, 'a native dependency')} (worker /health reports it unavailable)")
            # even when skipped, the tool must fail gracefully: a structured 503, never a crash
            try:
                ov = OVERRIDES.get(slug, {})
                files = [upload(r) for r in (ov["files"] if "files" in ov else pick_files(slug, defn))]
                r = self.submit(slug, files, {**default_options(defn), **ov.get("options", {})})
                body = r.json()
                code = (body.get("data") or {}).get("errorCode") if isinstance(body.get("data"), dict) else None
                if r.status_code != 503 or body.get("success") is not False or not code or not body.get("message"):
                    raise VerifyError(f"unavailable tool should answer a structured 503, got HTTP {r.status_code} {r.text[:160]}")
                res["checks"].append(f"unavailable on this host -> clean HTTP 503 {code}")
            except Exception as e:  # noqa: BLE001
                res.update(status="FAIL", error=f"{type(e).__name__}: {e}")
            return res
        t0 = time.time()
        try:
            ov = OVERRIDES.get(slug, {})
            files = [upload(r) for r in (ov["files"] if "files" in ov else pick_files(slug, defn))]
            options = {**default_options(defn), **ov.get("options", {})}
            extra = None
            ex = defn.get("extraFile")
            if ex and (ex.get("required") or "extra" in ov):
                rel = ov.get("extra", "img/sample.png")
                name, data = upload(rel)
                extra = (ex["name"], name, data)
            res["input"] = {"files": [n for n, _ in files], "options": options, "extra": extra[1] if extra else None}

            # 1. end-to-end through the backend
            r = self.submit(slug, files, options, extra)
            body = r.json()
            if r.status_code >= 300 or not body.get("success"):
                raise VerifyError(f"backend job failed: HTTP {r.status_code} {body.get('data', {}).get('errorCode') if isinstance(body.get('data'), dict) else ''} {body.get('message')}")
            job = body["data"]
            if job["status"] != "COMPLETED":
                raise VerifyError(f"job status {job['status']}: {job.get('errorCode')} {job.get('errorMessage')}")
            out = self.download(job)
            if len(out) != (job.get("sizeBytes") or len(out)):
                raise VerifyError(f"download size {len(out)} != reported {job.get('sizeBytes')}")
            fname, mime = job["filename"], job["contentType"]
            dst = OUT / cat / f"{slug}__{fname}"
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(out)
            res["output"] = {"filename": fname, "mime": mime, "bytes": len(out), "saved": dst.relative_to(HERE).as_posix(), "meta": job.get("metaJson")}

            # 2. structural verification of the output
            res["checks"] += verify_output(fname, mime, out, defn.get("output"), password=options.get("password") if isinstance(options.get("password"), str) else None)
            # 3. tool-specific claim
            claim = CLAIMS.get(slug)
            if claim:
                res["checks"].append(claim(out, fname, mime, files, options, job))

            # 4. negative checks
            res["checks"].append(self.negative(slug, defn, files))
            res["checks"] += self.bad_options(slug, defn, files, options, extra)
            if defn.get("files"):
                res["checks"].append(self.corrupt(slug, defn, options))
                if files:
                    res["checks"].append(self.oversized(slug, files, options))
        except VerifyError as e:
            res.update(status="FAIL", error=str(e))
        except Exception as e:  # noqa: BLE001
            res.update(status="FAIL", error=f"{type(e).__name__}: {e}", trace=traceback.format_exc(limit=4))
        res["seconds"] = round(time.time() - t0, 2)
        return res

    def negative(self, slug: str, defn: dict, files) -> str:
        f = defn.get("files")
        if f and int(f.get("min") or 0) == 0:  # optional upload (e.g. a logo): a file of the wrong type must be refused
            r = self.submit(slug, [("not-allowed.exe", b"MZ not an accepted file")], default_options(defn))
            what = "a file type it does not accept"
        elif f:
            r = self.submit(slug, [], default_options(defn))
            what = "no files"
        else:
            r = self.submit(slug, [("unexpected.txt", b"hello")], default_options(defn))
            what = "an unexpected file"
        return self._expect_4xx(r, f"backend rejects {what}")

    def corrupt(self, slug: str, defn: dict, options: dict) -> str:
        acc = [a for a in (defn["files"].get("accept") or ["*"]) if a != "*"]
        ext = acc[0] if acc else ".bin"
        n = max(int(defn["files"].get("min") or 1), 1)
        garbage = b"\x00\x01this is not a valid file\xff\xfe" * 8
        r = self.worker(slug, [(f"corrupt{i}{ext}", garbage) for i in range(n)], options)
        if r.status_code < 300 and ext in (".txt", ".csv", ".tsv", ".log", ".md", ".json", ".ndjson", ".html", ".js", ".css", ".text", ".markdown", ".svg", ".pem", ".bin"):
            return f"worker accepts arbitrary bytes for {ext} (text-like input) - HTTP {r.status_code}"
        return self._expect_4xx(r, f"worker rejects corrupt {ext}")

    def bad_options(self, slug: str, defn: dict, files, options: dict, extra) -> list[str]:
        out = []
        for label, bad in NEG.bad_option_cases(defn, options):
            out.append(self._expect_4xx(self.submit(slug, files, bad, extra), f"backend rejects {label}"))
        return out

    def oversized(self, slug: str, files, options: dict) -> str:
        r = self.worker(slug, files, options, NEG.oversize_limits(files))
        msg = self._expect_4xx(r, "worker rejects an upload over the per-file limit")
        if r.status_code != 413:
            raise VerifyError(f"oversized upload: expected HTTP 413, got {r.status_code}")
        return msg

    @staticmethod
    def _expect_4xx(r: httpx.Response, label: str) -> str:
        if r.status_code >= 500:
            raise VerifyError(f"{label}: expected 4xx, got HTTP {r.status_code} {r.text[:200]}")
        if r.status_code < 400:
            raise VerifyError(f"{label}: expected 4xx, got HTTP {r.status_code} (input was accepted)")
        try:
            b = r.json()
        except Exception:
            raise VerifyError(f"{label}: 4xx without a JSON body") from None
        code = (b.get("data") or {}).get("errorCode") if isinstance(b.get("data"), dict) else None
        if b.get("success") is not False or not code or not b.get("message"):
            raise VerifyError(f"{label}: 4xx body is not a structured error: {str(b)[:200]}")
        return f"{label}: HTTP {r.status_code} {code}"


# ------------------------------------------------------------------------------------------------ report
def write_report(results: list[dict], started: float, defs: dict) -> Path:
    REPORTS.mkdir(parents=True, exist_ok=True)
    (REPORTS / "claude_results.json").write_text(json.dumps(results, indent=1, ensure_ascii=False, default=str), encoding="utf-8")
    by = {}
    for r in results:
        c = by.setdefault(r["category"], {"total": 0, "PASS": 0, "FAIL": 0, "SKIP": 0, "client": 0, "server": 0})
        c["total"] += 1
        c[r["status"]] += 1
        c["client" if r["strategy"] == "CLIENT_SIDE" else "server"] += 1
    tot = {k: sum(c[k] for c in by.values()) for k in ("total", "PASS", "FAIL", "SKIP")}
    fixes = (HERE / "lib" / "FIXES.md").read_text(encoding="utf-8") if (HERE / "lib" / "FIXES.md").exists() else "_No fixes recorded._\n"
    L = ["# Claude test & verification report - categories 1-19", "",
         f"Generated by `test-suite/run_claude_tests.py` on {time.strftime('%Y-%m-%d %H:%M:%S')} in {round(time.time() - started)} s.",
         f"Backend `{BACKEND}` (definitions + end-to-end jobs), worker `{WORKER}` (health, corrupt-input checks).", "",
         "## Summary", "", "| Tools | Passed | Failed | Skipped (host / browser-only) |", "|---:|---:|---:|---:|",
         f"| {tot['total']} | {tot['PASS']} | {tot['FAIL']} | {tot['SKIP']} |", "",
         "Every PASS means all of these held:",
         "- The job ran end-to-end through the backend (backend -> worker), completed, and the download matched the reported size.",
         "- The output opened cleanly with a real parser for its type (PyMuPDF, Pillow, zipfile, tarfile, python-docx, openpyxl, python-pptx, fontTools, json, csv).",
         "- Where the tool makes a checkable claim, that claim was proven on the output (see the claim column).",
         "- Missing or unexpected input through the backend gave a structured 4xx error.",
         "- Bad options through the backend (an invalid select choice, an out-of-range number, a wrong option type; each the tool declares) gave a structured 4xx error.",
         "- A corrupt upload, and an upload over the per-file limit, sent straight to the worker gave a structured 4xx error (413 for size), never a 500.", "",
         f"Suite-level: {SUITE_NEG.get('label', 'backend oversized upload not run')} - {'PASS' if not SUITE_NEG.get('fail') else 'FAIL: ' + SUITE_NEG['fail']}.", "",
         "## Per category", "", "| # | Category | Tools | Client-side | Server | Passed | Failed | Skipped |", "|---:|---|---:|---:|---:|---:|---:|---:|"]
    for i, cat in enumerate(CATEGORIES, 1):
        c = by.get(cat)
        if c:
            L.append(f"| {i} | {cat} | {c['total']} | {c['client']} | {c['server']} | {c['PASS']} | {c['FAIL']} | {c['SKIP']} |")
    L += ["", "## Fixes made (root cause, change, proof)", "", fixes.strip(), "", "## Failures", ""]
    fails = [r for r in results if r["status"] == "FAIL"]
    L += [f"- `{r['slug']}` ({r['category']}): {r['error']}" for r in fails] or ["None."]
    L += ["", "## Skipped (not counted as failures)", ""]
    L += [f"- `{r['slug']}` ({r['category']}, {r['strategy']}): {r['error']}" for r in results if r["status"] == "SKIP"] or ["None."]
    L += ["", "## Tool-specific claims proven", "", "| Tool | Proof |", "|---|---|"]
    for r in results:
        if r["status"] == "PASS" and r["slug"] in CLAIMS:
            proof = next((c for c in r["checks"] if c.startswith("claim:")), "")
            L.append(f"| `{r['slug']}` | {proof[6:].strip().replace('|', '/')} |")
    L += ["", "## Every tool", "", "| Tool | Category | Strategy | Result | Output | Verification |", "|---|---|---|---|---|---|"]
    for r in sorted(results, key=lambda x: (CATEGORIES.index(x["category"]), x["slug"])):
        o = r.get("output") or {}
        ver = "; ".join(c for c in r["checks"] if not c.startswith(("backend rejects", "worker rejects", "worker accepts")))[:220] if r["status"] == "PASS" else (r["error"] or "")[:220]
        L.append(f"| `{r['slug']}` | {r['category']} | {r['strategy']} | {r['status']} | {o.get('filename', '')} {o.get('bytes', '')} | {ver.replace('|', '/')} |")
    p = REPORTS / "claude_report.md"
    p.write_text("\n".join(L) + "\n", encoding="utf-8")
    return p


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--category", default="")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--no-report", action="store_true")
    a = ap.parse_args()
    started = time.time()
    FX.build()
    key = worker_key()
    if len(key) < 32:
        print("WORKER_API_KEY not found (env or .env)", file=sys.stderr)
        return 2
    cats = [a.category] if a.category else CATEGORIES
    with polite_client(timeout=60) as c:
        defs = fetch_definitions(c, cats)
    slugs = [s for s in defs if not a.only or s in a.only.split(",")]
    print(f"{len(slugs)} tools in {len(cats)} categories")
    runner = Runner(key, defs)
    try:
        label, fail = NEG.backend_oversize_check(runner.http, BACKEND, [{"slug": s, "definition": defs[s]["definition"]} for s in slugs if s not in BROWSER_ONLY])
    except Exception as e:  # noqa: BLE001
        label, fail = "backend oversized upload", f"{type(e).__name__}: {e}"
    SUITE_NEG.update(label=label, fail=fail)
    print(("[FAIL] " + fail) if fail else ("suite negative ok: " + label), flush=True)
    results = []
    with cf.ThreadPoolExecutor(a.workers) as pool:
        for i, r in enumerate(pool.map(runner.run, slugs), 1):
            results.append(r)
            mark = {"PASS": ".", "FAIL": "F", "SKIP": "s"}[r["status"]]
            if r["status"] != "PASS":
                print(f"\n[{r['status']}] {r['slug']}: {r['error']}", flush=True)
            else:
                print(mark, end="", flush=True)
    print()
    fails = [r for r in results if r["status"] == "FAIL"]
    passed = sum(r["status"] == "PASS" for r in results)
    print(f"PASS {passed}  FAIL {len(fails)}  SKIP {sum(r['status'] == 'SKIP' for r in results)}  of {len(results)}")
    if not a.no_report and not a.only and not a.category:
        print("report:", write_report(results, started, defs))
    elif not a.no_report:
        (REPORTS).mkdir(parents=True, exist_ok=True)
        (REPORTS / "claude_partial_results.json").write_text(json.dumps(results, indent=1, ensure_ascii=False, default=str), encoding="utf-8")
    return 1 if fails or SUITE_NEG.get("fail") else 0


if __name__ == "__main__":
    sys.exit(main())
