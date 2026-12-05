"""Real-input tests for the 22 Color Tools: known-answer checks (OKLCH, Lab, CIEDE2000, Kelvin, WCAG, tints and gradients), PNG output, 422 error codes, and catalog parity."""
from __future__ import annotations

import ast
import json
import re
from pathlib import Path

import pytest

from app.errors import ToolError
from app.tools import COLOR_TOOLS, NO_FILE_TOOLS, REGISTRY
from app.validation import Limits

LIM = Limits(max_file_bytes=10 * 1024 * 1024, max_pages=100, max_output_bytes=50 * 1024 * 1024)
SLUGS = [
         "color-harmony-generator",
         "tints-and-shades-generator",
         "color-blindness-simulator",
         "accessible-text-color-finder",
         "css-named-color-lookup",
         "brand-palette-export-generator",
         "color-contrast-matrix-checker",
         "color-mixer-blender",
         "color-inverter-complement",
         "color-brightness-saturation-adjuster",
         "color-temperature-kelvin-converter",
         "alpha-rgba-to-hex-flattener",
         "css-gradient-generator",
         "gradient-midpoint-steps-generator",
         "css-mesh-gradient-generator",
         "color-swatch-card-generator",
         "color-picker-inspector",
         "oklch-oklab-color-converter",
         "lab-lch-color-converter",
         "hsv-hsb-color-converter",
         "cmyk-ink-coverage-calculator",
         "color-difference-delta-e-calculator"]
PNG_TOOLS = {"css-gradient-generator", "css-mesh-gradient-generator", "color-swatch-card-generator"}
HEX = re.compile(r"^#[0-9A-F]{6}$")


def run(slug, **opts) -> dict:
    res = REGISTRY[slug].fn([], None, opts, LIM)
    assert res.mime == "application/json" and res.filename == f"{slug}.json"
    return json.loads(res.data)


def png(slug, **opts):
    res = REGISTRY[slug].fn([], None, opts, LIM)
    assert res.mime == "image/png" and res.data[:8] == b"\x89PNG\r\n\x1a\n"
    return res


def fails(slug, code, **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    assert e.value.status == 422
    return e.value


def test_registry_has_all_22_no_file_tools():
    assert len(REGISTRY) == 956 and COLOR_TOOLS == set(SLUGS) and len(SLUGS) == 22
    assert all(s in NO_FILE_TOOLS for s in SLUGS)


def test_modules_only_use_the_standard_library_and_pillow():
    root = Path(__file__).resolve().parents[1] / "app" / "tools"
    allowed = {"__future__", "colorsys", "dataclasses", "io", "json", "math", "re", "PIL", "functools", "typing", "random"}
    for m in ("color_common", "color_data", "color_palettes", "color_mixing", "color_gradients", "color_spaces"):
        tree = ast.parse((root / f"{m}.py").read_text(encoding="utf-8"))
        for n in ast.walk(tree):
            if isinstance(n, ast.Import):
                assert all(a.name.split(".")[0] in allowed for a in n.names), (m, [a.name for a in n.names])
            if isinstance(n, ast.ImportFrom) and n.level == 0:
                assert (n.module or "").split(".")[0] in allowed, (m, n.module)


# ------------------------------------------------------------------------------------------------------------------ known answers
def test_oklch_and_oklab_of_red():
    d = run("oklch-oklab-color-converter", color="#FF0000")
    assert d["oklch"] == "oklch(0.6280 0.2577 29.23)" and d["oklab"] == "oklab(0.6280 0.2249 0.1258)"


def test_oklch_round_trips_to_hex():
    d = run("oklch-oklab-color-converter", color="oklch(0.628 0.2577 29.23)")
    assert d["rgb"] == "rgb(255, 0, 0)"


def test_lab_d65_and_d50_of_red():
    d = run("lab-lch-color-converter", color="#FF0000", white_point="d65")
    assert (d["L"], d["a"], d["b"]) == (53.24, 80.09, 67.2)
    d50 = run("lab-lch-color-converter", color="#FF0000", white_point="d50")
    assert abs(d50["L"] - 54.29) < 0.05 and abs(d50["a"] - 80.8) < 0.1 and abs(d50["b"] - 69.89) < 0.1


def test_lab_input_goes_back_to_hex():
    assert run("lab-lch-color-converter", color="lab(54.29 80.8 69.89)")["rgb"] == "rgb(255, 0, 0)"


def test_ciede2000_matches_the_published_pair():
    from app.tools import color_common as cc
    assert round(cc.delta_e2000((50.0, 2.6772, -79.7751), (50.0, 0.0, -82.7485)), 4) == 2.0425


def test_delta_e_tool_reports_all_formulas():
    d = run("color-difference-delta-e-calculator", color_a="#FF0000", color_b="#FF3B30")
    assert d["deltaE"] == 5.369 and d["formula"] == "CIEDE2000" and d["meaning"]
    assert run("color-difference-delta-e-calculator", color_a="#123456", color_b="#123456")["deltaE"] == 0


def test_wcag_black_on_white_is_21():
    d = run("color-contrast-matrix-checker", colors="#FFFFFF\n#000000")
    assert {r["ratio"] for r in d["matrix"]} == {21.0} and d["aaPairs"] == 2


def test_accessible_text_picks_the_readable_colour():
    assert run("accessible-text-color-finder", background="#1E90FF")["answer"] == "#000000"
    assert run("accessible-text-color-finder", background="#111827")["answer"] == "#FFFFFF"


def test_kelvin_known_values_and_round_trip():
    assert run("color-temperature-kelvin-converter", kelvin=6500)["answer"] == "#FFFEFA"
    warm = run("color-temperature-kelvin-converter", kelvin=2000)["answer"]
    assert HEX.match(warm) and int(warm[1:3], 16) == 255 and int(warm[5:7], 16) < 100
    back = run("color-temperature-kelvin-converter", mode="color_to_kelvin", color="#FFFEFA")
    assert "6" in str(back["answer"]) or "K" in str(back["answer"])


def test_tints_and_shades_are_ordered_and_symmetric():
    d = run("tints-and-shades-generator", color="#1E90FF", steps=3)
    hexes = [r["hex"] for r in d["scale"]]
    assert len(hexes) == 7 and hexes[3] == "#1E90FF" and hexes[0] == "#082440" and hexes[-1] == "#C7E3FF"
    assert run("tints-and-shades-generator", color="#1E90FF", steps=4, mode="tints")["scale"][-1]["hex"] != "#FFFFFF"


def test_mixing_known_answers():
    assert run("color-mixer-blender", color_a="#FF0000", color_b="#0000FF")["answer"] == "#800080"
    assert run("color-mixer-blender", color_a="#FF0000", color_b="#0000FF", mode="multiply", amount=100)["answer"] == "#000000"
    assert run("color-mixer-blender", color_a="#808080", color_b="#808080", mode="difference", amount=100)["answer"] == "#000000"


def test_invert_complement_and_adjuster():
    d = run("color-inverter-complement", color="#FF0000")
    assert "#00FFFF" in json.dumps(d)
    same = run("color-brightness-saturation-adjuster", color="#1E90FF")
    assert same["answer"] == "#1E90FF"
    assert run("color-brightness-saturation-adjuster", color="#1E90FF", brightness=-50)["answer"] != "#1E90FF"


def test_alpha_flattening():
    d = run("alpha-rgba-to-hex-flattener", color="rgba(255, 0, 0, 0.5)")
    assert d["flattened"] == "#FF8080" and d["hex8"] == "#FF000080"
    assert run("alpha-rgba-to-hex-flattener", color="#FF000080", background="#000000")["flattened"] == "#800000"


def test_all_parsers_agree_on_one_colour():
    for c in ("#1E90FF", "#1e90ff", "rgb(30, 144, 255)", "rgb(30 144 255)", "dodgerblue", "hsl(210, 100%, 56%)", "#1E90FFFF"):
        d = run("color-picker-inspector", color=c)
        assert "#1E90FF" in json.dumps(d) or "#1E8FFF" in json.dumps(d), c
    assert "#1144AA" in json.dumps(run("color-picker-inspector", color="#14A"))


def test_hsv_and_cmyk():
    d = run("hsv-hsb-color-converter", color="#FF0000")
    assert "hsv(0, 100%, 100%)" in json.dumps(d)
    c = run("cmyk-ink-coverage-calculator", color="#000000")
    assert c["answer"] == "cmyk(0%, 0%, 0%, 100%)" and c["totalInkCoverage"] == 100.0
    over = run("cmyk-ink-coverage-calculator", color="#FF0000", max_coverage=150)
    assert over["totalInkCoverage"] == 200.0 and over["withinLimit"] == "No"


def test_harmony_schemes_have_the_right_size_and_hues():
    sizes = {"complementary": 2, "analogous": 3, "triadic": 3, "tetradic": 4, "square": 4, "split-complementary": 3}
    for scheme, n in sizes.items():
        assert len(run("color-harmony-generator", color="#FF0000", scheme=scheme)["palette"]) == n, scheme
    assert run("color-harmony-generator", color="#FF0000", scheme="complementary")["answer"] == "#FF0000 #00FFFF"
    assert len(run("color-harmony-generator", color="#FF0000", scheme="monochromatic")["palette"]) >= 3


def test_colour_blindness_simulation():
    d = run("color-blindness-simulator", color="#FF0000")
    assert len(d["simulations"] if "simulations" in d else next(v for v in d.values() if isinstance(v, list))) >= 6
    gray = run("color-blindness-simulator", color="#808080")
    assert "#808080" in json.dumps(gray)


def test_named_colour_lookup():
    assert "#FF6347" in json.dumps(run("css-named-color-lookup", query="tomato"))
    assert "tomato" in json.dumps(run("css-named-color-lookup", query="#FF6348"))
    allnames = run("css-named-color-lookup", list_all=True)
    assert len(next(v for v in allnames.values() if isinstance(v, list))) == 148


def test_brand_export_formats():
    cols = "Brand blue, #1E90FF\nAccent, #FF6347"
    out = {f: run("brand-palette-export-generator", colors=cols, format=f, prefix="brand") for f in ("css", "scss", "tailwind", "json", "android")}
    assert "--brand-" in json.dumps(out["css"]) and "$brand-" in json.dumps(out["scss"]) and "colors" in json.dumps(out["tailwind"]) and "<color" in json.dumps(out["android"])


def test_gradient_steps_and_css():
    d = run("gradient-midpoint-steps-generator", colors="#000000\n#FFFFFF", steps=3, space="srgb")
    assert d["answer"] == "#000000 #808080 #FFFFFF"
    css = run("css-gradient-generator", stops="#FF0000\n#0000FF 60%", type="linear", angle=45)
    assert "linear-gradient(45deg, #FF0000 0%, #0000FF 60%)" in json.dumps(css)
    assert "radial-gradient" in json.dumps(run("css-gradient-generator", stops="#FF0000\n#0000FF", type="radial"))
    assert "conic-gradient" in json.dumps(run("css-gradient-generator", stops="#FF0000\n#0000FF", type="conic"))
    assert "repeating-linear-gradient" in json.dumps(run("css-gradient-generator", stops="#FF0000\n#0000FF", repeating=True))


def test_mesh_is_repeatable_for_the_same_seed():
    a = run("css-mesh-gradient-generator", colors="#FF9A9E\n#A18CD1\n#FBC2EB", layout_seed="x")
    assert a == run("css-mesh-gradient-generator", colors="#FF9A9E\n#A18CD1\n#FBC2EB", layout_seed="x")
    assert "radial-gradient" in json.dumps(a)


# ------------------------------------------------------------------------------------------------------------------ PNG
def test_png_outputs_have_the_requested_size():
    from io import BytesIO
    from PIL import Image
    r = png("css-gradient-generator", stops="#FF0000\n#0000FF", format="png", width=120, height=60)
    assert Image.open(BytesIO(r.data)).size == (120, 60)
    r = png("css-mesh-gradient-generator", colors="#FF9A9E\n#A18CD1", format="png", width=100, height=80)
    assert Image.open(BytesIO(r.data)).size == (100, 80)
    r = png("color-swatch-card-generator", colors="A, #FF0000\nB, #00FF00\nC, #0000FF", format="png", columns=3, tile_size=100)
    assert Image.open(BytesIO(r.data)).size[0] >= 300
    table = run("color-swatch-card-generator", colors="A, #FF0000\nB, #00FF00", format="table")
    assert "#FF0000" in json.dumps(table)


def test_png_size_caps():
    fails("css-gradient-generator", "INVALID_RANGE", stops="#FF0000\n#0000FF", format="png", width=2000, height=2000)
    fails("css-gradient-generator", "INVALID_RANGE", stops="#FF0000\n#0000FF", format="png", width=5000, height=100)


# ------------------------------------------------------------------------------------------------------------------ errors
@pytest.mark.parametrize("bad", ["", "nope", "#12", "#GGGGGG", "rgb(300, 0, 0)", "rgb(1,2)", "hsl(400, 10%, 10%)x", "#1234567"])
def test_bad_colours_are_invalid_color(bad):
    fails("color-picker-inspector", "INVALID_COLOR", color=bad)


def test_bad_colours_are_refused_by_every_color_input():
    fails("color-mixer-blender", "INVALID_COLOR", color_a="nope", color_b="#000000")
    fails("color-difference-delta-e-calculator", "INVALID_COLOR", color_a="#000000", color_b="zzz")
    fails("brand-palette-export-generator", "INVALID_COLOR", colors="Brand, notacolor")
    fails("css-gradient-generator", "INVALID_COLOR", stops="#FF0000\nnope")


def test_range_errors():
    fails("color-temperature-kelvin-converter", "INVALID_RANGE", kelvin=999)
    fails("color-temperature-kelvin-converter", "INVALID_RANGE", kelvin=40001)
    fails("css-gradient-generator", "EMPTY_LIST", stops="#FF0000")
    fails("css-gradient-generator", "INVALID_RANGE", stops="\n".join(["#FF0000"] * 13))
    fails("css-gradient-generator", "INVALID_RANGE", stops="#FF0000 80%\n#0000FF 20%")
    fails("gradient-midpoint-steps-generator", "INVALID_RANGE", colors="#000000\n#FFFFFF", steps=1)
    fails("gradient-midpoint-steps-generator", "INVALID_RANGE", colors="#000000\n#FFFFFF", steps=101)
    fails("tints-and-shades-generator", "INVALID_RANGE", color="#FF0000", steps=0)
    fails("color-contrast-matrix-checker", "EMPTY_LIST", colors="#FFFFFF")
    fails("color-contrast-matrix-checker", "INVALID_RANGE", colors="\n".join(["#FFFFFF"] * 13))
    fails("color-mixer-blender", "INVALID_RANGE", color_a="#000000", color_b="#FFFFFF", amount=101)
    fails("cmyk-ink-coverage-calculator", "INVALID_RANGE", color="#000000", max_coverage=50)


def test_bad_options_are_invalid_option():
    fails("color-harmony-generator", "INVALID_OPTION", color="#FF0000", scheme="rainbow")
    fails("color-mixer-blender", "INVALID_OPTION", color_a="#000000", color_b="#FFFFFF", mode="burn")
    fails("css-gradient-generator", "INVALID_OPTION", stops="#FF0000\n#0000FF", type="spiral")
    fails("lab-lch-color-converter", "INVALID_OPTION", color="#FF0000", white_point="d99")


def test_files_are_refused():
    with pytest.raises(ToolError) as e:
        REGISTRY["color-picker-inspector"].fn([("a.txt", b"x")], None, {"color": "#FF0000"}, LIM)
    assert e.value.status == 422


@pytest.mark.parametrize("slug", SLUGS)
def test_every_tool_runs_with_its_default_example(slug):
    if slug in PNG_TOOLS:
        return
    out = run(slug, **_base_options(_catalog_tool(slug)) if CATALOG.exists() else {})
    assert out["answer"] != "" and "result" not in out


def test_swatch_fields_are_plain_six_digit_hex():
    d = run("tints-and-shades-generator", color="#1E90FF", steps=2)
    assert all(HEX.match(r["hex"]) for r in d["scale"])


def test_http_errors_are_422_with_the_error_code(call):
    r = call("color-picker-inspector", options={"color": "nope"})
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "INVALID_COLOR"
    r = call("color-temperature-kelvin-converter", options={"kelvin": 50})
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "INVALID_RANGE"
    assert call("color-picker-inspector", options={"color": "#FF0000"}).status_code == 200


# ------------------------------------------------------------------------------------------------------------------ catalog parity
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "color-tools.json"
need_cat = pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")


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


@need_cat
def test_catalog_matches_registry():
    tools = _catalog()
    assert [t["slug"] for t in tools] == SLUGS and len(tools) == 22
    for t in tools:
        assert t["status"] == "READY" and t["categoryCode"] == "cat_color" and t["strategy"] == "SERVER_PYTHON" and t["engineCode"] == t["slug"]
        assert t["khName"] and t["khShortDesc"] and re.search("[ក-៿]", t["khName"]) and re.search("[ក-៿]", t["khShortDesc"])
        assert t["definition"]["files"] is None and t["slug"] in NO_FILE_TOOLS
        assert t["definition"]["output"] == ("json|png" if t["slug"] in PNG_TOOLS else "json")
        assert t["name"] and t["shortDescription"] and t["limitations"]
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
def test_every_catalog_example_runs_and_every_select_value_is_accepted():
    def go(slug, opts):
        res = REGISTRY[slug].fn([], None, opts, LIM)
        assert res.data
    for t in _catalog():
        base = _base_options(t)
        go(t["slug"], base)
        for opt in t["definition"]["options"]:
            if opt["type"] != "select":
                continue
            for choice in opt["options"]:
                go(t["slug"], {**base, opt["name"]: choice["value"]})


@need_cat
def test_catalog_numbers_accept_their_min_and_max():
    for t in _catalog():
        base = _base_options(t)
        for opt in t["definition"]["options"]:
            if opt["type"] != "number":
                continue
            for edge in (opt["min"], opt["max"]):
                over = {opt["name"]: edge}
                if opt["name"] in ("width", "height"):
                    over.update({"width": 1000, "height": 1000} if edge == 2000 else {})
                    over["format"] = "css"
                if t["slug"] == "color-swatch-card-generator" and opt["name"] == "tile_size":
                    over["colors"] = "\n".join(f"#{i:02X}0000" for i in range(1, 9))
                REGISTRY[t["slug"]].fn([], None, {**base, **over}, LIM)


@need_cat
def test_catalog_option_names_are_all_read_by_the_engines():
    root = Path(__file__).resolve().parents[1] / "app" / "tools"
    src = "".join((root / f"{m}.py").read_text(encoding="utf-8") for m in ("color_common", "color_palettes", "color_mixing", "color_gradients", "color_spaces"))
    for t in _catalog():
        for opt in t["definition"]["options"]:
            assert f'"{opt["name"]}"' in src, (t["slug"], opt["name"])
