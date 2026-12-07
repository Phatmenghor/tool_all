"""Export golden answers from the Python worker engines for the browser (CLIENT_SIDE) ports.

Usage (from shadowtools-worker/):
    python scripts/export_client_golden.py <cases.json> <out.json>          # explicit cases: [[slug, options], ...]
    python scripts/export_client_golden.py --category <catalog.json> <out.json> [--extra <extra-cases.json>]

With --category, one case per tool is built automatically from the catalog (every option's `default`, or its `example`
when there is no default), followed by any hand-written extra cases. File-taking tools are skipped (they get their own
fixtures). Every case is run twice: when the two answers differ (random or clock-based output) the case is marked
`"volatile": true` and the frontend test only compares the shape (same keys / no error), not the values.

Answer forms:  {"ok": <json report>} | {"text": "...", "filename": ..., "mime": ...} | {"binary": {"mime", "filename"}} |
               {"error": {"code", "message"}}"""
from __future__ import annotations

import base64
import datetime as dt
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.errors import ToolError  # noqa: E402
from app.tools import REGISTRY  # noqa: E402
from app.validation import Limits  # noqa: E402

LIM = Limits(max_file_bytes=50 * 1024 * 1024, max_pages=500, max_output_bytes=200 * 1024 * 1024)
TEXT_MIMES = ("text/", "application/json", "application/xml", "application/sql", "application/yaml", "application/toml", "application/x-pem-file",
              "application/x-ndjson", "application/geo+json", "application/gpx+xml", "application/vnd.google-earth.kml+xml",
              "image/svg+xml", "text/calendar", "text/vcard")


def _decode_files(files_spec: list | None) -> list[tuple[str, bytes]]:
    out = []
    for f in files_spec or []:
        if "base64" in f:
            out.append((f["name"], base64.b64decode(f["base64"])))
        else:
            out.append((f["name"], f.get("text", "").encode("utf-8")))
    return out


def answer(slug: str, opts: dict, files_spec: list | None = None) -> dict:
    try:
        res = REGISTRY[slug].fn(_decode_files(files_spec), None, opts, LIM)
    except ToolError as e:
        return {"error": {"code": e.code, "message": e.message}}
    mime = (res.mime or "").split(";")[0]
    if mime == "application/json" and res.filename == f"{slug}.json":
        return {"ok": json.loads(res.data)}
    if mime.startswith(TEXT_MIMES) or any(mime.startswith(m) for m in TEXT_MIMES):
        try:
            return {"text": res.data.decode("utf-8"), "filename": res.filename, "mime": mime, "meta": json.loads(json.dumps(res.meta or {}, default=str))}
        except UnicodeDecodeError:
            pass
    return {"binary": {"mime": mime, "filename": res.filename}}


def catalog_cases(catalog: Path) -> list:
    tools = json.loads(catalog.read_text(encoding="utf-8"))
    cases = []
    for t in tools:
        d = t.get("definition") or {}
        if (d.get("files") or {}).get("min", 0) > 0:
            continue
        opts = {}
        for o in d.get("options") or []:
            if o.get("default") is not None:
                opts[o["name"]] = o["default"]
            elif o.get("example") is not None:
                opts[o["name"]] = o["example"]
        cases.append([t["slug"], opts])
    return cases


def main(argv: list[str]) -> None:
    extra = None
    if "--extra" in argv:
        i = argv.index("--extra")
        extra = Path(argv[i + 1])
        argv = argv[:i] + argv[i + 2:]
    if argv[0] == "--category":
        cases = catalog_cases(Path(argv[1]))
        out_path = argv[2]
    else:
        cases = json.loads(Path(argv[0]).read_text(encoding="utf-8"))
        out_path = argv[1]
    if extra and extra.exists():
        cases += json.loads(extra.read_text(encoding="utf-8"))
    out = []
    for item in cases:
        slug, opts = item[0], item[1]
        files_spec = item[2] if len(item) > 2 else None
        a = answer(slug, opts, files_spec)
        b = answer(slug, opts, files_spec)
        row = {"slug": slug, "options": opts, **({"files": files_spec} if files_spec else {}), **a}
        if a != b:
            row["volatile"] = True
        out.append(row)
    doc = ({"category": Path(argv[1]).stem, "generatedAt": dt.datetime.now().astimezone().isoformat(), "cases": out}
           if argv[0] == "--category" else out)
    Path(out_path).write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    vol = sum(1 for r in out if r.get("volatile"))
    err = sum(1 for r in out if "error" in r)
    print(f"wrote {len(out)} golden answers ({err} errors, {vol} volatile) to {out_path}")


if __name__ == "__main__":
    main(sys.argv[1:])
