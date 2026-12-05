"""Category 28: Health & Fitness Tools (cat_health). 12 formula tools in pure Python; educational estimates only, never medical advice. No network and no AI."""
from __future__ import annotations

import datetime as dt
import math
import re

from . import xkit
from .xkit import area, err, lines_of, num, rep, sel, text, tool

CAT = "hlth"
xkit.group_limits(CAT, {
    "fitness": "Enter plain numbers in the units shown (times as h:mm:ss or mm:ss). Estimates come from published formulas and are averages, so your own results will differ. Check with a doctor before starting hard training.",
    "nutrition": "Enter plain numbers. Results are general estimates from published rules of thumb and are not a diet plan or medical advice. Needs change with health, age, medicines and climate.",
    "body": "Enter plain numbers and dates as YYYY-MM-DD. These tools are for education and self-tracking only and are not a diagnosis. Please ask a doctor or midwife about any health decision.",
})


def f1(x, nd=1):
    return f"{x:.{nd}f}"


def parse_time(s: str, label="Time") -> float:
    s = str(s).strip()
    if not s:
        raise err("EMPTY_INPUT", f"{label} is empty.")
    parts = s.split(":")
    try:
        vals = [float(x) for x in parts]
    except ValueError:
        raise err("INVALID_TIME", f"{label} must look like 25:30 or 1:45:00 (got '{s[:15]}').") from None
    if len(vals) > 3 or any(v < 0 for v in vals):
        raise err("INVALID_TIME", f"{label} must look like 25:30 or 1:45:00.")
    sec = 0.0
    for v in vals:
        sec = sec * 60 + v
    if len(vals) == 1:
        sec = vals[0] * 60
    return sec


def fmt_time(sec: float) -> str:
    sec = round(sec)
    h, r = divmod(sec, 3600)
    m, s = divmod(r, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def fmt_pace(sec: float) -> str:
    s = round(sec)
    return f"{s // 60}:{s % 60:02d}"


# ------------------------------------------------------------------ 1
_SPLIT = {"cut": (40, 30, 30, "Cut: higher protein to protect muscle while eating less"), "maintain": (30, 40, 30, "Maintain: balanced split"), "bulk": (25, 50, 25, "Bulk: more carbs to fuel training and growth"), "keto": (25, 5, 70, "Low-carb / keto style")}


@tool(CAT, "macro-nutrient-split-calculator", "nutrition", "Macro Nutrient Split Calculator", "ឧបករណ៍គណនាសមាមាត្រម៉ាក្រូសារធាតុចិញ្ចឹម",
      "Turn a calorie target and a goal (cut, maintain or bulk) into grams and percent of protein, carbs and fat, per day and per meal.",
      "បំលែងគោលដៅកាឡូរី និងគោលបំណង (បន្ថយ រក្សា ឬបង្កើនទម្ងន់) ទៅជាក្រាម និងភាគរយនៃប្រូតេអ៊ីន កាបូអ៊ីដ្រាត និងខ្លាញ់ ក្នុងមួយថ្ងៃ និងមួយអាហារ។",
      [num("calories", "Daily calories", 2000.0, 500, 10000), sel("goal", "Goal", "maintain", [("cut", "Cut (lose fat)"), ("maintain", "Maintain"), ("bulk", "Bulk (gain)"), ("keto", "Low-carb")]), num("meals", "Meals per day", 3, 1, 10), num("weight", "Body weight in kg (optional, 0 = skip)", 0.0, 0, 500)])
def macro_split(p, files_in, limits):
    pp, cp, fp, note = _SPLIT[p["goal"]]
    k = p["calories"]
    pg, cg, fg = k * pp / 100 / 4, k * cp / 100 / 4, k * fp / 100 / 9
    n = p["meals"]
    rows = [{"nutrient": "Protein", "percent": pp, "grams per day": f1(pg), "calories": f1(pg * 4), "grams per meal": f1(pg / n)}, {"nutrient": "Carbohydrate", "percent": cp, "grams per day": f1(cg), "calories": f1(cg * 4), "grams per meal": f1(cg / n)},
            {"nutrient": "Fat", "percent": fp, "grams per day": f1(fg), "calories": f1(fg * 9), "grams per meal": f1(fg / n)}]
    d = {"answer": f"Protein {f1(pg, 0)} g, carbs {f1(cg, 0)} g, fat {f1(fg, 0)} g per day", "proteinG": f1(pg), "carbsG": f1(cg), "fatG": f1(fg), "caloriesPerMeal": f1(k / n, 0), "goalNote": note}
    if p["weight"] > 0:
        d["proteinPerKg"] = f"{pg / p['weight']:.2f}"
    d["macros"] = rows
    return rep(p, d, limits)


# ------------------------------------------------------------------ 2
@tool(CAT, "running-pace-split-race-predictor", "fitness", "Running Pace, Splits & Race Predictor", "ឧបករណ៍គណនាល្បឿនរត់ និងព្យាករណ៍ពេលប្រណាំង",
      "Work out pace per km and per mile from a distance and a time (or a time from a pace), see the splits, and predict 5K, 10K, half and full marathon times with the Riegel formula.",
      "គណនា pace ក្នុងមួយគីឡូម៉ែត្រ និងម៉ាយល៍ពីចម្ងាយ និងពេល (ឬពេលពី pace) មើល splits និងព្យាករណ៍ពេល 5K 10K ពាក់កណ្តាល និងម៉ារ៉ាតុងពេញដោយរូបមន្ត Riegel។",
      [num("distance", "Distance", 5.0, 0.1, 500), sel("unit", "Distance unit", "km", [("km", "Kilometres"), ("mi", "Miles")]), text("time", "Time (mm:ss or h:mm:ss, leave empty to use pace)", "25:00", "25:00", "25:00"), text("pace", "Pace per unit (mm:ss, used when time is empty)", "", "5:00", "")])
def running_pace(p, files_in, limits):
    km = p["distance"] * (1.609344 if p["unit"] == "mi" else 1.0)
    if p["time"].strip():
        sec = parse_time(p["time"], "Time")
    elif p["pace"].strip():
        sec = parse_time(p["pace"], "Pace") * p["distance"]
    else:
        raise err("EMPTY_INPUT", "Give either a time or a pace.")
    if sec <= 0:
        raise err("INVALID_TIME", "The time must be above zero.")
    per_km = sec / km
    kmh = km / (sec / 3600)
    if kmh > 45:
        raise err("UNREALISTIC", "That speed is faster than a human can run. Check the time and distance.")
    races = [("5K", 5.0), ("10K", 10.0), ("Half marathon", 21.0975), ("Marathon", 42.195)]
    pred = [{"race": n, "predicted time": fmt_time(sec * (d / km) ** 1.06), "pace per km": fmt_pace(sec * (d / km) ** 1.06 / d), "pace per mile": fmt_pace(sec * (d / km) ** 1.06 / d * 1.609344)} for n, d in races]
    splits = []
    for i in range(1, min(int(km), 50) + 1):
        splits.append({"km": i, "cumulative time": fmt_time(per_km * i)})
    d = {"answer": f"{fmt_pace(per_km)} per km ({fmt_pace(per_km * 1.609344)} per mile)", "totalTime": fmt_time(sec), "paceMinPerKm": fmt_pace(per_km), "paceMinPerMile": fmt_pace(per_km * 1.609344), "speedKmh": f1(kmh, 2), "speedMph": f1(kmh / 1.609344, 2), "distanceKm": f"{km:.3f}", "racePredictions": pred}
    if splits:
        d["splits"] = splits
    return rep(p, d, limits)


# ------------------------------------------------------------------ 3
@tool(CAT, "heart-rate-training-zones-calculator", "fitness", "Heart Rate Training Zones Calculator", "ឧបករណ៍គណនាតំបន់ហ្វឹកហាត់តាមចង្វាក់បេះដូង",
      "Get five heart rate training zones in beats per minute with the Karvonen (heart rate reserve) method from your age and resting heart rate.",
      "ទទួលបានតំបន់ហ្វឹកហាត់ប្រាំតាមចង្វាក់បេះដូងជា bpm ដោយវិធី Karvonen ពីអាយុ និងចង្វាក់បេះដូងពេលសម្រាក។",
      [num("age", "Age (years)", 30, 10, 100), num("resting", "Resting heart rate (bpm)", 60, 30, 120), sel("formula", "Max heart rate formula", "tanaka", [("tanaka", "Tanaka (208 - 0.7 × age)"), ("classic", "Classic (220 - age)"), ("custom", "I know my max")]), num("max_hr", "Your measured max heart rate (for 'I know my max')", 190, 100, 230)])
def hr_zones(p, files_in, limits):
    mx = {"tanaka": 208 - 0.7 * p["age"], "classic": 220 - p["age"], "custom": p["max_hr"]}[p["formula"]]
    if mx <= p["resting"] + 20:
        raise err("INVALID_HEART_RATE", "The maximum heart rate must be well above the resting rate. Check the numbers.")
    res = mx - p["resting"]
    names = [("Zone 1 Very light", 50, 60, "Warm-up, recovery"), ("Zone 2 Light", 60, 70, "Fat burning, base endurance"), ("Zone 3 Moderate", 70, 80, "Aerobic fitness"), ("Zone 4 Hard", 80, 90, "Threshold, speed"), ("Zone 5 Maximum", 90, 100, "Short sprints only")]
    rows = [{"zone": n, "intensity": f"{a}-{b}%", "from bpm": round(p["resting"] + res * a / 100), "to bpm": round(p["resting"] + res * b / 100), "use": u} for n, a, b, u in names]
    return rep(p, {"answer": f"Max {mx:.0f} bpm, reserve {res:.0f} bpm", "maxHeartRate": round(mx), "heartRateReserve": round(res), "restingHeartRate": p["resting"], "zones": rows}, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "one-rep-max-strength-calculator", "fitness", "One-Rep Max Calculator", "ឧបករណ៍គណនា 1RM កម្លាំងលើកទម្ងន់",
      "Estimate your one-rep max (1RM) from a lighter set with the Epley and Brzycki formulas, and get a 50% to 95% training load table.",
      "ប៉ាន់ស្មាន 1RM (ទម្ងន់លើកបានម្តងអតិបរមា) ពីសិតស្រាលជាងដោយរូបមន្ត Epley និង Brzycki ហើយទទួលបានតារាងទម្ងន់ហ្វឹកហាត់ 50% ដល់ 95%។",
      [num("weight", "Weight lifted", 100.0, 1, 2000), num("reps", "Repetitions done (1 to 20)", 5, 1, 20), sel("unit", "Unit", "kg", [("kg", "kg"), ("lb", "lb")]), num("round", "Round loads to the nearest", 2.5, 0.25, 25)])
def one_rep_max(p, files_in, limits):
    w, r = p["weight"], p["reps"]
    ep = w * (1 + r / 30) if r > 1 else w
    br = w * 36 / (37 - r) if r > 1 else w
    avg = (ep + br) / 2
    rd = p["round"]
    table = [{"percent of 1RM": f"{pc}%", "load": f"{round(avg * pc / 100 / rd) * rd:g} {p['unit']}", "typical reps": reps} for pc, reps in ((95, 2), (90, 4), (85, 6), (80, 8), (75, 10), (70, 12), (65, 15), (60, 20), (55, 25), (50, 30))]
    return rep(p, {"answer": f"1RM about {avg:.1f} {p['unit']}", "epley": f1(ep), "brzycki": f1(br), "averageOneRepMax": f1(avg), "unit": p["unit"], "accuracyNote": "Estimates are most accurate for 10 reps or fewer.", "trainingLoads": table}, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "daily-water-hydration-calculator", "nutrition", "Daily Water & Hydration Calculator", "ឧបករណ៍គណនាទឹកផឹកប្រចាំថ្ងៃ",
      "Estimate how much water you need each day from your weight, exercise and climate, and get a bottle schedule across your waking hours.",
      "ប៉ាន់ស្មានបរិមាណទឹកដែលអ្នកត្រូវការរាល់ថ្ងៃពីទម្ងន់ ការហាត់ប្រាណ និងអាកាសធាតុ ហើយទទួលបានកាលវិភាគដបតាមម៉ោងភ្ញាក់។",
      [num("weight", "Body weight (kg)", 70.0, 20, 300), num("minutes", "Exercise minutes per day", 45, 0, 600), sel("climate", "Climate", "temperate", [("cool", "Cool"), ("temperate", "Temperate"), ("hot", "Hot (like Cambodia)"), ("hot-humid", "Hot and humid")]),
       num("bottle", "Bottle size (ml)", 500, 100, 5000), text("wake", "Wake time (HH:MM)", "07:00", "07:00", "07:00"), text("sleep", "Bedtime (HH:MM)", "22:00", "22:00", "22:00")])
def hydration(p, files_in, limits):
    base = p["weight"] * 33
    act = p["minutes"] * 12
    mult = {"cool": 0.95, "temperate": 1.0, "hot": 1.1, "hot-humid": 1.2}[p["climate"]]
    total = (base + act) * mult
    wk, sl = parse_time(p["wake"], "Wake time") / 60, parse_time(p["sleep"], "Bedtime") / 60
    if sl <= wk:
        raise err("INVALID_TIME", "Bedtime must be after wake time (same day).")
    nb = max(1, math.ceil(total / p["bottle"] - 1e-9))
    step = (sl - wk - 1) / nb if nb else 0
    sched = []
    for i in range(nb):
        t = wk + 0.5 + i * step
        sched.append({"bottle": i + 1, "time": f"{int(t) % 24:02d}:{int(round((t - int(t)) * 60)) % 60:02d}", "amount ml": min(p["bottle"], round(total - i * p["bottle"]))})
    return rep(p, {"answer": f"{total / 1000:.2f} L per day ({total / 29.5735:.0f} fl oz)", "totalMl": round(total), "totalLitres": f"{total / 1000:.2f}", "totalFlOz": f"{total / 29.5735:.1f}", "totalCups": f"{total / 236.588:.1f}", "baseMl": round(base), "exerciseMl": round(act), "climateFactor": mult, "bottlesNeeded": nb,
                   "note": "About 20% of your water comes from food. Drink more if you are ill, pregnant or breastfeeding, and ask a doctor if you have kidney or heart conditions.", "schedule": sched}, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "ideal-body-weight-lean-mass-calculator", "body", "Ideal Body Weight & Lean Mass Calculator", "ឧបករណ៍គណនាទម្ងន់ដ៏ល្អ និងម៉ាស់សាច់ដុំ",
      "Compare the Devine, Robinson, Miller and Hamwi ideal body weight formulas for your height, and estimate lean body mass with the Boer and James formulas.",
      "ប្រៀបធៀបរូបមន្តទម្ងន់ដ៏ល្អ Devine Robinson Miller និង Hamwi តាមកម្ពស់របស់អ្នក និងប៉ាន់ស្មានម៉ាស់ខ្លួនគ្មានខ្លាញ់ដោយ Boer និង James។",
      [num("height", "Height (cm)", 175.0, 120, 230), sel("sex", "Sex (the formulas differ)", "male", [("male", "Male"), ("female", "Female")]), num("weight", "Current weight (kg, for lean mass)", 75.0, 20, 400)])
def ibw(p, files_in, limits):
    inch = p["height"] / 2.54
    over = max(inch - 60, 0)
    m = p["sex"] == "male"
    f = {"Devine": (50 + 2.3 * over) if m else (45.5 + 2.3 * over), "Robinson": (52 + 1.9 * over) if m else (49 + 1.7 * over), "Miller": (56.2 + 1.41 * over) if m else (53.1 + 1.36 * over), "Hamwi": (48 + 2.7 * over) if m else (45.5 + 2.2 * over)}
    w, h = p["weight"], p["height"]
    boer = (0.407 * w + 0.267 * h - 19.2) if m else (0.252 * w + 0.473 * h - 48.3)
    james = (1.1 * w - 128 * (w / h) ** 2) if m else (1.07 * w - 148 * (w / h) ** 2)
    avg = sum(f.values()) / 4
    rows = [{"formula": k, "ideal weight kg": f1(v), "ideal weight lb": f1(v * 2.20462)} for k, v in f.items()]
    bmi_lo, bmi_hi = 18.5 * (h / 100) ** 2, 24.9 * (h / 100) ** 2
    return rep(p, {"answer": f"Ideal weight about {avg:.1f} kg (average of 4 formulas)", "averageIdealKg": f1(avg), "healthyBmiRangeKg": f"{bmi_lo:.1f} to {bmi_hi:.1f}", "leanBodyMassBoerKg": f1(boer), "leanBodyMassJamesKg": f1(james), "leanPercentBoer": f1(boer / w * 100), "note": "Ideal weight formulas are rough guides. They ignore muscle, bone structure and age.", "formulas": rows}, limits)


# ------------------------------------------------------------------ 7
@tool(CAT, "waist-to-hip-height-ratio-calculator", "body", "Waist-to-Hip & Waist-to-Height Ratio", "ឧបករណ៍គណនាសមាមាត្រចង្កេះទៅត្រគាក និងចង្កេះទៅកម្ពស់",
      "Calculate waist-to-hip ratio (WHR) and waist-to-height ratio (WHtR) and see the health risk category for each.",
      "គណនាសមាមាត្រចង្កេះទៅត្រគាក (WHR) និងចង្កេះទៅកម្ពស់ (WHtR) ហើយមើលប្រភេទហានិភ័យសុខភាពនីមួយៗ។",
      [num("waist", "Waist (cm)", 80.0, 30, 250), num("hip", "Hip (cm)", 100.0, 30, 250), num("height", "Height (cm)", 170.0, 100, 230), sel("sex", "Sex", "female", [("female", "Female"), ("male", "Male")])])
def whr(p, files_in, limits):
    r = p["waist"] / p["hip"]
    ht = p["waist"] / p["height"]
    m = p["sex"] == "male"
    lo, hi = (0.90, 1.00) if m else (0.80, 0.85)
    cat = "low risk" if r < lo else "moderate risk" if r < hi else "high risk"
    htc = "take care: waist is under 40% of height (may be underweight)" if ht < 0.4 else "healthy range (0.4 to 0.49)" if ht < 0.5 else "increased risk (0.5 to 0.59)" if ht < 0.6 else "high risk (0.6 or more)"
    return rep(p, {"answer": f"WHR {r:.2f} ({cat}), WHtR {ht:.2f}", "waistToHipRatio": f"{r:.3f}", "whrCategory": cat, "waistToHeightRatio": f"{ht:.3f}", "whtrCategory": htc, "keepWaistUnderCm": f"{p['height'] / 2:.0f} (half your height)", "note": "Ratios are screening tools, not a diagnosis."}, limits)


# ------------------------------------------------------------------ 8
_VO2 = {"M": {20: (33.0, 36.5, 42.5, 46.5, 52.4), 30: (31.5, 35.4, 40.9, 45.0, 49.4), 40: (30.2, 33.5, 38.1, 42.4, 48.0), 50: (26.1, 30.9, 35.2, 39.7, 45.3), 60: (20.5, 26.0, 32.2, 36.4, 44.2)},
        "F": {20: (29.0, 31.6, 35.2, 40.0, 44.2), 30: (27.2, 29.9, 33.8, 37.4, 41.0), 40: (24.2, 27.0, 30.9, 34.1, 38.1), 50: (22.8, 24.5, 28.2, 31.3, 34.5), 60: (20.8, 21.7, 25.0, 28.5, 31.6)}}


def vo2_percentile(v, age, male):
    band = 20 if age < 30 else 30 if age < 40 else 40 if age < 50 else 50 if age < 60 else 60
    cut = _VO2["M" if male else "F"][band]
    pcs = (10, 25, 50, 75, 90)
    if v <= cut[0]:
        return max(1.0, 10 * v / cut[0])
    if v >= cut[-1]:
        return min(99.0, 90 + 9 * (v - cut[-1]) / (cut[-1] * 0.25))
    for i in range(4):
        if cut[i] <= v <= cut[i + 1]:
            return pcs[i] + (pcs[i + 1] - pcs[i]) * (v - cut[i]) / (cut[i + 1] - cut[i])


@tool(CAT, "vo2-max-fitness-estimator", "fitness", "VO2 Max Fitness Estimator", "ឧបករណ៍ប៉ាន់ស្មាន VO2 Max និងកម្រិតកាយសម្បទា",
      "Estimate VO2 max from a Cooper 12-minute run, a Rockport 1-mile walk, or your resting and maximum heart rate, with an approximate fitness percentile for your age and sex.",
      "ប៉ាន់ស្មាន VO2 max ពីការរត់ 12 នាទី Cooper ការដើរ 1 ម៉ាយល៍ Rockport ឬចង្វាក់បេះដូងសម្រាក និងអតិបរមា ជាមួយភាគរយកាយសម្បទាប្រហែលតាមអាយុ និងភេទ។",
      [sel("method", "Method", "cooper", [("cooper", "Cooper 12-minute run"), ("rockport", "Rockport 1-mile walk"), ("hr", "Resting and max heart rate")]), num("age", "Age (years)", 30, 13, 90), sel("sex", "Sex", "male", [("male", "Male"), ("female", "Female")]), num("distance", "Cooper: metres run in 12 minutes", 2400.0, 500, 5000),
       num("weight", "Rockport: weight (kg)", 70.0, 30, 250), text("walk_time", "Rockport: time to walk 1 mile (mm:ss)", "14:30", "14:30", "14:30"), num("end_hr", "Rockport: heart rate at the end (bpm)", 130, 60, 220), num("rest_hr", "Resting heart rate (bpm)", 60, 30, 120), num("max_hr", "Maximum heart rate (bpm)", 190, 100, 230)])
def vo2(p, files_in, limits):
    male = p["sex"] == "male"
    if p["method"] == "cooper":
        v = (p["distance"] - 504.9) / 44.73
    elif p["method"] == "rockport":
        t = parse_time(p["walk_time"], "Walk time") / 60
        v = 132.853 - 0.0769 * p["weight"] * 2.20462 - 0.3877 * p["age"] + (6.315 if male else 0) - 3.2649 * t - 0.1565 * p["end_hr"]
    else:
        if p["max_hr"] <= p["rest_hr"]:
            raise err("INVALID_HEART_RATE", "The maximum heart rate must be higher than the resting rate.")
        v = 15.3 * p["max_hr"] / p["rest_hr"]
    if v < 5 or v > 95:
        raise err("UNREALISTIC", f"The result ({v:.1f}) is outside a believable range. Check the numbers.")
    pc = vo2_percentile(v, p["age"], male)
    lvl = "very poor" if pc < 10 else "poor" if pc < 25 else "fair" if pc < 50 else "good" if pc < 75 else "excellent" if pc < 90 else "superior"
    return rep(p, {"answer": f"VO2 max about {v:.1f} ml/kg/min ({lvl})", "vo2MaxMlKgMin": f1(v), "approxPercentile": f"{pc:.0f}", "fitnessLevel": lvl, "metsAtMax": f1(v / 3.5), "note": "Field-test estimates are typically within 10 to 15% of a lab test. Percentiles are interpolated from published norm tables."}, limits)


# ------------------------------------------------------------------ 9
MET = {"Walking, slow (3 km/h)": 2.8, "Walking, moderate (5 km/h)": 3.5, "Walking, brisk (6.4 km/h)": 5.0, "Hiking": 6.0, "Running, 8 km/h": 8.3, "Running, 9.7 km/h": 9.8, "Running, 11 km/h": 11.0, "Running, 12.9 km/h": 11.8, "Cycling, leisure": 4.0, "Cycling, moderate": 8.0, "Cycling, vigorous": 10.0,
       "Swimming, easy": 5.8, "Swimming, vigorous": 9.8, "Jumping rope": 11.8, "Yoga": 2.5, "Pilates": 3.0, "Weight training, light": 3.5, "Weight training, vigorous": 6.0, "HIIT / circuit training": 8.0, "Aerobics": 7.3, "Dancing": 5.5, "Basketball game": 8.0, "Football (soccer)": 7.0,
       "Tennis singles": 8.0, "Badminton": 5.5, "Volleyball": 3.0, "Table tennis": 4.0, "Golf, walking": 4.8, "Rowing machine": 7.0, "Elliptical trainer": 5.0, "Stair climbing machine": 9.0, "Martial arts": 10.3, "Boxing, sparring": 7.8, "Gardening": 4.0, "House cleaning": 3.3, "Rock climbing": 8.0, "Sitting, office work": 1.3, "Sleeping": 0.95}
_MET_KEYS = list(MET)


@tool(CAT, "calories-burned-activity-calculator", "fitness", "Calories Burned Calculator", "ឧបករណ៍គណនាកាឡូរីដុតតាមសកម្មភាព",
      "Estimate the calories you burn in over 35 activities from the activity's MET value, your weight and the time spent.",
      "ប៉ាន់ស្មានកាឡូរីដែលអ្នកដុតក្នុងសកម្មភាពជាង 35 ពីតម្លៃ MET របស់សកម្មភាព ទម្ងន់ និងពេលវេលា។",
      [sel("activity", "Activity", "Running, 8 km/h", [(k, f"{k} (MET {v:g})") for k, v in MET.items()]), num("weight", "Body weight (kg)", 70.0, 20, 400), num("minutes", "Time spent (minutes)", 30, 1, 1440), num("custom_met", "Or type your own MET value (0 = use the list)", 0.0, 0, 25)])
def calories_burned(p, files_in, limits):
    met = p["custom_met"] if p["custom_met"] > 0 else MET[p["activity"]]
    hrs = p["minutes"] / 60
    kcal = met * p["weight"] * hrs
    ref = [{"activity": k, "kcal in the same time": f1(v * p["weight"] * hrs, 0)} for k, v in MET.items() if v in (2.8, 5.0, 8.3, 11.8) and k.startswith(("Walking", "Running"))]
    return rep(p, {"answer": f"{kcal:.0f} kcal", "caloriesBurned": f1(kcal, 0), "kilojoules": f1(kcal * 4.184, 0), "metValue": met, "perHour": f1(met * p["weight"], 0), "fatEquivalentGrams": f1(kcal / 7.7, 0), "note": "Estimate = MET × weight (kg) × hours. Real burn varies with fitness, age and technique.", "compare": ref}, limits)


# ------------------------------------------------------------------ 10
def _date(s, label):
    try:
        return dt.date.fromisoformat(str(s).strip())
    except ValueError:
        raise err("INVALID_DATE", f"{label} must be a date like 2026-01-15.") from None


@tool(CAT, "pregnancy-due-date-trimester-calculator", "body", "Pregnancy Due Date & Trimester Calculator", "ឧបករណ៍គណនាថ្ងៃសម្រាល និងត្រីមាស",
      "Calculate the estimated due date, the current week of pregnancy and key milestone dates from your last period, conception date or IVF transfer.",
      "គណនាថ្ងៃសម្រាលប៉ាន់ស្មាន សប្តាហ៍មានផ្ទៃពោះបច្ចុប្បន្ន និងកាលបរិច្ឆេទសំខាន់ៗ ពីរដូវចុងក្រោយ ថ្ងៃកំណើត ឬការផ្ទេរ IVF។",
      [sel("method", "Starting from", "lmp", [("lmp", "First day of last period"), ("conception", "Conception date"), ("ivf", "IVF embryo transfer date")]), text("date", "That date (YYYY-MM-DD)", "2026-01-01", "2026-01-01", "2026-01-01"), num("cycle", "Cycle length in days (for last period)", 28, 20, 45),
       sel("embryo", "Embryo age at IVF transfer", "5", [("3", "Day 3"), ("5", "Day 5")]), text("as_of", "Today's date (empty = today)", "2026-03-12", "2026-03-12", "2026-03-12")])
def pregnancy(p, files_in, limits):
    d0 = _date(p["date"], "The date")
    today = _date(p["as_of"], "Today's date") if p["as_of"].strip() else dt.date.today()
    if p["method"] == "lmp":
        lmp = d0 + dt.timedelta(days=-(p["cycle"] - 28))
    elif p["method"] == "conception":
        lmp = d0 - dt.timedelta(days=14)
    else:
        lmp = d0 - dt.timedelta(days=14 + int(p["embryo"]))
    edd = lmp + dt.timedelta(days=280)
    ga = (today - lmp).days
    if p["method"] == "lmp" and p["cycle"] != 28:
        lmp = d0
        edd = d0 + dt.timedelta(days=280 + p["cycle"] - 28)
        ga = (today - d0).days - (p["cycle"] - 28)
    tri = "not pregnant yet / before the start date" if ga < 0 else "first trimester" if ga < 14 * 7 else "second trimester" if ga < 28 * 7 else "third trimester" if ga <= 42 * 7 else "past 42 weeks"
    ms = [("Heartbeat can usually be seen", 6), ("End of the first-trimester risk period", 12), ("Second trimester starts", 14), ("Anatomy scan (usual window)", 20), ("Third trimester starts", 28), ("Early term", 37), ("Full term", 39), ("Estimated due date", 40), ("Overdue after", 42)]
    rows = [{"milestone": n, "week": w, "date": (edd - dt.timedelta(days=280) + dt.timedelta(weeks=w)).isoformat()} for n, w in ms]
    d = {"answer": f"Due {edd.isoformat()}; today you are {ga // 7} weeks {ga % 7} days" if ga >= 0 else f"Due {edd.isoformat()}", "estimatedDueDate": edd.isoformat(), "lastPeriodEquivalent": (edd - dt.timedelta(days=280)).isoformat(), "gestationalAge": f"{ga // 7} weeks {ga % 7} days" if ga >= 0 else "not started", "trimester": tri, "daysUntilDue": (edd - today).days,
         "weeksRemaining": f"{max((edd - today).days, 0) / 7:.1f}", "note": "Only about 5% of babies arrive on the due date. An early ultrasound dating is more accurate than any calculator, so follow your doctor or midwife.", "milestones": rows}
    return rep(p, d, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "sleep-debt-caffeine-half-life-calculator", "body", "Sleep Debt & Caffeine Half-Life Calculator", "ឧបករណ៍គណនាបំណុលការគេង និងពាក់កណ្តាលជីវិតកាហ្វេអ៊ីន",
      "See how much caffeine is still in your body at bedtime from the times and amounts you drank, and add up a week of sleep debt.",
      "មើលថាតើកាហ្វេអ៊ីនប៉ុន្មានននៅសល់ក្នុងខ្លួនម៉ោងចូលគេង ពីម៉ោង និងបរិមាណដែលអ្នកផឹក ហើយបូកបំណុលការគេងមួយសប្តាហ៍។",
      [area("intake", "Caffeine drinks: time and mg, one per line", "08:00 95\n13:00 95\n16:00 80", required=False), text("bedtime", "Bedtime (HH:MM)", "23:00", "23:00", "23:00"), num("half", "Caffeine half-life (hours)", 5.0, 1.5, 12), text("slept", "Hours slept each night (comma separated, up to 14)", "6, 7, 6, 8, 5, 9, 7", "6, 7, 6, 8, 5, 9, 7", "6, 7, 6, 8, 5, 9, 7"),
       num("need", "Hours of sleep you need per night", 8.0, 4, 12), num("safe_mg", "Level you consider safe at bedtime (mg)", 50, 0, 400)])
def sleep_caffeine(p, files_in, limits):
    bed = parse_time(p["bedtime"], "Bedtime") / 3600 * 60 / 60
    bed_h = parse_time(p["bedtime"], "Bedtime") / 60
    rows, total, rem = [], 0.0, 0.0
    for ln in lines_of(p["intake"], cap=60):
        m = re.fullmatch(r"(\d{1,2}:\d{2})\s+(\d+(?:\.\d+)?)\s*(?:mg)?", ln.strip())
        if not m:
            raise err("INVALID_LINE", f"'{ln.strip()[:30]}' must look like 08:00 95 (time, then mg).")
        t = parse_time(m.group(1), "Intake time") / 60
        mg = float(m.group(2))
        if t > bed_h:
            continue
        left = mg * 0.5 ** ((bed_h - t) / p["half"])
        total += mg
        rem += left
        rows.append({"time": m.group(1), "caffeine mg": f1(mg, 0), "hours before bed": f1(bed_h - t), "still in body at bedtime mg": f1(left)})
    d = {"caffeineBeforeBedtimeMg": f1(total, 0), "caffeineRemainingAtBedtimeMg": f1(rem), "percentRemaining": f1(rem / total * 100) if total else "0", "bedtimeLevel": "above your safe level: it may delay sleep" if rem > p["safe_mg"] else "at or below your safe level"}
    if total and rem > p["safe_mg"]:
        d["hoursUntilBelowSafe"] = f1(p["half"] * math.log2(rem / p["safe_mg"])) if p["safe_mg"] > 0 else "never reaches zero"
    nights = [float(x) for x in re.split(r"[,\s;]+", p["slept"].strip()) if x]
    if nights:
        if len(nights) > 14 or any(x < 0 or x > 24 for x in nights):
            raise err("INVALID_NUMBER", "Give up to 14 nightly sleep hours between 0 and 24.")
        debt = sum(p["need"] - x for x in nights)
        d.update({"nightsEntered": len(nights), "averageSleepHours": f1(sum(nights) / len(nights), 2), "sleepDebtHours": f1(debt, 2), "sleepDebtStatus": "you are in debt" if debt > 0 else "no debt (a surplus)", "extraSleepPerNightToRepayInAWeek": f1(max(debt, 0) / 7, 2)})
    d["answer"] = f"{f1(rem, 0)} mg of caffeine at bedtime" + (f"; sleep debt {f1(debt, 1)} h" if nights else "")
    if rows:
        d["drinks"] = rows
    return rep(p, d, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "blood-pressure-map-pp-classifier", "body", "Blood Pressure MAP, PP & Category", "ឧបករណ៍ចាត់ថ្នាក់សម្ពាធឈាម MAP និង PP",
      "From systolic and diastolic readings, calculate mean arterial pressure (MAP), pulse pressure (PP) and the AHA blood pressure category.",
      "ពីតម្លៃសម្ពាធឈាមខ្ពស់ និងទាប គណនាសម្ពាធសរសៃឈាមមធ្យម (MAP) សម្ពាធជីពចរ (PP) និងប្រភេទសម្ពាធឈាម AHA។",
      [num("systolic", "Systolic (top number, mmHg)", 118, 50, 300), num("diastolic", "Diastolic (bottom number, mmHg)", 76, 30, 200)])
def bp(p, files_in, limits):
    s, d_ = p["systolic"], p["diastolic"]
    if s <= d_:
        raise err("INVALID_READING", "The systolic (top) number must be higher than the diastolic (bottom) number.")
    mapv = d_ + (s - d_) / 3
    pp = s - d_
    if s > 180 or d_ > 120:
        cat, act = "Hypertensive crisis", "Seek medical care at once, and call emergency services if you have chest pain, breathlessness or weakness."
    elif s >= 140 or d_ >= 90:
        cat, act = "Hypertension stage 2", "See a doctor soon about treatment."
    elif s >= 130 or d_ >= 80:
        cat, act = "Hypertension stage 1", "Talk to a doctor about lifestyle changes and whether you need treatment."
    elif s >= 120:
        cat, act = "Elevated", "Healthy habits can stop this rising. Recheck regularly."
    else:
        cat, act = "Normal", "Keep up healthy habits."
    pp_note = "narrow (under 25% of systolic)" if pp < s * 0.25 else "wide (over 60 mmHg)" if pp > 60 else "usual range (40 to 60)" if pp >= 40 else "low (under 40)"
    return rep(p, {"answer": f"{cat}: MAP {mapv:.1f}, pulse pressure {pp}", "category": cat, "meanArterialPressure": f1(mapv), "mapNote": "70 to 100 mmHg is the usual range" if 70 <= mapv <= 100 else "outside the usual 70 to 100 range", "pulsePressure": pp, "pulsePressureNote": pp_note, "suggestion": act,
                   "note": "Based on AHA/ACC 2017 categories for adults. One reading is not a diagnosis. Measure seated and rested, several times, and show the results to a doctor."}, limits)


# ================================================================== top-up: tools 13-20
def _clock(s: str, label: str) -> int:
    m = re.fullmatch(r"\s*([01]?\d|2[0-3]):([0-5]\d)\s*", str(s))
    if not m:
        raise err("INVALID_TIME", f"{label} must be a clock time like 23:30 (got '{str(s)[:10]}').")
    return int(m.group(1)) * 60 + int(m.group(2))


_ACT = {"sedentary": (1.2, "Little or no exercise"), "light": (1.375, "Light exercise 1-3 days a week"), "moderate": (1.55, "Moderate exercise 3-5 days a week"), "active": (1.725, "Hard exercise 6-7 days a week"), "athlete": (1.9, "Very hard exercise or a physical job")}


@tool(CAT, "tdee-daily-calorie-goal-calculator", "nutrition", "TDEE & Daily Calorie Goal Calculator", "ឧបករណ៍គណនា TDEE និងគោលដៅកាឡូរីប្រចាំថ្ងៃ",
      "Estimate your resting metabolism (Mifflin-St Jeor), total daily energy use and a daily calorie target for slow, steady weight change. Educational only.",
      "ប៉ាន់ស្មានការប្រើថាមពលពេលសម្រាក (Mifflin-St Jeor) ថាមពលសរុបប្រចាំថ្ងៃ និងគោលដៅកាឡូរីសម្រាប់ការប្តូរទម្ងន់យឺតៗ។ សម្រាប់ការអប់រំប៉ុណ្ណោះ។",
      [sel("sex", "Sex (used by the formula)", "male", [("male", "Male"), ("female", "Female")]), num("age", "Age (years)", 30, 15, 100), num("weight", "Weight (kg)", 80.0, 30, 300), num("height", "Height (cm)", 180.0, 120, 230), sel("activity", "Activity", "moderate", [(k, f"{v[1]}") for k, v in _ACT.items()]),
       sel("goal", "Goal", "lose_half", [("lose_quarter", "Lose 0.25 kg per week"), ("lose_half", "Lose 0.5 kg per week"), ("maintain", "Maintain weight"), ("gain_quarter", "Gain 0.25 kg per week"), ("gain_half", "Gain 0.5 kg per week")])])
def tdee_daily_calorie_goal_calculator(p, files_in, limits):
    bmr = 10 * p["weight"] + 6.25 * p["height"] - 5 * p["age"] + (5 if p["sex"] == "male" else -161)
    mult = _ACT[p["activity"]][0]
    tdee = bmr * mult
    delta = {"lose_quarter": -0.25, "lose_half": -0.5, "maintain": 0.0, "gain_quarter": 0.25, "gain_half": 0.5}[p["goal"]] * 7700 / 7
    target = tdee + delta
    floor = 1500 if p["sex"] == "male" else 1200
    d = {"answer": f"About {target:.0f} kcal a day to reach your goal (maintenance {tdee:.0f})", "bmr": round(bmr), "activityMultiplier": mult, "tdee": round(tdee), "dailyAdjustment": round(delta), "targetCalories": round(target), "weeklyChangeKg": round(delta * 7 / 7700, 2),
         "weeksToChange5Kg": round(5 / abs(delta * 7 / 7700), 1) if delta else "n/a", "belowSuggestedFloor": "yes" if target < floor else "no", "note": "Estimates only. Do not eat below about 1,200 (women) or 1,500 (men) kcal a day without a doctor's advice."}
    if target < floor:
        d["warning"] = f"This target is under {floor} kcal. Pick a gentler goal or talk to a doctor or dietitian."
    return rep(p, d, limits)


@tool(CAT, "protein-intake-goal-calculator", "nutrition", "Protein Intake Goal Calculator", "ឧបករណ៍គណនាគោលដៅប្រូតេអ៊ីនប្រចាំថ្ងៃ",
      "Get a daily protein range in grams from your weight and lifestyle, split across meals, with common food examples. Educational only.",
      "ទទួលបានជួរប្រូតេអ៊ីនប្រចាំថ្ងៃជាក្រាម ពីទម្ងន់ និងរបៀបរស់នៅ ចែកតាមអាហារ ជាមួយឧទាហរណ៍អាហារទូទៅ។ សម្រាប់ការអប់រំប៉ុណ្ណោះ។",
      [num("weight", "Body weight (kg)", 70.0, 30, 300), sel("profile", "Lifestyle", "active", [("sedentary", "Mostly sitting (0.8 g/kg)"), ("older", "Over 65 (1.0 to 1.2 g/kg)"), ("active", "Regular exercise (1.2 to 1.6 g/kg)"), ("strength", "Strength training (1.6 to 2.2 g/kg)"), ("endurance", "Endurance training (1.2 to 1.7 g/kg)")]),
       num("meals", "Meals per day", 3, 1, 8), num("calories", "Daily calories (optional, 0 = skip)", 0.0, 0, 10000)])
def protein_intake_goal_calculator(p, files_in, limits):
    lo, hi = {"sedentary": (0.8, 0.8), "older": (1.0, 1.2), "active": (1.2, 1.6), "strength": (1.6, 2.2), "endurance": (1.2, 1.7)}[p["profile"]]
    w = p["weight"]
    glo, ghi = w * lo, w * hi
    mid = (glo + ghi) / 2
    d = {"answer": f"{glo:.0f} to {ghi:.0f} g of protein a day ({lo} to {hi} g per kg)", "lowGrams": round(glo), "highGrams": round(ghi), "middleGrams": round(mid), "gramsPerKgRange": f"{lo} to {hi}", "gramsPerMealAtMiddle": round(mid / p["meals"], 1),
         "examples": [{"food": "Egg (large)", "protein g": 6}, {"food": "Chicken breast 100 g cooked", "protein g": 31}, {"food": "Tofu 100 g", "protein g": 8}, {"food": "Lentils 100 g cooked", "protein g": 9}, {"food": "Greek yoghurt 150 g", "protein g": 15}], "note": "People with kidney disease or other conditions should ask a doctor first."}
    if p["calories"] > 0:
        d["percentOfCaloriesAtMiddle"] = f"{mid * 4 / p['calories'] * 100:.1f}"
    return rep(p, d, limits)


@tool(CAT, "cycling-power-watts-ftp-zones-calculator", "fitness", "Cycling Power, FTP & Zones Calculator", "ឧបករណ៍គណនាថាមពលជិះកង់ FTP និងតំបន់",
      "Turn your FTP (or a 20-minute test) into seven power training zones in watts, with watts per kilogram. Educational only.",
      "បំលែង FTP របស់អ្នក (ឬតេស្ត ២០ នាទី) ទៅជាតំបន់ហ្វឹកហាត់ថាមពលប្រាំពីរជា watt ជាមួយ watt ក្នុងមួយគីឡូក្រាម។ សម្រាប់ការអប់រំប៉ុណ្ណោះ។",
      [sel("source", "Start from", "ftp", [("ftp", "My FTP"), ("test20", "20-minute test average power")]), num("watts", "Watts", 250.0, 20, 2500), num("weight", "Body weight (kg)", 70.0, 30, 200)])
def cycling_power_watts_ftp_zones_calculator(p, files_in, limits):
    ftp = p["watts"] * (0.95 if p["source"] == "test20" else 1.0)
    zs = [("Z1 Active recovery", 0, 55), ("Z2 Endurance", 56, 75), ("Z3 Tempo", 76, 90), ("Z4 Threshold", 91, 105), ("Z5 VO2 max", 106, 120), ("Z6 Anaerobic", 121, 150), ("Z7 Neuromuscular", 151, None)]
    rows = [{"zone": n, "percent of FTP": f"{a}-{b}%" if b else f"over {a - 1}%", "from watts": round(ftp * a / 100), "to watts": round(ftp * b / 100) if b else "max effort"} for n, a, b in zs]
    wkg = ftp / p["weight"]
    lvl = "beginner" if wkg < 2.0 else "recreational" if wkg < 3.0 else "good club rider" if wkg < 4.0 else "strong amateur" if wkg < 5.0 else "elite level"
    return rep(p, {"answer": f"FTP {ftp:.0f} W ({wkg:.2f} W/kg, {lvl})", "ftpWatts": round(ftp), "wattsPerKg": round(wkg, 2), "level": lvl, "zones": rows, "note": "FTP from a 20-minute test is the average power times 0.95."}, limits)


@tool(CAT, "swim-pace-css-split-calculator", "fitness", "Swim Pace, CSS & Split Calculator", "ឧបករណ៍គណនាល្បឿនហែលទឹក CSS និងពេលបំបែក",
      "Find your Critical Swim Speed from a 400 m and a 200 m time, then get training paces and a split table for any distance. Educational only.",
      "រកល្បឿនហែលទឹកសំខាន់ (CSS) ពីពេល ៤០០ ម និង ២០០ ម បន្ទាប់មកទទួលបានល្បឿនហ្វឹកហាត់ និងតារាងពេលបំបែកសម្រាប់ចម្ងាយណាមួយ។ សម្រាប់ការអប់រំប៉ុណ្ណោះ។",
      [text("t400", "400 m time (m:ss)", "6:00", "6:00", "6:00"), text("t200", "200 m time (m:ss)", "2:50", "2:50", "2:50"), num("pool", "Pool length (m)", 25, 10, 100)])
def swim_pace_css_split_calculator(p, files_in, limits):
    a, b = parse_time(p["t400"], "The 400 m time"), parse_time(p["t200"], "The 200 m time")
    if a <= b:
        raise err("INVALID_TIMES", "The 400 m time must be longer than the 200 m time.")
    if b < 60 or a > 3600:
        raise err("INVALID_TIMES", "Check the times: they should be like 2:50 and 6:00.")
    css = 200 / (a - b)
    pace = 100 / css
    zones = [("Easy / aerobic", pace * 1.12), ("Steady", pace * 1.05), ("CSS threshold", pace), ("Fast (VO2)", pace * 0.95), ("Sprint effort", pace * 0.88)]
    splits = [{"distance": f"{d} m", "time at CSS": fmt_time(pace * d / 100), "laps": f"{d / p['pool']:g}"} for d in (50, 100, 200, 400, 800, 1500)]
    return rep(p, {"answer": f"CSS {fmt_pace(pace)} per 100 m ({css:.3f} m/s)", "cssMetersPerSecond": round(css, 3), "cssPacePer100m": fmt_pace(pace), "cssPacePer50m": fmt_time(pace / 2), "lapTimeAtCss": fmt_time(pace * p["pool"] / 100), "trainingPaces": [{"zone": n, "pace per 100 m": fmt_pace(v)} for n, v in zones], "splits": splits}, limits)


@tool(CAT, "blood-alcohol-bac-estimator", "body", "Blood Alcohol (BAC) Estimator", "ឧបករណ៍ប៉ាន់ស្មានជាតិអាល់កុលក្នុងឈាម (BAC)",
      "Estimate blood alcohol content with the Widmark formula from drinks, weight and time. A rough guide to understand alcohol, never a way to decide if you can drive.",
      "ប៉ាន់ស្មានជាតិអាល់កុលក្នុងឈាមដោយរូបមន្ត Widmark ពីភេសជ្ជៈ ទម្ងន់ និងពេលវេលា។ ជាការណែនាំគ្រាន់ដឹង មិនមែនសម្រាប់សម្រេចថាអាចបើកបរបានឬអត់ទេ។",
      [num("drinks", "Standard drinks (14 g pure alcohol each)", 4.0, 0.1, 40), num("weight", "Body weight (kg)", 80.0, 30, 250), sel("sex", "Body water factor", "male", [("male", "Male (0.68)"), ("female", "Female (0.55)")]), num("hours", "Hours since the first drink", 2.0, 0, 48)])
def blood_alcohol_bac_estimator(p, files_in, limits):
    grams = p["drinks"] * 14
    r = 0.68 if p["sex"] == "male" else 0.55
    peak = grams / (r * p["weight"] * 1000) * 100
    bac = max(0.0, peak - 0.015 * p["hours"])
    left = bac / 0.015
    lvl = "none" if bac < 0.005 else "under 0.03%: mild effects" if bac < 0.03 else "0.03-0.059%: relaxed, slower reactions" if bac < 0.06 else "0.06-0.079%: impaired judgement" if bac < 0.08 else "0.08-0.149%: over many legal limits, clearly impaired" if bac < 0.15 else "0.15%+: severe impairment, risk of harm"
    return rep(p, {"answer": f"Estimated BAC about {bac:.3f}% ({lvl}). Do not drive after drinking.", "alcoholGrams": round(grams, 1), "peakBacPercent": round(peak, 3), "estimatedBacPercent": round(bac, 3), "level": lvl, "hoursUntilZero": round(left, 1), "gramsPerLitreEquivalent": round(bac * 10, 2), "overCommonLimit0_05": "yes" if bac >= 0.05 else "no", "overCommonLimit0_08": "yes" if bac >= 0.08 else "no",
                   "warning": "This is a rough estimate. Food, medicines, health and drink strength change real BAC. Never use it to decide whether to drive. If you have been drinking, do not drive."}, limits)


@tool(CAT, "body-surface-area-bsa-calculator", "body", "Body Surface Area (BSA) Calculator", "ឧបករណ៍គណនាផ្ទៃរាងកាយ (BSA)",
      "Calculate body surface area with the Mosteller, DuBois, Haycock and Gehan-George formulas side by side. Educational only.",
      "គណនាផ្ទៃរាងកាយដោយរូបមន្ត Mosteller DuBois Haycock និង Gehan-George ជាប់គ្នា។ សម្រាប់ការអប់រំប៉ុណ្ណោះ។",
      [num("height", "Height (cm)", 180.0, 30, 250), num("weight", "Weight (kg)", 80.0, 2, 400)])
def body_surface_area_bsa_calculator(p, files_in, limits):
    h, w = p["height"], p["weight"]
    f = {"Mosteller": math.sqrt(h * w / 3600), "DuBois": 0.007184 * w ** 0.425 * h ** 0.725, "Haycock": 0.024265 * w ** 0.5378 * h ** 0.3964, "Gehan-George": 0.0235 * w ** 0.51456 * h ** 0.42246}
    avg = sum(f.values()) / len(f)
    return rep(p, {"answer": f"BSA about {f['Mosteller']:.2f} m2 (Mosteller)", "mosteller": round(f["Mosteller"], 3), "duBois": round(f["DuBois"], 3), "haycock": round(f["Haycock"], 3), "gehanGeorge": round(f["Gehan-George"], 3), "average": round(avg, 3), "spreadBetweenFormulas": round(max(f.values()) - min(f.values()), 3),
                   "note": "Doctors choose the formula. Never use this to work out a medicine dose yourself."}, limits)


@tool(CAT, "target-steps-distance-calories-converter", "fitness", "Steps, Distance & Calories Converter", "ឧបករណ៍បំលែងជំហាន ចម្ងាយ និងកាឡូរី",
      "Convert a step goal into distance, walking time and calories, or find the steps needed for a distance or calorie goal. Educational only.",
      "បំលែងគោលដៅជំហានទៅជាចម្ងាយ ពេលដើរ និងកាឡូរី ឬរកជំហានដែលត្រូវការសម្រាប់ចម្ងាយ ឬគោលដៅកាឡូរី។ សម្រាប់ការអប់រំប៉ុណ្ណោះ។",
      [sel("from", "Start from", "steps", [("steps", "Steps"), ("km", "Distance (km)"), ("kcal", "Calories to burn")]), num("value", "Amount", 10000.0, 1, 1000000), num("height", "Height (cm)", 175.0, 100, 230), num("weight", "Weight (kg)", 70.0, 30, 250), sel("sex", "Sex (for stride length)", "male", [("male", "Male"), ("female", "Female")]),
       num("speed", "Walking speed (km/h)", 5.0, 2, 8)])
def target_steps_distance_calories_converter(p, files_in, limits):
    stride = p["height"] / 100 * (0.415 if p["sex"] == "male" else 0.413)
    met = 2.8 if p["speed"] < 4.5 else 3.5 if p["speed"] < 5.5 else 4.3 if p["speed"] < 6.5 else 5.0
    per_km_kcal = met * p["weight"] / p["speed"]
    if p["from"] == "steps":
        km = p["value"] * stride / 1000
    elif p["from"] == "km":
        km = p["value"]
    else:
        km = p["value"] / per_km_kcal
    steps = km * 1000 / stride
    hours = km / p["speed"]
    return rep(p, {"answer": f"{steps:,.0f} steps = {km:.2f} km, about {hours * 60:.0f} min and {km * per_km_kcal:.0f} kcal", "steps": round(steps), "distanceKm": round(km, 3), "distanceMiles": round(km / 1.609344, 3), "strideLengthCm": round(stride * 100, 1), "walkingMinutes": round(hours * 60, 1), "caloriesBurned": round(km * per_km_kcal), "met": met, "stepsPerMinute": round(steps / (hours * 60)),
                   "note": "Stride length is estimated from height. Measuring your own stride gives a better result."}, limits)


@tool(CAT, "sleep-efficiency-schedule-analyzer", "body", "Sleep Efficiency & Schedule Analyzer", "ឧបករណ៍វិភាគប្រសិទ្ធភាពនៃការគេង និងកាលវិភាគ",
      "Paste your nights (bedtime, wake time, time to fall asleep, time awake) to get sleep efficiency, hours slept and how regular your schedule is. Educational only.",
      "បិទភ្ជាប់យប់របស់អ្នក (ម៉ោងចូលគេង ម៉ោងភ្ញាក់ ពេលដេកលក់ ពេលភ្ញាក់) ដើម្បីទទួលបានប្រសិទ្ធភាពនៃការគេង ម៉ោងគេង និងភាពទៀងទាត់នៃកាលវិភាគ។ សម្រាប់ការអប់រំប៉ុណ្ណោះ។",
      [area("nights", "Nights (date | bedtime | wake time | minutes to fall asleep | minutes awake at night)", "Mon | 23:00 | 06:30 | 15 | 20\nTue | 23:30 | 06:30 | 25 | 30\nWed | 22:45 | 06:15 | 10 | 10"), num("need", "Hours of sleep you aim for", 8.0, 4, 12)])
def sleep_efficiency_schedule_analyzer(p, files_in, limits):
    rows, effs, beds, sleeps = [], [], [], []
    for i, ln in enumerate(lines_of(p["nights"], cap=60), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') needs: date | bedtime | wake time | fall-asleep minutes | awake minutes.")
        b, w = _clock(parts[1], f"Bedtime on line {i}"), _clock(parts[2], f"Wake time on line {i}")
        tib = (w - b) % 1440
        if tib == 0:
            raise err("INVALID_TIME", f"Line {i}: bedtime and wake time are the same.")
        lat = float(parts[3]) if len(parts) > 3 and parts[3] else 0.0
        awk = float(parts[4]) if len(parts) > 4 and parts[4] else 0.0
        if lat < 0 or awk < 0 or lat + awk >= tib:
            raise err("INVALID_NUMBER", f"Line {i}: the minutes awake must be below the time in bed ({tib} min).")
        sl = tib - lat - awk
        eff = sl / tib * 100
        effs.append(eff)
        sleeps.append(sl)
        beds.append((b + (1440 if b < 720 else 0)))
        rows.append({"night": parts[0], "time in bed": f"{tib // 60}h {tib % 60:02d}m", "asleep": f"{sl // 60:.0f}h {sl % 60:02.0f}m", "efficiency": f"{eff:.1f}%", "rating": "good (85%+)" if eff >= 85 else "fair (75-84%)" if eff >= 75 else "low (under 75%)"})
    if not rows:
        raise err("EMPTY_INPUT", "Please add at least one night.")
    avg_eff, avg_sl = sum(effs) / len(effs), sum(sleeps) / len(sleeps)
    mean_b = sum(beds) / len(beds)
    sd = math.sqrt(sum((x - mean_b) ** 2 for x in beds) / len(beds))
    debt = max(0.0, p["need"] * 60 - avg_sl) * len(rows)
    return rep(p, {"answer": f"Average sleep {avg_sl / 60:.1f} h at {avg_eff:.1f}% efficiency", "nights": len(rows), "averageEfficiencyPercent": round(avg_eff, 1), "averageSleepHours": round(avg_sl / 60, 2), "bedtimeVariationMinutes": round(sd), "regularity": "very regular" if sd < 30 else "fairly regular" if sd < 60 else "irregular",
                   "sleepDebtHours": round(debt / 60, 1), "nightsTable": rows, "note": "Educational only. See a doctor if you have trouble sleeping for weeks."}, limits)
