"""Category 27: Engineering & Science Tools (cat_science). 16 formula tools in pure Python maths; no network and no AI."""
from __future__ import annotations

import math
import re

from . import xkit
from .xkit import area, err, num, rep, sel, text, tool

CAT = "sci"
xkit.group_limits(CAT, {
    "electrical": "Enter plain numbers (scientific notation such as 1e-6 is fine where a text box is shown). Values are checked for sensible ranges. Results are design aids, so always check critical circuits against datasheets and the electrical code.",
    "physics": "Enter plain numbers in the units shown. Results assume ideal conditions and standard gravity of 9.80665 m/s². Use them for learning and quick checks, not for safety-critical design.",
    "chemistry": "Enter plain numbers; chemical formulas may be up to 200 characters. Atomic weights are conventional IUPAC values rounded to the usual lab precision, and solutions are treated as ideal.",
})
G0 = 9.80665
R_GAS = 8.314462618
NA = 6.02214076e23


def g(x, nd=6) -> str:
    if x == 0 or not math.isfinite(x):
        return "0" if x == 0 else "n/a"
    if abs(x) >= 1e7 or abs(x) < 1e-4:
        return f"{x:.{nd - 1}e}"
    return f"{x:.{nd}g}"


def opt(p, name, label=None):
    raw = str(p.get(name, "")).strip()
    if raw == "":
        return None
    try:
        v = float(raw.replace(",", "").replace(" ", ""))
    except ValueError:
        raise err("INVALID_NUMBER", f"{label or name} must be a number like 12 or 1e-6 (got '{raw[:20]}').") from None
    if not math.isfinite(v):
        raise err("INVALID_NUMBER", f"{label or name} must be a finite number.")
    return v


# ------------------------------------------------------------------ 1
@tool(CAT, "ohms-law-electrical-power-calculator", "electrical", "Ohm's Law & Power Calculator", "ឧបករណ៍គណនាច្បាប់អូម និងថាមពលអគ្គិសនី",
      "Solve voltage, current, resistance and power from any two known values, plus AC single-phase and three-phase kVA, kW and power factor.",
      "ដោះស្រាយវ៉ុល កុងសង់ ភាពធន់ និងថាមពល ពីតម្លៃដឹងពីរណាមួយ ព្រមទាំង kVA kW និងកត្តាថាមពល AC មួយហ្វាស និងបីហ្វាស។",
      [num("voltage", "Voltage (V), 0 if unknown", 12.0, 0, 1e9), num("current", "Current (A), 0 if unknown", 2.0, 0, 1e9), num("resistance", "Resistance (Ω), 0 if unknown", 0.0, 0, 1e12), num("power", "Power (W), 0 if unknown", 0.0, 0, 1e15),
       sel("phase", "AC power type", "dc", [("dc", "DC / resistive"), ("single", "AC single-phase"), ("three", "AC three-phase (line voltage)")]), num("pf", "Power factor (AC)", 1.0, 0.01, 1)])
def ohms_law(p, files_in, limits):
    v, i, r, w = (p[k] or None for k in ("voltage", "current", "resistance", "power"))
    known = [x for x in (v, i, r, w) if x]
    if len(known) != 2:
        raise err("NEED_TWO_VALUES", f"Fill in exactly two of voltage, current, resistance and power (leave the others 0). You gave {len(known)}.")
    if v and i:
        r, w = v / i, v * i
    elif v and r:
        i = v / r
        w = v * i
    elif v and w:
        i = w / v
        r = v / i
    elif i and r:
        v = i * r
        w = v * i
    elif i and w:
        v = w / i
        r = v / i
    else:
        i = math.sqrt(w / r)
        v = i * r
    d = {"answer": f"V = {g(v)} V, I = {g(i)} A, R = {g(r)} Ω, P = {g(w)} W", "voltageV": g(v), "currentA": g(i), "resistanceOhm": g(r), "powerW": g(w), "conductanceS": g(1 / r)}
    if p["phase"] != "dc":
        k = math.sqrt(3) if p["phase"] == "three" else 1.0
        kva = k * v * i / 1000
        d.update({"apparentPowerKva": g(kva), "realPowerKw": g(kva * p["pf"]), "reactivePowerKvar": g(kva * math.sqrt(1 - p["pf"] ** 2)), "powerFactor": p["pf"], "formula": "S = √3 × V × I" if k > 1 else "S = V × I"})
    return rep(p, d, limits)


# ------------------------------------------------------------------ 2
_COL = {"black": 0, "brown": 1, "red": 2, "orange": 3, "yellow": 4, "green": 5, "blue": 6, "violet": 7, "purple": 7, "grey": 8, "gray": 8, "white": 9}
_MULT = {**_COL, "gold": -1, "silver": -2}
_TOL = {"brown": 1, "red": 2, "green": 0.5, "blue": 0.25, "violet": 0.1, "grey": 0.05, "gold": 5, "silver": 10}
_TEMPCO = {"brown": 100, "red": 50, "orange": 15, "yellow": 25, "blue": 10, "violet": 5}
_NAMES = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"]
_E96 = [100, 102, 105, 107, 110, 113, 115, 118, 121, 124, 127, 130, 133, 137, 140, 143, 147, 150, 154, 158, 162, 165, 169, 174, 178, 182, 187, 191, 196, 200, 205, 210, 215, 221, 226, 232, 237, 243, 249, 255, 261, 267, 274, 280, 287, 294, 301, 309, 316, 324, 332, 340, 348, 357, 365, 374, 383, 392, 402, 412, 422, 432, 442, 453, 464, 475, 487, 499, 511, 523, 536, 549, 562, 576, 590, 604, 619, 634, 649, 665, 681, 698, 715, 732, 750, 768, 787, 806, 825, 845, 866, 887, 909, 931, 953, 976]
_E96_MUL = {"Z": 0.001, "Y": 0.01, "R": 0.01, "X": 0.1, "S": 0.1, "A": 1, "B": 10, "H": 10, "C": 100, "D": 1000, "E": 10000, "F": 100000}


def ohm_text(v: float) -> str:
    for lim, s in ((1e9, "GΩ"), (1e6, "MΩ"), (1e3, "kΩ")):
        if v >= lim:
            return f"{v / lim:.6g} {s}"
    return f"{v:.6g} Ω"


@tool(CAT, "resistor-color-code-smd-decoder", "electrical", "Resistor Color Code & SMD Decoder", "ឧបករណ៍ដកលេខកូដពណ៌រេស៊ីស្តង់ និង SMD",
      "Decode 4, 5 and 6-band resistor colours to ohms, tolerance and temperature coefficient, find the colours for a value, or decode 3-digit, 4-digit, R-notation and EIA-96 SMD codes.",
      "ដកលេខកូដពណ៌រេស៊ីស្តង់ 4 5 និង 6 ឆ្នូតទៅជាអូម ការអនុញ្ញាត និង tempco រកពណ៌សម្រាប់តម្លៃ ឬដកលេខកូដ SMD 3 ខ្ទង់ 4 ខ្ទង់ R និង EIA-96។",
      [sel("mode", "What to do", "bands", [("bands", "Colours to value"), ("value", "Value to colours"), ("smd", "SMD code to value")]), text("bands", "Colour bands (in order, e.g. brown black red gold)", "brown black red gold", "brown black red gold", "brown black red gold"),
       num("ohms", "Resistance in ohms (for value to colours)", 4700.0, 0.01, 1e10), sel("count", "Bands to show for value to colours", "4", [("4", "4 bands"), ("5", "5 bands")]), sel("tolerance", "Tolerance (value to colours)", "5", [("1", "±1%"), ("2", "±2%"), ("5", "±5%"), ("10", "±10%")]),
       text("smd", "SMD code (for SMD mode)", "103", "103, 4R7, 1002 or 01C", "103")])
def resistor_decoder(p, files_in, limits):
    if p["mode"] == "bands":
        b = [x for x in re.split(r"[\s,;-]+", p["bands"].strip().lower()) if x]
        if len(b) not in (4, 5, 6):
            raise err("INVALID_BANDS", "Give 4, 5 or 6 colour names separated by spaces.")
        nd = 2 if len(b) == 4 else 3
        try:
            digits = int("".join(str(_COL[c]) for c in b[:nd]))
            mult = _MULT[b[nd]]
        except KeyError as e:
            raise err("INVALID_COLOR", f"'{str(e.args[0])[:15]}' is not a valid colour for that band.") from None
        tol = _TOL.get(b[nd + 1]) if len(b) > nd + 1 else 20.0
        if tol is None:
            raise err("INVALID_COLOR", f"'{b[nd + 1]}' is not a tolerance colour.")
        val = digits * 10 ** mult
        d = {"answer": f"{ohm_text(val)} ±{tol:g}%", "ohms": g(val, 8), "readable": ohm_text(val), "tolerancePercent": g(tol), "minOhms": g(val * (1 - tol / 100)), "maxOhms": g(val * (1 + tol / 100)), "bandCount": len(b)}
        if len(b) == 6:
            tc = _TEMPCO.get(b[5])
            if tc is None:
                raise err("INVALID_COLOR", f"'{b[5]}' is not a temperature-coefficient colour.")
            d["tempcoPpmPerC"] = tc
        return rep(p, d, limits)
    if p["mode"] == "value":
        nd = 2 if p["count"] == "4" else 3
        v = p["ohms"]
        exp = math.floor(math.log10(v)) - (nd - 1)
        sig = round(v / 10 ** exp)
        if sig >= 10 ** nd:
            sig //= 10
            exp += 1
        if not -2 <= exp <= 9:
            raise err("OUT_OF_RANGE", "That value cannot be shown with colour bands (0.01 Ω to 99 GΩ).")
        cols = [_NAMES[int(c)] for c in str(sig)] + [_NAMES[exp] if exp >= 0 else ("gold" if exp == -1 else "silver")]
        tc = {"1": "brown", "2": "red", "5": "gold", "10": "silver"}[p["tolerance"]]
        exact = abs(sig * 10 ** exp - v) < v * 1e-9
        return rep(p, {"answer": " ".join(cols + [tc]), "bands": " ".join(cols + [tc]), "valueShown": ohm_text(sig * 10 ** exp), "exactMatch": "yes" if exact else f"no, nearest to {g(v)} Ω", "tolerancePercent": p["tolerance"]}, limits)
    code = p["smd"].strip().upper().replace(" ", "")
    if not code:
        raise err("EMPTY_INPUT", "Please type an SMD code such as 103.")
    m = re.fullmatch(r"(\d*)([RKM])(\d*)", code)
    if m and (m.group(1) or m.group(3)):
        mult = {"R": 1, "K": 1e3, "M": 1e6}[m.group(2)]
        val = float(f"{m.group(1) or 0}.{m.group(3) or 0}") * mult
        kind = "R/K/M notation"
    elif re.fullmatch(r"\d{2}[A-Z]", code):
        n, ch = int(code[:2]), code[2]
        if not 1 <= n <= 96 or ch not in _E96_MUL:
            raise err("INVALID_SMD", "EIA-96 codes are 01 to 96 followed by a multiplier letter (Z, Y, X, A, B, C, D, E, F).")
        val = _E96[n - 1] * _E96_MUL[ch]
        kind = "EIA-96 (1% precision)"
    elif re.fullmatch(r"\d{3,4}", code):
        val = int(code[:-1]) * 10 ** int(code[-1])
        kind = "3 digits (E24)" if len(code) == 3 else "4 digits (precision)"
    else:
        raise err("INVALID_SMD", "Use a code like 103, 1002, 4R7, R47 or 01C.")
    return rep(p, {"answer": ohm_text(val), "ohms": g(val, 8), "readable": ohm_text(val), "codeType": kind}, limits)


# ------------------------------------------------------------------ 3
_E12 = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2]
_E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1]


def nearest_std(v: float, series, up=False):
    dec = math.floor(math.log10(v))
    best = None
    for k in (dec - 1, dec, dec + 1):
        for s in series:
            c = s * 10 ** k
            if up and c < v * (1 - 1e-9):
                continue
            if best is None or abs(math.log(c / v)) < abs(math.log(best / v)):
                best = c
    return best


@tool(CAT, "voltage-divider-led-resistor-calculator", "electrical", "Voltage Divider & LED Resistor Calculator", "ឧបករណ៍គណនា Voltage Divider និងរេស៊ីស្តង់ LED",
      "Calculate a two-resistor voltage divider, or the series resistor for an LED with its power rating and the nearest E12 and E24 standard values.",
      "គណនា voltage divider ពីររេស៊ីស្តង់ ឬរេស៊ីស្តង់ជាស៊េរីសម្រាប់ LED ជាមួយថាមពល និងតម្លៃស្តង់ដារ E12 និង E24 ជិតបំផុត។",
      [sel("mode", "What to calculate", "led", [("led", "LED series resistor"), ("divider", "Voltage divider")]), num("vin", "Supply / input voltage (V)", 5.0, 0.01, 1e6), num("vf", "LED forward voltage (V)", 2.0, 0.1, 10), num("ma", "LED current (mA)", 20.0, 0.1, 5000),
       num("r1", "Divider R1 (Ω)", 10000.0, 0.01, 1e9), num("r2", "Divider R2 (Ω)", 10000.0, 0.01, 1e9), num("target", "Target output voltage for divider (0 = skip)", 0.0, 0, 1e6)])
def voltage_divider_led(p, files_in, limits):
    vin = p["vin"]
    if p["mode"] == "led":
        if vin <= p["vf"]:
            raise err("VOLTAGE_TOO_LOW", "The supply voltage must be higher than the LED forward voltage.")
        i = p["ma"] / 1000
        r = (vin - p["vf"]) / i
        e12, e24 = nearest_std(r, _E12, True), nearest_std(r, _E24, True)
        i_real = (vin - p["vf"]) / e24
        return rep(p, {"answer": f"{g(r)} Ω; use {g(e24)} Ω (E24)", "exactResistorOhm": g(r), "nearestE12AtOrAboveOhm": g(e12), "nearestE24AtOrAboveOhm": g(e24), "resistorPowerW": g(i * i * r), "suggestedWattage": "1/8 W" if i * i * e24 * 2 <= 0.125 else "1/4 W" if i * i * e24 * 2 <= 0.25 else "1/2 W or more (twice the dissipation)",
                       "ledCurrentWithE24mA": f"{i_real * 1000:.2f}", "ledPowerW": g(i * p["vf"]), "supplyPowerW": g(i * vin)}, limits)
    out = vin * p["r2"] / (p["r1"] + p["r2"])
    cur = vin / (p["r1"] + p["r2"])
    d = {"answer": f"Vout = {g(out)} V", "voutV": g(out), "dividerCurrentMa": g(cur * 1000), "r1PowerMw": g(cur ** 2 * p["r1"] * 1000), "r2PowerMw": g(cur ** 2 * p["r2"] * 1000), "ratio": g(out / vin)}
    if p["target"]:
        if p["target"] >= vin:
            raise err("VOLTAGE_TOO_HIGH", "The target output must be below the input voltage.")
        r2 = p["r1"] * p["target"] / (vin - p["target"])
        d.update({"r2NeededForTargetOhm": g(r2), "nearestE24R2Ohm": g(nearest_std(r2, _E24)), "voutWithNearestE24V": g(vin * nearest_std(r2, _E24) / (p["r1"] + nearest_std(r2, _E24)))})
    return rep(p, d, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "rc-rl-lc-filter-frequency-calculator", "electrical", "RC, RL & LC Filter Calculator", "ឧបករណ៍គណនាតម្រង RC RL និង LC",
      "Find the cutoff frequency and time constant of RC and RL filters, or the resonant frequency and Q-factor of an LC circuit.",
      "រកប្រេកង់កាត់ និងថេរពេលនៃតម្រង RC និង RL ឬប្រេកង់ resonance និង Q-factor នៃសៀគ្វី LC។",
      [sel("type", "Circuit", "rc", [("rc", "RC filter"), ("rl", "RL filter"), ("lc", "LC resonant (series RLC)")]), num("r", "Resistance R (Ω)", 1000.0, 0.000001, 1e12), num("c", "Capacitance C (µF)", 0.1, 0.000000001, 1e9), num("l", "Inductance L (mH)", 10.0, 0.000001, 1e9)])
def rc_filter(p, files_in, limits):
    R, C, L = p["r"], p["c"] * 1e-6, p["l"] * 1e-3
    if p["type"] == "rc":
        fc, tau = 1 / (2 * math.pi * R * C), R * C
        return rep(p, {"answer": f"Cutoff {g(fc)} Hz, τ = {g(tau * 1000)} ms", "cutoffHz": g(fc), "timeConstantSeconds": g(tau), "timeConstantMs": g(tau * 1000), "angularCutoffRadS": g(2 * math.pi * fc), "riseTime10to90Ms": g(2.197 * tau * 1000), "attenuationAtCutoffDb": "-3.01"}, limits)
    if p["type"] == "rl":
        fc, tau = R / (2 * math.pi * L), L / R
        return rep(p, {"answer": f"Cutoff {g(fc)} Hz, τ = {g(tau * 1000)} ms", "cutoffHz": g(fc), "timeConstantSeconds": g(tau), "timeConstantMs": g(tau * 1000), "angularCutoffRadS": g(2 * math.pi * fc), "attenuationAtCutoffDb": "-3.01"}, limits)
    f0 = 1 / (2 * math.pi * math.sqrt(L * C))
    q = math.sqrt(L / C) / R
    return rep(p, {"answer": f"Resonant {g(f0)} Hz, Q = {g(q)}", "resonantHz": g(f0), "qFactorSeries": g(q), "bandwidthHz": g(f0 / q), "characteristicImpedanceOhm": g(math.sqrt(L / C)), "reactanceAtResonanceOhm": g(2 * math.pi * f0 * L)}, limits)


# ------------------------------------------------------------------ 5
_AMP = {14: 15, 12: 20, 10: 30, 8: 40, 6: 55, 4: 70, 3: 85, 2: 95, 1: 110, 0: 125}


def awg_mm(n: int) -> float:
    return 0.127 * 92 ** ((36 - n) / 39)


def awg_area(n: int) -> float:
    return math.pi / 4 * awg_mm(n) ** 2


@tool(CAT, "wire-gauge-awg-voltage-drop-calculator", "electrical", "Wire Gauge (AWG) & Voltage Drop Calculator", "ឧបករណ៍គណនាខ្សែ AWG និងការធ្លាក់វ៉ុល",
      "Convert AWG to mm² and back, see typical ampacity, and calculate voltage drop in percent for DC, single-phase and three-phase cables.",
      "បំលែង AWG ទៅ mm² និងត្រឡប់មកវិញ មើលចរន្តអតិបរមាធម្មតា និងគណនាការធ្លាក់វ៉ុលជាភាគរយសម្រាប់ខ្សែ DC មួយហ្វាស និងបីហ្វាស។",
      [num("awg", "Wire gauge (AWG number, 0 to 40)", 12, 0, 40), num("area", "Or give a cross-section in mm² to find the nearest AWG (0 = use AWG)", 0.0, 0, 1000), sel("metal", "Conductor", "cu", [("cu", "Copper"), ("al", "Aluminium")]),
       num("current", "Load current (A)", 10.0, 0, 100000), num("length", "Cable length, one way (m)", 20.0, 0, 100000), num("volts", "System voltage (V)", 12.0, 0.1, 1e6), sel("system", "System", "dc", [("dc", "DC or single-phase AC (out and back)"), ("three", "Three-phase AC")])])
def wire_gauge(p, files_in, limits):
    n = p["awg"]
    if p["area"] > 0:
        n = min(range(0, 41), key=lambda k: abs(awg_area(k) - p["area"]))
    a = awg_area(n)
    rho = 1.724e-8 if p["metal"] == "cu" else 2.82e-8
    r_per_m = rho / (a * 1e-6)
    k = math.sqrt(3) if p["system"] == "three" else 2.0
    drop = k * p["current"] * r_per_m * p["length"]
    pct = drop / p["volts"] * 100
    d = {"answer": f"AWG {n} = {a:.3f} mm², drop {drop:.2f} V ({pct:.2f}%)", "awg": n, "diameterMm": f"{awg_mm(n):.4f}", "areaMm2": f"{a:.4f}", "resistanceOhmPerKm": f"{r_per_m * 1000:.3f}", "voltageDropV": f"{drop:.3f}", "voltageDropPercent": f"{pct:.2f}",
         "powerLossW": f"{p['current'] ** 2 * r_per_m * p['length'] * (3 if p['system'] == 'three' else 2):.2f}", "dropAdvice": "Within the common 3% limit." if pct <= 3 else "Above the common 3% limit. Use a thicker wire or a shorter run."}
    if n in _AMP and p["metal"] == "cu":
        d["typicalAmpacityA"] = _AMP[n]
        d["ampacityNote"] = "Copper at 60 °C in conduit (NEC-style table). Check your local code."
        d["currentWithinAmpacity"] = "yes" if p["current"] <= _AMP[n] else "NO: current is above the typical rating"
    else:
        d["ampacityNote"] = "No standard ampacity listed for this gauge or metal. Check the cable maker's datasheet."
    return rep(p, d, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "battery-runtime-solar-sizing-calculator", "electrical", "Battery Runtime & Solar Sizing Calculator", "ឧបករណ៍គណនាប្រព័ន្ធថ្ម និងបន្ទះសូឡា",
      "Size a battery bank and solar panels from your daily energy use, inverter efficiency, depth of discharge, days of backup and sun hours.",
      "កំណត់ទំហំថ្ម និងបន្ទះសូឡាពីការប្រើថាមពលប្រចាំថ្ងៃ ប្រសិទ្ធភាព inverter ជម្រៅបញ្ចេញ ថ្ងៃបម្រុង និងម៉ោងថ្ងៃ។",
      [num("wh", "Energy used per day (Wh)", 2000.0, 1, 1e9), num("eff", "Inverter efficiency (%)", 90.0, 50, 100), num("dod", "Usable battery depth of discharge (%)", 80.0, 10, 100), num("volts", "Battery bank voltage (V)", 12, 3, 1000), num("autonomy", "Days of backup", 1.0, 0.1, 30),
       num("sun", "Peak sun hours per day", 5.0, 0.5, 12), num("loss", "Solar system losses (%)", 20.0, 0, 70), num("panel", "One panel's rating (W)", 400, 10, 2000), num("load_w", "Constant load for runtime check (W, 0 = skip)", 0.0, 0, 1e7)])
def battery_solar(p, files_in, limits):
    daily = p["wh"] / (p["eff"] / 100)
    bank_wh = daily * p["autonomy"] / (p["dod"] / 100)
    ah = bank_wh / p["volts"]
    pv_w = daily / (p["sun"] * (1 - p["loss"] / 100))
    panels = math.ceil(pv_w / p["panel"] - 1e-9)
    d = {"answer": f"Battery {g(bank_wh)} Wh ({g(ah)} Ah at {p['volts']} V), solar {g(pv_w)} W ({panels} panels)", "dailyEnergyNeededWh": g(daily), "batteryBankWh": g(bank_wh), "batteryBankAh": g(ah), "solarArrayWatts": g(pv_w), "panelsNeeded": panels, "installedSolarWatts": panels * p["panel"], "dailySolarYieldWh": g(panels * p["panel"] * p["sun"] * (1 - p["loss"] / 100))}
    if p["load_w"] > 0:
        hrs = bank_wh * (p["dod"] / 100) * (p["eff"] / 100) / p["load_w"] / p["autonomy"] if False else (bank_wh * p["dod"] / 100 * p["eff"] / 100) / p["load_w"]
        d["runtimeHoursAtLoad"] = g(hrs)
    return rep(p, d, limits)


# ------------------------------------------------------------------ 7
@tool(CAT, "capacitor-series-parallel-reactance-calculator", "electrical", "Series/Parallel Network & Reactance Calculator", "ឧបករណ៍គណនាបណ្តាញស៊េរី/ប៉ារ៉ាឡែល និង Reactance",
      "Combine capacitors, resistors or inductors in series or parallel and get the capacitive or inductive reactance at a frequency.",
      "បូកបញ្ចូលកុងដង់ស្យូ រេស៊ីស្តង់ ឬអាំងឌុចទ័រជាស៊េរី ឬប៉ារ៉ាឡែល ហើយទទួលបាន reactance ទុនភាព ឬអាំងឌុចទីវនៅប្រេកង់មួយ។",
      [sel("kind", "Component", "capacitor", [("capacitor", "Capacitors (µF)"), ("resistor", "Resistors (Ω)"), ("inductor", "Inductors (mH)")]), sel("mode", "Connection", "series", [("series", "Series"), ("parallel", "Parallel")]),
       area("values", "Values, one per line", "10\n10"), num("freq", "Frequency for reactance (Hz)", 1000.0, 0.001, 1e12)])
def series_parallel(p, files_in, limits):
    vals = []
    for ln in p["values"].replace(",", "\n").splitlines():
        if ln.strip():
            try:
                v = float(ln.strip())
            except ValueError:
                raise err("INVALID_NUMBER", f"'{ln.strip()[:20]}' is not a number.") from None
            if v <= 0:
                raise err("INVALID_NUMBER", "Every value must be above zero.")
            vals.append(v)
    if len(vals) < 2:
        raise err("TOO_FEW_VALUES", "Give at least two values, one per line.")
    if len(vals) > 200:
        raise err("TOO_MANY_VALUES", "The limit is 200 values.")
    cap = p["kind"] == "capacitor"
    add = (p["mode"] == "parallel") if cap else (p["mode"] == "series")
    eq = sum(vals) if add else 1 / sum(1 / v for v in vals)
    unit = {"capacitor": "µF", "resistor": "Ω", "inductor": "mH"}[p["kind"]]
    d = {"answer": f"{g(eq)} {unit}", "equivalent": g(eq), "unit": unit, "count": len(vals)}
    w = 2 * math.pi * p["freq"]
    if cap:
        d["capacitiveReactanceOhm"] = g(1 / (w * eq * 1e-6))
    elif p["kind"] == "inductor":
        d["inductiveReactanceOhm"] = g(w * eq * 1e-3)
    return rep(p, d, limits)


# ------------------------------------------------------------------ 16
@tool(CAT, "decibel-rf-link-budget-calculator", "electrical", "Decibel & RF Link Budget Calculator", "ឧបករណ៍គណនាដេស៊ីបែល និង RF Link Budget",
      "Convert dBm, mW and W, calculate free-space path loss (FSPL) by distance and frequency, and check the link margin of a radio link.",
      "បំលែង dBm mW និង W គណនាការបាត់បង់ផ្លូវក្នុងលំហទំនេរ (FSPL) តាមចម្ងាយ និងប្រេកង់ និងពិនិត្យ link margin នៃតំណវិទ្យុ។",
      [num("dbm", "Transmit power (dBm)", 20.0, -150, 100), num("km", "Distance (km)", 1.0, 0.000001, 1e9), num("ghz", "Frequency (GHz)", 2.4, 0.000001, 1000), num("gt", "Transmit antenna gain (dBi)", 3.0, -30, 80), num("gr", "Receive antenna gain (dBi)", 3.0, -30, 80),
       num("loss", "Cable and other losses (dB)", 2.0, 0, 100), num("sens", "Receiver sensitivity (dBm)", -90.0, -200, 0)])
def decibel_rf(p, files_in, limits):
    fspl = 20 * math.log10(p["km"]) + 20 * math.log10(p["ghz"] * 1000) + 32.44
    rx = p["dbm"] + p["gt"] + p["gr"] - fspl - p["loss"]
    margin = rx - p["sens"]
    mw = 10 ** (p["dbm"] / 10)
    lam = 299792458 / (p["ghz"] * 1e9)
    return rep(p, {"answer": f"FSPL {fspl:.2f} dB, received {rx:.2f} dBm, margin {margin:.2f} dB", "transmitMilliwatts": g(mw), "transmitWatts": g(mw / 1000), "transmitDbw": f"{p['dbm'] - 30:.2f}", "fsplDb": f"{fspl:.2f}", "eirpDbm": f"{p['dbm'] + p['gt'] - p['loss']:.2f}", "receivedPowerDbm": f"{rx:.2f}", "receivedPowerMilliwatts": g(10 ** (rx / 10)),
                   "linkMarginDb": f"{margin:.2f}", "linkStatus": "OK" if margin >= 10 else "marginal (under 10 dB, little fade protection)" if margin >= 0 else "FAILS: below the receiver sensitivity", "wavelengthM": g(lam), "maxRangeAtZeroMarginKm": g(p["km"] * 10 ** (margin / 20))}, limits)


# ------------------------------------------------------------------ 8
@tool(CAT, "physics-kinematics-projectile-calculator", "physics", "Kinematics & Projectile Calculator", "ឧបករណ៍គណនាស៊ីនីម៉ាទិក និងចលនាគ្រាប់",
      "Solve any motion problem with constant acceleration (SUVAT: distance, start speed, end speed, acceleration, time) or find the range, peak height and flight time of a projectile.",
      "ដោះស្រាយបញ្ហាចលនាសំទុះថេរ (SUVAT) ឬរកចម្ងាយឆ្ងាយបំផុត កម្ពស់កំពូល និងរយៈពេលហោះនៃគ្រាប់។",
      [sel("mode", "Problem type", "suvat", [("suvat", "Constant acceleration (SUVAT)"), ("projectile", "Projectile")]), text("s", "Distance s (m)", "", "leave empty if unknown", ""), text("u", "Start speed u (m/s)", "", "leave empty if unknown", "0"), text("v", "End speed v (m/s)", "", "leave empty if unknown", ""),
       text("a", "Acceleration a (m/s²)", "", "leave empty if unknown", "10"), text("t", "Time t (s)", "", "leave empty if unknown", "3"), num("speed", "Projectile launch speed (m/s)", 20.0, 0, 1e6), num("angle", "Launch angle (degrees)", 45.0, 0, 90), num("height", "Launch height (m)", 0.0, 0, 1e6), num("gravity", "Gravity (m/s²)", G0, 0.1, 30)])
def kinematics(p, files_in, limits):
    if p["mode"] == "projectile":
        v, th, h0, gr = p["speed"], math.radians(p["angle"]), p["height"], p["gravity"]
        vy, vx = v * math.sin(th), v * math.cos(th)
        t = (vy + math.sqrt(vy * vy + 2 * gr * h0)) / gr
        return rep(p, {"answer": f"Range {g(vx * t)} m, peak {g(h0 + vy * vy / (2 * gr))} m, flight {g(t)} s", "rangeM": g(vx * t), "maxHeightM": g(h0 + vy * vy / (2 * gr)), "flightTimeS": g(t), "timeToPeakS": g(vy / gr), "horizontalSpeed": g(vx), "verticalSpeedAtLaunch": g(vy), "impactSpeed": g(math.hypot(vx, vy - gr * t)),
                       "impactAngleDeg": g(abs(math.degrees(math.atan2(vy - gr * t, vx))))}, limits)
    k = {n: opt(p, n, n) for n in ("s", "u", "v", "a", "t")}
    given = {n for n, x in k.items() if x is not None}
    if len(given) != 3:
        raise err("NEED_THREE_VALUES", f"Fill in exactly three of s, u, v, a and t. You gave {len(given)}.")
    s, u, v, a, t = k["s"], k["u"], k["v"], k["a"], k["t"]
    try:
        if {"u", "a", "t"} == given:
            v, s = u + a * t, u * t + a * t * t / 2
        elif {"u", "v", "t"} == given:
            a, s = (v - u) / t, (u + v) * t / 2
        elif {"u", "v", "a"} == given:
            t, s = (v - u) / a, (v * v - u * u) / (2 * a)
        elif {"u", "s", "t"} == given:
            a = 2 * (s - u * t) / (t * t)
            v = u + a * t
        elif {"u", "s", "a"} == given:
            disc = u * u + 2 * a * s
            if disc < 0:
                raise err("NO_SOLUTION", "These values cannot happen together (the speed would be imaginary).")
            v = math.sqrt(disc)
            t = (v - u) / a
        elif {"u", "v", "s"} == given:
            a, t = (v * v - u * u) / (2 * s), 2 * s / (u + v)
        elif {"v", "a", "t"} == given:
            u = v - a * t
            s = v * t - a * t * t / 2
        elif {"v", "s", "t"} == given:
            u = 2 * s / t - v
            a = (v - u) / t
        elif {"v", "s", "a"} == given:
            disc = v * v - 2 * a * s
            if disc < 0:
                raise err("NO_SOLUTION", "These values cannot happen together (the start speed would be imaginary).")
            u = math.sqrt(disc)
            t = (v - u) / a
        else:
            u = (s - a * t * t / 2) / t
            v = u + a * t
    except ZeroDivisionError:
        raise err("NO_SOLUTION", "These values lead to a division by zero (for example time or acceleration of 0). Check them.") from None
    return rep(p, {"answer": f"s = {g(s)} m, u = {g(u)} m/s, v = {g(v)} m/s, a = {g(a)} m/s², t = {g(t)} s", "distanceM": g(s), "startSpeed": g(u), "endSpeed": g(v), "acceleration": g(a), "timeS": g(t), "solvedFor": ", ".join(sorted({"s", "u", "v", "a", "t"} - given))}, limits)


# ------------------------------------------------------------------ 9
_P = {"atm": 101325.0, "kPa": 1000.0, "bar": 1e5, "Pa": 1.0, "mmHg": 133.322387415, "psi": 6894.757293168}
_V = {"L": 1e-3, "m3": 1.0, "mL": 1e-6}


def _tk(v, u):
    return v + 273.15 if u == "C" else (v - 32) * 5 / 9 + 273.15 if u == "F" else v


@tool(CAT, "ideal-gas-law-calculator", "chemistry", "Ideal Gas Law Calculator", "ឧបករណ៍គណនាច្បាប់ឧស្ម័នឧត្តមគតិ",
      "Solve PV = nRT for the pressure, volume, moles or temperature you leave empty, with common units.",
      "ដោះស្រាយ PV = nRT សម្រាប់សម្ពាធ មាឌ ម៉ូល ឬសីតុណ្ហភាពដែលអ្នកទុកទទេ ជាមួយឯកតាទូទៅ។",
      [text("pressure", "Pressure", "1", "leave empty to solve", "1"), sel("p_unit", "Pressure unit", "atm", [(k, k) for k in _P]), text("volume", "Volume", "", "leave empty to solve", ""), sel("v_unit", "Volume unit", "L", [("L", "Litres"), ("m3", "Cubic metres"), ("mL", "Millilitres")]),
       text("moles", "Amount (mol)", "1", "leave empty to solve", "1"), text("temp", "Temperature", "273.15", "leave empty to solve", "273.15"), sel("t_unit", "Temperature unit", "K", [("K", "Kelvin"), ("C", "Celsius"), ("F", "Fahrenheit")])])
def ideal_gas(p, files_in, limits):
    P, V, n, T = opt(p, "pressure", "Pressure"), opt(p, "volume", "Volume"), opt(p, "moles", "Amount"), opt(p, "temp", "Temperature")
    if sum(x is None for x in (P, V, n, T)) != 1:
        raise err("LEAVE_ONE_EMPTY", "Leave exactly one of pressure, volume, amount and temperature empty so it can be solved.")
    Pp = P * _P[p["p_unit"]] if P is not None else None
    Vv = V * _V[p["v_unit"]] if V is not None else None
    Tk = _tk(T, p["t_unit"]) if T is not None else None
    for nm, x in (("Pressure", Pp), ("Volume", Vv), ("Amount", n), ("Temperature (in kelvin)", Tk)):
        if x is not None and x <= 0:
            raise err("INVALID_NUMBER", f"{nm} must be above zero.")
    if Pp is None:
        Pp = n * R_GAS * Tk / Vv
        res = (f"{g(Pp / _P[p['p_unit']])} {p['p_unit']}", "pressure")
    elif Vv is None:
        Vv = n * R_GAS * Tk / Pp
        res = (f"{g(Vv / _V[p['v_unit']])} {p['v_unit']}", "volume")
    elif n is None:
        n = Pp * Vv / (R_GAS * Tk)
        res = (f"{g(n)} mol", "moles")
    else:
        Tk = Pp * Vv / (n * R_GAS)
        res = (f"{g(Tk)} K ({g(Tk - 273.15)} °C)", "temperature")
    return rep(p, {"answer": res[0], "solvedFor": res[1], "pressurePa": g(Pp), "pressureAtm": g(Pp / 101325), "volumeL": g(Vv * 1000), "volumeM3": g(Vv), "moles": g(n), "temperatureK": g(Tk), "temperatureC": g(Tk - 273.15), "gasConstantUsed": "8.314462618 J/(mol·K)"}, limits)


# ------------------------------------------------------------------ 11 (before 10, needs the table)
_EL = dict(H=1.008, He=4.0026, Li=6.94, Be=9.0122, B=10.81, C=12.011, N=14.007, O=15.999, F=18.998, Ne=20.180, Na=22.990, Mg=24.305, Al=26.982, Si=28.085, P=30.974, S=32.06, Cl=35.45, Ar=39.95, K=39.098, Ca=40.078, Sc=44.956, Ti=47.867, V=50.942, Cr=51.996,
           Mn=54.938, Fe=55.845, Co=58.933, Ni=58.693, Cu=63.546, Zn=65.38, Ga=69.723, Ge=72.630, As=74.922, Se=78.971, Br=79.904, Kr=83.798, Rb=85.468, Sr=87.62, Y=88.906, Zr=91.224, Nb=92.906, Mo=95.95, Tc=98.0, Ru=101.07, Rh=102.91, Pd=106.42, Ag=107.87, Cd=112.41,
           In=114.82, Sn=118.71, Sb=121.76, Te=127.60, I=126.90, Xe=131.29, Cs=132.91, Ba=137.33, La=138.91, Ce=140.12, Pr=140.91, Nd=144.24, Pm=145.0, Sm=150.36, Eu=151.96, Gd=157.25, Tb=158.93, Dy=162.50, Ho=164.93, Er=167.26, Tm=168.93, Yb=173.05, Lu=174.97,
           Hf=178.49, Ta=180.95, W=183.84, Re=186.21, Os=190.23, Ir=192.22, Pt=195.08, Au=196.97, Hg=200.59, Tl=204.38, Pb=207.2, Bi=208.98, Po=209.0, At=210.0, Rn=222.0, Fr=223.0, Ra=226.0, Ac=227.0, Th=232.04, Pa=231.04, U=238.03, Np=237.0, Pu=244.0, Am=243.0,
           Cm=247.0, Bk=247.0, Cf=251.0, Es=252.0, Fm=257.0, Md=258.0, No=259.0, Lr=266.0, Rf=267.0, Db=268.0, Sg=269.0, Bh=270.0, Hs=277.0, Mt=278.0, Ds=281.0, Rg=282.0, Cn=285.0, Nh=286.0, Fl=289.0, Mc=290.0, Lv=293.0, Ts=294.0, Og=294.0)


def parse_formula(f: str) -> dict:
    s = f.strip().replace("·", ".").replace("•", ".").replace("*", ".").replace(" ", "")
    s = s.translate(str.maketrans("₀₁₂₃₄₅₆₇₈₉", "0123456789"))
    if not s or len(s) > 200:
        raise err("INVALID_FORMULA", "Type a chemical formula of up to 200 characters, such as Ca(OH)2.")
    total: dict = {}
    for part in s.split("."):
        m = re.match(r"^(\d+)(.*)$", part)
        mult, body = (int(m.group(1)), m.group(2)) if m else (1, part)
        if not body:
            raise err("INVALID_FORMULA", "A hydrate dot must be followed by a formula, like CuSO4·5H2O.")
        stack = [{}]
        i = 0
        while i < len(body):
            c = body[i]
            if c in "([{":
                stack.append({})
                i += 1
            elif c in ")]}":
                if len(stack) < 2:
                    raise err("INVALID_FORMULA", "There is a closing bracket without an opening one.")
                i += 1
                j = i
                while j < len(body) and body[j].isdigit():
                    j += 1
                k = int(body[i:j] or 1)
                top = stack.pop()
                for el, cnt in top.items():
                    stack[-1][el] = stack[-1].get(el, 0) + cnt * k
                i = j
            elif c.isupper():
                j = i + 1
                while j < len(body) and body[j].islower():
                    j += 1
                el = body[i:j]
                if el not in _EL:
                    if len(el) > 1 and el[:1] in _EL:
                        el, j = el[:1], i + 1
                    else:
                        raise err("UNKNOWN_ELEMENT", f"'{el}' is not a chemical element. Element symbols start with a capital letter, like Ca or Cl.")
                k0 = j
                while j < len(body) and body[j].isdigit():
                    j += 1
                stack[-1][el] = stack[-1].get(el, 0) + int(body[k0:j] or 1)
                i = j
            else:
                raise err("INVALID_FORMULA", f"The character '{c}' is not allowed in a formula.")
        if len(stack) != 1:
            raise err("INVALID_FORMULA", "There is an opening bracket without a closing one.")
        for el, cnt in stack[0].items():
            total[el] = total.get(el, 0) + cnt * mult
    return total


def formula_mass(f: str) -> float:
    return sum(_EL[e] * n for e, n in parse_formula(f).items())


@tool(CAT, "molar-mass-formula-parser", "chemistry", "Molar Mass & Formula Parser", "ឧបករណ៍គណនាម៉ាស់ម៉ូល និងអានរូបមន្តគីមី",
      "Read a chemical formula with brackets and hydrates, such as Ca(OH)2 or CuSO4·5H2O, and get the molar mass, atom counts and percent composition.",
      "អានរូបមន្តគីមីដែលមានតង្កៀប និងទឹកគ្រីស្តាល់ ដូចជា Ca(OH)2 ឬ CuSO4·5H2O ហើយទទួលបានម៉ាស់ម៉ូល ចំនួនអាតូម និងភាគរយសមាសភាព។",
      [text("formula", "Chemical formula", "Ca(OH)2", "CuSO4·5H2O", "Ca(OH)2"), num("grams", "Optional: grams of the substance to convert to moles (0 = skip)", 0.0, 0, 1e12)])
def molar_mass(p, files_in, limits):
    comp = parse_formula(p["formula"])
    mm = sum(_EL[e] * n for e, n in comp.items())
    rows = [{"element": e, "atoms": n, "atomic mass": f"{_EL[e]:.4f}", "mass in formula": f"{_EL[e] * n:.4f}", "percent by mass": f"{_EL[e] * n / mm * 100:.2f}"} for e, n in sorted(comp.items(), key=lambda kv: (kv[0] != "C", kv[0] != "H", kv[0]))]
    d = {"answer": f"{mm:.3f} g/mol", "molarMassGramsPerMol": f"{mm:.4f}", "elements": len(comp), "totalAtoms": sum(comp.values())}
    if p["grams"] > 0:
        d["molesFromGrams"] = g(p["grams"] / mm)
        d["moleculesFromGrams"] = g(p["grams"] / mm * NA)
    d["composition"] = rows
    return rep(p, d, limits)


# ------------------------------------------------------------------ 10
@tool(CAT, "chemistry-molarity-dilution-calculator", "chemistry", "Molarity & Dilution Calculator", "ឧបករណ៍គណនាម៉ូឡារីតេ និងការលាយរំលាយ",
      "Calculate molarity (mol/L), the mass of solute needed from molarity and molar mass, or solve a dilution C1V1 = C2V2.",
      "គណនាម៉ូឡារីតេ (mol/L) ម៉ាស់សារធាតុរំលាយដែលត្រូវការ ឬដោះស្រាយការរំលាយ C1V1 = C2V2។",
      [sel("mode", "What to calculate", "molarity", [("molarity", "Molarity from mass"), ("mass", "Mass needed for a solution"), ("dilution", "Dilution C1V1 = C2V2")]), text("mass", "Mass of solute (g)", "5.844", "grams", "5.844"), text("mw", "Molar mass (g/mol) or a formula like NaCl", "NaCl", "58.44 or NaCl", "NaCl"),
       text("volume", "Solution volume (L)", "0.1", "litres", "0.1"), text("molarity", "Molarity (mol/L)", "1", "mol/L", "1"), text("c1", "C1 (stock concentration)", "10", "leave empty to solve", "10"), text("v1", "V1 (stock volume)", "", "leave empty to solve", ""), text("c2", "C2 (final concentration)", "1", "leave empty to solve", "1"), text("v2", "V2 (final volume)", "100", "leave empty to solve", "100")])
def molarity(p, files_in, limits):
    def mw():
        raw = p["mw"].strip()
        if not raw:
            raise err("EMPTY_INPUT", "Please enter the molar mass or a formula.")
        try:
            v = float(raw)
        except ValueError:
            return formula_mass(raw)
        if v <= 0:
            raise err("INVALID_NUMBER", "The molar mass must be above zero.")
        return v
    if p["mode"] == "molarity":
        m, V = opt(p, "mass", "Mass"), opt(p, "volume", "Volume")
        if m is None or V is None or V <= 0 or m < 0:
            raise err("MISSING_OPTION", "Enter the mass and a volume above zero.")
        w = mw()
        mol = m / w
        return rep(p, {"answer": f"{g(mol / V)} mol/L", "molarityMolPerL": g(mol / V), "moles": g(mol), "molarMassUsed": g(w), "millimolar": g(mol / V * 1000), "gramsPerLitre": g(m / V)}, limits)
    if p["mode"] == "mass":
        M, V = opt(p, "molarity", "Molarity"), opt(p, "volume", "Volume")
        if M is None or V is None or M < 0 or V <= 0:
            raise err("MISSING_OPTION", "Enter the molarity and a volume above zero.")
        w = mw()
        return rep(p, {"answer": f"{g(M * V * w)} g", "gramsNeeded": g(M * V * w), "moles": g(M * V), "molarMassUsed": g(w)}, limits)
    k = {n: opt(p, n, n.upper()) for n in ("c1", "v1", "c2", "v2")}
    miss = [n for n, x in k.items() if x is None]
    if len(miss) != 1:
        raise err("LEAVE_ONE_EMPTY", "Leave exactly one of C1, V1, C2 and V2 empty so it can be solved.")
    if any(x is not None and x <= 0 for x in k.values()):
        raise err("INVALID_NUMBER", "All values must be above zero.")
    c1, v1, c2, v2 = k["c1"], k["v1"], k["c2"], k["v2"]
    if miss[0] == "c1":
        c1 = c2 * v2 / v1
    elif miss[0] == "v1":
        v1 = c2 * v2 / c1
    elif miss[0] == "c2":
        c2 = c1 * v1 / v2
    else:
        v2 = c1 * v1 / c2
    if c2 > c1 * (1 + 1e-9):
        raise err("NOT_A_DILUTION", "The final concentration cannot be higher than the stock concentration.")
    return rep(p, {"answer": f"{miss[0].upper()} = {g({'c1': c1, 'v1': v1, 'c2': c2, 'v2': v2}[miss[0]])}", "c1": g(c1), "v1": g(v1), "c2": g(c2), "v2": g(v2), "solventToAdd": g(v2 - v1), "dilutionFactor": g(c1 / c2)}, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "ph-poh-buffer-henderson-calculator", "chemistry", "pH, pOH & Buffer Calculator", "ឧបករណ៍គណនា pH pOH និងសូលុយស្យុងបាហ្វើរ",
      "Convert between pH, pOH, [H+] and [OH-], find the pH of a strong acid or base, and calculate buffer pH with the Henderson-Hasselbalch equation.",
      "បំលែងរវាង pH pOH [H+] និង [OH-] រក pH នៃអាស៊ីត ឬបាសខ្លាំង និងគណនា pH បាហ្វើរដោយសមីការ Henderson-Hasselbalch។",
      [sel("mode", "Start from", "ph", [("ph", "pH"), ("poh", "pOH"), ("h", "[H+] (mol/L)"), ("oh", "[OH-] (mol/L)"), ("acid", "Strong acid concentration (mol/L)"), ("base", "Strong base concentration (mol/L)"), ("buffer", "Buffer (Henderson-Hasselbalch)")]),
       text("value", "Value (use 1e-5 style for tiny numbers)", "3", "3 or 1e-3", "3"), text("pka", "Buffer pKa", "4.76", "4.76", "4.76"), text("base_conc", "Buffer base [A-] (mol/L)", "0.1", "0.1", "0.1"), text("acid_conc", "Buffer weak acid [HA] (mol/L)", "0.1", "0.1", "0.1")])
def ph_calc(p, files_in, limits):
    KW = 1e-14
    mode = p["mode"]
    if mode == "buffer":
        pka, a, ha = opt(p, "pka", "pKa"), opt(p, "base_conc", "[A-]"), opt(p, "acid_conc", "[HA]")
        if None in (pka, a, ha) or a <= 0 or ha <= 0:
            raise err("MISSING_OPTION", "Enter pKa and both concentrations above zero.")
        ph = pka + math.log10(a / ha)
        ratio_note = "Best buffering is within 1 pH unit of the pKa (ratio 0.1 to 10)." if 0.1 <= a / ha <= 10 else "The ratio is outside 0.1 to 10, so the buffer is weak."
        return rep(p, {"answer": f"pH = {ph:.3f}", "pH": f"{ph:.3f}", "pOH": f"{14 - ph:.3f}", "ratioBaseToAcid": g(a / ha), "bufferNote": ratio_note}, limits)
    v = opt(p, "value", "Value")
    if v is None:
        raise err("EMPTY_INPUT", "Please enter a value.")
    if mode == "ph":
        h = 10 ** -v
    elif mode == "poh":
        h = KW / 10 ** -v
    elif mode == "h":
        if v <= 0:
            raise err("INVALID_NUMBER", "A concentration must be above zero.")
        h = v
    elif mode == "oh":
        if v <= 0:
            raise err("INVALID_NUMBER", "A concentration must be above zero.")
        h = KW / v
    elif mode == "acid":
        if v <= 0:
            raise err("INVALID_NUMBER", "A concentration must be above zero.")
        h = (v + math.sqrt(v * v + 4 * KW)) / 2
    else:
        if v <= 0:
            raise err("INVALID_NUMBER", "A concentration must be above zero.")
        h = KW / ((v + math.sqrt(v * v + 4 * KW)) / 2)
    ph = -math.log10(h)
    if not -2 <= ph <= 16:
        raise err("OUT_OF_RANGE", "That gives a pH outside the practical range of -2 to 16.")
    return rep(p, {"answer": f"pH {ph:.3f}", "pH": f"{ph:.3f}", "pOH": f"{14 - ph:.3f}", "hydrogenIonMolPerL": g(h), "hydroxideIonMolPerL": g(KW / h), "nature": "acidic" if ph < 6.9995 else "basic" if ph > 7.0005 else "neutral", "assumption": "25 °C, Kw = 1e-14, strong acids and bases fully dissociate"}, limits)


# ------------------------------------------------------------------ 13
_T = {"s": 1.0, "min": 60.0, "h": 3600.0, "d": 86400.0, "y": 31557600.0}


@tool(CAT, "radioactive-half-life-decay-calculator", "physics", "Radioactive Half-Life & Decay Calculator", "ឧបករណ៍គណនាពាក់កណ្តាលជីវិត និងការបំបែកវិទ្យុសកម្ម",
      "From the starting amount, elapsed time and half-life, get the amount left, decay constant, mean life, time to reach a level, and the activity in becquerels.",
      "ពីបរិមាណដំបូង ពេលកន្លងផុត និងពាក់កណ្តាលជីវិត ទទួលបានបរិមាណនៅសល់ ថេរបំបែក អាយុជាមធ្យម ពេលដល់កម្រិត និងសកម្មភាពជា becquerel។",
      [num("n0", "Starting amount (any unit)", 100.0, 0, 1e30), num("t", "Time that has passed", 5730.0, 0, 1e18), num("half", "Half-life", 5730.0, 1e-12, 1e18), sel("unit", "Time unit (for both)", "y", [("s", "Seconds"), ("min", "Minutes"), ("h", "Hours"), ("d", "Days"), ("y", "Years")]),
       num("target", "Find the time until this % remains (0 = skip)", 10.0, 0, 99.999), num("molar", "Optional: molar mass g/mol, if the amount is in grams (0 = skip)", 0.0, 0, 1000)])
def half_life(p, files_in, limits):
    lam = math.log(2) / (p["half"] * _T[p["unit"]])
    frac = 0.5 ** (p["t"] / p["half"])
    d = {"answer": f"{g(p['n0'] * frac)} left ({frac * 100:.4g}%)", "remaining": g(p["n0"] * frac), "remainingPercent": f"{frac * 100:.6g}", "decayed": g(p["n0"] * (1 - frac)), "halfLivesElapsed": g(p["t"] / p["half"]), "decayConstantPerSecond": g(lam), "decayConstantPerUnit": g(lam * _T[p["unit"]]), "meanLifeInUnit": g(p["half"] / math.log(2))}
    if p["target"] > 0:
        d["timeToReachTarget"] = f"{g(p['half'] * math.log2(100 / p['target']))} {p['unit']}"
    if p["molar"] > 0:
        atoms = p["n0"] / p["molar"] * NA
        act = lam * atoms
        d.update({"initialAtoms": g(atoms), "initialActivityBq": g(act), "initialActivityCi": g(act / 3.7e10), "activityNowBq": g(act * frac)})
    return rep(p, d, limits)


# ------------------------------------------------------------------ 14
@tool(CAT, "gear-ratio-pulley-rpm-torque-calculator", "physics", "Gear Ratio, Pulley RPM & Torque Calculator", "ឧបករណ៍គណនាសមាមាត្រប្រដាប់ធ្មេញ RPM រ៉ូល និងកម្លាំងបង្វិល",
      "Get the gear or pulley ratio, output RPM, output torque and the length of an open belt for two pulleys.",
      "ទទួលបានសមាមាត្រប្រដាប់ធ្មេញ ឬរ៉ូល RPM ចេញ កម្លាំងបង្វិលចេញ និងប្រវែងខ្សែក្រវ៉ាត់បើកសម្រាប់រ៉ូលពីរ។",
      [num("driver", "Driver gear teeth or pulley diameter", 20.0, 0.001, 1e7), num("driven", "Driven gear teeth or pulley diameter", 60.0, 0.001, 1e7), num("rpm", "Input speed (RPM)", 1800.0, 0, 1e7), num("torque", "Input torque (N·m)", 10.0, 0, 1e9), num("eff", "Efficiency (%)", 100.0, 1, 100),
       num("center", "Belt: centre distance (same unit as the diameters, 0 = skip)", 0.0, 0, 1e7)])
def gear_ratio(p, files_in, limits):
    ratio = p["driven"] / p["driver"]
    out_rpm = p["rpm"] / ratio
    out_t = p["torque"] * ratio * p["eff"] / 100
    d = {"answer": f"Ratio {g(ratio)}:1, output {g(out_rpm)} RPM, {g(out_t)} N·m", "gearRatio": g(ratio), "speedRatio": f"1:{g(ratio)}", "outputRpm": g(out_rpm), "outputTorqueNm": g(out_t), "inputPowerKw": g(p["torque"] * p["rpm"] * 2 * math.pi / 60 / 1000), "outputPowerKw": g(out_t * out_rpm * 2 * math.pi / 60 / 1000),
         "type": "speed reduction (more torque)" if ratio > 1 else "speed increase (less torque)" if ratio < 1 else "1:1"}
    if p["center"] > 0:
        D1, D2, C = p["driver"], p["driven"], p["center"]
        if C <= abs(D1 - D2) / 2:
            raise err("CENTRE_TOO_SMALL", "The centre distance must be larger than half the difference of the diameters.")
        d["openBeltLength"] = g(2 * C + math.pi * (D1 + D2) / 2 + (D1 - D2) ** 2 / (4 * C))
        d["wrapAngleSmallPulleyDeg"] = g(180 - 2 * math.degrees(math.asin(abs(D2 - D1) / (2 * C))))
    return rep(p, d, limits)


# ------------------------------------------------------------------ 15
_FLUID = {"water": ("Water 20 °C", 998.2, 1.002e-3), "air": ("Air 20 °C", 1.204, 1.825e-5), "oil": ("Light oil (SAE 10)", 870.0, 0.08), "custom": ("Custom fluid", 0, 0)}


@tool(CAT, "fluid-reynolds-pipe-flow-calculator", "physics", "Reynolds Number & Pipe Flow Calculator", "ឧបករណ៍គណនាលេខ Reynolds និងលំហូរក្នុងបំពង់",
      "Find the Reynolds number, the flow regime (laminar, transitional, turbulent), flow rate, friction factor and pressure drop of a fluid in a round pipe.",
      "រកលេខ Reynolds របបលំហូរ (laminar transitional turbulent) អត្រាលំហូរ កត្តាកកិត និងការធ្លាក់សម្ពាធនៃរាវក្នុងបំពង់មូល។",
      [sel("fluid", "Fluid", "water", [(k, v[0]) for k, v in _FLUID.items()]), num("velocity", "Flow velocity (m/s)", 1.0, 0, 1e5), num("diameter", "Pipe inner diameter (mm)", 50.0, 0.01, 1e5), num("density", "Custom fluid density (kg/m³)", 1000.0, 0.001, 1e5), num("viscosity", "Custom dynamic viscosity (Pa·s)", 0.001, 1e-9, 1e5),
       num("length", "Pipe length for pressure drop (m, 0 = skip)", 0.0, 0, 1e7)])
def reynolds(p, files_in, limits):
    nm, rho, mu = _FLUID[p["fluid"]]
    if p["fluid"] == "custom":
        rho, mu = p["density"], p["viscosity"]
    D = p["diameter"] / 1000
    re_ = rho * p["velocity"] * D / mu
    regime = "laminar" if re_ < 2300 else "transitional" if re_ <= 4000 else "turbulent"
    q = p["velocity"] * math.pi * D * D / 4
    d = {"answer": f"Re = {re_:,.0f}: {regime}", "reynoldsNumber": f"{re_:.1f}", "regime": regime, "fluid": nm, "densityKgM3": g(rho), "dynamicViscosityPaS": g(mu), "kinematicViscosityM2S": g(mu / rho), "flowRateM3S": g(q), "flowRateLitresPerMin": g(q * 60000), "flowRateM3H": g(q * 3600)}
    if re_ > 0:
        f = 64 / re_ if re_ < 2300 else 0.316 * re_ ** -0.25 if re_ < 1e5 else 0.0032 + 0.221 * re_ ** -0.237
        d["darcyFrictionFactor"] = g(f)
        d["frictionFactorMethod"] = "64/Re (laminar)" if re_ < 2300 else "Blasius (smooth pipe)" if re_ < 1e5 else "Nikuradse smooth-pipe fit"
        if p["length"] > 0:
            dp = f * p["length"] / D * rho * p["velocity"] ** 2 / 2
            d["pressureDropPa"] = g(dp)
            d["pressureDropKpa"] = g(dp / 1000)
            d["headLossM"] = g(dp / (rho * G0))
    if regime == "transitional":
        d["note"] = "Between 2,300 and 4,000 the flow is unstable and results are uncertain."
    return rep(p, d, limits)


# ================================================================== top-up: tools 17-20
@tool(CAT, "transformer-turns-ratio-calculator", "electrical", "Transformer Turns Ratio Calculator", "ឧបករណ៍គណនាសមាមាត្រប្រហោងបំលែងថាមពល",
      "From the primary and secondary voltage and one winding's turns, get the turns ratio, the other winding's turns, currents and the volt-amp rating for a load.",
      "ពីតង់ស្យុងបឋម និងបន្ទាប់បន្សំ និងចំនួនស្ពៀរមួយ ទទួលបានសមាមាត្រស្ពៀរ ចំនួនស្ពៀរម្ខាងទៀត ចរន្ត និង VA សម្រាប់បន្ទុក។",
      [num("vp", "Primary voltage (V)", 230.0, 0.001, 1e9), num("vs", "Secondary voltage (V)", 12.0, 0.001, 1e9), num("np", "Primary turns", 1000, 1, 1e7), sel("load_kind", "Load given as", "va", [("va", "Volt-amps (VA)"), ("amps", "Secondary current (A)")]), num("load", "Load", 100.0, 0.0001, 1e9),
       num("efficiency", "Efficiency (%)", 95.0, 10, 100), num("frequency", "Frequency (Hz)", 50.0, 1, 1000), num("flux", "Maximum core flux density (tesla)", 1.2, 0.1, 2.5)])
def transformer_turns_ratio_calculator(p, files_in, limits):
    a = p["vp"] / p["vs"]
    ns = p["np"] / a
    va = p["load"] if p["load_kind"] == "va" else p["load"] * p["vs"]
    isec = va / p["vs"]
    pin = va / (p["efficiency"] / 100)
    ip = pin / p["vp"]
    volts_per_turn = p["vp"] / p["np"]
    ac = p["vp"] / (4.44 * p["frequency"] * p["flux"] * p["np"]) * 1e4
    return rep(p, {"answer": f"Turns ratio {a:.3f}:1, secondary {ns:.1f} turns, {isec:.2f} A out, {ip:.3f} A in", "turnsRatio": g(a), "type": "step-down" if a > 1 else "step-up" if a < 1 else "isolation (1:1)", "secondaryTurns": g(ns), "secondaryTurnsRounded": round(ns), "voltsPerTurn": g(volts_per_turn),
                   "secondaryCurrentA": g(isec), "primaryCurrentA": g(ip), "outputVA": g(va), "inputVA": g(pin), "lossesW": g(pin - va), "impedanceRatio": g(a * a), "coreAreaNeededCm2": g(ac), "note": "Transformer equation: V = 4.44 x f x N x B x A. Real designs add margin for losses and regulation."}, limits)


@tool(CAT, "three-phase-power-factor-correction-calculator", "electrical", "Three-Phase Power Factor Correction Calculator", "ឧបករណ៍គណនាការកែតម្រូវកត្តាថាមពលបីដំណាក់",
      "Find the capacitor bank (kvar and microfarads) needed to raise a three-phase load's power factor, and the current and bill savings.",
      "រកធនាគារកុងដង់សាទ័រ (kvar និង microfarad) ដែលត្រូវការដើម្បីបង្កើនកត្តាថាមពលនៃបន្ទុកបីដំណាក់ និងការសន្សំចរន្ត។",
      [num("kw", "Real power of the load (kW)", 100.0, 0.001, 1e7), num("pf_now", "Present power factor", 0.8, 0.1, 0.9999), num("pf_target", "Target power factor", 0.95, 0.2, 1.0), num("voltage", "Line-to-line voltage (V)", 400.0, 50, 1e6), num("frequency", "Frequency (Hz)", 50.0, 10, 1000)])
def three_phase_power_factor_correction_calculator(p, files_in, limits):
    if p["pf_target"] <= p["pf_now"]:
        raise err("INVALID_TARGET", "The target power factor must be higher than the present one.")
    P = p["kw"]
    q1, q2_ = P * math.tan(math.acos(p["pf_now"])), P * math.tan(math.acos(p["pf_target"]))
    qc = q1 - q2_
    w = 2 * math.pi * p["frequency"]
    V = p["voltage"]
    c_delta = qc * 1000 / (3 * w * V * V) * 1e6
    c_star = qc * 1000 / (w * V * V) * 1e6
    i1, i2 = P * 1000 / (math.sqrt(3) * V * p["pf_now"]), P * 1000 / (math.sqrt(3) * V * p["pf_target"])
    return rep(p, {"answer": f"Install {qc:.2f} kvar; line current falls from {i1:.1f} A to {i2:.1f} A", "capacitorBankKvar": g(qc), "capacitorPerPhaseDeltaMicroF": g(c_delta), "capacitorPerPhaseStarMicroF": g(c_star), "apparentPowerBeforeKva": g(P / p["pf_now"]), "apparentPowerAfterKva": g(P / p["pf_target"]), "kvaFreed": g(P / p["pf_now"] - P / p["pf_target"]),
                   "reactivePowerBeforeKvar": g(q1), "reactivePowerAfterKvar": g(q2_), "lineCurrentBeforeA": g(i1), "lineCurrentAfterA": g(i2), "currentReductionPercent": f"{(1 - i2 / i1) * 100:.1f}", "copperLossReductionPercent": f"{(1 - (i2 / i1) ** 2) * 100:.1f}", "tip": "Check for harmonics before adding capacitors; a detuned reactor may be needed."}, limits)


@tool(CAT, "torque-horsepower-rpm-calculator", "physics", "Torque, Horsepower & RPM Calculator", "ឧបករណ៍គណនាកម្លាំងបង្វិល កម្លាំងសេះ និង RPM",
      "Convert between torque, power and engine or motor speed in N·m, lb·ft, kW, hp and PS, solving for whichever one you leave out.",
      "បំលែងរវាងកម្លាំងបង្វិល ថាមពល និងល្បឿនម៉ាស៊ីន ឬម៉ូទ័រ គិតជា N·m lb·ft kW hp និង PS ដោយរកអ្វីដែលអ្នកទុកចោល។",
      [sel("solve", "Find", "power", [("power", "Power"), ("torque", "Torque"), ("rpm", "Speed (RPM)")]), num("torque", "Torque", 200.0, 0.0001, 1e9), sel("torque_unit", "Torque unit", "nm", [("nm", "N·m"), ("lbft", "lb·ft")]), num("rpm", "Speed (RPM)", 3000.0, 0.01, 1e7),
       num("power", "Power", 62.83, 0.0001, 1e9), sel("power_unit", "Power unit", "kw", [("kw", "kW"), ("hp", "hp (mechanical)"), ("ps", "PS (metric hp)")])])
def torque_horsepower_rpm_calculator(p, files_in, limits):
    pk = {"kw": 1.0, "hp": 0.7456998716, "ps": 0.73549875}[p["power_unit"]]
    tk = {"nm": 1.0, "lbft": 1.3558179483}[p["torque_unit"]]
    if p["solve"] == "power":
        tq, rpm = p["torque"] * tk, p["rpm"]
        kw = tq * rpm * 2 * math.pi / 60 / 1000
    elif p["solve"] == "torque":
        kw, rpm = p["power"] * pk, p["rpm"]
        tq = kw * 1000 * 60 / (2 * math.pi * rpm)
    else:
        kw, tq = p["power"] * pk, p["torque"] * tk
        rpm = kw * 1000 * 60 / (2 * math.pi * tq)
    return rep(p, {"answer": f"{g(kw)} kW = {g(kw / 0.7456998716)} hp at {g(rpm)} rpm with {g(tq)} N·m", "powerKw": g(kw), "powerHp": g(kw / 0.7456998716), "powerPs": g(kw / 0.73549875), "powerWatts": g(kw * 1000), "torqueNm": g(tq), "torqueLbFt": g(tq / 1.3558179483), "speedRpm": g(rpm), "angularSpeedRadS": g(rpm * 2 * math.pi / 60),
                   "checkFormula": "hp = lb·ft x rpm / 5252; kW = N·m x rpm / 9549.3", "solved": p["solve"]}, limits)


@tool(CAT, "stoichiometry-limiting-reactant-calculator", "chemistry", "Stoichiometry & Limiting Reactant Calculator", "ឧបករណ៍គណនា Stoichiometry និងសារធាតុកំណត់",
      "Enter a balanced reaction and the grams of each reactant to find the limiting reactant, the theoretical yield of each product, what is left over and the percent yield.",
      "បញ្ចូលសមីការតុល្យ និងក្រាមនៃសារធាតុប្រតិកម្មនីមួយៗ ដើម្បីរកសារធាតុកំណត់ ទិន្នផលទ្រឹស្តី សារធាតុនៅសល់ និងភាគរយទិន្នផល។",
      [text("equation", "Balanced equation", "2H2 + O2 -> 2H2O", "2H2 + O2 -> 2H2O", "2H2 + O2 -> 2H2O"), area("amounts", "Grams of each reactant (formula = grams)", "H2 = 4\nO2 = 40"), num("actual", "Actual product obtained in grams (0 = skip)", 0.0, 0, 1e12), text("product", "Product for percent yield (optional)", "H2O", "H2O", "H2O")])
def stoichiometry_limiting_reactant_calculator(p, files_in, limits):
    eq = p["equation"].replace("→", "->").replace("=>", "->")
    if "->" not in eq:
        raise err("INVALID_EQUATION", "Write the reaction with an arrow, like 2H2 + O2 -> 2H2O.")
    lhs, rhs = eq.split("->", 1)

    def side(s):
        out = []
        for t in s.split("+"):
            t = t.strip()
            if not t:
                raise err("INVALID_EQUATION", "A '+' has nothing on one side of it.")
            m = re.match(r"^(\d+)?\s*(.+)$", t)
            out.append((int(m.group(1) or 1), m.group(2).strip()))
        return out
    L, R = side(lhs), side(rhs)
    tl, tr = {}, {}
    for tot, terms in ((tl, L), (tr, R)):
        for c, f in terms:
            for el, n in parse_formula(f).items():
                tot[el] = tot.get(el, 0) + c * n
    if tl != tr:
        raise err("UNBALANCED", "The equation is not balanced: " + ", ".join(f"{e} {tl.get(e, 0)} vs {tr.get(e, 0)}" for e in sorted(set(tl) | set(tr)) if tl.get(e, 0) != tr.get(e, 0)) + ".")
    given = {}
    for i, ln in enumerate(xkit.lines_of(p["amounts"], cap=20), 1):
        if "=" not in ln:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:30]}') needs: formula = grams.")
        f, v = ln.split("=", 1)
        try:
            given[f.strip()] = float(v.strip())
        except ValueError:
            raise err("INVALID_NUMBER", f"The grams on line {i} must be a number.") from None
        if given[f.strip()] < 0:
            raise err("INVALID_NUMBER", f"The grams on line {i} cannot be negative.")
    names = [f for _, f in L]
    missing = [f for f in names if f not in given]
    if missing:
        raise err("MISSING_AMOUNT", f"Give the grams of: {', '.join(missing)}.")
    rows, best = [], None
    for c, f in L:
        mm = formula_mass(f)
        mol = given[f] / mm
        ratio = mol / c
        rows.append({"reactant": f, "coefficient": c, "molar mass": f"{mm:.3f}", "grams": g(given[f]), "moles": g(mol), "moles per coefficient": g(ratio)})
        if best is None or ratio < best[0]:
            best = (ratio, f)
    extent = best[0]
    left = []
    for c, f in L:
        mm = formula_mass(f)
        rem = given[f] - extent * c * mm
        left.append({"reactant": f, "used grams": g(extent * c * mm), "left over grams": g(max(rem, 0.0))})
    prods = [{"product": f, "molar mass": f"{formula_mass(f):.3f}", "moles formed": g(extent * c), "theoretical yield grams": g(extent * c * formula_mass(f))} for c, f in R]
    d = {"answer": f"Limiting reactant: {best[1]}; " + ", ".join(f"{x['product']} {x['theoretical yield grams']} g" for x in prods), "limitingReactant": best[1], "reactionExtentMol": g(extent), "reactants": rows, "usedAndLeftOver": left, "products": prods}
    if p["actual"] > 0:
        pr = p["product"].strip() or R[0][1]
        t = next((x for x in prods if x["product"] == pr), None)
        if not t:
            raise err("UNKNOWN_PRODUCT", f"'{pr}' is not a product in the equation.")
        theo = extent * dict((f, c) for c, f in R)[pr] * formula_mass(pr)
        d["percentYield"] = f"{p['actual'] / theo * 100:.2f}" if theo else "n/a"
    return rep(p, d, limits)
