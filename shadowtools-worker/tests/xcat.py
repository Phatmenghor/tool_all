"""Shared test generator for the kit-based categories (15-31): registry, static safety, catalog parity, defaults, select values, number edges, file validation."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from app.errors import ToolError
from app.tools import NO_FILE_TOOLS, REGISTRY, xkit
from app.validation import Limits

LIM = Limits(max_file_bytes=20 * 1024 * 1024, max_pages=100, max_output_bytes=100 * 1024 * 1024)
FORBIDDEN = re.compile(r"\b(requests|httpx|urllib\.request|http\.client|socket|ftplib|smtplib|telnetlib|openai|anthropic|onnxruntime)\b|shell\s*=\s*True")
TOOLS_DIR = Path(__file__).resolve().parents[1] / "app" / "tools"
CATALOGS = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog"
KHMER = re.compile("[ក-៿]")


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, opts, LIM)


def jcall(slug, files=(), **opts) -> dict:
    res = call(slug, files, **opts)
    assert res.mime == "application/json" and res.filename == f"{slug}.json", (res.mime, res.filename)
    return json.loads(res.data)


def fails(slug, code, files=(), **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    assert e.value.status == 422
    return e.value


def base_options(meta) -> dict:
    base = {}
    for o in meta["options"]:
        if o.get("example") not in (None, ""):
            base[o["name"]] = o["example"]
        elif o.get("default") not in (None, ""):
            base[o["name"]] = o["default"]
    return base


def install(ns: dict, cat: str, prefix: str, category_code: str, cat_slug: str, count: int, modules: tuple[str, ...], samples: dict, *, tolerate_edges: bool = True,
            skip_defaults: frozenset = frozenset(), lenient_files: frozenset = frozenset(), outputs: dict | None = None):
    """Adds the generic tests to the test module's namespace. `samples[slug]` is a list of (name, bytes) (or a callable returning one) for every upload tool."""
    metas = xkit.by_cat(cat)
    slugs = [m["slug"] for m in metas]
    catalog_path = CATALOGS / f"{cat_slug}.json"

    def files_for(m):
        s = samples.get(m["slug"], [])
        return s() if callable(s) else list(s)

    def t_registry():
        assert len(slugs) == count and len(set(slugs)) == count
        for m in metas:
            assert m["slug"] in REGISTRY
            assert (m["slug"] in NO_FILE_TOOLS) == (m["files"] is None), m["slug"]
            assert m["en"] and m["kh"] and KHMER.search(m["kh"]) and m["den"] and KHMER.search(m["dkh"]), m["slug"]
            assert len(m["den"]) <= 300, m["slug"]

    def t_static_safety():
        for mod in modules:
            src = (TOOLS_DIR / f"{mod}.py").read_text(encoding="utf-8")
            assert not FORBIDDEN.search(src), (mod, FORBIDDEN.search(src).group(0))

    def t_defaults():
        for m in metas:
            if m["slug"] in skip_defaults:
                continue
            res = REGISTRY[m["slug"]].fn(files_for(m), None, base_options(m), LIM)
            assert res.data and res.filename and res.mime, m["slug"]
            if outputs and m["slug"] in outputs:
                assert outputs[m["slug"]](res), (m["slug"], res.mime, res.filename)

    def t_selects():
        for m in metas:
            if m["slug"] in skip_defaults:
                continue
            base, fl = base_options(m), files_for(m)
            for o in m["options"]:
                if o["type"] != "select":
                    continue
                for c in o["options"]:
                    try:
                        assert REGISTRY[m["slug"]].fn(fl, None, {**base, o["name"]: c["value"]}, LIM).data
                    except ToolError as e:
                        assert e.status == 422, (m["slug"], o["name"], c, e.message)

    def t_edges():
        for m in metas:
            if m["slug"] in skip_defaults:
                continue
            base, fl = base_options(m), files_for(m)
            for o in m["options"]:
                if o["type"] != "number":
                    continue
                for edge in (o["min"], o["max"]):
                    try:
                        REGISTRY[m["slug"]].fn(fl, None, {**base, o["name"]: edge}, LIM)
                    except ToolError as e:
                        assert e.status == 422 and tolerate_edges, (m["slug"], o["name"], edge, e.message)
                for bad, code in (("abc", "INVALID_NUMBER"), (o["max"] * 10 + 1000, "INVALID_RANGE")):
                    with pytest.raises(ToolError) as e:
                        REGISTRY[m["slug"]].fn(fl, None, {**base, o["name"]: bad}, LIM)
                    assert e.value.code == code and e.value.status == 422, (m["slug"], o["name"], bad)

    def t_bad_select():
        for m in metas:
            for o in m["options"]:
                if o["type"] == "select":
                    with pytest.raises(ToolError) as e:
                        REGISTRY[m["slug"]].fn(files_for(m), None, {**base_options(m), o["name"]: "no-such-value"}, LIM)
                    assert e.value.code == "INVALID_OPTION" and e.value.status == 422
                    break

    def t_files():
        for m in metas:
            f = m["files"]
            if f is None:
                with pytest.raises(ToolError) as e:
                    REGISTRY[m["slug"]].fn([("a.txt", b"x")], None, base_options(m), LIM)
                assert e.value.status == 422
                continue
            ext = f["accept"][0]
            if f["min"] > 0:
                with pytest.raises(ToolError) as e:
                    REGISTRY[m["slug"]].fn([], None, base_options(m), LIM)
                assert e.value.code == "WRONG_FILE_COUNT" and e.value.status == 422
            if m["slug"] in lenient_files:
                with pytest.raises(ToolError) as e:
                    REGISTRY[m["slug"]].fn([("a.exe", b"MZ" + b"\0" * 40)] * max(1, f["min"]), None, base_options(m), LIM)
                assert e.value.status == 422 and e.value.code == "UNSUPPORTED_TYPE"
                continue
            with pytest.raises(ToolError) as e:
                REGISTRY[m["slug"]].fn([("a" + ext, b"this is not a real file at all, just text")] * f["min"], None, base_options(m), LIM)
            assert e.value.status == 422 and (e.value.code.startswith("INVALID_") or e.value.code in ("UNSUPPORTED_TYPE", "EMPTY_INPUT", "NOT_A_VAULT", "NO_DATA", "NO_ROWS", "NO_VALID_ROWS")), (m["slug"], e.value.code)
            with pytest.raises(ToolError) as e:
                REGISTRY[m["slug"]].fn([("a.exe", b"MZ" + b"\0" * 40)] * f["min"], None, base_options(m), LIM)
            assert e.value.status == 422 and e.value.code == "UNSUPPORTED_TYPE"

    def _cat():
        return json.loads(catalog_path.read_text(encoding="utf-8"))

    need_cat = pytest.mark.skipif(not catalog_path.exists(), reason="backend catalog not present")

    @need_cat
    def t_catalog_matches():
        tools = _cat()
        assert [t["slug"] for t in tools] == slugs and len(tools) == count
        for t, m in zip(tools, metas):
            expected_strategy = "SERVER_PYTHON" if (category_code in ("cat_audio", "cat_video") or t["slug"] == "animated-webp-maker") else "CLIENT_SIDE"
            assert t["status"] == "READY" and t["categoryCode"] == category_code and t["strategy"] == expected_strategy and t["engineCode"] == t["slug"]
            assert KHMER.search(t["khName"]) and KHMER.search(t["khShortDesc"]) and t["name"] and t["shortDescription"] and len(t["limitations"]) > 20
            assert t["definition"]["output"] == m["output"] and t["definition"]["options"] == m["options"]
            if m["files"] is None:
                assert t["definition"]["files"] is None
            else:
                assert t["definition"]["files"] == {"label": m["files"]["label"], "accept": m["files"]["accept"], "min": m["files"]["min"], "max": m["files"]["max"]}
        assert len({t["code"] for t in tools}) == count and all(t["code"].startswith(prefix + "_") for t in tools)

    @need_cat
    def t_catalog_rules():
        for t in _cat():
            names = [o["name"] for o in t["definition"]["options"]]
            assert len(names) == len(set(names))
            for o in t["definition"]["options"]:
                assert o["type"] in ("text", "textarea", "number", "select", "boolean")
                if o["type"] == "number":
                    assert o["min"] <= o["default"] <= o["max"], (t["slug"], o["name"])
                if o["type"] == "select":
                    assert len(o["options"]) > 1 and o["default"] in [c["value"] for c in o["options"]], (t["slug"], o["name"])
                if o["type"] in ("text", "textarea"):
                    assert o.get("placeholder") or o.get("default") not in (None, "") or o.get("example") not in (None, ""), (t["slug"], o["name"])

    for fn in (t_registry, t_static_safety, t_defaults, t_selects, t_edges, t_bad_select, t_files, t_catalog_matches, t_catalog_rules):
        fn.__name__ = fn.__name__.replace("t_", f"test_{prefix}_", 1)
        ns[fn.__name__] = fn
    return slugs
