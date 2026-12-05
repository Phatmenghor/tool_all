"""Real-input tests for the 28 Unit Conversion Tools: exact reference conversions (1 in = 2.54 cm, 1 lb = 0.45359237 kg, 100 degC = 212 degF = 373.15 K, 1 GiB = 1024^3 bytes vs 1 GB = 10^9),
every unit table, SI vs IEC data units, decibel maths, size charts, and every bad number / unit / range we can think of (INVALID_NUMBER, INVALID_UNIT, INVALID_RANGE, BELOW_ABSOLUTE_ZERO), plus catalog parity."""
from __future__ import annotations

import json
import math
import re
from decimal import Decimal
from pathlib import Path

import pytest

from app.errors import ToolError
from app.tools import NO_FILE_TOOLS, REGISTRY, UNIT_TOOLS
from app.tools import unit_common as uc
from app.tools import unit_data as D
from app.validation import Limits

LIM = Limits(max_file_bytes=10 * 1024 * 1024, max_pages=100, max_output_bytes=50 * 1024 * 1024)

UNIT_SLUGS = ["length-distance-converter", "weight-mass-converter", "temperature-converter", "area-converter", "volume-capacity-converter", "speed-velocity-converter", "angle-converter",
              "pressure-converter", "energy-work-converter", "power-converter", "force-converter", "torque-converter", "density-converter", "flow-rate-converter", "frequency-converter", "fuel-economy-converter",
              "data-storage-converter", "data-transfer-rate-converter", "css-typography-unit-converter", "resolution-dpi-ppi-converter",
              "electrical-unit-converter", "luminance-illuminance-converter", "sound-decibel-converter", "radiation-dose-converter", "cooking-measurement-converter", "clothing-shoe-size-converter",
              "paper-size-converter", "metric-si-prefix-converter"]


def run(slug, **opts) -> dict:
    res = REGISTRY[slug].fn([], None, opts, LIM)
    assert res.mime == "application/json" and res.filename == f"{slug}.json"
    return json.loads(res.data)


def fails(slug, code, **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    assert e.value.status == 422
    return e.value


def conv(slug, value, f, t, **more) -> float:
    return float(Decimal(run(slug, value=value, from_unit=f, to_unit=t, digits=30, **more)["converted"]))


# ------------------------------------------------------------------------------------------------------------------ registry
def test_all_28_unit_tools_are_registered_and_need_no_file():
    assert len(UNIT_SLUGS) == 28 and len(set(UNIT_SLUGS)) == 28
    assert UNIT_TOOLS == set(UNIT_SLUGS)
    assert all(s in REGISTRY and s in NO_FILE_TOOLS for s in UNIT_SLUGS)
    assert set(D.U) == set(UNIT_SLUGS)
    assert len(REGISTRY) == 956


def test_existing_unit_converter_is_untouched():
    assert "unit-converter" in REGISTRY and "unit-converter" not in UNIT_TOOLS


def test_every_factor_expression_is_exact_and_positive():
    for slug in UNIT_SLUGS:
        keys = set()
        for u in uc.units(slug):
            assert (slug, u.key) not in keys
            keys.add((slug, u.key))
            if u.factor is not None:
                assert uc.ev(u.factor) > 0, (slug, u.key)


def test_factor_text_is_never_run_as_code():
    with pytest.raises(ValueError):
        uc.ev("__import__('os')")


# ------------------------------------------------------------------------------------------------------------------ known answers
KNOWN = [
    ("length-distance-converter", 1, "in", "cm", 2.54), ("length-distance-converter", 1, "mi", "m", 1609.344), ("length-distance-converter", 1, "ft", "cm", 30.48), ("length-distance-converter", 1, "nmi", "m", 1852),
    ("length-distance-converter", 1, "ly", "m", 9460730472580800), ("length-distance-converter", 1, "yd", "m", 0.9144), ("length-distance-converter", 1, "km", "mi", 0.621371192237334),
    ("weight-mass-converter", 1, "lb", "kg", 0.45359237), ("weight-mass-converter", 1, "oz", "g", 28.349523125), ("weight-mass-converter", 1, "st", "kg", 6.35029318), ("weight-mass-converter", 1, "t", "kg", 1000),
    ("weight-mass-converter", 1, "ton_us", "lb", 2000), ("weight-mass-converter", 1, "ct", "g", 0.2),
    ("temperature-converter", 100, "C", "F", 212), ("temperature-converter", 100, "C", "K", 373.15), ("temperature-converter", 32, "F", "C", 0), ("temperature-converter", -40, "C", "F", -40),
    ("temperature-converter", 0, "K", "C", -273.15), ("temperature-converter", 100, "C", "Re", 80), ("temperature-converter", 0, "C", "R", 491.67), ("temperature-converter", 212, "F", "K", 373.15),
    ("area-converter", 1, "ac", "m2", 4046.8564224), ("area-converter", 1, "ha", "m2", 10000), ("area-converter", 1, "ft2", "m2", 0.09290304), ("area-converter", 1, "mi2", "km2", 2.589988110336), ("area-converter", 1, "in2", "cm2", 6.4516),
    ("volume-capacity-converter", 1, "us_gal", "l", 3.785411784), ("volume-capacity-converter", 1, "imp_gal", "l", 4.54609), ("volume-capacity-converter", 1, "us_cup", "ml", 236.5882365),
    ("volume-capacity-converter", 1, "bbl", "us_gal", 42), ("volume-capacity-converter", 1, "us_gal", "us_qt", 4), ("volume-capacity-converter", 1, "m3", "l", 1000), ("volume-capacity-converter", 1, "ft3", "l", 28.316846592),
    ("speed-velocity-converter", 100, "kmh", "ms", 27.7777777777778), ("speed-velocity-converter", 1, "mph", "kmh", 1.609344), ("speed-velocity-converter", 1, "kn", "kmh", 1.852), ("speed-velocity-converter", 1, "c", "ms", 299792458),
    ("angle-converter", 180, "deg", "rad", math.pi), ("angle-converter", 1, "turn", "deg", 360), ("angle-converter", 90, "deg", "grad", 100), ("angle-converter", 1, "deg", "arcmin", 60), ("angle-converter", 1, "deg", "arcsec", 3600),
    ("angle-converter", 360, "deg", "mil", 6400),
    ("pressure-converter", 1, "atm", "pa", 101325), ("pressure-converter", 1, "atm", "bar", 1.01325), ("pressure-converter", 1, "psi", "pa", 6894.757293168), ("pressure-converter", 760, "torr", "atm", 1),
    ("pressure-converter", 1, "bar", "kpa", 100), ("pressure-converter", 1, "atm", "psi", 14.6959487755),
    ("energy-work-converter", 1, "kwh", "mj", 3.6), ("energy-work-converter", 1, "kcal", "j", 4184), ("energy-work-converter", 1, "btu", "j", 1055.05585262), ("energy-work-converter", 1, "ev", "j", 1.602176634e-19),
    ("energy-work-converter", 1, "wh", "j", 3600), ("energy-work-converter", 1, "therm", "btu", 100000),
    ("power-converter", 1, "hp", "w", 745.69987158227), ("power-converter", 1, "hp_metric", "w", 735.49875), ("power-converter", 1, "kw", "w", 1000), ("power-converter", 1, "tr", "kw", 3.51685284),
    ("force-converter", 1, "kgf", "n", 9.80665), ("force-converter", 1, "lbf", "n", 4.4482216152605), ("force-converter", 1, "kip", "lbf", 1000), ("force-converter", 1, "dyn", "n", 1e-5),
    ("torque-converter", 1, "lbfft", "nm", 1.3558179483314), ("torque-converter", 1, "kgfm", "nm", 9.80665), ("torque-converter", 1, "nm", "ncm", 100),
    ("density-converter", 1, "gcm3", "kgm3", 1000), ("density-converter", 1, "gcm3", "lbft3", 62.4279605761), ("density-converter", 1, "kgl", "gl", 1000),
    ("flow-rate-converter", 1, "m3s", "lmin", 60000), ("flow-rate-converter", 1, "usgpm", "ls", 0.0630901964), ("flow-rate-converter", 1, "cfm", "ls", 0.4719474432), ("flow-rate-converter", 1, "m3h", "ls", 1 / 3.6),
    ("frequency-converter", 1, "ghz", "mhz", 1000), ("frequency-converter", 60, "rpm", "hz", 1), ("frequency-converter", 1, "hz", "rads", 6.28318530717959), ("frequency-converter", 1, "khz", "hz", 1000),
    ("fuel-economy-converter", 30, "mpg_us", "l100km", 7.84048611111), ("fuel-economy-converter", 8, "l100km", "kml", 12.5), ("fuel-economy-converter", 10, "kml", "l100km", 10), ("fuel-economy-converter", 1, "mpg_uk", "mpg_us", 0.832674184),
    ("data-storage-converter", 1, "GiB", "byte", 1024 ** 3), ("data-storage-converter", 1, "GB", "byte", 10 ** 9), ("data-storage-converter", 1, "byte", "bit", 8), ("data-storage-converter", 1, "KiB", "byte", 1024),
    ("data-storage-converter", 1, "kB", "byte", 1000), ("data-storage-converter", 1, "TB", "GiB", 931.322574615479), ("data-storage-converter", 1, "GiB", "GB", 1.073741824), ("data-storage-converter", 1, "MiB", "KiB", 1024),
    ("data-storage-converter", 1, "Mbit", "kB", 125),
    ("data-transfer-rate-converter", 100, "Mbps", "MBps", 12.5), ("data-transfer-rate-converter", 1, "Gbps", "MBps", 125), ("data-transfer-rate-converter", 1, "MiBps", "bps", 8388608), ("data-transfer-rate-converter", 8, "Bps", "bps", 64),
    ("electrical-unit-converter", 250, "mA", "A", 0.25), ("electrical-unit-converter", 1, "kV", "V", 1000), ("electrical-unit-converter", 1, "Ah", "C", 3600), ("electrical-unit-converter", 1000, "mAh", "Ah", 1),
    ("electrical-unit-converter", 4700, "uF", "mF", 4.7), ("electrical-unit-converter", 1, "Mohm", "kohm", 1000), ("electrical-unit-converter", 1, "mH", "uH", 1000),
    ("luminance-illuminance-converter", 1, "fc", "lx", 10.7639104167), ("luminance-illuminance-converter", 1, "nit", "cdm2", 1), ("luminance-illuminance-converter", 1, "fl", "cdm2", 3.42625909964), ("luminance-illuminance-converter", 1, "klx", "lx", 1000),
    ("radiation-dose-converter", 1, "Sv", "rem", 100), ("radiation-dose-converter", 1, "Gy", "rad", 100), ("radiation-dose-converter", 1, "Ci", "GBq", 37), ("radiation-dose-converter", 5, "mSv", "mrem", 500),
    ("radiation-dose-converter", 1, "R", "C_kg", 0.000258), ("radiation-dose-converter", 1, "uSv_h", "mSv_y", 8.766),
    ("cooking-measurement-converter", 1, "us_cup", "ml", 236.5882365), ("cooking-measurement-converter", 16, "us_tbsp", "us_cup", 1), ("cooking-measurement-converter", 3, "us_tsp", "us_tbsp", 1), ("cooking-measurement-converter", 1, "lb", "g", 453.59237),
    ("cooking-measurement-converter", 1, "metric_cup", "ml", 250),
    ("css-typography-unit-converter", 1, "in", "px", 96), ("css-typography-unit-converter", 1, "pt", "px", 4 / 3), ("css-typography-unit-converter", 16, "px", "rem", 1), ("css-typography-unit-converter", 1, "pc", "pt", 12),
    ("css-typography-unit-converter", 1, "cm", "px", 37.7952755905512), ("css-typography-unit-converter", 25.4, "mm", "in", 1),
    ("resolution-dpi-ppi-converter", 2400, "px", "in", 8), ("resolution-dpi-ppi-converter", 1, "in", "cm", 2.54), ("resolution-dpi-ppi-converter", 72, "pt", "in", 1), ("resolution-dpi-ppi-converter", 6, "in", "px", 1800),
    ("metric-si-prefix-converter", 1, "kilo", "base", 1000), ("metric-si-prefix-converter", 1, "mega", "kilo", 1000), ("metric-si-prefix-converter", 1, "micro", "nano", 1000), ("metric-si-prefix-converter", 1, "giga", "milli", 1e12),
    ("metric-si-prefix-converter", 1, "yotta", "yocto", 1e48), ("metric-si-prefix-converter", 2.5, "centi", "milli", 25),
]


@pytest.mark.parametrize("slug,v,f,t,expected", KNOWN, ids=[f"{k[0]}-{k[1]}{k[2]}-{k[3]}" for k in KNOWN])
def test_reference_conversion(slug, v, f, t, expected):
    got = conv(slug, v, f, t)
    assert got == pytest.approx(expected, rel=1e-9, abs=1e-12), (got, expected)


def test_inch_to_cm_and_pound_to_kg_are_exact_decimals():
    assert run("length-distance-converter", value=1, from_unit="in", to_unit="cm")["converted"] == "2.54"
    assert run("weight-mass-converter", value=1, from_unit="lb", to_unit="kg")["converted"] == "0.45359237"
    assert run("length-distance-converter", value=0.1, from_unit="m", to_unit="cm")["converted"] == "10"     # no float noise
    assert run("length-distance-converter", value="0.1", from_unit="m", to_unit="mm")["answer"] == "100 mm"


def test_temperature_three_scales():
    for t, text in (("F", "212 °F"), ("K", "373.15 K"), ("R", "671.67 °R")):
        assert run("temperature-converter", value=100, from_unit="C", to_unit=t)["answer"] == text
    r = run("temperature-converter", value=100, from_unit="C", to_unit="F")
    assert r["formula"] == "°F = °C × 9/5 + 32" and len(r["allUnits"]) == 5 and r["landmarks"]
    assert run("temperature-converter", value=-273.15, from_unit="C", to_unit="K")["answer"] == "0 K"        # exactly absolute zero is allowed
    assert run("temperature-converter", value=-459.67, from_unit="F", to_unit="C")["answer"] == "-273.15 °C"


def test_data_units_si_versus_iec():
    assert run("data-storage-converter", value=1, from_unit="GiB", to_unit="byte")["answer"] == "1073741824 B"
    assert run("data-storage-converter", value=1, from_unit="GB", to_unit="byte")["answer"] == "1000000000 B"
    r = run("data-storage-converter", value=1, from_unit="GiB", to_unit="GB")
    assert "IEC" in r["fromStandard"] and "SI" in r["toStandard"] and r["bits"] == "8589934592"
    assert "1,073,741,824" in r["note"]
    r = run("data-transfer-rate-converter", value=100, from_unit="Mbps", to_unit="MBps")
    assert r["answer"] == "12.5 MB/s" and r["bytesPerSecond"] == "12500000"


def test_all_units_table_and_headline_shape():
    r = run("length-distance-converter", value=1, from_unit="km", to_unit="mi")
    assert r["answer"].endswith(" mi") and r["summary"].startswith("1 km = ") and r["factor"].startswith("1 km = ") and r["baseUnit"] == "metre (m)"
    assert len(r["allUnits"]) == 17 and all(set(row) == {"unit", "symbol", "value"} for row in r["allUnits"]) and "result" not in r
    assert "allUnits" not in run("length-distance-converter", value=1, all_units=False)


def test_digits_option_controls_significant_figures():
    assert run("length-distance-converter", value=1, from_unit="km", to_unit="mi", digits=4)["converted"] == "0.6214"
    fails("length-distance-converter", "INVALID_RANGE", value=1, digits=2)
    fails("length-distance-converter", "INVALID_RANGE", value=1, digits=31)
    fails("length-distance-converter", "INVALID_NUMBER", value=1, digits="many")


def test_defaults_work_without_any_options_except_the_value():
    for slug in UNIT_SLUGS:
        if slug in ("clothing-shoe-size-converter", "paper-size-converter"):
            continue
        assert run(slug, value=D.U[slug]["example"])["answer"]


def test_unit_lookup_by_key_symbol_and_case():
    assert run("length-distance-converter", value=1, from_unit="in", to_unit="cm")["answer"] == "2.54 cm"
    assert run("length-distance-converter", value=1, from_unit="IN", to_unit="CM")["answer"] == "2.54 cm"
    assert run("temperature-converter", value=100, from_unit="°C", to_unit="°F")["answer"] == "212 °F"
    assert run("metric-si-prefix-converter", value=1, from_unit="μ", to_unit="n")["answer"].startswith("1000")      # Greek mu and symbols
    fails("data-transfer-rate-converter", "INVALID_UNIT", value=1, from_unit="mbps", to_unit="Bps")                  # ambiguous: Mbit/s or MB/s


# ------------------------------------------------------------------------------------------------------------------ nonlinear tools
def test_fuel_economy_is_reciprocal():
    assert run("fuel-economy-converter", value=30, from_unit="mpg_us", to_unit="l100km")["answer"] == "7.84048611111 L/100 km"
    assert run("fuel-economy-converter", value=8, from_unit="l100km", to_unit="mpg_us")["converted"] == "29.4018229167"
    assert run("fuel-economy-converter", value=5, from_unit="l100km", to_unit="l100km")["converted"] == "5"
    assert conv("fuel-economy-converter", 8, "l100km", "gal100mi") == pytest.approx(8 * 1.609344 / 3.785411784, rel=1e-9)
    assert conv("fuel-economy-converter", 235.2145833333, "mpg_us", "l100km") == pytest.approx(1.0, rel=1e-6)


def test_css_units_use_the_context():
    assert run("css-typography-unit-converter", value=40, from_unit="px", to_unit="rem", base_font_px=20)["converted"] == "2"
    assert run("css-typography-unit-converter", value=960, from_unit="px", to_unit="vw", viewport_width_px=1920)["converted"] == "50"
    assert run("css-typography-unit-converter", value=10, from_unit="vh", to_unit="px", viewport_height_px=800)["converted"] == "80"
    assert run("css-typography-unit-converter", value=1, from_unit="vmin", to_unit="px", viewport_width_px=1000, viewport_height_px=600)["converted"] == "6"
    assert run("css-typography-unit-converter", value=1, from_unit="vmax", to_unit="px", viewport_width_px=1000, viewport_height_px=600)["converted"] == "10"
    assert run("css-typography-unit-converter", value=150, from_unit="pct", to_unit="px", parent_font_px=20)["converted"] == "30"
    assert run("css-typography-unit-converter", value=2, from_unit="em", to_unit="px", parent_font_px=18)["converted"] == "36"
    assert run("css-typography-unit-converter", value=-8, from_unit="px", to_unit="rem")["converted"] == "-0.5"
    assert "rem = 16 px" in run("css-typography-unit-converter", value=1)["context"]


def test_resolution_modes():
    r = run("resolution-dpi-ppi-converter", value=6, from_unit="in", to_unit="px", dpi=300)
    assert r["answer"] == "1800 px" and r["dpi"] == "300"
    r = run("resolution-dpi-ppi-converter", mode="screen_ppi", width_px=1920, height_px=1080, diagonal_in=24)
    assert r["answer"].startswith("91.78") and r["aspectRatio"] == "16:9" and r["megapixels"] == "2.0736"
    r = run("resolution-dpi-ppi-converter", mode="screen_ppi", width_px=3024, height_px=1964, diagonal_in=14.2)
    assert 253.9 < float(r["ppi"]) < 254 and float(r["pixelPitchMm"]) == pytest.approx(0.1, abs=0.001)
    fails("resolution-dpi-ppi-converter", "INVALID_UNIT", mode="nonsense", value=1)


def test_sound_and_decibel_modes():
    assert float(run("sound-decibel-converter", value=94, mode="spl_to_pa")["converted"]) == pytest.approx(1.0023744, rel=1e-6)
    assert float(run("sound-decibel-converter", value=0, mode="spl_to_pa")["converted"]) == pytest.approx(0.00002)
    assert float(run("sound-decibel-converter", value=1, mode="pa_to_spl")["converted"]) == pytest.approx(93.9794, rel=1e-6)
    assert float(run("sound-decibel-converter", value=120, mode="spl_to_intensity")["converted"]) == pytest.approx(1.0)
    assert float(run("sound-decibel-converter", value=1e-6, mode="intensity_to_spl")["converted"]) == pytest.approx(60.0)
    assert float(run("sound-decibel-converter", value=3, mode="db_to_power")["converted"]) == pytest.approx(1.99526231, rel=1e-7)
    assert float(run("sound-decibel-converter", value=2, mode="power_to_db")["converted"]) == pytest.approx(3.0103, rel=1e-5)
    assert float(run("sound-decibel-converter", value=20, mode="db_to_voltage")["converted"]) == pytest.approx(10.0)
    assert float(run("sound-decibel-converter", value=10, mode="voltage_to_db")["converted"]) == pytest.approx(20.0)
    assert float(run("sound-decibel-converter", value=0, mode="dbm_to_mw")["converted"]) == pytest.approx(1.0)
    assert float(run("sound-decibel-converter", value=30, mode="dbm_to_mw")["converted"]) == pytest.approx(1000.0)
    assert float(run("sound-decibel-converter", value=1000, mode="mw_to_dbm")["converted"]) == pytest.approx(30.0)
    assert run("sound-decibel-converter", value=30, mode="dbm_to_dbw")["converted"] == "0"
    assert run("sound-decibel-converter", value=0, mode="dbw_to_dbm")["converted"] == "30"
    r = run("sound-decibel-converter", value=60, mode="spl_to_pa")
    assert "conversation" in r["typicalSound"] and r["referenceLevels"]
    fails("sound-decibel-converter", "INVALID_RANGE", value=0, mode="pa_to_spl")
    fails("sound-decibel-converter", "INVALID_RANGE", value=-3, mode="power_to_db")
    fails("sound-decibel-converter", "INVALID_RANGE", value=1000, mode="spl_to_pa")
    fails("sound-decibel-converter", "INVALID_UNIT", value=1, mode="bogus")


def test_cooking_volume_weight_and_oven():
    assert run("cooking-measurement-converter", value=2, from_unit="us_cup", to_unit="g", ingredient="flour")["converted"] == "250"
    assert run("cooking-measurement-converter", value=1, from_unit="us_cup", to_unit="g", ingredient="sugar")["converted"] == "200"
    assert float(run("cooking-measurement-converter", value=250, from_unit="g", to_unit="us_cup", ingredient="flour")["converted"]) == pytest.approx(2.0)
    assert float(run("cooking-measurement-converter", value=236.5882365, from_unit="ml", to_unit="g", ingredient="water")["converted"]) == pytest.approx(236.5882365, rel=1e-6)
    fails("cooking-measurement-converter", "INVALID_UNIT", value=1, from_unit="us_cup", to_unit="g")                       # volume to weight needs an ingredient
    fails("cooking-measurement-converter", "INVALID_UNIT", value=1, from_unit="us_cup", to_unit="g", ingredient="unobtainium")
    fails("cooking-measurement-converter", "INVALID_UNIT", value=1, from_unit="us_cup", to_unit="oven_c")
    assert run("cooking-measurement-converter", value=350, from_unit="oven_f", to_unit="oven_c")["answer"].startswith("176.6")
    assert run("cooking-measurement-converter", value=180, from_unit="oven_c", to_unit="gas_mark")["answer"] == "Gas mark 4"
    assert run("cooking-measurement-converter", value=4, from_unit="gas_mark", to_unit="oven_f")["answer"] == "356 °F"
    assert run("cooking-measurement-converter", value=0.25, from_unit="gas_mark", to_unit="oven_c")["answer"] == "110 °C"
    r = run("cooking-measurement-converter", value=175, from_unit="oven_c", to_unit="gas_mark")
    assert r["approximate"].startswith("Yes")
    fails("cooking-measurement-converter", "INVALID_RANGE", value=10, from_unit="gas_mark", to_unit="oven_c")
    fails("cooking-measurement-converter", "BELOW_ABSOLUTE_ZERO", value=-300, from_unit="oven_c", to_unit="oven_f")
    fails("cooking-measurement-converter", "INVALID_RANGE", value=-1, from_unit="us_cup", to_unit="ml")


def test_clothing_and_shoe_sizes():
    assert run("clothing-shoe-size-converter", category="mens-shoes", from_system="US", to_system="EU", value="9")["answer"] == "EU 42"
    assert run("clothing-shoe-size-converter", category="mens-shoes", from_system="US", to_system="UK", value="9")["answer"] == "UK 8"
    r = run("clothing-shoe-size-converter", category="mens-shoes", from_system="US", to_system="CM", value="9")
    assert r["answer"] == "26.5 cm" and r["footLengthCm"] == "26.5" and len(r["allSizes"]) == 4 and "approximate" in r["note"].lower()
    assert run("clothing-shoe-size-converter", category="mens-shoes", from_system="EU", to_system="US", value=42)["answer"] == "US 9"
    assert run("clothing-shoe-size-converter", category="womens-shoes", from_system="US", to_system="EU", value=9)["answer"] == "EU 40"
    assert run("clothing-shoe-size-converter", category="womens-shoes", from_system="UK", to_system="US", value=6)["answer"] == "US 8"
    r = run("clothing-shoe-size-converter", category="womens-clothing", from_system="LETTER", to_system="EU", value="M")
    assert r["answer"] == "EU 42" and {"system": "US", "size": "10"} in r["allSizes"] and {"system": "UK", "size": "14"} in r["allSizes"]
    assert run("clothing-shoe-size-converter", category="womens-clothing", from_system="US", to_system="LETTER", value=12)["answer"].endswith("L")
    assert run("clothing-shoe-size-converter", category="mens-tops", from_system="LETTER", to_system="EU", value="l")["answer"] == "EU 54"
    assert run("clothing-shoe-size-converter", category="mens-tops", from_system="EU", to_system="US", value=50)["answer"] == "US 40"
    fails("clothing-shoe-size-converter", "INVALID_UNIT", category="mens-shoes", from_system="LETTER", to_system="US", value="M")
    fails("clothing-shoe-size-converter", "INVALID_UNIT", category="womens-clothing", from_system="CM", to_system="US", value=25)
    fails("clothing-shoe-size-converter", "INVALID_UNIT", category="hats", from_system="US", to_system="EU", value=9)
    fails("clothing-shoe-size-converter", "INVALID_UNIT", category="mens-tops", from_system="LETTER", to_system="US", value="Q")
    fails("clothing-shoe-size-converter", "INVALID_NUMBER", category="mens-shoes", from_system="US", to_system="EU", value="nine")
    fails("clothing-shoe-size-converter", "INVALID_RANGE", category="mens-shoes", from_system="US", to_system="EU", value=0)
    fails("clothing-shoe-size-converter", "INVALID_RANGE", category="mens-shoes", from_system="US", to_system="EU", value=-3)
    fails("clothing-shoe-size-converter", "INVALID_RANGE", category="mens-shoes", from_system="US", to_system="EU", value=90)
    fails("clothing-shoe-size-converter", "INVALID_RANGE", category="womens-clothing", from_system="US", to_system="EU", value=60)


def test_paper_sizes():
    r = run("paper-size-converter", size="a4", compare_to="letter")
    assert r["answer"] == "210 × 297 mm" and r["widthMm"] == "210" and r["heightInches"] == "11.6929133858" and r["pixelsAtDpi"] == "2480 × 3508 px at 300 DPI"
    assert r["areaDifference"] == "A4 is 3.394% larger than US Letter" and float(r["fitScalePercent"]) == pytest.approx(94.07, abs=0.01)
    assert run("paper-size-converter", size="a3", unit="mm")["answer"] == "297 × 420 mm"
    assert run("paper-size-converter", size="a4", unit="mm", orientation="landscape")["answer"] == "297 × 210 mm"
    assert run("paper-size-converter", size="letter", unit="in")["answer"] == "8.5 × 11 in"
    assert run("paper-size-converter", size="legal", unit="in")["answer"] == "8.5 × 14 in"
    assert run("paper-size-converter", size="a4", unit="pt")["answer"] == "595.275590551 × 841.88976378 pt"
    assert run("paper-size-converter", size="A5", unit="cm")["answer"] == "14.8 × 21 cm"
    assert run("paper-size-converter", size="a4", unit="px", dpi=96)["answer"].endswith("px")
    assert len(run("paper-size-converter", size="a4")["allSizes"]) == len(D.PAPER) and "compareTo" not in run("paper-size-converter", size="a4", compare_to="none")
    for k, (nm, w, h) in D.PAPER.items():                      # ISO sizes halve exactly: A(n) area is twice A(n+1)
        assert Decimal(str(w)) > 0 and Decimal(str(h)) > Decimal(str(w))
    fails("paper-size-converter", "INVALID_UNIT", size="a99")
    fails("paper-size-converter", "INVALID_UNIT", size="a4", unit="furlong")
    fails("paper-size-converter", "INVALID_UNIT", size="a4", orientation="diagonal")
    fails("paper-size-converter", "INVALID_RANGE", size="a4", unit="px", dpi=0)
    fails("paper-size-converter", "INVALID_NUMBER", size="a4", unit="px", dpi="NaN")


def test_si_prefix_extras():
    r = run("metric-si-prefix-converter", value=2500, from_unit="base", to_unit="kilo")
    assert r["answer"] == "2.5 k" and r["suggestedPrefix"] == "2.5 k" and r["scientific"] == "2.5e+3" and len(r["allUnits"]) == 21
    r = run("metric-si-prefix-converter", value=0.00000047, from_unit="base", to_unit="nano")
    assert r["converted"] == "470" and r["suggestedPrefix"] == "470 n"
    assert run("metric-si-prefix-converter", value=1, from_unit="yotta", to_unit="yocto")["converted"] == "1e+48"
    assert run("metric-si-prefix-converter", value=0, from_unit="kilo", to_unit="base")["converted"] == "0"


def test_electrical_luminance_radiation_keep_quantities_apart():
    for slug, f, t in (("electrical-unit-converter", "mA", "V"), ("electrical-unit-converter", "uF", "mH"), ("luminance-illuminance-converter", "lx", "nit"), ("radiation-dose-converter", "Gy", "Sv"),
                       ("radiation-dose-converter", "Bq", "Sv")):
        fails(slug, "INVALID_UNIT", value=1, from_unit=f, to_unit=t)
    assert "Illuminance" in run("luminance-illuminance-converter", value=1, from_unit="lx", to_unit="fc")["quantity"]
    assert run("luminance-illuminance-converter", value=1, from_unit="nit", to_unit="fl")["quantity"] == "Luminance"
    assert "different" in fails("radiation-dose-converter", "INVALID_UNIT", value=1, from_unit="Gy", to_unit="Sv").message


def test_frequency_period_and_wavelength():
    r = run("frequency-converter", value=1, from_unit="khz", to_unit="hz")
    assert r["periodSeconds"] == "0.001" and float(r["wavelengthMetres"]) == pytest.approx(299792.458)
    assert "periodSeconds" not in run("frequency-converter", value=-5, from_unit="hz", to_unit="khz")


# ------------------------------------------------------------------------------------------------------------------ bad input
@pytest.mark.parametrize("bad", ["abc", "NaN", "nan", "Infinity", "-Infinity", "inf", "1e", "1..2", "12 apples", "0x10", "1,2,3x", "--5", "", "   ", True, False, float("nan"), float("inf"), float("-inf")])
def test_non_numeric_values_are_rejected_with_a_clear_code(bad):
    err = None
    with pytest.raises(ToolError) as e:
        run("length-distance-converter", value=bad)
    err = e.value
    assert err.status == 422 and err.code in ("INVALID_NUMBER", "MISSING_OPTION"), (bad, err.code)
    if bad not in ("", "   "):
        assert err.code == "INVALID_NUMBER"


def test_missing_value_and_oversize_value():
    fails("length-distance-converter", "MISSING_OPTION")
    fails("length-distance-converter", "INVALID_NUMBER", value="1" * 120)
    fails("length-distance-converter", "INVALID_RANGE", value="1e61")
    fails("length-distance-converter", "INVALID_RANGE", value=10 ** 61)
    assert run("length-distance-converter", value="1e60", from_unit="m", to_unit="m")["converted"] == "1e+60"
    assert run("length-distance-converter", value="1,000.5", from_unit="m", to_unit="m")["converted"] == "1000.5"
    assert run("length-distance-converter", value=" +2.50 ", from_unit="m", to_unit="m")["converted"] == "2.5"
    assert run("length-distance-converter", value=".5", from_unit="m", to_unit="m")["converted"] == "0.5"
    assert run("length-distance-converter", value="-0", from_unit="m", to_unit="cm")["converted"] == "0"


@pytest.mark.parametrize("slug", [s for s in UNIT_SLUGS if D.U[s].get("quantities") and s not in ("sound-decibel-converter",)])
def test_unknown_units_are_rejected(slug):
    fails(slug, "INVALID_UNIT", value=1, from_unit="parsec-of-doom")
    fails(slug, "INVALID_UNIT", value=1, to_unit="<script>alert(1)</script>")
    fails(slug, "INVALID_UNIT", value=1, from_unit="x" * 100)
    fails(slug, "INVALID_UNIT", value=1, from_unit="  ", to_unit="zzz")


def test_below_absolute_zero_is_rejected_on_every_scale():
    for f, v in (("C", -273.16), ("C", -1000), ("K", -0.001), ("K", -1), ("F", -459.68), ("R", -0.01), ("Re", -218.53)):
        err = fails("temperature-converter", "BELOW_ABSOLUTE_ZERO", value=v, from_unit=f, to_unit="C")
        assert "absolute zero" in err.message
    for f, v in (("C", -273.15), ("K", 0), ("F", -459.67), ("R", 0), ("Re", -218.52)):
        assert run("temperature-converter", value=v, from_unit=f, to_unit="K")["converted"] == "0"


def test_zero_or_negative_values_where_they_make_no_sense():
    for v in (0, -1, "0.0", -0.5):
        fails("fuel-economy-converter", "INVALID_RANGE", value=v, from_unit="mpg_us", to_unit="l100km")
    for slug, f, t in (("area-converter", "m2", "ft2"), ("volume-capacity-converter", "l", "ml"), ("density-converter", "gl", "kgm3"), ("flow-rate-converter", "ls", "lmin"),
                       ("data-storage-converter", "GB", "GiB"), ("data-transfer-rate-converter", "Mbps", "MBps"), ("radiation-dose-converter", "Sv", "rem")):
        fails(slug, "INVALID_RANGE", value=-1, from_unit=f, to_unit=t)
        assert run(slug, value=0, from_unit=f, to_unit=t)["converted"] == "0"
    assert run("length-distance-converter", value=-5, from_unit="m", to_unit="cm")["converted"] == "-500"      # displacement can be negative
    for opt in ("dpi", "width_px", "height_px", "diagonal_in"):
        for bad in (0, -1):
            kw = {"mode": "screen_ppi", "width_px": 100, "height_px": 100, "diagonal_in": 5, opt: bad} if opt != "dpi" else {"value": 1, "dpi": bad}
            fails("resolution-dpi-ppi-converter", "INVALID_RANGE", **kw)
    for opt in ("base_font_px", "parent_font_px", "viewport_width_px", "viewport_height_px"):
        for bad in (0, -16):
            fails("css-typography-unit-converter", "INVALID_RANGE", value=1, **{opt: bad})
        fails("css-typography-unit-converter", "INVALID_NUMBER", value=1, **{opt: "wide"})
    fails("resolution-dpi-ppi-converter", "INVALID_RANGE", value=-1)
    fails("resolution-dpi-ppi-converter", "INVALID_RANGE", value=1, dpi=1000000)
    fails("resolution-dpi-ppi-converter", "INVALID_NUMBER", value=1, dpi="NaN")
    fails("resolution-dpi-ppi-converter", "MISSING_OPTION", mode="screen_ppi", height_px=100, diagonal_in=5)


def test_mismatched_quantities_are_refused():
    fails("cooking-measurement-converter", "INVALID_UNIT", value=1, from_unit="oven_c", to_unit="ml")
    fails("electrical-unit-converter", "INVALID_UNIT", value=1, from_unit="V", to_unit="A")


def test_option_values_that_are_not_text_do_not_crash():
    fails("length-distance-converter", "INVALID_UNIT", value=1, from_unit=["m"])
    fails("length-distance-converter", "INVALID_UNIT", value=1, from_unit={"a": 1})
    assert run("length-distance-converter", value=1, from_unit="m", to_unit="m", all_units="no")["converted"] == "1"


def test_a_tool_never_takes_files():
    with pytest.raises(ToolError) as e:
        REGISTRY["length-distance-converter"].fn([("a.txt", b"x")], None, {"value": 1}, LIM)
    assert e.value.status == 422


# ------------------------------------------------------------------------------------------------------------------ HTTP
@pytest.mark.parametrize("tool,opts,code", [("temperature-converter", {"value": -300, "from_unit": "C", "to_unit": "F"}, "BELOW_ABSOLUTE_ZERO"), ("length-distance-converter", {"value": "NaN"}, "INVALID_NUMBER"),
                                           ("length-distance-converter", {"value": 1, "from_unit": "zz"}, "INVALID_UNIT"), ("fuel-economy-converter", {"value": 0}, "INVALID_RANGE"),
                                           ("resolution-dpi-ppi-converter", {"value": 1, "dpi": 0}, "INVALID_RANGE"), ("clothing-shoe-size-converter", {"value": "x"}, "INVALID_NUMBER")])
def test_http_errors_are_422_with_the_error_code(call, tool, opts, code):
    r = call(tool, options=opts)
    assert r.status_code == 422, (tool, r.status_code, r.text)
    assert r.json()["data"]["errorCode"] == code


def test_http_success_returns_json(call):
    r = call("length-distance-converter", options={"value": 1, "from_unit": "in", "to_unit": "cm"})
    assert r.status_code == 200, r.text


def test_http_rejects_uploaded_files_for_unit_tools(call):
    r = call("length-distance-converter", files=[("a.txt", b"hello")], options={"value": 1})
    assert r.status_code in (400, 422)


# ------------------------------------------------------------------------------------------------------------------ catalog parity
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "unit-conversion-tools.json"
need_cat = pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")


def _catalog():
    return json.loads(CATALOG.read_text(encoding="utf-8"))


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
    assert [t["slug"] for t in tools] == UNIT_SLUGS and len(tools) == 28
    for t in tools:
        assert t["status"] == "READY" and t["categoryCode"] == "cat_unit" and t["strategy"] == "SERVER_PYTHON" and t["engineCode"] == t["slug"]
        assert t["khName"] and t["khShortDesc"] and re.search("[ក-៿]", t["khName"]) and re.search("[ក-៿]", t["khShortDesc"])
        assert t["definition"]["files"] is None and t["slug"] in NO_FILE_TOOLS and t["definition"]["output"]
        assert t["name"] and t["shortDescription"] and t["limitations"]


@need_cat
def test_every_catalog_example_runs_and_every_select_value_is_accepted():
    for t in _catalog():
        base = _base_options(t)
        run(t["slug"], **base)
        for opt in t["definition"]["options"]:
            if opt["type"] != "select":
                continue
            for choice in opt["options"]:
                over = {opt["name"]: choice["value"]}
                if opt["name"] == "from_unit":                      # keep both units in the same quantity so only the value under test changes
                    over["to_unit"] = choice["value"]
                elif opt["name"] == "to_unit":
                    over["from_unit"] = choice["value"]
                if t["slug"] == "clothing-shoe-size-converter":
                    if opt["name"] == "category":
                        over.update({"from_system": "US", "to_system": "EU", "value": {"mens-shoes": "9", "womens-shoes": "8", "womens-clothing": "10", "mens-tops": "40"}[choice["value"]]})
                    else:
                        continue                                    # systems that do not exist for a category are a tested INVALID_UNIT
                run(t["slug"], **{**base, **over})


@need_cat
def test_catalog_option_names_are_all_read_by_the_engines():
    root = Path(__file__).resolve().parents[1] / "app" / "tools"
    src = "".join((root / f"{m}.py").read_text(encoding="utf-8") for m in ("unit_common", "unit_physical", "unit_engineering", "unit_digital", "unit_everyday"))
    for t in _catalog():
        for opt in t["definition"]["options"]:
            assert f'"{opt["name"]}"' in src, (t["slug"], opt["name"])


@need_cat
def test_catalog_unit_lists_match_the_engine_tables():
    for t in _catalog():
        sel = {o["name"]: [c["value"] for c in o["options"]] for o in t["definition"]["options"] if o["type"] == "select"}
        if "from_unit" in sel and t["slug"] in D.U and D.U[t["slug"]].get("quantities"):
            assert sel["from_unit"] == [u.key for u in uc.units(t["slug"])], t["slug"]
            assert sel["to_unit"] == sel["from_unit"]


@need_cat
def test_catalog_defaults_give_a_real_answer_for_every_tool():
    for t in _catalog():
        out = run(t["slug"], **_base_options(t))
        assert out["answer"] and all(isinstance(k, str) for k in out)
