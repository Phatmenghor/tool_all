"""Calculator Tools - health, everyday, units and shapes (8): bmi-calculator, bmr-calorie-calculator, body-fat-calculator, unit-converter,
fuel-trip-cost-calculator, electricity-cost-calculator, geometry-area-volume-calculator, random-number-generator.

The health tools are for general information only (not medical advice). Random numbers come from `secrets.SystemRandom` unless a seed is given."""
from __future__ import annotations

import math
import random
import re
import secrets
from decimal import Decimal, localcontext
from fractions import Fraction

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc

D = Decimal
LB = D("0.45359237")
IN = D("2.54")


# ------------------------------------------------------------------------------------------------------------------------------- body maths
def _body(o: Opts, *, need_weight=True, need_height=True):
    """(weight in kg, height in cm) from metric (kg, cm) or imperial (lb, feet + inches) options."""
    units = cc.choice(o, "units", ("metric", "imperial"), "metric")
    w = h = None
    if need_weight:
        w = cc.need(cc.dec(o, "weight", label="the weight", positive=True, hi=1500), "the weight")
        if units == "imperial":
            w = w * LB
        if not D(2) <= w <= D(650):
            raise ToolError("INVALID_RANGE", "The weight must be between 2 kg (4.4 lb) and 650 kg (1,433 lb).", 422)
    if need_height:
        if units == "metric":
            h = cc.need(cc.dec(o, "height", label="the height (cm)", positive=True, hi=500), "the height")
        else:
            ft = cc.dec(o, "heightFeet", label="the height in feet", default=0, nonneg=True, hi=9) or D(0)
            inch = cc.dec(o, "heightInches", label="the height in inches", default=0, nonneg=True, hi=120) or D(0)
            h = (ft * 12 + inch) * IN
            if h <= 0:
                raise ToolError("MISSING_OPTION", "Please enter the height in feet and inches.", 422)
        if not D(50) <= h <= D(272):
            raise ToolError("INVALID_RANGE", "The height must be between 50 cm (1 ft 8 in) and 272 cm (8 ft 11 in).", 422)
    return units, w, h


def _kg_text(kg: D, units: str) -> str:
    return f"{cc.plain(kg / LB, 1)} lb" if units == "imperial" else f"{cc.plain(kg, 1)} kg"


@cc.hp
def bmi_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    units, w, h = _body(o)
    std = cc.choice(o, "standard", ("who", "asian"), "who")
    m = h / 100
    bmi = w / (m * m)
    cuts = (D("18.5"), D("25"), D("30"), D("35"), D("40")) if std == "who" else (D("18.5"), D("23"), D("27.5"), D("32.5"), D("37.5"))
    names = ("Underweight", "Healthy weight", "Overweight", "Obese class I", "Obese class II", "Obese class III")
    cat = names[sum(1 for c in cuts if bmi >= c)]
    lo, hi = cuts[0] * m * m, cuts[1] * m * m - D("0.05")
    out = {"bmi": cc.num(bmi, 1), "category": cat, "standard": "WHO" if std == "who" else "Asian-Pacific",
           "healthyWeightRange": f"{_kg_text(lo, units)} to {_kg_text(hi, units)}", "healthyBmiRange": f"{cuts[0]} to {cuts[1] - D('0.1')}"}
    if bmi < cuts[0]:
        out["toReachHealthy"] = f"gain about {_kg_text(lo - w, units)}"
    elif bmi >= cuts[1]:
        out["toReachHealthy"] = f"lose about {_kg_text(w - hi, units)}"
    else:
        out["toReachHealthy"] = "you are already in the healthy range"
    out["ranges"] = [{"category": n, "bmiFrom": ("0" if i == 0 else str(cuts[i - 1])), "bmiTo": (str(cuts[i]) if i < len(cuts) else "above")} for i, n in enumerate(names)]
    out["note"] = "BMI is a screening number only. It does not measure body fat, muscle or health. Ask a doctor for advice."
    return cc.report("bmi-calculator", out, limits)


ACTIVITY = {"sedentary": D("1.2"), "light": D("1.375"), "moderate": D("1.55"), "active": D("1.725"), "veryActive": D("1.9")}


@cc.hp
def bmr_calorie_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    units, w, h = _body(o)
    sex = cc.choice(o, "sex", ("male", "female"), "male")
    age = cc.need(cc.dec(o, "age", label="the age", integer=True, lo=15, hi=100), "the age")
    formula = cc.choice(o, "formula", ("mifflin", "harris"), "mifflin")
    act = cc.choice(o, "activity", tuple(ACTIVITY), "light")
    if formula == "mifflin":
        bmr = 10 * w + D("6.25") * h - 5 * age + (5 if sex == "male" else -161)
    elif sex == "male":
        bmr = D("88.362") + D("13.397") * w + D("4.799") * h - D("5.677") * age
    else:
        bmr = D("447.593") + D("9.247") * w + D("3.098") * h - D("4.330") * age
    tdee = bmr * ACTIVITY[act]
    goals = [("Lose weight steadily (about 0.5 kg / 1 lb a week)", -500), ("Maintain weight", 0), ("Gain weight steadily (about 0.5 kg / 1 lb a week)", 500)]
    out = {"bmrCaloriesPerDay": cc.num(bmr.to_integral_value(), 0), "maintenanceCaloriesPerDay": cc.num(tdee.to_integral_value(), 0), "activityLevel": act,
           "activityMultiplier": cc.num(ACTIVITY[act], 3), "formula": "Mifflin-St Jeor" if formula == "mifflin" else "Revised Harris-Benedict",
           "goals": [{"goal": g, "caloriesPerDay": cc.num((tdee + d).to_integral_value(), 0)} for g, d in goals],
           "note": "These are estimates for healthy adults. Do not eat below 1,200 (women) or 1,500 (men) calories a day without a doctor's advice."}
    return cc.report("bmr-calorie-calculator", out, limits)


@cc.hp
def body_fat_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    method = cc.choice(o, "method", ("navy", "bmi"), "navy")
    sex = cc.choice(o, "sex", ("male", "female"), "male")
    units = cc.choice(o, "units", ("metric", "imperial"), "metric")
    k = IN if units == "imperial" else D(1)

    def cm(name, label, hi=300):
        v = cc.need(cc.dec(o, name, label=label, positive=True, hi=hi), label)
        return v * k
    if method == "navy":
        h = cm("height", "the height")
        neck, waist = cm("neck", "the neck size"), cm("waist", "the waist size")
        if sex == "male":
            if waist <= neck:
                raise ToolError("INVALID_RANGE", "The waist must be larger than the neck.", 422)
            bf = 495 / (D("1.0324") - D("0.19077") * (waist - neck).log10() + D("0.15456") * h.log10()) - 450
        else:
            hip = cm("hip", "the hip size")
            if waist + hip <= neck:
                raise ToolError("INVALID_RANGE", "Waist plus hip must be larger than the neck.", 422)
            bf = 495 / (D("1.29579") - D("0.35004") * (waist + hip - neck).log10() + D("0.22100") * h.log10()) - 450
        w = None
        if o.raw.get("weight") not in (None, ""):
            w = cc.dec(o, "weight", label="the weight", positive=True, hi=1500) * (LB if units == "imperial" else 1)
    else:
        h = cm("height", "the height")
        w = cc.need(cc.dec(o, "weight", label="the weight", positive=True, hi=1500), "the weight") * (LB if units == "imperial" else 1)
        if not D(2) <= w <= D(650) or not D(50) <= h <= D(272):
            raise ToolError("INVALID_RANGE", "The weight must be 2 to 650 kg and the height 50 to 272 cm.", 422)
        age = cc.need(cc.dec(o, "age", label="the age", integer=True, lo=15, hi=100), "the age")
        bmi = w / ((h / 100) ** 2)
        bf = D("1.20") * bmi + D("0.23") * age - (D("10.8") if sex == "male" else 0) - D("5.4")
    if not D(2) <= bf <= D(75):
        raise ToolError("INVALID_RANGE", "These measurements give a body fat figure outside the normal range (2% to 75%). Please check them.", 422)
    cuts = ((6, "Essential fat"), (14, "Athletes"), (18, "Fitness"), (25, "Average"), (101, "Above average")) if sex == "male" else \
           ((14, "Essential fat"), (21, "Athletes"), (25, "Fitness"), (32, "Average"), (101, "Above average"))
    cat = next(n for c, n in cuts if bf < c)
    out = {"bodyFatPercent": cc.num(bf, 1), "category": cat, "method": "US Navy tape measure" if method == "navy" else "BMI-based estimate"}
    if w is not None:
        out["fatMass"] = _kg_text(w * bf / 100, units)
        out["leanMass"] = _kg_text(w * (1 - bf / 100), units)
    out["note"] = "This is an estimate. A DEXA scan or a doctor gives a more exact figure."
    return cc.report("body-fat-calculator", out, limits)


# ------------------------------------------------------------------------------------------------------------------------------ unit converter
def _f(s: str) -> Fraction:
    return Fraction(s)


UNITS: dict[str, dict[str, tuple[Fraction, tuple[str, ...]]]] = {
    "length": {"mm": (_f("0.001"), ("millimeter", "millimetre", "millimeters", "millimetres")), "cm": (_f("0.01"), ("centimeter", "centimetre", "centimeters", "centimetres")),
               "m": (_f(1), ("meter", "metre", "meters", "metres")), "km": (_f(1000), ("kilometer", "kilometre", "kilometers", "kilometres")),
               "in": (_f("0.0254"), ("inch", "inches", '"')), "ft": (_f("0.3048"), ("foot", "feet", "'")), "yd": (_f("0.9144"), ("yard", "yards")),
               "mi": (_f("1609.344"), ("mile", "miles")), "nmi": (_f(1852), ("nauticalmile", "nauticalmiles")), "um": (_f("0.000001"), ("micrometer", "micron", "µm"))},
    "mass": {"mg": (_f("0.000001"), ("milligram", "milligrams")), "g": (_f("0.001"), ("gram", "grams")), "kg": (_f(1), ("kilogram", "kilograms", "kilo", "kilos")),
             "t": (_f(1000), ("tonne", "tonnes", "metricton")), "oz": (_f("0.028349523125"), ("ounce", "ounces")), "lb": (_f("0.45359237"), ("lbs", "pound", "pounds")),
             "st": (_f("6.35029318"), ("stone", "stones")), "ton": (_f("907.18474"), ("ustons", "shortton", "shorttons"))},
    "volume": {"ml": (_f("0.001"), ("milliliter", "millilitre", "milliliters", "millilitres", "cc")), "l": (_f(1), ("liter", "litre", "liters", "litres")),
               "m3": (_f(1000), ("cubicmeter", "cubicmetre")), "tsp": (_f("0.00492892159375"), ("teaspoon", "teaspoons")), "tbsp": (_f("0.01478676478125"), ("tablespoon", "tablespoons")),
               "floz": (_f("0.0295735295625"), ("fluidounce", "fluidounces", "usfloz")), "cup": (_f("0.2365882365"), ("cups", "uscup")), "pt": (_f("0.473176473"), ("pint", "pints")),
               "qt": (_f("0.946352946"), ("quart", "quarts")), "gal": (_f("3.785411784"), ("gallon", "gallons", "usgallon")), "galuk": (_f("4.54609"), ("ukgallon", "imperialgallon"))},
    "area": {"mm2": (_f("0.000001"), ()), "cm2": (_f("0.0001"), ("squarecentimeter",)), "m2": (_f(1), ("squaremeter", "sqm")), "ha": (_f(10000), ("hectare", "hectares")),
             "km2": (_f(1000000), ("squarekilometer", "sqkm")), "in2": (_f("0.00064516"), ("squareinch", "sqin")), "ft2": (_f("0.09290304"), ("squarefoot", "squarefeet", "sqft")),
             "yd2": (_f("0.83612736"), ("squareyard", "sqyd")), "acre": (_f("4046.8564224"), ("acres",)), "mi2": (_f("2589988.110336"), ("squaremile", "sqmi"))},
    "speed": {"mps": (_f(1), ("m/s", "meterpersecond")), "kph": (_f(5) / 18, ("km/h", "kmh", "kmph", "kilometerperhour")), "mph": (_f("0.44704"), ("mi/h", "mileperhour", "milesperhour")),
              "knot": (_f(463) / 900, ("knots", "kn", "kt")), "fps": (_f("0.3048"), ("ft/s",))},
    "time": {"ms": (_f("0.001"), ("millisecond", "milliseconds")), "s": (_f(1), ("sec", "second", "seconds")), "min": (_f(60), ("minute", "minutes", "mins")),
             "h": (_f(3600), ("hr", "hour", "hours", "hrs")), "day": (_f(86400), ("days", "d")), "week": (_f(604800), ("weeks", "wk")),
             "month": (_f(2629746), ("months",)), "year": (_f(31556952), ("years", "yr", "yrs"))},
    "data": {"bit": (_f(1) / 8, ("bits",)), "B": (_f(1), ("byte", "bytes")), "KB": (_f(1000), ("kilobyte", "kilobytes")), "MB": (_f(10 ** 6), ("megabyte", "megabytes")),
             "GB": (_f(10 ** 9), ("gigabyte", "gigabytes")), "TB": (_f(10 ** 12), ("terabyte", "terabytes")), "PB": (_f(10 ** 15), ("petabyte", "petabytes")),
             "KiB": (_f(1024), ("kibibyte",)), "MiB": (_f(1024 ** 2), ("mebibyte",)), "GiB": (_f(1024 ** 3), ("gibibyte",)), "TiB": (_f(1024 ** 4), ("tebibyte",))},
    "energy": {"J": (_f(1), ("joule", "joules")), "kJ": (_f(1000), ("kilojoule", "kilojoules")), "cal": (_f("4.184"), ("calorie", "calories")),
               "kcal": (_f(4184), ("kilocalorie", "kilocalories", "Cal")), "Wh": (_f(3600), ("watthour",)), "kWh": (_f(3600000), ("kilowatthour", "kilowatthours")),
               "BTU": (_f("1055.05585262"), ("btu",))},
    "pressure": {"Pa": (_f(1), ("pascal", "pascals")), "kPa": (_f(1000), ("kilopascal",)), "bar": (_f(100000), ("bars",)), "psi": (_f("6894.757293168"), ("poundpersquareinch",)),
                 "atm": (_f(101325), ("atmosphere", "atmospheres")), "mmHg": (_f("133.322387415"), ("torr",))},
    "temperature": {"C": (_f(1), ("celsius", "°c", "degc")), "F": (_f(1), ("fahrenheit", "°f", "degf")), "K": (_f(1), ("kelvin",))},
}


def _alias_map(cat: str) -> dict[str, str]:
    m: dict[str, str] = {}
    for code, (_, al) in UNITS[cat].items():
        for a in (code, *al):
            m[re.sub(r"[\s._-]", "", a).lower()] = code
    # case-sensitive pairs such as MB/Mb are resolved to the capitalised code first
    for code in UNITS[cat]:
        m[code] = code
    return m


def _unit(cat: str, text: str, label: str) -> str:
    t = (text or "").strip()
    amap = _alias_map(cat)
    key = t if t in amap else re.sub(r"[\s._-]", "", t).lower()
    if key not in amap and key.endswith("s") and key[:-1] in amap:
        key = key[:-1]
    if key not in amap:
        raise ToolError("INVALID_OPTION", f"'{t[:30]}' is not a {cat} unit I know. Try one of: {', '.join(UNITS[cat])}.", 422)
    return amap[key]


def _temp(v: Fraction, a: str, b: str) -> Fraction:
    c = v if a == "C" else (v - 32) * 5 / 9 if a == "F" else v - Fraction("273.15")
    if c < Fraction("-273.15"):
        raise ToolError("INVALID_RANGE", "That is below absolute zero (-273.15 °C), which is not possible.", 422)
    return c if b == "C" else c * 9 / 5 + 32 if b == "F" else c + Fraction("273.15")


def _dec(fr: Fraction) -> D:
    with localcontext() as ctx:
        ctx.prec = 40
        return D(fr.numerator) / D(fr.denominator)


def _sig(x: D) -> str:
    if x == 0:
        return "0"
    if abs(x) >= D("1e12") or abs(x) < D("1e-9"):
        return f"{float(x):.10g}"
    q = x.quantize(D(1).scaleb(-10))
    s = format(q, "f").rstrip("0").rstrip(".")
    return s or "0"


DEFAULT_PAIR = {"length": ("km", "mi"), "mass": ("kg", "lb"), "volume": ("l", "gal"), "area": ("m2", "ft2"), "speed": ("kph", "mph"), "time": ("h", "min"),
                "data": ("GB", "MB"), "energy": ("kWh", "kJ"), "pressure": ("bar", "psi"), "temperature": ("C", "F")}


def unit_converter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    cat = cc.choice(o, "category", tuple(UNITS), "length")
    v = cc.need(cc.dec(o, "value", label="the value"), "the value")
    dflt = DEFAULT_PAIR[cat]
    a = _unit(cat, o.str("fromUnit", dflt[0], max_len=40) or dflt[0], "from")
    b = _unit(cat, o.str("toUnit", dflt[1], max_len=40) or dflt[1], "to")
    fv = Fraction(v)
    tbl = UNITS[cat]

    def conv(x: Fraction, u: str, w: str) -> Fraction:
        return _temp(x, u, w) if cat == "temperature" else x * tbl[u][0] / tbl[w][0]
    res = _dec(conv(fv, a, b))
    out = {"category": cat, "value": cc.plain(v, 10), "from": a, "to": b, "converted": _sig(res), "sentence": f"{cc.plain(v, 10)} {a} = {_sig(res)} {b}"}
    if cat != "temperature":
        out["oneFromEquals"] = f"1 {a} = {_sig(_dec(conv(Fraction(1), a, b)))} {b}"
    out["allUnits"] = [{"unit": u, "value": _sig(_dec(conv(fv, a, u)))} for u in tbl]
    return cc.report("unit-converter", out, limits)


# ---------------------------------------------------------------------------------------------------------------------------- fuel and power
GAL = D("3.785411784")
MI = D("1.609344")


@cc.hp
def fuel_trip_cost_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    dist = cc.need(cc.amount(o, "distance", "the distance", positive=True), "the distance")
    if dist > D(1_000_000):
        raise ToolError("INVALID_RANGE", "The distance cannot be more than 1,000,000.", 422)
    dunit = cc.choice(o, "distanceUnit", ("km", "mi"), "km")
    eunit = cc.choice(o, "efficiencyUnit", ("l100km", "kmpl", "mpg"), "l100km")
    eff = cc.need(cc.dec(o, "efficiency", label="the fuel efficiency", positive=True, hi=1000), "the fuel efficiency")
    price = cc.need(cc.amount(o, "fuelPrice", "the fuel price"), "the fuel price")
    punit = cc.choice(o, "priceUnit", ("liter", "gallon"), "liter")
    rt = o.bool("roundTrip", False)
    people = int(cc.dec(o, "passengers", label="the number of people sharing", default=1, integer=True, lo=1, hi=100) or 1)
    km = dist if dunit == "km" else dist * MI
    if rt:
        km *= 2
    liters = km * eff / 100 if eunit == "l100km" else km / eff if eunit == "kmpl" else (km / MI) / eff * GAL
    cost = liters * price if punit == "liter" else liters / GAL * price
    out = {"tripDistance": f"{cc.plain(km, 2)} km ({cc.plain(km / MI, 2)} mi)", "fuelNeededLiters": cc.num(liters, 2), "fuelNeededGallons": cc.num(liters / GAL, 2), "totalFuelCost": M(cost),
           "costPerKm": M(cost / km) if km else "0.00", "costPerMile": M(cost / (km / MI)), "eachPersonPays": M(cost / people), "co2Kg": cc.num(liters * D("2.31"), 1),
           "note": "CO2 is an estimate for petrol (2.31 kg per liter)."}
    return cc.report("fuel-trip-cost-calculator", out, limits)


M = cc.money


@cc.hp
def electricity_cost_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    power = cc.need(cc.amount(o, "power", "the power", positive=True), "the power")
    punit = cc.choice(o, "powerUnit", ("W", "kW"), "W")
    hours = cc.need(cc.dec(o, "hoursPerDay", label="the hours used per day", positive=True, hi=24), "the hours per day")
    days = cc.dec(o, "daysPerMonth", label="the days used per month", default=30, positive=True, hi=31)
    price = cc.need(cc.amount(o, "pricePerKwh", "the price per kWh"), "the price per kWh")
    qty = int(cc.dec(o, "quantity", label="the number of devices", default=1, integer=True, lo=1, hi=100000) or 1)
    kw = (power / 1000 if punit == "W" else power) * qty
    day = kw * hours
    month = day * days
    year = day * days * 12
    out = {"powerUsed": f"{cc.plain(kw * 1000, 2)} W", "kwhPerDay": cc.num(day, 4), "kwhPerMonth": cc.num(month, 3), "kwhPerYear": cc.num(year, 2),
           "costPerHour": M(kw * price), "costPerDay": M(day * price), "costPerMonth": M(month * price), "costPerYear": M(year * price)}
    return cc.report("electricity-cost-calculator", out, limits)


# ---------------------------------------------------------------------------------------------------------------------------------- geometry
SHAPES = ("circle", "ellipse", "rectangle", "square", "triangle", "triangleSides", "trapezoid", "parallelogram", "regularPolygon", "sphere", "cube", "cuboid", "cylinder", "cone", "pyramid")


def _g(x) -> float | int:
    return cc.num(D(repr(float(x))), 6)  # type: ignore[return-value]


def geometry_area_volume_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    shape = cc.choice(o, "shape", SHAPES, "circle")

    def n(name, label, hi=1_000_000_000):
        return float(cc.need(cc.dec(o, name, label=label, positive=True, hi=hi), label))
    pi = math.pi
    out: dict = {"shape": shape}
    if shape == "circle":
        r = n("radius", "the radius")
        out.update(area=_g(pi * r * r), circumference=_g(2 * pi * r), diameter=_g(2 * r))
    elif shape == "ellipse":
        a, b = n("radius", "the first radius"), n("radius2", "the second radius")
        p = pi * (3 * (a + b) - math.sqrt((3 * a + b) * (a + 3 * b)))
        out.update(area=_g(pi * a * b), perimeterApprox=_g(p))
    elif shape == "rectangle":
        l, w = n("length", "the length"), n("width", "the width")
        out.update(area=_g(l * w), perimeter=_g(2 * (l + w)), diagonal=_g(math.hypot(l, w)))
    elif shape == "square":
        s = n("side", "the side")
        out.update(area=_g(s * s), perimeter=_g(4 * s), diagonal=_g(s * math.sqrt(2)))
    elif shape == "triangle":
        b, h = n("base", "the base"), n("height", "the height")
        out.update(area=_g(b * h / 2))
    elif shape == "triangleSides":
        a, b, c = n("side", "side a"), n("side2", "side b"), n("side3", "side c")
        if a + b <= c or a + c <= b or b + c <= a:
            raise ToolError("INVALID_RANGE", "These three sides cannot make a triangle: each side must be shorter than the other two added together.", 422)
        s = (a + b + c) / 2
        area = math.sqrt(max(0.0, s * (s - a) * (s - b) * (s - c)))
        out.update(area=_g(area), perimeter=_g(a + b + c), heightOnSideA=_g(2 * area / a))
    elif shape == "trapezoid":
        a, b, h = n("base", "the first base"), n("base2", "the second base"), n("height", "the height")
        out.update(area=_g((a + b) / 2 * h))
    elif shape == "parallelogram":
        b, h = n("base", "the base"), n("height", "the height")
        out.update(area=_g(b * h))
        if o.raw.get("side") not in (None, ""):
            out["perimeter"] = _g(2 * (b + n("side", "the slanted side")))
    elif shape == "regularPolygon":
        k = int(cc.need(cc.dec(o, "sides", label="the number of sides", integer=True, lo=3, hi=1000), "the number of sides"))
        s = n("side", "the side length")
        out.update(sides=k, area=_g(k * s * s / (4 * math.tan(pi / k))), perimeter=_g(k * s), apothem=_g(s / (2 * math.tan(pi / k))))
    elif shape == "sphere":
        r = n("radius", "the radius")
        out.update(volume=_g(4 / 3 * pi * r ** 3), surfaceArea=_g(4 * pi * r * r), diameter=_g(2 * r))
    elif shape == "cube":
        s = n("side", "the side")
        out.update(volume=_g(s ** 3), surfaceArea=_g(6 * s * s), spaceDiagonal=_g(s * math.sqrt(3)))
    elif shape == "cuboid":
        l, w, h = n("length", "the length"), n("width", "the width"), n("height", "the height")
        out.update(volume=_g(l * w * h), surfaceArea=_g(2 * (l * w + l * h + w * h)), spaceDiagonal=_g(math.sqrt(l * l + w * w + h * h)))
    elif shape == "cylinder":
        r, h = n("radius", "the radius"), n("height", "the height")
        out.update(volume=_g(pi * r * r * h), lateralArea=_g(2 * pi * r * h), surfaceArea=_g(2 * pi * r * (r + h)))
    elif shape == "cone":
        r, h = n("radius", "the radius"), n("height", "the height")
        sl = math.hypot(r, h)
        out.update(volume=_g(pi * r * r * h / 3), slantHeight=_g(sl), surfaceArea=_g(pi * r * (r + sl)))
    else:
        b, h = n("base", "the base side"), n("height", "the height")
        sl = math.sqrt(h * h + (b / 2) ** 2)
        out.update(volume=_g(b * b * h / 3), slantHeight=_g(sl), surfaceArea=_g(b * b + 2 * b * sl))
    for v in out.values():
        if isinstance(v, float) and not math.isfinite(v):
            raise ToolError("NUMBER_TOO_LARGE", "The answer is too large to show.", 422)
    return cc.report("geometry-area-volume-calculator", out, limits)


# ------------------------------------------------------------------------------------------------------------------------------------ random
def random_number_generator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    lo = cc.dec(o, "min", label="the minimum", default=1)
    hi = cc.dec(o, "max", label="the maximum", default=100)
    dp = int(cc.dec(o, "decimals", label="the decimal places", default=0, integer=True, lo=0, hi=8) or 0)
    count = int(cc.dec(o, "count", label="how many numbers", default=1, integer=True, lo=1, hi=1000) or 1)
    if lo > hi:
        raise ToolError("INVALID_RANGE", "The minimum cannot be bigger than the maximum.", 422)
    scale = D(10) ** dp
    a, b = int((lo * scale).to_integral_value(rounding="ROUND_CEILING")), int((hi * scale).to_integral_value(rounding="ROUND_FLOOR"))
    if a > b:
        raise ToolError("INVALID_RANGE", "There is no number in that range with the decimal places you chose.", 422)
    unique, srt = o.bool("unique", False), o.bool("sorted", False)
    seed = (o.str("seed", "", max_len=100) or "").strip()
    rng = random.Random(seed) if seed else secrets.SystemRandom()
    span = b - a + 1
    if unique:
        if count > span:
            raise ToolError("INVALID_RANGE", f"You asked for {count} different numbers but the range only has {span}. Widen the range or lower the count.", 422)
        vals = rng.sample(range(a, b + 1), count) if span <= 2_000_000 else list({rng.randint(a, b) for _ in range(count * 2)})[:count]
        while len(vals) < count:
            x = rng.randint(a, b)
            if x not in vals:
                vals.append(x)
    else:
        vals = [rng.randint(a, b) for _ in range(count)]
    if srt:
        vals.sort()
    nums = [D(v) / scale for v in vals]
    fmt = (lambda x: format(x.quantize(D(1).scaleb(-dp)), "f")) if dp else (lambda x: str(int(x)))
    total = sum(nums, D(0))
    out = {"count": count, "range": f"{fmt(D(a) / scale)} to {fmt(D(b) / scale)}", "numbers": ", ".join(fmt(x) for x in nums), "sum": cc.plain(total, dp), "average": cc.plain(total / count, max(dp, 2)),
           "uniqueNumbers": unique, "source": "repeatable (seed given)" if seed else "cryptographically secure"}
    if count == 1:
        out["number"] = fmt(nums[0])
    return cc.report("random-number-generator", out, limits)
