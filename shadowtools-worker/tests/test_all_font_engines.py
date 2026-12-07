"""Real-input tests for the 22 Font & Typography Tools: known-answer maths, CSS output, uploaded-font checks (inspect, convert, subset, encode),
PNG output, 422 error codes, and catalog parity. Upload tests use system fonts and are skipped when none is installed."""
from __future__ import annotations

import ast
import base64
import io
import json
import re
from pathlib import Path

import pytest

from app.errors import ToolError
from app.tools import FONT_FILE_TOOLS, FONT_TOOLS, NO_FILE_TOOLS, REGISTRY
from app.validation import Limits

LIM = Limits(max_file_bytes=20 * 1024 * 1024, max_pages=100, max_output_bytes=50 * 1024 * 1024)
SLUGS = [
    "font-pairing-recommender", "font-specimen-waterfall-generator", "font-glyph-sheet-generator", "typography-scale-generator",
    "fluid-typography-clamp-calculator", "line-height-measure-calculator", "variable-font-css-previewer",
    "css-font-face-rule-generator", "system-font-stack-generator", "google-fonts-import-snippet-generator", "css-text-shadow-stroke-generator",
    "css-gradient-text-effects-generator", "opentype-feature-settings-builder", "font-unicode-range-generator",
    "font-metadata-license-inspector", "font-metrics-baseline-analyzer", "font-glyph-unicode-coverage-checker", "font-file-converter", "font-subsetter",
    "font-base64-data-uri-encoder", "font-size-contrast-readability-checker", "kerning-tracking-letter-spacing-calculator"]
FILE_SLUGS = {"font-specimen-waterfall-generator", "font-glyph-sheet-generator", "font-metadata-license-inspector", "font-metrics-baseline-analyzer",
              "font-glyph-unicode-coverage-checker", "font-file-converter", "font-subsetter", "font-base64-data-uri-encoder"}
FONT_DIRS = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/lato/Lato-Regular.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/System/Library/Fonts/Supplemental/Verdana.ttf",
]
TTF_PATH = next((p for p in FONT_DIRS if Path(p).exists()), None)
need_font = pytest.mark.skipif(TTF_PATH is None, reason="no system TrueType font installed")


@pytest.fixture(scope="module")
def ttf() -> bytes:
    return Path(TTF_PATH).read_bytes()


def run(slug, fl=(), **opts) -> dict:
    res = REGISTRY[slug].fn(list(fl), None, opts, LIM)
    assert res.mime == "application/json" and res.filename == f"{slug}.json"
    return json.loads(res.data)


def raw(slug, fl=(), **opts):
    return REGISTRY[slug].fn(list(fl), None, opts, LIM)


def fails(slug, code, fl=(), **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        raw(slug, fl, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    assert e.value.status == 422
    return e.value


def test_registry_has_all_22_font_tools():
    assert len(REGISTRY) == 956 and FONT_TOOLS == set(SLUGS) and len(SLUGS) == 22
    assert FONT_FILE_TOOLS == FILE_SLUGS and len(FONT_FILE_TOOLS) == 8
    assert all(s in NO_FILE_TOOLS for s in SLUGS if s not in FILE_SLUGS)
    assert not (FILE_SLUGS & NO_FILE_TOOLS)


def test_existing_unit_converter_is_not_duplicated():
    assert "css-typography-unit-converter" in REGISTRY and "css-typography-unit-converter" not in FONT_TOOLS


def test_modules_only_use_allowed_libraries():
    root = Path(__file__).resolve().parents[1] / "app" / "tools"
    allowed = {"__future__", "base64", "dataclasses", "functools", "io", "json", "logging", "math", "re", "typing", "unicodedata", "urllib", "struct", "zlib", "fontTools", "PIL", "random"}
    for m in ("font_common", "font_math", "font_css", "font_files", "font_preview"):
        tree = ast.parse((root / f"{m}.py").read_text(encoding="utf-8"))
        for n in ast.walk(tree):
            if isinstance(n, ast.Import):
                assert all(a.name.split(".")[0] in allowed for a in n.names), (m, [a.name for a in n.names])
            if isinstance(n, ast.ImportFrom) and n.level == 0:
                assert (n.module or "").split(".")[0] in allowed, (m, n.module)
    for m in ("font_common", "font_math", "font_css", "font_files", "font_preview"):
        text = (root / f"{m}.py").read_text(encoding="utf-8")
        assert not re.search(r"\b(requests|httpx|socket|subprocess|openai|anthropic)\b", text)


# ------------------------------------------------------------------------------------------------------------------ known answers (no file)
def test_fluid_clamp_known_answer():
    d = run("fluid-typography-clamp-calculator", sizes="body 16 24")
    assert d["answer"] == "clamp(1rem, 0.8333rem + 0.8333vw, 1.5rem)"


def test_fluid_clamp_rejects_reversed_viewports_and_sizes():
    fails("fluid-typography-clamp-calculator", "INVALID_RANGE", sizes="body 16 24", min_viewport=1000, max_viewport=500)
    fails("fluid-typography-clamp-calculator", "INVALID_RANGE", sizes="body sixteen 24")


def test_type_scale_major_third():
    d = run("typography-scale-generator", base=16, ratio="major-third")
    px = {r["step"]: r["px"] for r in d["scale"]}
    assert px[0] == 16 and px[2] == 25 and px[-2] == 10.24 and px[6] == 61.04
    assert "--text-base: 1rem" in d["cssVariables"]


def test_type_scale_custom_ratio_and_bad_option():
    d = run("typography-scale-generator", base=10, ratio="custom", custom_ratio=2, steps_up=2, steps_down=0)
    assert [r["px"] for r in d["scale"]] == [10, 20, 40]
    fails("typography-scale-generator", "INVALID_OPTION", ratio="nonsense")


def test_tracking_50_is_005em():
    d = run("kerning-tracking-letter-spacing-calculator", **{"from": "tracking"}, value=50, font_size=16)
    assert d["em"] == 0.05 and d["figmaPercent"] == "5%" and d["pixelsAtThisSize"] == 0.8
    px = run("kerning-tracking-letter-spacing-calculator", **{"from": "px"}, value=1.6, font_size=16)
    assert px["em"] == 0.1


def test_contrast_black_on_white_is_21():
    d = run("font-size-contrast-readability-checker", text_color="#000", background="#FFF")
    assert d["contrastRatio"] == 21.0 and d["answer"].startswith("21.00:1")


def test_contrast_large_text_threshold_and_bad_color():
    small = run("font-size-contrast-readability-checker", font_size=16, text_color="#777777", background="#FFFFFF")
    large = run("font-size-contrast-readability-checker", font_size=32, text_color="#777777", background="#FFFFFF")
    assert small["textClass"] != large["textClass"]
    fails("font-size-contrast-readability-checker", "INVALID_COLOR", text_color="not-a-color")


def test_line_height_measure_defaults():
    d = run("line-height-measure-calculator", font_size=16)
    assert "1.55" in json.dumps(d)


def test_variable_font_css():
    d = run("variable-font-css-previewer", axes="wght 650\nwdth 87.5\nslnt -8")
    assert '"wght" 650, "wdth" 87.5, "slnt" -8' in d["answer"]
    assert "oblique 8deg" in json.dumps(d)
    fails("variable-font-css-previewer", "INVALID_RANGE", axes="wght 5000")


def test_pairing_recommender_filters_language():
    d = run("font-pairing-recommender", language="khmer", count=3)
    assert 1 <= len(d["pairings"]) <= 3 and "<link" in d["htmlHead"]
    assert len(run("font-pairing-recommender", count=12)["pairings"]) == 12


def test_font_face_generator_orders_formats_and_checks_urls():
    d = run("css-font-face-rule-generator", family="Inter", files="400 /f/Inter.woff\n400 /f/Inter.woff2\n700 /f/Inter-Bold.woff2")
    css = d["fontFaceCss"]
    assert css.count("@font-face") == 2 and d["rules"] == 2 and css.index("woff2") < css.index("format(\"woff\")")
    assert "font-display: swap" in css
    fails("css-font-face-rule-generator", "INVALID_URL", family="Inter", files="400 javascript:alert(1).woff2")
    fails("css-font-face-rule-generator", "INVALID_URL", family="Inter", files="400 /f/Inter.exe")
    fails("css-font-face-rule-generator", "INVALID_FONT_NAME", family="Bad'; } body{", files="400 /f/a.woff2")
    fails("css-font-face-rule-generator", "INVALID_RANGE", family="Inter", files="400 /f/a.woff2", unicode_range="nope")


def test_system_font_stack():
    d = run("system-font-stack-generator", category="khmer")
    assert "Khmer" in json.dumps(d)
    assert "Inter" in json.dumps(run("system-font-stack-generator", custom_first="Inter"))


def test_google_fonts_snippet_is_text_only():
    d = run("google-fonts-import-snippet-generator", fonts="Inter: 400,700\nPlayfair Display: 400,400i\nOpen Sans: 300..800")
    blob = json.dumps(d)
    assert "fonts.googleapis.com/css2" in blob and "family=Inter:wght@400;700" in blob and "Playfair+Display" in blob and "next/font/google" in blob
    fails("google-fonts-import-snippet-generator", "INVALID_FONT_NAME", fonts="Bad<script>: 400")


def test_text_shadow_css_and_png():
    d = run("css-text-shadow-stroke-generator", preset="neon")
    assert "text-shadow" in json.dumps(d)
    res = raw("css-text-shadow-stroke-generator", preset="soft", format="png")
    assert res.mime == "image/png" and res.data[:8] == b"\x89PNG\r\n\x1a\n"
    fails("css-text-shadow-stroke-generator", "INVALID_COLOR", preset="custom", layers="1 1 2 nope")


def test_gradient_text_and_features_and_unicode_range():
    g = run("css-gradient-text-effects-generator", colors="#FF512F\n#DD2476")
    assert "background-clip: text" in json.dumps(g) and "linear-gradient" in json.dumps(g)
    fails("css-gradient-text-effects-generator", "EMPTY_LIST", colors="#FF0000")
    f = run("opentype-feature-settings-builder", features="liga, smcp, tnum, ss01 off")
    assert '"liga" 1' in json.dumps(f).replace("\\\"", '"') and "ss01" in json.dumps(f)
    r = run("font-unicode-range-generator", text="ABC abc", presets="khmer")
    assert "U+1780" in json.dumps(r) and "U+41-43" in json.dumps(r).upper().replace("U+0041-0043", "U+41-43")
    fails("font-unicode-range-generator", "EMPTY_LIST", text="", presets="")


# ------------------------------------------------------------------------------------------------------------------ uploaded fonts
@need_font
def test_metrics_of_dejavu_or_any_font(ttf):
    d = run("font-metrics-baseline-analyzer", [("a.ttf", ttf)])
    assert d["unitsPerEm"] > 0 and d["ascender"] > 0 > d["descender"] and d["capHeight"] > 0 and d["xHeight"] > 0
    if Path(TTF_PATH).name == "DejaVuSans.ttf":
        assert (d["unitsPerEm"], d["ascender"], d["descender"]) == (2048, 1901, -483)


@need_font
def test_metadata_report(ttf):
    d = run("font-metadata-license-inspector", [("a.ttf", ttf)])
    assert d["family"] and d["glyphs"] > 100 and d["variableFont"] in (False, "No") and d["embeddingPermission"]


@need_font
def test_coverage_checker_counts_missing_characters(ttf):
    d = run("font-glyph-unicode-coverage-checker", [("a.ttf", ttf)], text="Hello ។\U0001F9FF")
    assert d["checkedCharacters"] >= 6 and d["missingCount"] >= 1 and d["blockTable"]


@need_font
def test_woff_conversion_keeps_the_cmap_and_shrinks(ttf):
    from fontTools.ttLib import TTFont
    res = raw("font-file-converter", [("a.ttf", ttf)], target="woff")
    assert res.data[:4] == b"wOFF" and res.filename.endswith(".woff") and len(res.data) < len(ttf)
    a, b = TTFont(io.BytesIO(ttf)), TTFont(io.BytesIO(res.data))
    assert len(a.getBestCmap()) == len(b.getBestCmap())
    back = raw("font-file-converter", [("a.woff", res.data)], target="ttf")
    assert back.data[:4] in (b"\x00\x01\x00\x00", b"true") and len(TTFont(io.BytesIO(back.data)).getBestCmap()) == len(a.getBestCmap())


@need_font
def test_ttf_to_otf_round_trip_keeps_cmap_and_renders():
    from fontTools.ttLib import TTFont
    from PIL import ImageFont
    small = raw("font-subsetter", [("a.ttf", Path(TTF_PATH).read_bytes())], text="Hello World").data
    otf = raw("font-file-converter", [("s.ttf", small)], target="otf")
    assert otf.data[:4] == b"OTTO"
    assert len(TTFont(io.BytesIO(otf.data)).getBestCmap()) == len(TTFont(io.BytesIO(small)).getBestCmap())
    assert ImageFont.truetype(io.BytesIO(otf.data), 24).getbbox("Hello")[2] > 10
    back = raw("font-file-converter", [("s.otf", otf.data)], target="ttf")
    assert back.data[:4] in (b"\x00\x01\x00\x00", b"true")


@need_font
def test_converter_refuses_same_format(ttf):
    fails("font-file-converter", "INVALID_OPTION", [("a.ttf", ttf)], target="ttf")


@need_font
def test_subsetter_hello_world(ttf):
    res = raw("font-subsetter", [("a.ttf", ttf)], text="Hello World")
    m = res.meta
    assert m["glyphsAfter"] <= 12 and m["newBytes"] < m["originalBytes"] / 5 and m["savedPercent"] > 80
    from fontTools.ttLib import TTFont
    cmap = TTFont(io.BytesIO(res.data)).getBestCmap()
    assert set(cmap) >= set(map(ord, "Helo Wrd")) and ord("Z") not in cmap
    assert raw("font-subsetter", [("a.ttf", ttf)], text="Hi", output="woff").data[:4] == b"wOFF"
    assert raw("font-subsetter", [("a.ttf", ttf)], presets="digits").meta["glyphsAfter"] >= 10


@need_font
def test_subsetter_needs_a_selection(ttf):
    fails("font-subsetter", "INVALID_SELECTION", [("a.ttf", ttf)])
    fails("font-subsetter", "INVALID_RANGE", [("a.ttf", ttf)], unicodes="zzz")


@need_font
def test_base64_encoder_round_trip(ttf):
    small = raw("font-subsetter", [("a.ttf", ttf)], text="Hello").data
    res = raw("font-base64-data-uri-encoder", [("a.ttf", small)], family="My Font", weight=700, style="italic")
    css = res.data.decode()
    assert res.filename.endswith(".css") and "@font-face" in css and "font-weight: 700" in css and "font-style: italic" in css and "data:font/ttf;base64," in css
    payload = re.search(r"base64,([A-Za-z0-9+/=]+)", css).group(1)
    assert base64.b64decode(payload) == small and "sizeIncrease" in res.meta
    fails("font-base64-data-uri-encoder", "FILE_TOO_LARGE", [("big.ttf", ttf + b"\0" * (3 * 1024 * 1024))])


@need_font
def test_specimen_and_glyph_sheet_are_pngs(ttf):
    from PIL import Image
    spec = raw("font-specimen-waterfall-generator", [("a.ttf", ttf)], sizes="12, 24, 48", width=800)
    assert spec.mime == "image/png" and Image.open(io.BytesIO(spec.data)).width == 800
    sheet = raw("font-glyph-sheet-generator", [("a.ttf", ttf)], range="U+0041-005A", columns=8, max_glyphs=24)
    assert sheet.mime == "image/png" and Image.open(io.BytesIO(sheet.data)).width > 100
    fails("font-specimen-waterfall-generator", "INVALID_COLOR", [("a.ttf", ttf)], text_color="zzz")
    fails("font-glyph-sheet-generator", "INVALID_RANGE", [("a.ttf", ttf)], range="U+9999999-1")


# ------------------------------------------------------------------------------------------------------------------ bad files and file counts
@pytest.mark.parametrize("slug", sorted(FILE_SLUGS))
def test_upload_tools_reject_bad_input(slug):
    fails(slug, "WRONG_FILE_COUNT", [])
    keep = {"text": "a"} if slug == "font-subsetter" else {}
    fails(slug, "INVALID_FONT", [("a.ttf", b"this is not a font at all")], **keep)
    fails(slug, "INVALID_FONT", [("a.otf", b"\x00\x01\x00\x00" + b"\x00" * 40)], **keep)
    fails(slug, "UNSUPPORTED_TYPE", [("a.woff2", b"wOF2" + b"\x00" * 60)])
    fails(slug, "UNSUPPORTED_TYPE", [("a.ttc", b"ttcf" + b"\x00" * 60)])


@need_font
def test_wrong_extension_and_two_files_are_refused(ttf):
    with pytest.raises(ToolError) as e:
        raw("font-metrics-baseline-analyzer", [("a.pdf", ttf)])
    assert e.value.status == 422
    fails("font-metrics-baseline-analyzer", "WRONG_FILE_COUNT", [("a.ttf", ttf), ("b.ttf", ttf)])


def test_no_file_tools_refuse_files():
    with pytest.raises(ToolError) as e:
        raw("typography-scale-generator", [("a.txt", b"x")])
    assert e.value.status == 422


def test_http_errors_are_422_with_the_error_code(call):
    r = call("font-size-contrast-readability-checker", options={"text_color": "nope"})
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "INVALID_COLOR"
    r = call("font-metrics-baseline-analyzer", files=[("a.ttf", b"garbage")])
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "INVALID_FONT"
    assert call("typography-scale-generator", options={"base": 16}).status_code == 200
    r = call("typography-scale-generator", files=[("a.txt", b"x")])
    assert r.status_code in (400, 422)


@need_font
def test_http_upload_returns_binary_font(call, ttf):
    r = call("font-file-converter", files=[("a.ttf", ttf)], options={"target": "woff"})
    assert r.status_code == 200 and r.content[:4] == b"wOFF"


# ------------------------------------------------------------------------------------------------------------------ catalog parity
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "font-typography-tools.json"
need_cat = pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")
OUTPUTS = {"font-specimen-waterfall-generator": "png", "font-glyph-sheet-generator": "png", "css-text-shadow-stroke-generator": "json|png",
           "font-file-converter": "ttf|otf|woff", "font-subsetter": "ttf|otf|woff", "font-base64-data-uri-encoder": "css"}


def _catalog():
    return json.loads(CATALOG.read_text(encoding="utf-8"))


def _catalog_tool(slug):
    return next(t for t in _catalog() if t["slug"] == slug)


def _base_options(t):
    base = {}
    for opt in t["definition"]["options"]:
        if opt.get("example") not in (None, ""):
            base[opt["name"]] = opt["example"]
        elif opt.get("default") not in (None, ""):
            base[opt["name"]] = opt["default"]
    return base


def _files_for(t):
    if not t["definition"]["files"]:
        return []
    return [("a.ttf", Path(TTF_PATH).read_bytes())]


@need_cat
def test_catalog_matches_registry():
    tools = _catalog()
    assert [t["slug"] for t in tools] == SLUGS and len(tools) == 22
    for t in tools:
        expected_strategy = "SERVER_PYTHON" if t["slug"] in ("font-subsetter", "font-file-converter") else "CLIENT_SIDE"
        assert t["status"] == "READY" and t["categoryCode"] == "cat_font" and t["strategy"] == expected_strategy and t["engineCode"] == t["slug"]
        assert t["khName"] and t["khShortDesc"] and re.search("[ក-៿]", t["khName"]) and re.search("[ក-៿]", t["khShortDesc"])
        assert t["name"] and t["shortDescription"] and t["limitations"]
        f = t["definition"]["files"]
        if t["slug"] in FILE_SLUGS:
            assert f and f["accept"] == [".ttf", ".otf", ".woff"] and f["min"] == 1 and f["max"] == 1
        else:
            assert f is None and t["slug"] in NO_FILE_TOOLS
        assert t["definition"]["output"] == OUTPUTS.get(t["slug"], "json")
    assert len({t["code"] for t in tools}) == 22


@need_cat
def test_catalog_option_rules():
    for t in _catalog():
        for o in t["definition"]["options"]:
            assert o["type"] in ("text", "textarea", "number", "select", "boolean"), (t["slug"], o)
            if o["type"] == "number":
                assert "min" in o and "max" in o and o["min"] <= o["default"] <= o["max"]
            if o["type"] == "select":
                assert len(o["options"]) > 1 and o["default"] in [c["value"] for c in o["options"]]
            if o["type"] in ("text", "textarea"):
                assert o.get("placeholder") or o.get("default") is not None or o.get("example") is not None
        names = [o["name"] for o in t["definition"]["options"]]
        assert len(names) == len(set(names))


@need_cat
@need_font
def test_every_catalog_example_runs_and_every_select_value_is_accepted():
    for t in _catalog():
        base, files = _base_options(t), _files_for(t)
        assert raw(t["slug"], files, **base).data
        for opt in t["definition"]["options"]:
            if opt["type"] != "select":
                continue
            for choice in opt["options"]:
                extra = {"value": 0.05} if t["slug"] == "kerning-tracking-letter-spacing-calculator" else {}
                try:
                    assert raw(t["slug"], files, **{**base, **extra, opt["name"]: choice["value"]}).data
                except ToolError as e:
                    # converting to the font's own format is refused on purpose
                    assert t["slug"] == "font-file-converter" and e.code == "INVALID_OPTION" and choice["value"] == "ttf", (t["slug"], opt["name"], choice, e.message)


@need_cat
@need_font
def test_catalog_numbers_accept_their_min_and_max():
    for t in _catalog():
        base, files = _base_options(t), _files_for(t)
        for opt in t["definition"]["options"]:
            if opt["type"] != "number":
                continue
            for edge in (opt["min"], opt["max"]):
                over = {opt["name"]: edge}
                if t["slug"] == "kerning-tracking-letter-spacing-calculator" and opt["name"] == "value":
                    over["from"] = "tracking"
                if opt["name"] == "start_at" and edge > 1:
                    continue   # a start past the font's last glyph is refused on purpose
                if t["slug"] == "fluid-typography-clamp-calculator" and opt["name"] in ("min_viewport", "max_viewport"):
                    over = {"min_viewport": 200, "max_viewport": 8000} if opt["name"] == "min_viewport" else {"min_viewport": 320, "max_viewport": 8000}
                if t["slug"] == "css-text-shadow-stroke-generator":
                    over["format"] = "css"
                raw(t["slug"], files, **{**base, **over})


@need_cat
def test_catalog_option_names_are_all_read_by_the_engines():
    root = Path(__file__).resolve().parents[1] / "app" / "tools"
    src = "".join((root / f"{m}.py").read_text(encoding="utf-8") for m in ("font_common", "font_math", "font_css", "font_files", "font_preview"))
    for t in _catalog():
        for opt in t["definition"]["options"]:
            assert f'"{opt["name"]}"' in src, (t["slug"], opt["name"])
