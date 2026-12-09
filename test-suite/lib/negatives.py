"""Negative checks shared by run_claude_tests.py and run_gemini_tests.py.

Every check expects a clean structured 4xx ({"success": false, "message": ..., "data": {"errorCode": ...}}), never a
500 and never an accepted job:
  * bad options (per tool, through the backend job API): an invalid select choice, an out-of-range number and a
    wrong option type, each sent alone with otherwise valid files and options;
  * oversized upload (per tool, straight to the worker): the worker is given a per-file limit one byte below the
    real fixture, exactly as the backend passes the plan's limit, and must refuse with 413 before processing;
  * oversized upload (once per suite, through the backend): a real file one MB over the public per-file limit.
"""
from __future__ import annotations

import json

BAD_CHOICE = "__not-a-listed-choice__"


def bad_option_cases(defn: dict, options: dict) -> list[tuple[str, dict]]:
    """(label, options) pairs, at most one per kind: invalid choice, out of range, wrong type."""
    specs = defn.get("options") or []
    cases: list[tuple[str, dict]] = []
    sel = next((o for o in specs if o.get("type") == "select" and o.get("options")), None)
    if sel:
        cases.append((f"invalid choice {sel['name']}={BAD_CHOICE!r}", {**options, sel["name"]: BAD_CHOICE}))
    num = next((o for o in specs if o.get("type") == "number" and isinstance(o.get("max"), (int, float))), None) \
        or next((o for o in specs if o.get("type") == "number" and isinstance(o.get("min"), (int, float))), None)
    if num:
        v = num["max"] + max(1000, abs(num["max"]) * 10) if isinstance(num.get("max"), (int, float)) else num["min"] - max(1000, abs(num["min"]) * 10)
        cases.append((f"out-of-range {num['name']}={v}", {**options, num["name"]: v}))
    wrong = next((o for o in specs if o.get("type") == "number"), None)
    if wrong:
        cases.append((f"wrong type {wrong['name']}='not-a-number'", {**options, wrong["name"]: "not-a-number"}))
    else:
        b = next((o for o in specs if o.get("type") == "boolean"), None)
        if b:
            cases.append((f"wrong type {b['name']}='maybe'", {**options, b["name"]: "maybe"}))
    return cases


def structured_4xx(r, label: str) -> str | None:
    """None when r is a structured 4xx error, else a description of what is wrong."""
    if r.status_code >= 500:
        return f"{label}: expected a 4xx, got HTTP {r.status_code} {r.text[:200]}"
    if r.status_code < 400:
        return f"{label}: expected a 4xx, got HTTP {r.status_code} (the input was accepted)"
    try:
        b = r.json()
    except Exception:
        return f"{label}: HTTP {r.status_code} without a JSON body"
    code = (b.get("data") or {}).get("errorCode") if isinstance(b.get("data"), dict) else None
    if b.get("success") is not False or not code or not b.get("message"):
        return f"{label}: HTTP {r.status_code} body is not a structured error: {str(b)[:200]}"
    return None


def error_code(r) -> str:
    try:
        return (r.json().get("data") or {}).get("errorCode") or ""
    except Exception:
        return ""


def oversize_limits(files: list[tuple[str, bytes]]) -> str:
    """Worker `limits` form value that makes the smallest real upload one byte too large."""
    smallest = min(len(b) for _, b in files)
    return json.dumps({"maxFileBytes": max(0, smallest - 1)})


def backend_oversize_check(http, backend: str, tools: list[dict]) -> tuple[str, str | None]:
    """One real over-limit upload through the backend. `http(method, url, **kw)` sends the request; `tools` are
    (slug, definition) dicts of tools that take files. Returns (label, failure-or-None)."""
    lim = http("GET", f"{backend}/api/v1/public/limits").json()["data"]
    mb = int(lim["maxFileMb"])
    def need(t: dict) -> int:
        return int(((t["definition"].get("files") or {}).get("min")) or 0)
    cand = next((t for t in tools if need(t) == 1), None) or next((t for t in tools if need(t) >= 1), None)
    if cand is None:
        return "backend oversized upload", None
    acc = [a for a in (cand["definition"]["files"].get("accept") or []) if a != "*"]
    ext = acc[0] if acc else ".bin"
    body = b"%PDF-1.4\n" + b"0" * ((mb + 1) * 1024 * 1024)
    label = f"backend refuses a {mb + 1} MB upload to {cand['slug']} (limit {mb} MB)"
    # the tool's minimum file count, so only the size rule can refuse it; the first file is the oversized one
    mp = [("tool", (None, cand["slug"])), ("options", (None, "{}")), ("files", (f"big{ext}", body, "application/octet-stream"))]
    mp += [("files", (f"small{i}{ext}", b"%PDF-1.4\n", "application/octet-stream")) for i in range(1, need(cand))]
    r = http("POST", f"{backend}/api/v1/public/jobs", files=mp)
    fail = structured_4xx(r, label)
    if not fail and r.status_code != 413:
        fail = f"{label}: expected HTTP 413, got {r.status_code} {error_code(r)}"
    return f"{label}: HTTP {r.status_code} {error_code(r)}", fail
