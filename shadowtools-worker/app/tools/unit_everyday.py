"""Unit Conversion Tools, part 4 - electricity, light, sound, radiation and everyday (8): electrical-unit-converter, luminance-illuminance-converter,
sound-decibel-converter, radiation-dose-converter, cooking-measurement-converter, clothing-shoe-size-converter, paper-size-converter, metric-si-prefix-converter.
Standard library only (Decimal, math-free log/exp from Decimal). Size charts are approximate and say so."""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from . import calc_common as cc
from . import unit_common as uc
from . import unit_data as D


@uc.engine
def electrical_unit_converter(o, limits):
    return uc.linear("electrical-unit-converter", o, limits, notes={
        "mismatch": "Pick two units of the same electrical quantity (for example volts and millivolts, or mAh and Ah).",
        "Charge": "mAh and Ah are battery charge: 1 mAh = 3.6 coulombs (1,000 mAh = 1 Ah)."})


@uc.engine
def luminance_illuminance_converter(o, limits):
    return uc.linear("luminance-illuminance-converter", o, limits, notes={
        "mismatch": "Illuminance (lux, foot-candle) is light arriving on a surface; luminance (cd/m², nit) is the brightness of a surface. They cannot be converted into each other without more information.",
        "Illuminance": "Illuminance is light falling on a surface: 1 foot-candle = 10.7639 lux.",
        "Luminance": "Luminance is surface brightness: phone and monitor brightness is quoted in nits (cd/m²)."})


@uc.engine
def radiation_dose_converter(o, limits):
    return uc.linear("radiation-dose-converter", o, limits, notes={
        "mismatch": "Gray (absorbed dose), sievert (equivalent dose), becquerel (activity) and roentgen (exposure) measure different things. Converting between them needs the radiation type and tissue weighting, so only same-kind units are converted.",
        "Absorbed dose": "1 Gy = 100 rad.", "Equivalent dose": "1 Sv = 100 rem. For X-rays and gamma rays 1 Gy of absorbed dose is 1 Sv of equivalent dose, but not for other radiation.",
        "Activity": "1 Ci = 37 GBq (exactly).", "Exposure": "1 R = 0.000258 C/kg (exactly)."})


@uc.engine
def metric_si_prefix_converter(o, limits):
    slug = "metric-si-prefix-converter"
    sig = uc.digits(o)
    f, t = uc.unit_opts(o, slug)
    v = uc.num(o, "value", "the value")
    base = v * uc.ev(f.factor)
    out = base / uc.ev(t.factor)
    ratio = uc.ev(f.factor) / uc.ev(t.factor)
    best = None
    for u in uc.units(slug):
        fct = uc.ev(u.factor)
        if u.key in ("hecto", "deca", "deci", "centi"):
            continue
        if base != 0 and Decimal(1) <= abs(base / fct) < Decimal(1000):
            best = (u, base / fct)
            break
    data = {"answer": f"{uc.fmt(out, sig)} {t.symbol}".strip() if t.symbol else uc.fmt(out, sig), "summary": f"{uc.fmt(v, sig)} {f.symbol or '(no prefix)'} = {uc.fmt(out, sig)} {t.symbol or '(no prefix)'}",
            "quantity": "SI prefix", "value": uc.fmt(v, sig), "from": f.name, "to": t.name, "converted": uc.fmt(out, sig),
            "factor": f"1 {f.label.split(' ')[0]} = {uc.sci(ratio, 15)} {t.label.split(' ')[0]}", "formula": f"{uc.fmt(v, sig)} × {uc.sci(ratio, 15)} = {uc.fmt(out, sig)}",
            "baseUnit": "no prefix (×1)", "inBaseUnit": uc.fmt(base, sig), "scientific": uc.sci(base, sig)}
    if best:
        data["suggestedPrefix"] = f"{uc.fmt(best[1], sig)} {best[0].symbol or '(no prefix)'}"
    if o.bool("all_units", True):
        data["allUnits"] = [{"unit": u.label, "symbol": u.symbol or "-", "value": uc.fmt(base / uc.ev(u.factor), sig)} for u in uc.units(slug)]
    return cc.report(slug, data, limits)


# ------------------------------------------------------------------------------------------------------------ sound and decibels
_REF_P = Decimal("0.00002")      # 20 micropascal
_REF_I = Decimal("1e-12")        # W/m2
_TEN = Decimal(10)
_MODE_LABEL = dict(D.SOUND_MODES)


def _pow10(x: Decimal) -> Decimal:
    return _TEN ** x


def _need_pos(v: Decimal, label: str) -> Decimal:
    if v <= 0:
        raise uc.err("INVALID_RANGE", f"{label[0].upper() + label[1:]} must be greater than zero to take a logarithm.")
    return v


def _nearest_level(db: Decimal) -> str:
    best = min(D.SOUND_LEVELS, key=lambda r: abs(Decimal(r[0]) - db))
    return f"about {best[0]} dB: {best[1]}"


@uc.engine
def sound_decibel_converter(o, limits):
    slug = "sound-decibel-converter"
    sig = uc.digits(o)
    mode = o.str("mode", "spl_to_pa")
    if mode not in _MODE_LABEL:
        raise uc.err("INVALID_UNIT", "Unknown conversion mode. Pick one from the list.")
    v = uc.num(o, "value", "the value")
    db_in = mode in ("spl_to_pa", "spl_to_intensity", "db_to_power", "db_to_voltage", "dbm_to_mw", "dbm_to_dbw", "dbw_to_dbm")
    if db_in and abs(v) > 400:
        raise uc.err("INVALID_RANGE", "Decibel values must be between -400 and 400.")
    spl = None
    if mode == "spl_to_pa":
        out, unit, formula, spl = _REF_P * _pow10(v / 20), "Pa", "p = 20 µPa × 10^(dB ÷ 20)", v
    elif mode == "pa_to_spl":
        out, unit, formula = 20 * (_need_pos(v, "the sound pressure") / _REF_P).log10(), "dB SPL", "dB = 20 × log10(p ÷ 20 µPa)"
        spl = out
    elif mode == "spl_to_intensity":
        out, unit, formula, spl = _REF_I * _pow10(v / 10), "W/m²", "I = 10⁻¹² W/m² × 10^(dB ÷ 10)", v
    elif mode == "intensity_to_spl":
        out, unit, formula = 10 * (_need_pos(v, "the sound intensity") / _REF_I).log10(), "dB", "dB = 10 × log10(I ÷ 10⁻¹² W/m²)"
        spl = out
    elif mode == "db_to_power":
        out, unit, formula = _pow10(v / 10), "× power ratio", "ratio = 10^(dB ÷ 10)"
    elif mode == "power_to_db":
        out, unit, formula = 10 * _need_pos(v, "the power ratio").log10(), "dB", "dB = 10 × log10(ratio)"
    elif mode == "db_to_voltage":
        out, unit, formula = _pow10(v / 20), "× voltage ratio", "ratio = 10^(dB ÷ 20)"
    elif mode == "voltage_to_db":
        out, unit, formula = 20 * _need_pos(v, "the voltage ratio").log10(), "dB", "dB = 20 × log10(ratio)"
    elif mode == "dbm_to_mw":
        out, unit, formula = _pow10(v / 10), "mW", "P(mW) = 10^(dBm ÷ 10)"
    elif mode == "mw_to_dbm":
        out, unit, formula = 10 * _need_pos(v, "the power").log10(), "dBm", "dBm = 10 × log10(P in mW)"
    elif mode == "dbm_to_dbw":
        out, unit, formula = v - 30, "dBW", "dBW = dBm − 30"
    else:
        out, unit, formula = v + 30, "dBm", "dBm = dBW + 30"
    data = {"answer": f"{uc.fmt(out, sig)} {unit}", "summary": f"{uc.fmt(v, sig)} → {uc.fmt(out, sig)} {unit}", "mode": _MODE_LABEL[mode], "value": uc.fmt(v, sig), "converted": uc.fmt(out, sig),
            "unit": unit, "formula": formula, "factor": "Decibels are logarithmic: +10 dB = 10× the power, +20 dB = 10× the amplitude (voltage or pressure)."}
    if spl is not None:
        data["typicalSound"] = _nearest_level(spl)
        if o.bool("all_units", True):
            data["referenceLevels"] = [{"decibels": str(db), "typicalSound": text} for db, text in D.SOUND_LEVELS]
    return cc.report(slug, data, limits)


# ------------------------------------------------------------------------------------------------------------ cooking
_UNITS_COOK = tuple(u for u in uc.units("cooking-measurement-converter"))
_GAS = [(Decimal(m), Decimal(c)) for m, c in D.GAS_MARKS]
_CUP_L = uc.ev("0.2365882365")


def _gas_label(m: Decimal) -> str:
    return {Decimal("0.25"): "1/4", Decimal("0.5"): "1/2"}.get(m, uc.fmt(m))


def _oven(o, f, t, v, sig, limits):
    slug = "cooking-measurement-converter"
    if f.key == "oven_c":
        c = v
    elif f.key == "oven_f":
        c = (v - 32) * 5 / 9
    else:
        hit = [temp for m, temp in _GAS if m == v]
        if not hit:
            raise uc.err("INVALID_RANGE", "Gas mark must be 1/4 (0.25), 1/2 (0.5) or a whole number from 1 to 9.")
        c = hit[0]
    if c < uc.ABS_ZERO_C:
        raise uc.err("BELOW_ABSOLUTE_ZERO", f"{uc.fmt(v, sig)} {f.symbol} is below absolute zero, which cannot exist.")
    mark = min(_GAS, key=lambda r: (abs(r[1] - c), r[0]))
    exact_mark = mark[1] == c
    if t.key == "oven_c":
        out, shown = c, f"{uc.fmt(c, sig)} °C"
    elif t.key == "oven_f":
        out = c * 9 / 5 + 32
        shown = f"{uc.fmt(out, sig)} °F"
    else:
        out, shown = mark[0], f"Gas mark {_gas_label(mark[0])}"
    data = {"answer": shown, "summary": f"{uc.fmt(v, sig)} {f.symbol} = {shown}", "quantity": "Oven temperature", "value": uc.fmt(v, sig), "from": f.name, "to": t.name,
            "converted": uc.fmt(out, sig), "factor": "°F = °C × 9/5 + 32; gas marks are fixed steps (for example gas mark 4 = 180 °C = 350 °F).",
            "formula": f"{uc.fmt(v, sig)} {f.symbol} → {uc.fmt(c, sig)} °C → {shown}", "baseUnit": "degree Celsius (°C)", "inBaseUnit": f"{uc.fmt(c, sig)} °C"}
    if t.key == "oven_gas" or t.key == "gas_mark":
        data["approximate"] = "No" if exact_mark else "Yes - nearest gas mark"
    if o.bool("all_units", True):
        data["allUnits"] = [{"unit": "Celsius", "symbol": "°C", "value": uc.fmt(c, sig)}, {"unit": "Fahrenheit", "symbol": "°F", "value": uc.fmt(c * 9 / 5 + 32, sig)},
                            {"unit": "Gas mark (nearest)", "symbol": "gas", "value": _gas_label(mark[0])}]
    return cc.report(slug, data, limits)


@uc.engine
def cooking_measurement_converter(o, limits):
    slug = "cooking-measurement-converter"
    sig = uc.digits(o)
    f, t = uc.unit_opts(o, slug)
    v = uc.num(o, "value", "the amount")
    if "Oven temperature" in (f.qty, t.qty):
        if f.qty != t.qty:
            raise uc.err("INVALID_UNIT", "Oven temperatures (°C, °F, gas mark) can only be converted to other oven temperatures.")
        return _oven(o, f, t, v, sig, limits)
    if v < 0:
        raise uc.err("INVALID_RANGE", "An amount cannot be negative.")
    if f.qty == t.qty:
        return uc.linear(slug, o, limits, notes={"Volume": "US cups, spoons and ounces are used (1 US cup = 236.5882365 mL); a metric cup is 250 mL.", "Weight": "Ounces and pounds are avoirdupois."})
    key = o.str("ingredient", "none")
    if key == "none" or key not in D.INGREDIENTS:
        if key != "none":
            raise uc.err("INVALID_UNIT", "Unknown ingredient. Pick one from the list.")
        raise uc.err("INVALID_UNIT", "To convert between volume and weight, choose an ingredient (for example flour or sugar): a cup of flour and a cup of water weigh different amounts.")
    name, gpc = D.INGREDIENTS[key][0], Decimal(D.INGREDIENTS[key][1])
    if f.qty == "Volume":
        base = v * uc.ev(f.factor) / _CUP_L * gpc / 1000          # kilograms
        base_label, target_qty = "kilogram (kg)", "Weight"
    else:
        base = v * uc.ev(f.factor) * 1000 / gpc * _CUP_L           # litres
        base_label, target_qty = "litre (L)", "Volume"
    out = base / uc.ev(t.factor)
    data = {"answer": f"{uc.fmt(out, sig)} {t.symbol}", "summary": f"{uc.fmt(v, sig)} {f.symbol} of {name.lower()} = {uc.fmt(out, sig)} {t.symbol}", "quantity": f"{f.qty} to {target_qty.lower()}",
            "value": uc.fmt(v, sig), "from": f.name, "to": t.name, "converted": uc.fmt(out, sig), "ingredient": name, "factor": f"1 US cup of {name.lower()} ≈ {uc.fmt(gpc)} g",
            "formula": f"{uc.fmt(v, sig)} {f.symbol} of {name.lower()} at {uc.fmt(gpc)} g per cup = {uc.fmt(out, sig)} {t.symbol}", "baseUnit": base_label, "inBaseUnit": f"{uc.fmt(base, sig)} {base_label}",
            "note": "Ingredient weights are typical averages (scooped and levelled); packing, humidity and brand change them by 5-15%."}
    if o.bool("all_units", True):
        data["allUnits"] = uc.table(slug, base, target_qty, sig)
    return cc.report(slug, data, limits)


# ------------------------------------------------------------------------------------------------------------ clothing and shoe sizes
_CATS = dict(D.CLOTHING_TYPES)
_SYSTEMS = {"mens-shoes": ("US", "UK", "EU", "CM"), "womens-shoes": ("US", "UK", "EU", "CM"), "womens-clothing": ("US", "UK", "EU", "LETTER"), "mens-tops": ("US", "UK", "EU", "LETTER")}
_LETTERS = ("XS", "S", "M", "L", "XL", "XXL")
_REP = {"womens-clothing": (2, 6, 10, 14, 18, 22), "mens-tops": (34, 36, 40, 44, 48, 52)}
_CUT = {"womens-clothing": (3, 7, 11, 15, 19), "mens-tops": (35, 38, 42, 46, 50)}
_RANGE = {"womens-clothing": (0, 30), "mens-tops": (30, 70)}
_OFFSET = {"womens-clothing": {"UK": 4, "EU": 32}, "mens-tops": {"UK": 0, "EU": 10}}
_HALF = Decimal("0.5")
_SHOE_C = Decimal("22.3")      # calibrated so that US men 9 = UK 8 = EU 42 = 26.5 cm
_INCH_CM = Decimal("2.54")


def _half(x: Decimal) -> Decimal:
    return (x * 2).quantize(Decimal(1), rounding=ROUND_HALF_UP) / 2


def _shoe_cm(cat: str, system: str, v: Decimal) -> Decimal:
    women = cat == "womens-shoes"
    if system == "CM":
        return v
    if system == "EU":
        return v / Decimal("1.5") - Decimal("1.5")
    us = v if system == "US" else (v + 2 if women else v + 1)
    men_us = us - Decimal("1.5") if women else us
    return (men_us + _SHOE_C) * _INCH_CM / 3


def _shoe_from_cm(cat: str, system: str, cm: Decimal) -> Decimal:
    women = cat == "womens-shoes"
    if system == "CM":
        return cm
    if system == "EU":
        return (cm + Decimal("1.5")) * Decimal("1.5")
    men_us = cm / _INCH_CM * 3 - _SHOE_C
    us = men_us + Decimal("1.5") if women else men_us
    return us if system == "US" else (us - 2 if women else us - 1)


def _letter_for(cat: str, us: Decimal) -> str:
    for i, cut in enumerate(_CUT[cat]):
        if us <= cut:
            return _LETTERS[i]
    return _LETTERS[-1]


@uc.engine
def clothing_shoe_size_converter(o, limits):
    slug = "clothing-shoe-size-converter"
    sig = uc.digits(o)
    cat = o.str("category", "mens-shoes")
    if cat not in _CATS:
        raise uc.err("INVALID_UNIT", "Unknown size type. Choose men's shoes, women's shoes, women's clothing or men's tops.")
    fs = (o.str("from_system", "US") or "").upper()
    ts = (o.str("to_system", "EU") or "").upper()
    allowed = _SYSTEMS[cat]
    for which, s in (("from", fs), ("to", ts)):
        if s not in allowed:
            raise uc.err("INVALID_UNIT", f"The {which} sizing system '{s[:12]}' is not used for {_CATS[cat].lower()}. Choose one of: {', '.join(allowed)}.")
    raw = o.raw.get("value")
    shoes = cat.endswith("shoes")
    if fs == "LETTER":
        letter = str(raw).strip().upper() if raw is not None else ""
        if letter not in _LETTERS:
            raise uc.err("INVALID_UNIT", "Letter size must be one of XS, S, M, L, XL or XXL.")
        us = Decimal(_REP[cat][_LETTERS.index(letter)])
        label_in = letter
    else:
        v = uc.parse_num(raw, "the size") if raw is not None and str(raw).strip() != "" else uc.num(o, "value", "the size")
        if v <= 0:
            raise uc.err("INVALID_RANGE", "A size must be greater than zero.")
        label_in = uc.fmt(v, sig)
        if shoes:
            cm = _shoe_cm(cat, fs, v)
        else:
            us = v if fs == "US" else v - _OFFSET[cat][fs]
    if shoes:
        if not (Decimal(8) <= cm <= Decimal(40)):
            raise uc.err("INVALID_RANGE", "That size is outside the range of real shoe sizes (foot lengths of 8 to 40 cm).")
        rows = {s: (_half(_shoe_from_cm(cat, s, cm)) if s != "CM" else cm.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)) for s in allowed}
        out = rows[ts]
        extra = {"footLengthCm": uc.fmt(cm.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))}
        formula = "foot length (cm) → US = 3 × inches − 22.3 (men; women +1.5), UK = US − 1 (men) or US − 2 (women), EU = (cm + 1.5) × 1.5"
    else:
        lo, hi = _RANGE[cat]
        if not (lo <= us <= hi):
            raise uc.err("INVALID_RANGE", f"That size is outside the usual range for {_CATS[cat].lower()} (US {lo} to {hi}).")
        rows = {"US": us, "UK": us + _OFFSET[cat]["UK"], "EU": us + _OFFSET[cat]["EU"], "LETTER": _letter_for(cat, us)}
        out = rows[ts]
        extra = {}
        formula = "UK = US + 4 and EU = US + 32 (women's clothing); UK = US and EU = US + 10 (men's tops); letters use the usual size bands"
    shown = out if isinstance(out, str) else uc.fmt(out, sig)
    data = {"answer": f"{ts.title() if ts == 'LETTER' else ts} {shown}" if ts != "CM" else f"{shown} cm", "summary": f"{_CATS[cat]}: {fs} {label_in} = {ts} {shown}", "category": _CATS[cat],
            "from": f"{fs} {label_in}", "to": ts, "converted": shown, "formula": formula, **extra,
            "note": "Sizes are approximate: brands, countries and fits differ. Check the maker's own size chart, and measure your foot or body when buying online."}
    if o.bool("all_units", True):
        data["allSizes"] = [{"system": ("Foot length (cm)" if s == "CM" else "Letter" if s == "LETTER" else s), "size": (r if isinstance(r, str) else uc.fmt(r, sig))} for s, r in rows.items()]
    return cc.report(slug, data, limits)


# ------------------------------------------------------------------------------------------------------------ paper sizes
_PAPER_POOL = tuple(uc.Unit("Paper", k, k.upper(), v[0], "1") for k, v in D.PAPER.items())
_MM_PER = {"mm": Decimal(1), "cm": Decimal(10), "in": Decimal("25.4"), "pt": Decimal("25.4") / 72}


def _dims(key: str, landscape: bool) -> tuple[Decimal, Decimal]:
    _, w, h = D.PAPER[key]
    w, h = Decimal(str(w)), Decimal(str(h))
    return (h, w) if landscape else (w, h)


@uc.engine
def paper_size_converter(o, limits):
    slug = "paper-size-converter"
    sig = uc.digits(o)
    a = uc.find_unit(slug, o.str("size", "a4"), "paper size", _PAPER_POOL)
    cmp_raw = o.str("compare_to", "letter")
    b = None if (cmp_raw or "").lower() == "none" else uc.find_unit(slug, cmp_raw, "comparison paper size", _PAPER_POOL)
    unit = o.str("unit", "mm")
    if unit not in ("mm", "cm", "in", "pt", "px"):
        raise uc.err("INVALID_UNIT", "Unknown unit. Choose mm, cm, in, pt or px.")
    orient = o.str("orientation", "portrait")
    if orient not in ("portrait", "landscape"):
        raise uc.err("INVALID_UNIT", "Orientation must be portrait or landscape.")
    dpi = uc.positive(o, "dpi", "the resolution (DPI)", default=300, hi=100000)
    per = dict(_MM_PER)
    per["px"] = Decimal("25.4") / dpi
    land = orient == "landscape"
    w, h = _dims(a.key, land)
    name = D.PAPER[a.key][0]
    wu, hu = w / per[unit], h / per[unit]
    unit_txt = "px" if unit == "px" else unit
    data = {"answer": f"{uc.fmt(wu, sig)} × {uc.fmt(hu, sig)} {unit_txt}", "summary": f"{name} ({orient}) = {uc.fmt(wu, sig)} × {uc.fmt(hu, sig)} {unit_txt}", "paper": name, "orientation": orient,
            "width": uc.fmt(wu, sig), "height": uc.fmt(hu, sig), "unit": unit_txt, "widthMm": uc.fmt(w, sig), "heightMm": uc.fmt(h, sig), "widthInches": uc.fmt(w / per["in"], sig), "heightInches": uc.fmt(h / per["in"], sig),
            "widthPoints": uc.fmt(w / per["pt"], sig), "heightPoints": uc.fmt(h / per["pt"], sig),
            "pixelsAtDpi": f"{uc.fmt((w / per['px']).quantize(Decimal(1), rounding=ROUND_HALF_UP))} × {uc.fmt((h / per['px']).quantize(Decimal(1), rounding=ROUND_HALF_UP))} px at {uc.fmt(dpi)} DPI",
            "formula": "ISO 216 sizes (A, B, C) are exact millimetre sizes; US sizes are inches × 25.4 mm."}
    if b is not None:
        w2, h2 = _dims(b.key, land)
        area_a, area_b = w * h, w2 * h2
        pct = (area_a / area_b - 1) * 100
        fit = min(w2 / w, h2 / h)
        data["compareTo"] = D.PAPER[b.key][0]
        data["areaDifference"] = f"{name} is {uc.fmt(abs(pct), 4)}% {'larger' if pct >= 0 else 'smaller'} than {D.PAPER[b.key][0]}"
        data["fitScalePercent"] = uc.fmt(fit * 100, 5)
        data["fitNote"] = f"To print {name} on {D.PAPER[b.key][0]} without cropping, scale it to {uc.fmt(fit * 100, 4)}%."
    if o.bool("all_units", True):
        rows = []
        for k, (nm, _, _) in D.PAPER.items():
            ww, hh = _dims(k, land)
            rows.append({"paper": nm, "width": uc.fmt(ww / per[unit], sig), "height": uc.fmt(hh / per[unit], sig), "unit": unit_txt})
        data["allSizes"] = rows
    return cc.report(slug, data, limits)
