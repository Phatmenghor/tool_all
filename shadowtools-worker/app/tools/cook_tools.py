"""Category 29: Cooking & Recipe Tools (cat_cooking). 12 kitchen calculators with exact fractions; no network and no AI."""
from __future__ import annotations

import math
import re
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction

from . import xkit
from .xkit import area, err, lines_of, num, rep, sel, text, tool

CAT = "cook"
xkit.group_limits(CAT, {
    "recipe": "Paste up to 200 ingredient lines. Quantities can be whole numbers, decimals or fractions such as 1 1/2 or ½. Prices and nutrition are only as correct as the numbers you enter.",
    "baking": "Enter plain numbers; weights in grams are best for baking. Results are starting points, so adjust for your own flour, oven and altitude.",
    "kitchen": "Enter plain numbers. Cooking times and temperatures are guidelines. Always check meat with a probe thermometer and follow food safety advice for your country.",
})
_UNI = {"½": " 1/2", "¼": " 1/4", "¾": " 3/4", "⅓": " 1/3", "⅔": " 2/3", "⅛": " 1/8", "⅜": " 3/8", "⅝": " 5/8", "⅞": " 7/8", "⅙": " 1/6", "⅕": " 1/5"}


def money(x) -> str:
    return str(Decimal(repr(float(x))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def g1(x, nd=1) -> str:
    return f"{x:.{nd}f}"


def _norm(s: str) -> str:
    for k, v in _UNI.items():
        s = s.replace(k, v)
    return s


_Q = r"(\d+\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?)"


def parse_q(s: str) -> Fraction:
    s = s.strip()
    if " " in s:
        w, f = s.split(None, 1)
        return Fraction(int(w)) + Fraction(f)
    return Fraction(s)


def pretty(q) -> str:
    q = Fraction(q).limit_denominator(1000)
    if q == 0:
        return "0"
    whole = int(q)
    rem = float(q - whole)
    best = None
    for den in (2, 3, 4, 8):
        for n in range(1, den):
            if abs(rem - n / den) < 0.02 and (best is None or den < best[1]):
                best = (n, den)
    if rem < 0.02:
        return str(whole)
    if rem > 0.98:
        return str(whole + 1)
    if best:
        n, den = best
        return f"{whole} {n}/{den}" if whole else f"{n}/{den}"
    return f"{float(q):.2f}".rstrip("0").rstrip(".")


_PL = {"cup": "cups", "clove": "cloves", "egg": "eggs", "slice": "slices", "stick": "sticks", "can": "cans", "piece": "pieces", "pinch": "pinches", "dash": "dashes", "bunch": "bunches", "sprig": "sprigs", "fillet": "fillets", "onion": "onions", "carrot": "carrots", "potato": "potatoes", "tomato": "tomatoes"}
_SG = {v: k for k, v in _PL.items()}


def _plural(rest: str, q) -> str:
    """Keep the unit word right for the new amount: 1 cup, 1 1/2 cups."""
    words = rest.split(None, 1)
    if not words:
        return rest
    w = words[0].lower()
    tail = " " + words[1] if len(words) > 1 else ""
    if w in _SG or w in _PL:
        sing = _SG.get(w, w)
        return (sing if Fraction(q) <= 1 else _PL[sing]) + tail
    return rest


# ------------------------------------------------------------------ 1
@tool(CAT, "recipe-serving-scaler", "recipe", "Recipe Serving Scaler", "ឧបករណ៍ប្តូរចំនួនអ្នកញ៉ាំនៃរូបមន្ត",
      "Paste an ingredient list with fractions like 1 1/2 cups flour and scale it cleanly from one number of servings to another.",
      "បិទភ្ជាប់បញ្ជីគ្រឿងផ្សំដែលមានប្រភាគដូចជា 1 1/2 cups flour ហើយបង្កើន ឬបន្ថយបរិមាណសម្រាប់ចំនួនអ្នកញ៉ាំផ្សេងទៀតយ៉ាងស្អាត។",
      [area("ingredients", "Ingredients, one per line", "1 1/2 cups flour\n2 eggs\n1/4 tsp salt\n1/3 cup sugar\n1 tbsp butter\nvanilla to taste"), num("from_servings", "Recipe makes (servings)", 4.0, 0.25, 10000), num("to_servings", "You want (servings)", 6.0, 0.25, 10000)])
def recipe_scaler(p, files_in, limits):
    k = Fraction(str(p["to_servings"])) / Fraction(str(p["from_servings"]))
    out, rows, kept = [], [], 0
    for ln in lines_of(p["ingredients"], cap=200):
        s = _norm(ln.strip())
        m = re.match(rf"^\s*{_Q}(?:\s*(?:-|–|to)\s*{_Q})?\s*(.*)$", s)
        if not m:
            out.append(ln.strip())
            rows.append({"original": ln.strip(), "scaled": ln.strip(), "note": "no amount, left as is"})
            kept += 1
            continue
        a = parse_q(m.group(1))
        b = parse_q(m.group(2)) if m.group(2) else None
        rest = m.group(3).strip()
        new = pretty(a * k) + (f"-{pretty(b * k)}" if b is not None else "")
        rest = _plural(rest, (b if b is not None else a) * k)
        line = f"{new} {rest}".strip()
        out.append(line)
        rows.append({"original": ln.strip(), "scaled": line, "note": ""})
    if not rows:
        raise err("EMPTY_INPUT", "Please paste at least one ingredient.")
    return rep(p, {"answer": f"Scaled by {float(k):.3g}x ({p['from_servings']:g} to {p['to_servings']:g} servings)", "factor": f"{float(k):.4f}", "linesScaled": len(rows) - kept, "linesLeftAsIs": kept, "scaledList": "\n".join(out), "ingredients": rows,
                   "tip": "Seasoning, baking powder and cooking time do not always scale in a straight line. Taste and test when scaling a lot."}, limits)


# ------------------------------------------------------------------ 2
@tool(CAT, "bakers-percentage-dough-calculator", "baking", "Baker's Percentage Dough Calculator", "ឧបករណ៍គណនាភាគរយអ្នកដុតនំបុ័ង",
      "Work with baker's percentages: set flour to 100% and get water, salt, yeast, sugar, fat and levain in grams, with total dough weight and total hydration.",
      "ធ្វើការជាមួយភាគរយអ្នកដុតនំបុ័ង៖ កំណត់ម្សៅ 100% ហើយទទួលបានទឹក អំបិល ម៉ាយ៉ា ស្ករ ខ្លាញ់ និង levain ជាក្រាម ព្រមទាំងទម្ងន់ដុំម្សៅសរុប និងជាតិទឹក។",
      [sel("basis", "I know the", "flour", [("flour", "Flour weight"), ("total", "Total dough weight")]), num("amount", "Weight in grams", 1000.0, 1, 1e6), num("hydration", "Water (hydration %)", 70.0, 0, 200), num("salt", "Salt %", 2.0, 0, 20), num("yeast", "Yeast %", 1.0, 0, 20),
       num("sugar", "Sugar %", 0.0, 0, 100), num("fat", "Oil / butter %", 0.0, 0, 100), num("levain", "Levain (sourdough starter) % of flour", 0.0, 0, 200), num("levain_hydration", "Levain hydration %", 100.0, 20, 300)])
def bakers_percentage(p, files_in, limits):
    lv_f = p["levain"] / (1 + p["levain_hydration"] / 100) if p["levain"] else 0
    lv_w = p["levain"] - lv_f
    total_pct = 100 + p["hydration"] + p["salt"] + p["yeast"] + p["sugar"] + p["fat"] + p["levain"]
    flour = p["amount"] if p["basis"] == "flour" else p["amount"] / total_pct * 100
    mk = lambda pct: flour * pct / 100
    water = mk(p["hydration"])
    tf, tw = flour + mk(lv_f), water + mk(lv_w)
    rows = [{"ingredient": "Flour", "percent": "100", "grams": g1(flour)}, {"ingredient": "Water", "percent": f"{p['hydration']:g}", "grams": g1(water)}, {"ingredient": "Salt", "percent": f"{p['salt']:g}", "grams": g1(mk(p["salt"]), 2)}, {"ingredient": "Yeast", "percent": f"{p['yeast']:g}", "grams": g1(mk(p["yeast"]), 2)}]
    for nm, k in (("Sugar", "sugar"), ("Oil / butter", "fat"), ("Levain", "levain")):
        if p[k]:
            rows.append({"ingredient": nm, "percent": f"{p[k]:g}", "grams": g1(mk(p[k]))})
    return rep(p, {"answer": f"Flour {g1(flour, 0)} g, water {g1(water, 0)} g, total dough {g1(flour * total_pct / 100, 0)} g", "flourGrams": g1(flour), "waterGrams": g1(water), "totalDoughGrams": g1(flour * total_pct / 100), "totalHydrationPercent": g1(tw / tf * 100) if p["levain"] else g1(p["hydration"]), "ingredients": rows}, limits)


# ------------------------------------------------------------------ 3
def _vol(shape, a, b, depth):
    if shape == "round":
        return math.pi * (a / 2) ** 2, math.pi * (a / 2) ** 2 * depth
    if shape == "square":
        return a * a, a * a * depth
    if shape == "rect":
        return a * b, a * b * depth
    return None, a


_SH = [("round", "Round (diameter)"), ("square", "Square (side)"), ("rect", "Rectangle (length × width)"), ("bundt", "Bundt / tube (capacity in cups)")]


@tool(CAT, "baking-pan-size-converter", "baking", "Baking Pan Size Converter", "ឧបករណ៍បំលែងទំហំខ្ទះដុតនំ",
      "Compare two baking pans (round, square, rectangle or bundt) to get the area and volume ratio, how much to scale the recipe and how the bake time may change.",
      "ប្រៀបធៀបខ្ទះដុតនំពីរ (មូល ការ៉េ ចតុកោណ ឬ bundt) ដើម្បីទទួលបានសមាមាត្រក្រឡាផ្ទៃ និងមាឌ ចំនួនត្រូវបង្កើនរូបមន្ត និងពេលដុតអាចប្តូរយ៉ាងណា។",
      [sel("unit", "Pan size unit", "in", [("in", "Inches"), ("cm", "Centimetres")]), sel("from_shape", "Recipe pan", "round", _SH), num("from_a", "Recipe pan: diameter, side, length or cups", 9.0, 0.5, 100), num("from_b", "Recipe pan: width (rectangle only)", 9.0, 0.5, 100), num("from_depth", "Recipe pan depth", 2.0, 0.5, 30),
       sel("to_shape", "Your pan", "rect", _SH), num("to_a", "Your pan: diameter, side, length or cups", 13.0, 0.5, 100), num("to_b", "Your pan: width (rectangle only)", 9.0, 0.5, 100), num("to_depth", "Your pan depth", 2.0, 0.5, 30), num("minutes", "Recipe bake time (minutes)", 35, 1, 600), num("temp", "Recipe oven temperature", 180, 50, 350)])
def pan_converter(p, files_in, limits):
    k = 1.0 if p["unit"] == "in" else 1 / 2.54
    scale = lambda x: x * k
    sa, sv = _vol(p["from_shape"], scale(p["from_a"]) if p["from_shape"] != "bundt" else p["from_a"] * 14.4375, scale(p["from_b"]), scale(p["from_depth"]))
    ta, tv = _vol(p["to_shape"], scale(p["to_a"]) if p["to_shape"] != "bundt" else p["to_a"] * 14.4375, scale(p["to_b"]), scale(p["to_depth"]))
    vr = tv / sv
    d = {"answer": f"Your pan holds {vr:.2f}x the volume: scale the recipe by {vr:.2f}", "volumeRatio": f"{vr:.3f}", "recipeVolumeCubicInches": g1(sv, 0), "yourVolumeCubicInches": g1(tv, 0), "recipeVolumeCups": g1(sv / 14.4375, 1), "yourVolumeCups": g1(tv / 14.4375, 1), "scaleRecipeBy": f"{vr:.2f}", "ifSameBatterAmount": ""}
    if sa and ta:
        ar = ta / sa
        depth_ratio = 1 / ar
        t = p["minutes"] * depth_ratio ** 0.75
        d["areaRatio"] = f"{ar:.3f}"
        d["ifSameBatterAmount"] = f"Batter will be {depth_ratio:.2f}x as deep, so check about {t:.0f} minutes ({t - p['minutes']:+.0f}) at the same temperature."
    else:
        d["ifSameBatterAmount"] = "Bundt pans need cup capacity; bake time depends on the batter depth around the tube. Start checking 5 to 10 minutes early."
    d["tip"] = "Fill pans one half to two thirds full. For dark or glass pans lower the temperature by 15 °C (25 °F)."
    return rep(p, d, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "sourdough-hydration-levain-calculator", "baking", "Sourdough Hydration & Levain Calculator", "ឧបករណ៍គណនាជាតិទឹក និង Levain នំបុ័ង Sourdough",
      "Find the true total hydration and starter inoculation of a sourdough, counting the flour and water inside the starter, and the water to add for a target hydration.",
      "រកជាតិទឹកសរុបពិតប្រាកដ និង inoculation នៃ sourdough ដោយរាប់ម្សៅ និងទឹកក្នុង starter ហើយទឹកត្រូវបន្ថែមសម្រាប់ជាតិទឹកគោលដៅ។",
      [num("flour", "Flour added (g)", 500.0, 1, 1e6), num("water", "Water added (g)", 350.0, 0, 1e6), num("starter", "Starter (g)", 100.0, 0, 1e6), num("starter_h", "Starter hydration (%)", 100.0, 20, 300), num("salt", "Salt (g)", 10.0, 0, 1e5), num("target", "Target total hydration % (0 = skip)", 0.0, 0, 200)])
def sourdough(p, files_in, limits):
    sf = p["starter"] * 100 / (100 + p["starter_h"])
    sw = p["starter"] - sf
    tf, tw = p["flour"] + sf, p["water"] + sw
    d = {"answer": f"True hydration {tw / tf * 100:.1f}%, inoculation {p['starter'] / tf * 100:.1f}%", "totalFlourGrams": g1(tf), "totalWaterGrams": g1(tw), "trueHydrationPercent": g1(tw / tf * 100), "inoculationPercent": g1(p["starter"] / tf * 100), "starterFlourGrams": g1(sf), "starterWaterGrams": g1(sw),
         "saltPercent": g1(p["salt"] / tf * 100, 2), "totalDoughGrams": g1(tf + tw + p["salt"]), "fermentationHint": "Higher inoculation ferments faster. About 10 to 20% is common for an overnight rise."}
    if p["target"] > 0:
        need = p["target"] / 100 * tf - sw
        d["waterToAddForTarget"] = g1(max(need, 0))
        d["waterChangeVsNow"] = f"{need - p['water']:+.1f}"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 5
_COFFEE = {"pour-over": (16, "Medium grind, 92-96 °C water, 2:30-3:30 minutes"), "espresso": (2, "Fine grind, 93 °C, 25-30 seconds"), "french-press": (15, "Coarse grind, 93-96 °C, 4 minutes"), "aeropress": (13, "Medium-fine, 85-90 °C, 1:30-2 minutes"), "cold-brew": (8, "Coarse, cold water, 12-18 hours (concentrate: dilute 1:1)"), "moka": (10, "Medium-fine, hot water in the base, medium heat")}


@tool(CAT, "coffee-brew-ratio-calculator", "kitchen", "Coffee Brew Ratio Calculator", "ឧបករណ៍គណនាសមាមាត្រស្ងោរកាហ្វេ",
      "Get the coffee and water amounts for pour-over, espresso, French press, AeroPress, cold brew or moka, from the coffee you have or the cups you want.",
      "ទទួលបានបរិមាណកាហ្វេ និងទឹកសម្រាប់ pour-over espresso French press AeroPress cold brew ឬ moka ពីកាហ្វេដែលអ្នកមាន ឬកែវដែលអ្នកចង់បាន។",
      [sel("method", "Brew method", "pour-over", [("pour-over", "Pour-over (1:16)"), ("espresso", "Espresso (1:2)"), ("french-press", "French press (1:15)"), ("aeropress", "AeroPress (1:13)"), ("cold-brew", "Cold brew (1:8)"), ("moka", "Moka pot (1:10)"), ("custom", "Custom ratio")]),
       sel("start", "I know the", "coffee", [("coffee", "Coffee weight (g)"), ("water", "Water amount (ml)")]), num("amount", "Amount", 20.0, 1, 10000), num("ratio", "Custom ratio (parts water per 1 part coffee)", 15.0, 1, 50)])
def coffee_ratio(p, files_in, limits):
    r, tip = (p["ratio"], "Adjust to taste: a smaller ratio is stronger.") if p["method"] == "custom" else _COFFEE[p["method"]]
    if p["start"] == "coffee":
        c, w = p["amount"], p["amount"] * r
    else:
        c, w = p["amount"] / r, p["amount"]
    return rep(p, {"answer": f"{g1(c)} g coffee with {g1(w, 0)} ml water (1:{r:g})", "coffeeGrams": g1(c), "waterMl": g1(w, 0), "ratio": f"1:{r:g}", "coffeeTablespoons": g1(c / 5.3), "waterCups": g1(w / 236.588), "strengthPercentOfCoffee": g1(100 / (r + 1), 1), "tip": tip}, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "pizza-dough-ball-calculator", "baking", "Pizza Dough Ball Calculator", "ឧបករណ៍គណនាម្សៅភីហ្សាតាមដុំ",
      "Plan pizza dough from the number of balls and weight per ball: exact grams of flour, water, salt, yeast and oil for your hydration.",
      "រៀបចំម្សៅភីហ្សាពីចំនួនដុំ និងទម្ងន់ក្នុងមួយដុំ៖ ក្រាមត្រឹមត្រូវនៃម្សៅ ទឹក អំបិល ម៉ាយ៉ា និងប្រេងតាមជាតិទឹករបស់អ្នក។",
      [num("balls", "Number of dough balls", 4, 1, 200), num("weight", "Weight per ball (g)", 250.0, 50, 2000), num("hydration", "Hydration (%)", 65.0, 40, 100), num("salt", "Salt (%)", 2.8, 0, 10), num("yeast", "Instant yeast (%)", 0.2, 0, 5), num("oil", "Olive oil (%)", 0.0, 0, 20), num("sugar", "Sugar (%)", 0.0, 0, 10), num("extra", "Extra dough to allow for loss (%)", 0.0, 0, 20)])
def pizza_dough(p, files_in, limits):
    total = p["balls"] * p["weight"] * (1 + p["extra"] / 100)
    pct = p["hydration"] + p["salt"] + p["yeast"] + p["oil"] + p["sugar"]
    flour = total / (1 + pct / 100)
    mk = lambda x: flour * x / 100
    rows = [{"ingredient": "Flour", "grams": g1(flour)}, {"ingredient": "Water", "grams": g1(mk(p["hydration"]))}, {"ingredient": "Salt", "grams": g1(mk(p["salt"]), 1)}, {"ingredient": "Instant yeast", "grams": g1(mk(p["yeast"]), 2)}]
    if p["oil"]:
        rows.append({"ingredient": "Olive oil", "grams": g1(mk(p["oil"]))})
    if p["sugar"]:
        rows.append({"ingredient": "Sugar", "grams": g1(mk(p["sugar"]))})
    y = mk(p["yeast"])
    return rep(p, {"answer": f"Flour {g1(flour, 0)} g, water {g1(mk(p['hydration']), 0)} g for {p['balls']} balls", "totalDoughGrams": g1(total), "flourGrams": g1(flour), "waterGrams": g1(mk(p["hydration"])), "activeDryYeastGrams": g1(y * 4 / 3, 2), "freshYeastGrams": g1(y * 3, 2), "ingredients": rows,
                   "tip": "For a 24 hour cold ferment use about 0.1 to 0.2% instant yeast; for same-day dough use 0.5 to 1%."}, limits)


# ------------------------------------------------------------------ 7
_ROAST = {"beef": (55, 25), "lamb": (60, 25), "pork": (60, 25), "chicken": (44, 20), "turkey": (40, 30), "ham": (35, 15)}
_TEMPS = {"rare": 52, "medium-rare": 57, "medium": 63, "medium-well": 68, "well-done": 71}
_DONE_ADJ = {"rare": -0.25, "medium-rare": -0.12, "medium": 0.0, "medium-well": 0.1, "well-done": 0.2}


@tool(CAT, "meat-roast-cooking-time-calculator", "kitchen", "Meat Roast Cooking Time Calculator", "ឧបករណ៍គណនាពេលដុតសាច់",
      "Estimate roasting time and the target internal temperature for beef, lamb, pork, chicken, turkey or ham from weight, oven temperature and doneness.",
      "ប៉ាន់ស្មានពេលដុត និងសីតុណ្ហភាពខាងក្នុងគោលដៅសម្រាប់សាច់គោ ចៀម ជ្រូក មាន់ ទួរគី ឬហាំ ពីទម្ងន់ សីតុណ្ហភាពឡ និងកម្រិតឆ្អិន។",
      [sel("meat", "Meat", "beef", [("beef", "Beef roast"), ("lamb", "Lamb"), ("pork", "Pork"), ("chicken", "Whole chicken"), ("turkey", "Whole turkey"), ("ham", "Ham (cooked, reheating)")]), num("weight", "Weight", 2.0, 0.2, 30), sel("unit", "Weight unit", "kg", [("kg", "kg"), ("lb", "lb")]),
       num("oven", "Oven temperature (°C)", 180, 120, 260), sel("doneness", "Doneness (beef, lamb, pork)", "medium", [(k, k.replace("-", " ")) for k in _TEMPS])])
def roast_time(p, files_in, limits):
    kg = p["weight"] * (0.45359237 if p["unit"] == "lb" else 1)
    per_kg, base = _ROAST[p["meat"]]
    poultry = p["meat"] in ("chicken", "turkey")
    done = "well-done" if poultry else p["doneness"]
    if p["meat"] == "pork" and done in ("rare", "medium-rare"):
        done = "medium"
    adj = 0.0 if poultry or p["meat"] == "ham" else _DONE_ADJ[done]
    t = (per_kg * kg + base) * (1 + adj) * (80 / (p["oven"] - 100))
    target = 74 if poultry else 60 if p["meat"] == "ham" else _TEMPS[done]
    pull = target - (5 if not poultry and p["meat"] != "ham" else 3)
    rest = 15 if kg < 2 else 20 if kg < 4 else 30
    return rep(p, {"answer": f"About {int(t // 60)} h {int(round(t % 60))} min at {p['oven']} °C, target {target} °C", "cookingMinutes": round(t), "cookingTime": f"{int(t // 60)} h {int(round(t % 60)):02d} min", "targetInternalTempC": target, "targetInternalTempF": round(target * 9 / 5 + 32), "pullOutAtC": pull, "restMinutes": rest, "weightKg": f"{kg:.2f}",
                   "doneness": "safe temperature (poultry is always cooked through)" if poultry else done, "tip": "Start checking 30 minutes early with a probe in the thickest part, not touching bone. Temperature rises 3 to 5 °C while resting."}, limits)


# ------------------------------------------------------------------ 8
@tool(CAT, "brine-cure-salt-ratio-calculator", "kitchen", "Brine & Cure Salt Ratio Calculator", "ឧបករណ៍គណនាសមាមាត្រអំបិលសម្រាប់ដាក់ទឹកអំបិល និងអប់",
      "Get the exact salt and sugar in grams for a wet brine from the water and target salinity, or for a dry brine or cure from the meat weight.",
      "ទទួលបានអំបិល និងស្ករជាក្រាមសម្រាប់ទឹកអំបិលពីទឹក និងកម្រិតប្រៃគោលដៅ ឬសម្រាប់ការអប់ស្ងួតពីទម្ងន់សាច់។",
      [sel("mode", "Brine type", "wet", [("wet", "Wet brine (in water)"), ("dry", "Dry brine / dry cure (on the meat)")]), num("water", "Wet: water (ml)", 1000.0, 10, 1e6), num("salinity", "Wet: salt % of the water weight", 5.0, 0.1, 26), num("meat", "Dry: meat weight (g)", 2000.0, 10, 1e6), num("dry_salt", "Dry: salt % of the meat weight", 1.5, 0.1, 6),
       num("sugar", "Sugar % (of water for wet, of meat for dry)", 0.0, 0, 20), sel("salt_type", "Salt type (for spoon measures)", "fine", [("fine", "Fine table salt"), ("morton", "Morton kosher"), ("diamond", "Diamond Crystal kosher"), ("flaky", "Maldon flaky")])])
def brine(p, files_in, limits):
    spoon = {"fine": 6.0, "morton": 4.8, "diamond": 2.8, "flaky": 2.0}[p["salt_type"]]
    if p["mode"] == "wet":
        w = p["water"]
        salt, sugar = w * p["salinity"] / 100, w * p["sugar"] / 100
        d = {"answer": f"{g1(salt, 1)} g salt in {w:g} ml water", "saltGrams": g1(salt), "sugarGrams": g1(sugar), "finalSaltPercentOfSolution": g1(salt / (w + salt + sugar) * 100, 2), "tip": "Chill the brine fully before adding meat. Poultry: 4 to 12 hours. Pork chops: 1 to 4 hours. Thin fish: 15 to 30 minutes."}
    else:
        m = p["meat"]
        salt, sugar = m * p["dry_salt"] / 100, m * p["sugar"] / 100
        d = {"answer": f"{g1(salt, 1)} g salt for {m:g} g meat", "saltGrams": g1(salt), "sugarGrams": g1(sugar), "saltPerKgOfMeat": g1(salt / m * 1000, 1), "tip": "1 to 1.5% salt for a dry brine on steaks and poultry; 2 to 2.5% for curing. Never use more than the recipe says for curing salts (nitrite)."}
    d["saltTeaspoons"] = g1(salt / spoon, 1)
    d["saltTablespoons"] = g1(salt / spoon / 3, 2)
    return rep(p, d, limits)


# ------------------------------------------------------------------ 9
_SUBS = {
    "Buttermilk (1 cup)": ("cup", [[(1, "cup", "milk"), (1, "tbsp", "lemon juice or white vinegar (rest 5 minutes)")], [(0.75, "cup", "plain yogurt"), (0.25, "cup", "milk")]], "Works in baking; the acid makes it thick and tangy."),
    "Egg (1 large)": ("egg", [[(1, "tbsp", "ground flax"), (3, "tbsp", "water (rest 5 minutes)")], [(0.25, "cup", "unsweetened applesauce")], [(0.25, "cup", "mashed banana")], [(3, "tbsp", "aquafaba (chickpea water)")]], "Best for cakes, muffins and pancakes. Not for custards."),
    "Butter (1 cup)": ("cup", [[(0.875, "cup", "vegetable oil or olive oil")], [(1, "cup", "margarine")], [(0.5, "cup", "applesauce"), (0.5, "cup", "butter")]], "Oil makes cakes moister but cookies flatter."),
    "Baking powder (1 tsp)": ("tsp", [[(0.25, "tsp", "baking soda"), (0.5, "tsp", "cream of tartar")], [(0.25, "tsp", "baking soda"), (0.5, "cup", "buttermilk (cut other liquid by the same amount)")]], "Mix just before using."),
    "Cake flour (1 cup)": ("cup", [[(1, "cup", "all-purpose flour (take out 2 tbsp per cup)"), (2, "tbsp", "cornstarch (sift together)")]], "Sift well for a tender crumb."),
    "Self-rising flour (1 cup)": ("cup", [[(1, "cup", "all-purpose flour"), (1.5, "tsp", "baking powder"), (0.25, "tsp", "salt")]], ""),
    "Cornstarch (1 tbsp)": ("tbsp", [[(2, "tbsp", "all-purpose flour")], [(1, "tbsp", "arrowroot")], [(1, "tbsp", "potato starch")]], "Flour needs longer cooking and makes sauces less clear."),
    "Brown sugar (1 cup)": ("cup", [[(1, "cup", "white sugar"), (1, "tbsp", "molasses")], [(1, "cup", "white sugar")]], "Plain white sugar works but is less moist."),
    "Powdered sugar (1 cup)": ("cup", [[(1, "cup", "white sugar"), (1, "tbsp", "cornstarch (blend until fine)")]], ""),
    "Honey (1 cup)": ("cup", [[(1.25, "cup", "white sugar"), (0.25, "cup", "water")], [(1, "cup", "maple syrup")]], "Reduce the other liquid slightly with sugar."),
    "Heavy cream (1 cup)": ("cup", [[(0.75, "cup", "whole milk"), (0.33, "cup", "melted butter")], [(1, "cup", "evaporated milk")]], "Will not whip."),
    "Sour cream (1 cup)": ("cup", [[(1, "cup", "plain Greek yogurt")], [(1, "cup", "cottage cheese blended smooth")]], ""),
    "Milk (1 cup)": ("cup", [[(0.5, "cup", "evaporated milk"), (0.5, "cup", "water")], [(1, "cup", "soy or oat milk")], [(1, "cup", "water + 3 tbsp milk powder")]], ""),
    "Vanilla extract (1 tsp)": ("tsp", [[(1, "tsp", "vanilla bean paste")], [(0.5, "tsp", "maple syrup"), (0.5, "tsp", "almond extract")]], ""),
    "Lemon juice (1 tsp)": ("tsp", [[(0.5, "tsp", "white vinegar")], [(1, "tsp", "lime juice")]], ""),
    "White wine (1 cup)": ("cup", [[(1, "cup", "chicken or vegetable stock"), (1, "tbsp", "white vinegar")]], ""),
    "Soy sauce (1 tbsp)": ("tbsp", [[(1, "tbsp", "tamari")], [(1, "tbsp", "coconut aminos")], [(0.75, "tbsp", "Worcestershire sauce")]], ""),
    "Tomato paste (1 tbsp)": ("tbsp", [[(3, "tbsp", "tomato sauce, simmered to thicken")], [(1, "tbsp", "ketchup")]], ""),
    "Fresh herbs (1 tbsp)": ("tbsp", [[(1, "tsp", "dried herbs")]], "Dried herbs are about 3x stronger."),
    "Garlic (1 clove)": ("clove", [[(0.125, "tsp", "garlic powder")], [(0.5, "tsp", "jarred minced garlic")]], ""),
    "Onion (1 medium)": ("onion", [[(1, "tbsp", "onion powder")], [(1, "cup", "chopped shallots or leeks")]], ""),
    "Cream of tartar (1 tsp)": ("tsp", [[(2, "tsp", "lemon juice or white vinegar")]], "For stabilising egg whites."),
    "Active dry yeast (1 tsp)": ("tsp", [[(0.75, "tsp", "instant yeast")], [(2, "tsp", "fresh yeast, crumbled")]], ""),
    "Allspice (1 tsp)": ("tsp", [[(0.5, "tsp", "cinnamon"), (0.25, "tsp", "ground cloves"), (0.25, "tsp", "nutmeg")]], ""),
    "Pumpkin pie spice (1 tsp)": ("tsp", [[(0.5, "tsp", "cinnamon"), (0.25, "tsp", "ginger"), (0.125, "tsp", "nutmeg"), (0.125, "tsp", "cloves")]], ""),
    "Worcestershire sauce (1 tbsp)": ("tbsp", [[(1, "tbsp", "soy sauce + a pinch of sugar and a dash of hot sauce")]], ""),
    "Maple syrup (1 cup)": ("cup", [[(1, "cup", "honey")], [(1, "cup", "brown sugar"), (0.25, "cup", "water")]], ""),
    "Evaporated milk (1 cup)": ("cup", [[(1, "cup", "light cream")], [(2.25, "cup", "milk, simmered down to the original amount")]], ""),
    "Breadcrumbs (1 cup)": ("cup", [[(1, "cup", "crushed crackers")], [(1, "cup", "rolled oats")], [(1, "cup", "crushed cornflakes")]], ""),
    "Mayonnaise (1 cup)": ("cup", [[(1, "cup", "plain Greek yogurt")], [(1, "cup", "sour cream")]], ""),
    "Vegetable oil (1 cup)": ("cup", [[(1, "cup", "melted butter")], [(1, "cup", "applesauce (baking only)")]], ""),
}


def _fmt_part(q, unit, name, k):
    v = q * k
    u = unit
    if unit in ("cup", "clove", "egg") and v > 1.0001:
        u = unit + "s"
    return f"{pretty(Fraction(v).limit_denominator(16))} {u} {name}"


@tool(CAT, "ingredient-substitution-finder", "recipe", "Ingredient Substitution Finder", "ឧបករណ៍រកគ្រឿងផ្សំជំនួស",
      "Find substitutes for over 30 common cooking and baking ingredients, with exact amounts scaled to the quantity you need.",
      "រកគ្រឿងផ្សំជំនួសសម្រាប់គ្រឿងផ្សំធ្វើម្ហូប និងនំទូទៅជាង 30 ជាមួយបរិមាណត្រឹមត្រូវតាមចំនួនដែលអ្នកត្រូវការ។",
      [sel("ingredient", "Ingredient you are missing", "Buttermilk (1 cup)", [(k, k) for k in _SUBS]), num("amount", "How many of that amount you need", 2.0, 0.125, 100)])
def substitutions(p, files_in, limits):
    base, opts, note = _SUBS[p["ingredient"]]
    k = p["amount"]
    rows = [{"option": i + 1, "substitute": " + ".join(_fmt_part(q, u, n, k) for q, u, n in o)} for i, o in enumerate(opts)]
    return rep(p, {"answer": rows[0]["substitute"], "ingredient": p["ingredient"], "scale": f"{k:g} x", "note": note or "Taste and adjust. A substitute changes flavour or texture slightly.", "substitutes": rows}, limits)


# ------------------------------------------------------------------ 10
_UN = {"g": ("m", 1.0), "kg": ("m", 1000.0), "oz": ("m", 28.349523125), "lb": ("m", 453.59237), "ml": ("v", 1.0), "l": ("v", 1000.0), "tsp": ("v", 4.92892), "tbsp": ("v", 14.7868), "cup": ("v", 236.588), "floz": ("v", 29.5735), "pcs": ("c", 1.0), "pc": ("c", 1.0), "each": ("c", 1.0), "dozen": ("c", 12.0)}


def qty(s: str, where: str):
    m = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*([A-Za-z]+)\s*", s)
    if not m or m.group(2).lower() not in _UN:
        raise err("INVALID_QUANTITY", f"{where}: '{s.strip()[:20]}' must be a number and a unit, like 500 g, 1 l or 12 pcs. Units: " + ", ".join(_UN) + ".")
    fam, f = _UN[m.group(2).lower()]
    return fam, float(m.group(1)) * f


@tool(CAT, "recipe-cost-per-serving-calculator", "recipe", "Recipe Cost per Serving Calculator", "ឧបករណ៍គណនាតម្លៃរូបមន្តក្នុងមួយចាន",
      "Add up the real cost of a recipe from pack prices and the amounts you use, then get the cost per portion and a menu price for your target food cost.",
      "បូកតម្លៃពិតនៃរូបមន្តពីតម្លៃកញ្ចប់ និងបរិមាណដែលអ្នកប្រើ ហើយទទួលបានតម្លៃក្នុងមួយចាន និងតម្លៃលក់សម្រាប់ភាគរយថ្លៃដើមគោលដៅ។",
      [area("lines", "One per line: name, pack price, pack size, amount used", "Flour, 2.50, 1000 g, 500 g\nEggs, 3.00, 12 pcs, 3 pcs\nMilk, 1.20, 1 l, 250 ml"), num("servings", "Servings", 4, 1, 1000), num("food_cost", "Target food cost (% of menu price)", 30.0, 5, 90), num("extra", "Extra costs for the whole recipe (gas, packaging)", 0.0, 0, 1e6)])
def recipe_cost(p, files_in, limits):
    rows, tot = [], 0.0
    for i, ln in enumerate(lines_of(p["lines"], cap=100), 1):
        parts = [x.strip() for x in ln.split(",")]
        if len(parts) != 4:
            raise err("INVALID_LINE", f"Line {i}: use 4 parts separated by commas: name, pack price, pack size, amount used.")
        try:
            price = float(parts[1])
        except ValueError:
            raise err("INVALID_NUMBER", f"Line {i}: the pack price '{parts[1][:15]}' is not a number.") from None
        f1_, pack = qty(parts[2], f"Line {i} pack size")
        f2_, used = qty(parts[3], f"Line {i} amount used")
        if f1_ != f2_:
            raise err("UNIT_MISMATCH", f"Line {i}: '{parts[0][:20]}' pack is in a different kind of unit (weight, volume or count) than the amount used.")
        if pack <= 0 or price < 0:
            raise err("INVALID_NUMBER", f"Line {i}: the pack size must be above zero and the price cannot be negative.")
        c = price * used / pack
        tot += c
        rows.append({"ingredient": parts[0], "pack price": money(price), "used": parts[3], "cost": money(c)})
    if not rows:
        raise err("EMPTY_INPUT", "Please add at least one ingredient line.")
    tot += p["extra"]
    per = tot / p["servings"]
    return rep(p, {"answer": f"{money(tot)} total, {money(per)} per serving", "totalCost": money(tot), "costPerServing": money(per), "menuPriceAtTargetFoodCost": money(per / (p["food_cost"] / 100)), "grossProfitPerServing": money(per / (p["food_cost"] / 100) - per), "ingredients": rows}, limits)


# ------------------------------------------------------------------ 11
_FOOD = {"chicken breast": (165, 31, 0, 3.6), "white rice cooked": (130, 2.7, 28, 0.3), "olive oil": (884, 0, 0, 100), "egg": (143, 12.6, 0.7, 9.5), "broccoli": (34, 2.8, 6.6, 0.4), "potato boiled": (87, 1.9, 20, 0.1), "banana": (89, 1.1, 23, 0.3), "oats dry": (389, 16.9, 66, 6.9),
         "whole milk": (61, 3.2, 4.8, 3.3), "white bread": (265, 9, 49, 3.2), "butter": (717, 0.9, 0.1, 81), "sugar": (387, 0, 100, 0), "apple": (52, 0.3, 14, 0.2), "salmon cooked": (206, 22, 0, 12), "ground beef cooked": (250, 26, 0, 15), "tofu firm": (144, 17.3, 2.8, 8.7),
         "lentils cooked": (116, 9, 20, 0.4), "pasta cooked": (158, 5.8, 31, 0.9), "cheddar cheese": (403, 25, 1.3, 33), "wheat flour": (364, 10, 76, 1), "plain yogurt": (61, 3.5, 4.7, 3.3), "almonds": (579, 21, 22, 50), "avocado": (160, 2, 9, 15), "carrot": (41, 0.9, 10, 0.2), "tomato": (18, 0.9, 3.9, 0.2), "spinach": (23, 2.9, 3.6, 0.4)}


@tool(CAT, "food-nutrition-macro-per-serving-calculator", "recipe", "Recipe Nutrition per Serving Calculator", "ឧបករណ៍គណនាអាហារូបត្ថម្ភក្នុងមួយចាន",
      "Add up calories, protein, carbs and fat from your ingredients (your own numbers or 26 built-in foods) and get a per-serving nutrition facts table.",
      "បូកកាឡូរី ប្រូតេអ៊ីន កាបូអ៊ីដ្រាត និងខ្លាញ់ពីគ្រឿងផ្សំរបស់អ្នក (លេខផ្ទាល់ខ្លួន ឬអាហារ 26 ក្នុងប្រព័ន្ធ) ហើយទទួលបានតារាងអាហារូបត្ថម្ភក្នុងមួយចាន។",
      [area("lines", "One per line: name, grams  (or: name, grams, kcal, protein, carbs, fat per 100 g)", "Chicken breast, 200\nWhite rice cooked, 300\nOlive oil, 10\nMy sauce, 50, 80, 1, 12, 3"), num("servings", "Servings", 2, 1, 1000)])
def nutrition(p, files_in, limits):
    tot = [0.0, 0.0, 0.0, 0.0]
    rows = []
    for i, ln in enumerate(lines_of(p["lines"], cap=100), 1):
        parts = [x.strip() for x in ln.split(",")]
        if len(parts) not in (2, 6):
            raise err("INVALID_LINE", f"Line {i}: use 'name, grams' for a built-in food or 'name, grams, kcal, protein, carbs, fat' (per 100 g).")
        try:
            gr = float(parts[1])
            vals = [float(x) for x in parts[2:]] if len(parts) == 6 else None
        except ValueError:
            raise err("INVALID_NUMBER", f"Line {i}: amounts must be numbers.") from None
        if vals is None:
            key = parts[0].lower()
            if key not in _FOOD:
                near = [k for k in _FOOD if key.split()[0] in k][:3]
                raise err("UNKNOWN_FOOD", f"Line {i}: '{parts[0][:25]}' is not in the built-in list" + (f" (did you mean {', '.join(near)}?)" if near else "") + ". Add its values per 100 g: name, grams, kcal, protein, carbs, fat.")
            vals = list(_FOOD[key])
        if gr < 0 or any(v < 0 for v in vals):
            raise err("INVALID_NUMBER", f"Line {i}: numbers cannot be negative.")
        c = [v * gr / 100 for v in vals]
        for j in range(4):
            tot[j] += c[j]
        rows.append({"ingredient": parts[0], "grams": g1(gr, 0), "kcal": g1(c[0], 0), "protein g": g1(c[1]), "carbs g": g1(c[2]), "fat g": g1(c[3])})
    if not rows:
        raise err("EMPTY_INPUT", "Please add at least one ingredient line.")
    s = p["servings"]
    per = [x / s for x in tot]
    kc = max(per[1] * 4 + per[2] * 4 + per[3] * 9, 1e-9)
    facts = [{"nutrient": "Calories", "per serving": g1(per[0], 0), "whole recipe": g1(tot[0], 0)}, {"nutrient": "Protein (g)", "per serving": g1(per[1]), "whole recipe": g1(tot[1])}, {"nutrient": "Carbohydrate (g)", "per serving": g1(per[2]), "whole recipe": g1(tot[2])}, {"nutrient": "Fat (g)", "per serving": g1(per[3]), "whole recipe": g1(tot[3])}]
    return rep(p, {"answer": f"{g1(per[0], 0)} kcal per serving: {g1(per[1], 0)} g protein, {g1(per[2], 0)} g carbs, {g1(per[3], 0)} g fat", "kcalPerServing": g1(per[0], 0), "proteinPerServingG": g1(per[1]), "carbsPerServingG": g1(per[2]), "fatPerServingG": g1(per[3]), "totalKcal": g1(tot[0], 0),
                   "percentKcalFromProtein": g1(per[1] * 4 / kc * 100, 0), "percentKcalFromCarbs": g1(per[2] * 4 / kc * 100, 0), "percentKcalFromFat": g1(per[3] * 9 / kc * 100, 0), "nutritionFacts": facts, "ingredients": rows, "note": "Built-in values are typical averages (USDA style) and vary by brand and cooking method."}, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "oven-convection-air-fryer-converter", "baking", "Oven, Convection & Air Fryer Converter", "ឧបករណ៍បំលែងឡធម្មតា ឡខ្យល់ និង Air Fryer",
      "Convert a recipe's oven temperature and time between a conventional oven, a fan (convection) oven and an air fryer.",
      "បំលែងសីតុណ្ហភាព និងពេលឡនៃរូបមន្តរវាងឡធម្មតា ឡខ្យល់ (convection) និង air fryer។",
      [sel("direction", "Convert", "conv-fan", [("conv-fan", "Conventional to fan oven"), ("conv-air", "Conventional to air fryer"), ("fan-conv", "Fan oven to conventional"), ("air-conv", "Air fryer to conventional")]), num("temp", "Temperature", 180.0, 50, 600), sel("unit", "Temperature unit", "C", [("C", "Celsius"), ("F", "Fahrenheit")]), num("minutes", "Time (minutes)", 40, 1, 600)])
def oven_convert(p, files_in, limits):
    dt = 20.0 if p["unit"] == "C" else 25.0
    tf = {"conv-fan": 0.85, "conv-air": 0.80, "fan-conv": 1 / 0.85, "air-conv": 1 / 0.80}[p["direction"]]
    new_t = p["temp"] - dt if p["direction"] in ("conv-fan", "conv-air") else p["temp"] + dt
    new_m = p["minutes"] * tf
    other = new_t * 9 / 5 + 32 if p["unit"] == "C" else (new_t - 32) * 5 / 9
    return rep(p, {"answer": f"{new_t:.0f} °{p['unit']} for about {new_m:.0f} minutes", "newTemperature": round(new_t), "newTemperatureOtherUnit": f"{other:.0f} °{'F' if p['unit'] == 'C' else 'C'}", "newMinutes": round(new_m), "checkDoneAtMinutes": round(new_m * 0.85),
                   "tip": "Air fryers cook in a small space: do not crowd the basket and shake or turn halfway. Always check doneness early, because ovens differ."}, limits)


# ================================================================== top-up: tools 13-20
def _n(x, nd=1):
    return float(f"{x:.{nd}f}")


_YEAST = {"fresh": 1.0, "active": 0.4, "instant": 1 / 3}


@tool(CAT, "yeast-fresh-active-instant-converter", "baking", "Yeast Converter: Fresh, Active Dry & Instant", "ឧបករណ៍បំលែងមេបុ័ង៖ ស្រស់ ស្ងួត និងរហ័ស",
      "Convert between fresh (cake), active dry and instant yeast by weight, with rough teaspoon amounts.",
      "បំលែងរវាងមេបុ័ងស្រស់ មេបុ័ងស្ងួត និងមេបុ័ងរហ័សតាមទម្ងន់ ជាមួយបរិមាណស្លាបព្រាកាហ្វេប្រហែល។",
      [sel("from", "You have", "fresh", [("fresh", "Fresh (cake) yeast"), ("active", "Active dry yeast"), ("instant", "Instant yeast")]), num("grams", "Amount (g)", 30.0, 0.1, 5000)])
def yeast_converter(p, files_in, limits):
    fresh = p["grams"] / _YEAST[p["from"]]
    g = {k: fresh * v for k, v in _YEAST.items()}
    return rep(p, {"answer": f"{g['fresh']:.1f} g fresh = {g['active']:.1f} g active dry = {g['instant']:.1f} g instant", "freshGrams": _n(g["fresh"]), "activeDryGrams": _n(g["active"]), "instantGrams": _n(g["instant"]), "activeDryTeaspoons": _n(g["active"] / 3.1), "instantTeaspoons": _n(g["instant"] / 3.0),
                   "rule": "Fresh : active dry : instant is about 3 : 1.2 : 1. Active dry is best proofed in warm water first.", "note": "Rising may take a little longer with less yeast. Adjust by feel."}, limits)


_FAT_G = {"butter": {"cup": 226.8, "stick": 113.4, "tbsp": 14.175, "tsp": 4.725, "g": 1.0, "oz": 28.3495}, "oil": {"cup": 218.0, "stick": 109.0, "tbsp": 13.6, "tsp": 4.54, "g": 1.0, "oz": 28.3495}}


@tool(CAT, "butter-oil-cup-stick-gram-converter", "baking", "Butter & Oil: Cups, Sticks & Grams", "ឧបករណ៍បំលែងប៊ឺ និងប្រេង៖ ពែង ដុំ និងក្រាម",
      "Convert butter or cooking oil between cups, sticks, tablespoons, teaspoons, ounces and grams.",
      "បំលែងប៊ឺ ឬប្រេងចម្អិនរវាងពែង ដុំ ស្លាបព្រាបាយ ស្លាបព្រាកាហ្វេ អោនស៍ និងក្រាម។",
      [sel("fat", "Ingredient", "butter", [("butter", "Butter"), ("oil", "Cooking oil")]), sel("unit", "Unit you have", "cup", [("cup", "Cups"), ("stick", "Sticks (US)"), ("tbsp", "Tablespoons"), ("tsp", "Teaspoons"), ("oz", "Ounces"), ("g", "Grams")]), num("amount", "Amount", 1.0, 0.01, 10000)])
def butter_oil_converter(p, files_in, limits):
    t = _FAT_G[p["fat"]]
    grams = p["amount"] * t[p["unit"]]
    out = {u: _n(grams / v, 2) for u, v in t.items()}
    return rep(p, {"answer": f"{p['amount']:g} {p['unit']} of {p['fat']} = {grams:.0f} g", "grams": _n(grams, 1), "cups": out["cup"], "sticks": out["stick"], "tablespoons": out["tbsp"], "teaspoons": out["tsp"], "ounces": out["oz"], "milliliters": _n(grams / (0.959 if p["fat"] == "butter" else 0.92), 0),
                   "note": "1 US stick of butter = 8 tbsp = 1/2 cup = 113 g. Oil weighs about 0.92 g per ml."}, limits)


_SWEET = [("White sugar", 1.0, "cup", "Baseline: 1 cup is about 200 g."), ("Brown sugar (packed)", 1.0, "cup", "Same amount, packed."), ("Powdered sugar", 1.75, "cup", "Not good for most baking."), ("Honey", 0.75, "cup", "Cut other liquid by 1/4 cup and lower the oven 15 C (25 F)."),
          ("Maple syrup", 0.75, "cup", "Cut other liquid by 3 tbsp."), ("Agave syrup", 0.67, "cup", "Cut other liquid by 1/4 cup."), ("Coconut sugar", 1.0, "cup", "Same amount, slightly less sweet."), ("Stevia (pure powder)", 1 / 48, "cup", "About 1 tsp per cup of sugar. Needs a bulking ingredient.")]


@tool(CAT, "sugar-sweetener-conversion-calculator", "baking", "Sugar & Sweetener Conversion Calculator", "ឧបករណ៍គណនាការជំនួសស្ករ និងសារធាតុផ្អែម",
      "Replace white sugar with honey, maple syrup, agave, coconut sugar, brown sugar or stevia, with the usual liquid adjustments.",
      "ជំនួសស្ករសដោយទឹកឃ្មុំ ស៊ីរ៉ូម៉េផល អាហ្គាវ ស្ករដូង ស្ករត្នោត ឬស្តេវីយ៉ា ជាមួយការកែទឹកតាមធម្មតា។",
      [num("amount", "Sugar the recipe calls for", 1.0, 0.0625, 50), sel("unit", "Unit", "cup", [("cup", "Cups"), ("g", "Grams")])])
def sugar_sweetener_calculator(p, files_in, limits):
    cups = p["amount"] if p["unit"] == "cup" else p["amount"] / 200.0
    rows = []
    for n, f, u, note in _SWEET:
        c = cups * f
        rows.append({"sweetener": n, "cups": _n(c, 3), "tablespoons": _n(c * 16, 1), "teaspoons": _n(c * 48, 1), "tip": note})
    return rep(p, {"answer": f"{cups:g} cup of sugar = {cups * 0.75:.3g} cup of honey", "sugarCups": _n(cups, 3), "sugarGrams": round(cups * 200), "replacements": rows, "note": "Sweetness differs between products. Taste and adjust."}, limits)


_DRY = {"pasta": (2.25, 85, "Dry pasta"), "rice-white": (3.0, 75, "White rice"), "rice-brown": (2.7, 75, "Brown rice"), "couscous": (2.5, 60, "Couscous"), "quinoa": (3.0, 70, "Quinoa"), "lentils": (2.5, 70, "Lentils"), "oats": (2.5, 40, "Rolled oats")}


@tool(CAT, "pasta-rice-dry-to-cooked-calculator", "recipe", "Pasta & Rice: Dry to Cooked Calculator", "ឧបករណ៍គណនាមី និងបាយ៖ ស្ងួតទៅឆ្អិន",
      "Find how much cooked pasta, rice, couscous, quinoa or lentils you get from dry weight, or how much dry to buy for the people you feed.",
      "រកបរិមាណមី បាយ គូស្គូស គីនវ៉ា ឬសណ្តែកដែលឆ្អិនពីទម្ងន់ស្ងួត ឬបរិមាណស្ងួតដែលត្រូវទិញសម្រាប់មនុស្សដែលត្រូវចិញ្ចឹម។",
      [sel("food", "Food", "pasta", [(k, v[2]) for k, v in _DRY.items()]), sel("mode", "Work out", "cooked", [("cooked", "Cooked weight from dry weight"), ("dry", "Dry weight for a number of servings")]), num("value", "Dry grams, or number of servings", 200.0, 1, 100000)])
def pasta_rice_dry_to_cooked(p, files_in, limits):
    ratio, per, name = _DRY[p["food"]]
    if p["mode"] == "cooked":
        dry = p["value"]
    else:
        dry = p["value"] * per
    cooked = dry * ratio
    return rep(p, {"answer": f"{dry:.0f} g dry {name.lower()} gives about {cooked:.0f} g cooked", "dryGrams": _n(dry, 0), "cookedGrams": _n(cooked, 0), "yieldRatio": ratio, "servings": _n(dry / per, 1), "gramsDryPerServing": per, "waterMl": _n(dry * {"pasta": 10, "rice-white": 1.8, "rice-brown": 2.2, "couscous": 1.2, "quinoa": 2.0, "lentils": 2.5, "oats": 2.5}[p["food"]], 0),
                   "note": "Cooked weight varies with cooking time and brand. Use the water amount as a starting point."}, limits)


_VOL = {"oz": 29.5735, "ml": 1.0, "cl": 10.0, "tbsp": 14.7868, "tsp": 4.92892}


@tool(CAT, "cocktail-batch-party-scaler", "recipe", "Cocktail Batch & Party Scaler", "ឧបករណ៍គុណបរិមាណកូកថេលសម្រាប់ពិធី",
      "Scale a single cocktail recipe for a party and add the right amount of dilution water so a batched drink tastes like one made to order.",
      "គុណរូបមន្តកូកថេលមួយកែវសម្រាប់ពិធី ហើយបន្ថែមទឹកឱ្យត្រឹមត្រូវ ដើម្បីឱ្យភេសជ្ជៈធ្វើជាបាច់មានរសជាតិដូចធ្វើម្តងមួយកែវ។",
      [area("recipe", "Recipe for one drink (amount unit name per line)", "2 oz gin\n3/4 oz lemon juice\n3/4 oz simple syrup"), num("guests", "Number of drinks to make", 20, 1, 1000), sel("style", "Dilution to add", "shaken", [("shaken", "Shaken (about 25%)"), ("stirred", "Stirred (about 20%)"), ("none", "None (serve over ice)")])])
def cocktail_batch_scaler(p, files_in, limits):
    k = p["guests"]
    total_ml = 0.0
    rows = []
    for i, ln in enumerate(lines_of(_norm(p["recipe"]), cap=40), 1):
        m = re.match(rf"^{_Q}\s*([A-Za-z]+)\s+(.+)$", ln)
        if not m or m.group(2).lower() not in {**_VOL, "dash": 0, "dashes": 0, "drop": 0, "drops": 0}:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') should look like: 2 oz gin (units: oz, ml, cl, tbsp, tsp, dash).")
        q, unit, name = parse_q(m.group(1)), m.group(2).lower(), m.group(3).strip()
        if unit in _VOL:
            total_ml += float(q) * _VOL[unit]
        rows.append({"ingredient": name, "one drink": f"{pretty(q)} {unit}", "batch": f"{pretty(q * k)} {unit}", "batchMl": round(float(q) * k * _VOL[unit], 0) if unit in _VOL else None})
    if not rows:
        raise err("EMPTY_INPUT", "Please add at least one ingredient line.")
    pct = {"shaken": 0.25, "stirred": 0.20, "none": 0.0}[p["style"]]
    water = total_ml * pct * k
    batch_ml = total_ml * k + water
    return rep(p, {"answer": f"Batch of {k}: {batch_ml / 1000:.2f} L including {water:.0f} ml water", "drinks": k, "liquidMlPerDrink": _n(total_ml, 1), "dilutionWaterMl": _n(water, 0), "totalBatchMl": _n(batch_ml, 0), "bottles750ml": _n(batch_ml / 750, 1), "servingMl": _n(total_ml * (1 + pct), 0), "ingredients": rows,
                   "note": "Add fresh citrus juice the same day. Chill the batch and pour over ice. Drink responsibly."}, limits)


@tool(CAT, "pressure-cooker-slow-cooker-converter", "kitchen", "Pressure Cooker & Slow Cooker Converter", "ឧបករណ៍បំលែងឆ្នាំងសម្ពាធ និងឆ្នាំងស្ងោរយឺត",
      "Turn a regular stovetop or oven cooking time into slow cooker (low and high) and pressure cooker times, or go the other way.",
      "បំលែងពេលចម្អិនធម្មតានៅលើចង្ក្រាន ឬឡ ទៅជាពេលឆ្នាំងស្ងោរយឺត (ទាប និងខ្ពស់) និងឆ្នាំងសម្ពាធ ឬបំលែងបញ្ច្រាស។",
      [sel("from", "Your time is for", "oven", [("oven", "Oven or stovetop (minutes)"), ("low", "Slow cooker on LOW (hours)"), ("high", "Slow cooker on HIGH (hours)"), ("pressure", "Pressure cooker (minutes)")]), num("time", "Time", 60.0, 1, 1440)])
def pressure_slow_cooker_converter(p, files_in, limits):
    t, src = p["time"], p["from"]
    bands = [(30, 5), (60, 7), (120, 9), (10 ** 9, 11)]
    if src == "oven":
        oven = t
    elif src == "low":
        oven = 30 if t <= 5.5 else 60 if t <= 7.5 else 120 if t <= 9.5 else 180
    elif src == "high":
        oven = 30 if t <= 2.75 else 60 if t <= 3.75 else 120 if t <= 4.75 else 180
    else:
        oven = t * 3
    low = next(h for lim, h in bands if oven <= lim)
    return rep(p, {"answer": f"Oven {oven:.0f} min = slow cooker {low} h LOW or {low / 2:g} h HIGH = pressure cooker about {max(3, round(oven / 3))} min", "ovenOrStovetopMinutes": _n(oven, 0), "slowCookerLowHours": low, "slowCookerHighHours": low / 2, "pressureCookerMinutes": max(3, round(oven / 3)), "pressureCookerExtra": "Add 10 to 15 minutes to heat up and a natural release.",
                   "note": "Guide only. Cooking time depends on the cut and size. Check meat with a thermometer and keep at least the liquid your cooker requires."}, limits)


_FOODS = {"ground-meat": ("Ground meat", 0.8, 3), "chicken-pieces": ("Chicken pieces", 1.0, 9), "whole-chicken": ("Whole chicken or turkey", 1.2, 12), "steak": ("Steak or chops", 1.0, 8), "roast": ("Roast", 1.2, 8), "fish": ("Fish fillets", 0.6, 4), "bread": ("Bread", 0.3, 3), "soup": ("Soup or stew", 0.9, 3), "berries": ("Berries", 0.4, 12)}


@tool(CAT, "freezing-thawing-time-calculator", "kitchen", "Freezing & Thawing Time Calculator", "ឧបករណ៍គណនាពេលបង្កក និងរំលាយទឹកកក",
      "Estimate safe thawing time in the fridge or in cold water by food and weight, plus how long it keeps best in the freezer.",
      "ប៉ាន់ស្មានពេលរំលាយទឹកកកដោយសុវត្ថិភាពក្នុងទូទឹកកក ឬទឹកត្រជាក់តាមអាហារ និងទម្ងន់ ព្រមទាំងរយៈពេលរក្សាបានល្អក្នុងទូរកក។",
      [sel("food", "Food", "whole-chicken", [(k, v[0]) for k, v in _FOODS.items()]), num("kg", "Weight (kg)", 1.5, 0.05, 30), sel("method", "Thaw method", "fridge", [("fridge", "In the fridge"), ("water", "In cold water")])])
def freezing_thawing_time(p, files_in, limits):
    name, f, months = _FOODS[p["food"]]
    fridge = max(6.0, 11 * p["kg"] * f)
    water = max(0.5, 1.1 * p["kg"] * f)
    h = fridge if p["method"] == "fridge" else water
    return rep(p, {"answer": f"About {h:.1f} hours in the {'fridge' if p['method'] == 'fridge' else 'cold water'}", "food": name, "thawHours": _n(h, 1), "fridgeHours": _n(fridge, 1), "coldWaterHours": _n(water, 1), "bestFreezerMonths": months, "tips": ["Never thaw on the counter.", "Cold water: use a sealed bag and change the water every 30 minutes.", "Cook food thawed in water right away. Do not refreeze raw food thawed that way."],
                   "note": "Keep the fridge at 5 C (41 F) or below. Frozen food stays safe indefinitely but quality drops after the months shown."}, limits)


_GU = {"g": ("g", 1.0), "kg": ("g", 1000.0), "ml": ("ml", 1.0), "l": ("ml", 1000.0)}


@tool(CAT, "meal-prep-grocery-list-aggregator", "recipe", "Meal Prep Grocery List Aggregator", "ឧបករណ៍បូកបញ្ជីទិញម្ហូបសម្រាប់រៀបចំអាហារ",
      "Paste ingredients from several meals and get one shopping list with the same items added together.",
      "បិទភ្ជាប់គ្រឿងផ្សំពីអាហារច្រើន ហើយទទួលបានបញ្ជីទិញតែមួយដែលបូកទំនិញដូចគ្នារួម។",
      [area("items", "Ingredients (amount unit item per line, from all meals)", "2 cups rice\n500 g chicken\n1 cup rice\n1 kg chicken\n3 eggs\n6 eggs"), num("batches", "Multiply everything by", 1.0, 0.25, 20)])
def meal_prep_grocery_list(p, files_in, limits):
    tot: dict = {}
    for i, ln in enumerate(lines_of(_norm(p["items"]), cap=300), 1):
        m = re.match(rf"^{_Q}\s*([A-Za-z]+)?\s*(.*)$", ln)
        if not m:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') should start with an amount, like 2 cups rice.")
        q = float(parse_q(m.group(1))) * p["batches"]
        w, rest = (m.group(2) or "").lower(), m.group(3).strip()
        if w in _GU:
            unit, q = _GU[w][0], q * _GU[w][1]
        elif w in {"cup", "cups", "tbsp", "tsp", "oz", "lb", "clove", "cloves", "can", "cans", "slice", "slices", "bunch", "bunches", "pcs", "piece", "pieces", "stick", "sticks"}:
            unit = _SG.get(w, w.rstrip("s") if w not in _PL else w)
        else:
            rest, unit = (w + " " + rest).strip(), ""
        name = re.sub(r"\s+", " ", rest.lower())
        if not name:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') is missing the item name.")
        key = (name[:-1] if len(name) > 3 and name.endswith("s") and not name.endswith("ss") else name, unit)
        e = tot.setdefault(key, [0.0, name])
        e[0] += q
    if not tot:
        raise err("EMPTY_INPUT", "Please paste at least one ingredient line.")
    out = []
    for (k, unit), (q, name) in sorted(tot.items()):
        if unit == "g" and q >= 1000:
            amt = f"{q / 1000:g} kg"
        elif unit in ("g", "ml"):
            amt = f"{q:g} {unit}"
        else:
            amt = (pretty(q) + (" " + unit if unit else "")).strip()
            if unit in _PL and q > 1:
                amt = f"{pretty(q)} {_PL[unit]}"
        out.append({"item": name, "total": amt})
    return rep(p, {"answer": f"{len(out)} items on your shopping list", "items": out, "lines": [f"{r['total']} {r['item']}" for r in out], "inputLines": len(lines_of(p["items"], cap=300)), "note": "Items match by name and unit. Write units the same way (for example always g, or always cups) for the best merge."}, limits)
