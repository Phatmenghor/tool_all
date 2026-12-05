"""Category 36: Household & Daily Life Tools (cat_home). 20 calculators, lookups and printable PDFs on the standard library and reportlab. No network access; everything is computed from the values typed in."""
from __future__ import annotations

import math
import re
from collections import OrderedDict

from . import xkit
from .doc_common import build_pdf
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "home"
xkit.group_limits(CAT, {
    "money": "Lists can hold up to 500 lines and amounts must be positive. Results are rounded planning aids. Check real prices, taxes and contracts before you decide.",
    "home": "Numbers are limited to sensible ranges. Results are rough guides for planning, not engineering, electrical or veterinary advice. Ask a qualified person before you buy or install.",
    "life": "Type up to 500 lines. Printable PDFs are made on our server from what you type and deleted shortly after. Lookups are general guides, so follow the label on your own items.",
})


def _f(v, label="A number", lo=None, hi=None):
    try:
        x = float(str(v).strip().replace(",", ""))
    except ValueError:
        raise err("INVALID_NUMBER", f"{label} must be a number, not '{str(v)[:20]}'.") from None
    if x != x or x in (float("inf"), float("-inf")) or (lo is not None and x < lo) or (hi is not None and x > hi):
        raise err("INVALID_NUMBER", f"{label} is out of range.")
    return x


def _rows(raw, n, label="line", cap=500, minc=None):
    out = []
    for ln in lines_of(raw, cap=cap):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < (minc or n):
            raise err("INVALID_LINE", f"Line '{ln[:40]}' needs {minc or n} parts separated by | ({label}).")
        out.append(parts + [""] * (n - len(parts)))
    if not out:
        raise err("EMPTY_INPUT", f"Add at least one {label} line.")
    return out


def _r(x, n=2):
    return round(x + 0.0, n)


# ------------------------------------------------------------------ 1
@tool(CAT, "household-50-30-20-budget-planner", "money", "50/30/20 Household Budget Planner", "ឧបករណ៍រៀបចំថវិកាគ្រួសារ 50/30/20",
      "Enter your monthly take-home income and a list of expenses tagged need, want or saving. See Needs, Wants and Savings against the 50/30/20 targets, with the variance for each.",
      "បញ្ចូលចំណូលសុទ្ធប្រចាំខែ និងបញ្ជីចំណាយដែលដាក់ស្លាក need want ឬ saving។ មើលតម្រូវការ ចំណង់ និងការសន្សំ ប្រៀបធៀបនឹងគោលដៅ 50/30/20 ជាមួយភាពខុសគ្នា។",
      [num("income", "Monthly net income", 1500.0, 0, 1e9), area("expenses", "Expenses (name | amount | need, want or saving)", "Rent | 450 | need\nFood | 250 | need\nTransport | 80 | need\nStreaming | 20 | want\nDining out | 120 | want\nEmergency fund | 150 | saving")])
def household_50_30_20_budget_planner(p, files_in, limits):
    inc = _f(p["income"], "Income", 0.01)
    tot = {"need": 0.0, "want": 0.0, "saving": 0.0}
    rows = []
    for n, a, k, *_ in _rows(p["expenses"], 3, "expense"):
        k = k.lower().rstrip("s")
        if k not in tot:
            raise err("INVALID_TYPE", f"'{k[:15]}' must be need, want or saving.")
        a = _f(a, f"Amount for {n[:20]}", 0)
        tot[k] += a
        rows.append({"name": n, "amount": _r(a), "type": k})
    tg = {"need": 50, "want": 30, "saving": 20}
    cats = []
    for k in tot:
        t = inc * tg[k] / 100
        cats.append({"category": k.title() + "s" if k != "saving" else "Savings", "targetPct": tg[k], "target": _r(t), "actual": _r(tot[k]), "actualPct": _r(100 * tot[k] / inc, 1), "variance": _r(t - tot[k]), "status": "over" if (tot[k] > t and k != "saving") else "short" if (tot[k] < t and k == "saving") else "ok"})
    spent = sum(tot.values())
    return rep(p, {"answer": f"Needs {cats[0]['actualPct']}%, wants {cats[1]['actualPct']}%, savings {cats[2]['actualPct']}%", "income": _r(inc), "totalPlanned": _r(spent), "unallocated": _r(inc - spent), "overBudget": "yes" if spent > inc else "no", "categories": cats, "expenses": rows}, limits)


# ------------------------------------------------------------------ 2
@tool(CAT, "group-expense-debt-settler", "money", "Group Expense Debt Settler", "ឧបករណ៍ទូទាត់បំណុលចំណាយក្រុម",
      "List who paid what and who shared each cost. Get each person's balance and a short list of transfers that settles everyone.",
      "រាយអ្នកបង់ប្រាក់ចំនួនប៉ុន្មាន និងអ្នកចែករំលែកការចំណាយ។ ទទួលបានសមតុល្យម្នាក់ៗ និងបញ្ជីការផ្ទេរខ្លីដើម្បីទូទាត់ទាំងអស់គ្នា។",
      [area("expenses", "Expenses (payer | amount | shared by, or blank for everyone | note)", "Alice | 90 | Alice, Bob, Carol | Dinner\nBob | 60 | | Taxi\nCarol | 30 | Alice, Carol | Snacks"), area("people", "Everyone in the group (comma or one per line)", "Alice\nBob\nCarol")])
def group_expense_debt_settler(p, files_in, limits):
    people = [x.strip() for x in re.split(r"[,\n]+", p["people"]) if x.strip()]
    if len(set(people)) != len(people) or len(people) < 2:
        raise err("INVALID_PEOPLE", "List at least two different people.")
    bal = OrderedDict((x, 0) for x in people)
    for payer, amt, sh, *_ in _rows(p["expenses"], 4, "expense", minc=2):
        if payer not in bal:
            raise err("UNKNOWN_PERSON", f"'{payer[:20]}' is not in the people list.")
        cents = round(_f(amt, "Amount", 0.01) * 100)
        who = [x.strip() for x in sh.split(",") if x.strip()] or people
        for w in who:
            if w not in bal:
                raise err("UNKNOWN_PERSON", f"'{w[:20]}' is not in the people list.")
        base, rem = divmod(cents, len(who))
        bal[payer] += cents
        for i, w in enumerate(who):
            bal[w] -= base + (1 if i < rem else 0)
    cred = sorted([[v, k] for k, v in bal.items() if v > 0], reverse=True)
    debt = sorted([[-v, k] for k, v in bal.items() if v < 0], reverse=True)
    tr, i, j = [], 0, 0
    while i < len(debt) and j < len(cred):
        m = min(debt[i][0], cred[j][0])
        tr.append({"from": debt[i][1], "to": cred[j][1], "amount": m / 100})
        debt[i][0] -= m
        cred[j][0] -= m
        if not debt[i][0]:
            i += 1
        if not cred[j][0]:
            j += 1
    return rep(p, {"answer": f"{len(tr)} transfer(s) settle {len(people)} people", "balances": [{"person": k, "balance": v / 100, "status": "is owed" if v > 0 else "owes" if v < 0 else "settled"} for k, v in bal.items()], "transfers": tr, "note": "Amounts are split to the cent and the extra cents go to the first people listed."}, limits)


# ------------------------------------------------------------------ 3
@tool(CAT, "multi-appliance-electricity-bill-estimator", "money", "Multi-Appliance Electricity Bill Estimator", "ឧបករណ៍ប៉ាន់ស្មានវិក្កយបត្រអគ្គិសនីច្រើនឧបករណ៍",
      "List your appliances with watts and hours per day, add your tiered price per kWh, and see the monthly and yearly bill and which appliances cost the most.",
      "រាយឧបករណ៍ប្រើប្រាស់ជាមួយវ៉ាត់ និងម៉ោងក្នុងមួយថ្ងៃ បន្ថែមតម្លៃ kWh តាមជាន់ ហើយមើលវិក្កយបត្រប្រចាំខែ និងឆ្នាំ និងឧបករណ៍ណាចំណាយខ្ពស់បំផុត។",
      [area("appliances", "Appliances (name | watts | hours per day | quantity)", "Air conditioner | 1000 | 8 | 1\nFridge | 150 | 24 | 1\nLED lights | 10 | 6 | 8\nTV | 100 | 4 | 1\nWashing machine | 500 | 0.5 | 1"), area("tiers", "Price tiers (up to kWh | price per kWh). Use 'rest' for the last tier.", "50 | 0.09\n100 | 0.12\nrest | 0.15"), num("days", "Days in the month", 30, 1, 31), text("currency", "Currency symbol", "$", "$", "$")])
def multi_appliance_electricity_bill_estimator(p, files_in, limits):
    items, total = [], 0.0
    for n, w, h, q, *_ in _rows(p["appliances"], 4, "appliance", minc=3):
        w, h, q = _f(w, "Watts", 0), _f(h, "Hours", 0, 24), _f(q or "1", "Quantity", 0)
        kwh = w * h * q * p["days"] / 1000
        total += kwh
        items.append({"appliance": n, "kWhMonth": _r(kwh, 1)})
    tiers = []
    for u, r, *_ in _rows(p["tiers"], 2, "tier"):
        tiers.append((math.inf if u.lower() in ("rest", "*", "above") else _f(u, "Tier limit", 0), _f(r, "Price", 0)))
    if tiers[-1][0] != math.inf:
        tiers.append((math.inf, tiers[-1][1]))
    if any(tiers[i][0] >= tiers[i + 1][0] for i in range(len(tiers) - 1)):
        raise err("INVALID_TIERS", "Tier limits must go up from one line to the next.")
    left, prev, bill, br = total, 0.0, 0.0, []
    for lim, rate in tiers:
        used = min(left, lim - prev)
        if used > 0:
            br.append({"tier": f"{prev:g}-{'rest' if lim == math.inf else format(lim, 'g')} kWh", "kWh": _r(used, 1), "rate": rate, "cost": _r(used * rate)})
            bill += used * rate
            left -= used
        prev = lim
    c = p["currency"]
    for it in items:
        it["costMonth"] = _r(it["kWhMonth"] / total * bill) if total else 0.0
        it["share"] = f"{_r(100 * it['kWhMonth'] / total, 1) if total else 0}%"
    items.sort(key=lambda x: -x["kWhMonth"])
    return rep(p, {"answer": f"{_r(total, 1)} kWh = {c}{_r(bill)} per month", "kWhMonth": _r(total, 1), "billMonth": _r(bill), "billYear": _r(bill * 12), "averageRatePerKwh": _r(bill / total, 4) if total else 0, "tiers": br, "appliances": items}, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "water-usage-drip-leak-cost-calculator", "money", "Water Usage & Drip Leak Cost Calculator", "ឧបករណ៍គណនាការប្រើទឹក និងថ្លៃលេចធ្លាយ",
      "Estimate monthly water use from showers, laundry, dishes and a dripping tap, convert to liters or gallons, and price it with your rate per cubic meter.",
      "ប៉ាន់ស្មានការប្រើទឹកប្រចាំខែពីការងូតទឹក បោកគក់ លាងចាន និងម៉ាស៊ីនទឹកស្រក់ បំលែងជាលីត្រ ឬហ្គាឡុង ហើយគិតតម្លៃតាមអត្រាក្នុងមួយម៉ែត្រគូប។",
      [num("people", "People in the home", 4, 1, 50), num("shower_min", "Shower minutes per person per day", 6.0, 0, 120), num("flow", "Shower flow (liters per minute)", 9.5, 1, 40), num("laundry", "Laundry loads per week", 5, 0, 100), num("laundry_l", "Liters per laundry load", 60.0, 5, 300),
       num("dish", "Dishwasher loads per week", 4, 0, 100), num("dish_l", "Liters per dishwasher load", 15.0, 3, 60), num("other_l", "Other use per person per day (cooking, toilet, drinking, liters)", 70.0, 0, 1000), num("drip_per_min", "Dripping faucet (drops per minute, 0 = none)", 30, 0, 1000),
       num("price", "Water price per cubic meter (1,000 liters)", 0.5, 0, 1e6), sel("unit", "Show volumes in", "liters", [("liters", "Liters"), ("gallons", "US gallons")]), num("days", "Days in the month", 30, 1, 31)])
def water_usage_drip_leak_cost_calculator(p, files_in, limits):
    d = p["days"]
    parts = OrderedDict([("Showers", p["people"] * p["shower_min"] * p["flow"] * d), ("Laundry", p["laundry"] * p["laundry_l"] * d / 7), ("Dishwasher", p["dish"] * p["dish_l"] * d / 7), ("Other household use", p["people"] * p["other_l"] * d)])
    drip = p["drip_per_min"] * 1440 * d * 0.05 / 1000
    tot = sum(parts.values()) + drip
    k = 1 if p["unit"] == "liters" else 0.264172
    cost = lambda l: _r(l / 1000 * p["price"])
    rows = [{"use": n, "volume": _r(v * k, 1), "cost": cost(v)} for n, v in parts.items()] + [{"use": "Dripping faucet", "volume": _r(drip * k, 1), "cost": cost(drip)}]
    return rep(p, {"answer": f"{_r(tot * k, 0):g} {p['unit']} per month costs {_r(tot / 1000 * p['price'])}", "unit": p["unit"], "monthlyVolume": _r(tot * k, 1), "monthlyCost": cost(tot), "yearlyCost": _r(tot / 1000 * p["price"] * 12), "dripLitersPerMonth": _r(drip, 1), "dripCostPerYear": _r(drip * 12 / 1000 * p["price"]), "breakdown": rows, "note": "A drop is about 0.05 mL. Fix a dripping tap: it wastes water all day and night."}, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "ac-btu-room-cooling-calculator", "home", "Room AC BTU Cooling Calculator", "ឧបករណ៍គណនា BTU ម៉ាស៊ីនត្រជាក់តាមបន្ទប់",
      "Enter room size, ceiling height, sun exposure, number of people and heat sources to get the BTU per hour, kilowatts and tonnage you need.",
      "បញ្ចូលទំហំបន្ទប់ កម្ពស់ពិដាន ពន្លឺព្រះអាទិត្យ ចំនួនមនុស្ស និងប្រភពកំដៅ ដើម្បីទទួលបាន BTU ក្នុងមួយម៉ោង គីឡូវ៉ាត់ និងទីតោនដែលត្រូវការ។",
      [sel("unit", "Units", "metric", [("metric", "Meters"), ("imperial", "Feet")]), num("length", "Room length", 5.0, 1, 100), num("width", "Room width", 4.0, 1, 100), num("height", "Ceiling height", 2.8, 1.5, 10), sel("sun", "Sun exposure", "normal", [("shaded", "Mostly shaded"), ("normal", "Normal"), ("sunny", "Very sunny (west or south)")]),
       num("people", "People who usually use the room", 2, 1, 50), boolean("kitchen", "Kitchen (add heat from cooking)", False), num("windows", "Large windows (over 1 m by 1 m)", 1, 0, 20), num("electronics_w", "Computers and TVs (watts running)", 300, 0, 10000)])
def ac_btu_room_cooling_calculator(p, files_in, limits):
    m = 1 if p["unit"] == "metric" else 0.3048
    area_m2, h = p["length"] * p["width"] * m * m, p["height"] * m
    base = area_m2 * 600 * (h / 2.5)
    sun = {"shaded": 0.9, "normal": 1.0, "sunny": 1.1}[p["sun"]]
    adds = {"extra people": max(0, p["people"] - 2) * 600, "kitchen": 4000 if p["kitchen"] else 0, "large windows": p["windows"] * 400, "electronics": p["electronics_w"] * 3.412}
    btu = (base * sun) + sum(adds.values())
    rec = math.ceil(btu / 500) * 500
    return rep(p, {"answer": f"About {rec:,} BTU/h ({_r(rec / 3412, 2)} kW, {_r(rec / 12000, 2)} tons)", "roomAreaM2": _r(area_m2, 1), "roomAreaFt2": _r(area_m2 * 10.7639, 1), "baseBtu": _r(base), "sunFactor": sun, "extras": ", ".join(f"{k} +{round(v):,}" for k, v in adds.items() if v) or "none", "recommendedBtuPerHour": rec, "coolingKw": _r(rec / 3412, 2), "tons": _r(rec / 12000, 2), "commonSizeToBuy": next((s for s in (5000, 6000, 8000, 9000, 10000, 12000, 15000, 18000, 24000, 30000, 36000, 48000, 60000) if s >= rec), "multiple units"), "note": "A rule-of-thumb sizing (about 600 BTU per square meter). Very large, very small or oddly shaped rooms need a professional load calculation."}, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "home-solar-backup-sizing-calculator", "home", "Home Solar & Battery Backup Sizing Calculator", "ឧបករណ៍គណនាទំហំសូឡា និងថ្មបម្រុងសម្រាប់ផ្ទះ",
      "List the loads you must keep running to get the inverter size, battery capacity in Ah and Wh, and solar panel kWp for your backup hours and sun hours.",
      "រាយបន្ទុកដែលត្រូវរក្សាឱ្យដំណើរការ ដើម្បីទទួលបានទំហំអ៊ីនវើទ័រ ទំហំថ្មជា Ah និង Wh និងបន្ទះសូឡា kWp តាមម៉ោងបម្រុង និងម៉ោងព្រះអាទិត្យរបស់អ្នក។",
      [area("loads", "Critical loads (name | watts | hours of use during the backup)", "Fridge | 150 | 12\nLED lights | 60 | 5\nFans | 100 | 8\nWi-Fi and phones | 40 | 24\nTV | 100 | 3"), num("days", "Days of backup (autonomy)", 1.0, 0.25, 14), sel("volt", "Battery bank voltage", "24", [("12", "12 V"), ("24", "24 V"), ("48", "48 V")]), num("dod", "Usable battery depth of discharge (%)", 80, 20, 100),
       num("eff", "System efficiency (%)", 85, 50, 100), num("sun", "Peak sun hours per day", 4.5, 1, 9), num("surge", "Inverter safety margin (%)", 25, 0, 200)])
def home_solar_backup_sizing_calculator(p, files_in, limits):
    wh, peak, rows = 0.0, 0.0, []
    for n, w, h, *_ in _rows(p["loads"], 3, "load"):
        w, h = _f(w, "Watts", 0), _f(h, "Hours", 0, 24)
        wh += w * h
        peak += w
        rows.append({"load": n, "watts": w, "hours": h, "wh": _r(w * h, 1)})
    need = wh * p["days"]
    batt_wh = need / (p["dod"] / 100) / (p["eff"] / 100)
    volt = int(p["volt"])
    inv = math.ceil(peak * (1 + p["surge"] / 100) / 100) * 100
    kwp = need / (p["eff"] / 100) / p["sun"] / 0.75 / 1000
    return rep(p, {"answer": f"Inverter {inv} W, battery {_r(batt_wh / volt, 0):g} Ah at {volt} V, solar {_r(kwp, 2)} kWp", "dailyWh": _r(wh, 1), "energyForBackupWh": _r(need, 1), "totalPeakWatts": _r(peak, 1), "inverterWatts": inv, "batteryWh": _r(batt_wh, 0), "batteryAh": _r(batt_wh / volt, 0), "batteryVoltage": volt, "solarKwp": _r(kwp, 2), "panels400w": math.ceil(kwp * 1000 / 400), "loads": rows, "note": "Planning estimate only. Motors (pumps, fridges, AC) draw a big surge on start. Have an installer check the wiring, fuses and battery chemistry."}, limits)


# ------------------------------------------------------------------ 7
_VOL = {"sofa": 1.8, "armchair": 0.8, "double bed": 1.6, "single bed": 1.0, "mattress": 0.6, "wardrobe": 1.4, "dresser": 0.8, "bookshelf": 0.7, "dining table": 1.0, "dining chair": 0.2, "desk": 0.8, "office chair": 0.3, "tv": 0.3, "fridge": 1.0, "washing machine": 0.6, "microwave": 0.1, "coffee table": 0.3, "bicycle": 0.5, "box": 0.07, "large box": 0.1}
_TRUCKS = [("Small van", 8), ("Medium van (3.5 t)", 15), ("7.5 t truck", 28), ("12 t truck", 40), ("Large 18 t truck", 55)]


@tool(CAT, "moving-box-truck-volume-estimator", "home", "Moving Box & Truck Volume Estimator", "ឧបករណ៍ប៉ាន់ស្មានបរិមាណប្រអប់ និងឡានដឹកផ្ទាស់ទី",
      "List furniture and box counts to estimate total volume in cubic meters and feet, the number of boxes, and the smallest truck that fits with a packing margin.",
      "រាយគ្រឿងសង្ហារឹម និងចំនួនប្រអប់ ដើម្បីប៉ាន់ស្មានបរិមាណសរុបជាម៉ែត្រគូប និងហ្វីតគូប ចំនួនប្រអប់ និងឡានតូចបំផុតដែលដាក់បាន។",
      [area("items", "Items (name | quantity | optional m³ each). Known names: sofa, double bed, wardrobe, fridge, desk, box...", "sofa | 1\ndouble bed | 2\nwardrobe | 2\nfridge | 1\ndining table | 1\ndining chair | 4\ntv | 2\nwashing machine | 1\ncustom shelf | 3 | 0.4"), num("rooms", "Rooms to pack (adds boxes)", 3, 0, 30), num("boxes_per_room", "Boxes per room", 12, 0, 200), num("margin", "Packing margin (%)", 15, 0, 100)])
def moving_box_truck_volume_estimator(p, files_in, limits):
    total, rows = 0.0, []
    for n, q, v, *_ in _rows(p["items"], 3, "item", minc=2):
        q = _f(q, "Quantity", 0)
        key = n.lower()
        if v:
            each = _f(v, "Volume", 0.001)
        elif key in _VOL:
            each = _VOL[key]
        else:
            raise err("UNKNOWN_ITEM", f"'{n[:25]}' is not in the list. Add its volume in m³ as a third part, or use: {', '.join(sorted(_VOL)[:8])}...")
        total += q * each
        rows.append({"item": n, "qty": q, "m3Each": each, "m3": _r(q * each)})
    boxes = p["rooms"] * p["boxes_per_room"]
    total += boxes * _VOL["box"]
    packed = total * (1 + p["margin"] / 100)
    truck = next((t for t, c in _TRUCKS if c >= packed), "More than one large truck")
    return rep(p, {"answer": f"{_r(packed, 1)} m³ ({_r(packed * 35.3147, 0):g} ft³): {truck}", "itemsVolumeM3": _r(total - boxes * _VOL["box"], 2), "boxCount": boxes, "boxesVolumeM3": _r(boxes * _VOL["box"], 2), "totalWithMarginM3": _r(packed, 2), "totalWithMarginFt3": _r(packed * 35.3147, 1), "suggestedTruck": truck, "items": rows}, limits)


# ------------------------------------------------------------------ 8
_CARE = OrderedDict([
    ("wash 30", "Machine wash at up to 30 C (a tub with one dot or the number 30). Gentle colors and synthetics."),
    ("wash 40", "Machine wash at up to 40 C. Most everyday cottons and blends."),
    ("wash 60", "Machine wash at up to 60 C. White cotton, bedding and towels."),
    ("wash 95", "Machine wash at up to 95 C. Heavy white cotton only."),
    ("hand wash", "A tub with a hand. Wash by hand in lukewarm water and do not wring or twist."),
    ("do not wash", "A crossed-out tub. Do not wash in water. Dry clean or spot clean only."),
    ("do not bleach", "A crossed-out triangle. Do not use any bleach."),
    ("bleach ok", "An empty triangle. Any bleach may be used when needed."),
    ("non-chlorine bleach", "A triangle with lines. Use only oxygen (non-chlorine) bleach."),
    ("tumble dry low", "A square with a circle and one dot. Tumble dry on low heat."),
    ("tumble dry normal", "A square with a circle and two dots. Tumble dry on normal heat."),
    ("do not tumble dry", "A crossed-out square with a circle. Air dry instead."),
    ("line dry", "A square with a curved line at the top. Hang to dry."),
    ("dry flat", "A square with a horizontal line. Lay flat to dry."),
    ("iron low", "An iron with one dot (up to 110 C). Silk, acrylic, nylon."),
    ("iron medium", "An iron with two dots (up to 150 C). Wool, polyester."),
    ("iron high", "An iron with three dots (up to 200 C). Cotton and linen."),
    ("do not iron", "A crossed-out iron. Do not iron."),
    ("dry clean", "A circle. Professional dry clean only. A letter inside tells the cleaner which solvent to use."),
    ("do not dry clean", "A crossed-out circle. Do not dry clean."),
])
_STAIN = OrderedDict([
    ("coffee", "Rinse with cool water from the back. Dab with a mix of dish soap and white vinegar. Wash as usual. Old stains: soak in oxygen bleach."),
    ("red wine", "Blot, do not rub. Cover with salt or baking soda for 10 minutes, rinse with cold water, then treat with dish soap and hydrogen peroxide on white cotton."),
    ("grease", "Sprinkle baking soda or cornstarch for 15 minutes, brush off, rub with dish soap, then wash on the hottest setting the label allows."),
    ("blood", "Always use COLD water. Soak, rub with plain soap, or dab with hydrogen peroxide on white cotton. Hot water sets the stain."),
    ("ink", "Dab with rubbing alcohol on a clean cloth under the stain, working from the edges in. Rinse and wash."),
    ("grass", "Pretreat with a little liquid laundry detergent and a soft brush. Soak 30 minutes, then wash. Use alcohol on cotton only."),
    ("sweat", "Soak in a mix of white vinegar and water for 30 minutes or use an enzyme detergent, then wash."),
    ("mud", "Let it dry fully, brush off the dirt, then wash with detergent."),
    ("tomato", "Rinse with cold water from the back, treat with dish soap, and wash. Sunlight helps fade the last of it on whites."),
    ("chocolate", "Scrape off, rinse with cold water, treat with detergent and warm water, then wash."),
    ("wax", "Freeze or chill, scrape off the hard wax, place paper towel over it and press with a warm iron to lift the rest."),
    ("chewing gum", "Freeze with an ice pack until hard, then scrape it off. Treat any mark with dish soap."),
    ("rust", "Use lemon juice and salt in sun, or a rust remover made for fabric. Do not use chlorine bleach."),
    ("turmeric", "Rub with dish soap, then place in direct sun for a few hours. Wash as usual."),
])
_FAB = {"cotton": "Cotton is tough. Use warm water and normal detergent.", "silk": "Silk is delicate. Use cool water and mild soap, no hot water, no hard rubbing, and test on a hidden spot.", "wool": "Wool is delicate. Cool water and wool detergent only, no wringing.", "polyester": "Polyester tolerates warm water and dries fast. Avoid high heat.", "linen": "Linen handles warm water. Iron damp.", "denim": "Wash inside out in cold water to protect the color.", "any": ""}


@tool(CAT, "laundry-care-symbol-stain-guide", "life", "Laundry Care Symbol & Stain Guide", "ឧបករណ៍មគ្គុទេសក៍និមិត្តសញ្ញាបោកគក់ និងស្នាមប្រឡាក់",
      "Look up what a laundry care symbol means or get step-by-step stain removal advice for a stain and fabric. Works offline from a built-in guide.",
      "ស្វែងរកអត្ថន័យនិមិត្តសញ្ញាបោកគក់ ឬទទួលដំបូន្មានជំហានៗសម្រាប់ដកស្នាមប្រឡាក់តាមប្រភេទប្រឡាក់ និងក្រណាត់។ ដំណើរការគ្មានអ៊ីនធឺណិតតាមមគ្គុទេសក៍ក្នុងឧបករណ៍។",
      [sel("mode", "Look up", "stain", [("stain", "A stain"), ("symbol", "A care symbol"), ("all_symbols", "All symbols")]), sel("stain", "Stain", "red wine", [(k, k.title()) for k in _STAIN]), sel("fabric", "Fabric", "cotton", [(k, k.title()) for k in _FAB]), sel("symbol", "Symbol", "wash 40", [(k, k.title()) for k in _CARE])])
def laundry_care_symbol_stain_guide(p, files_in, limits):
    if p["mode"] == "all_symbols":
        return rep(p, {"answer": f"{len(_CARE)} care symbols", "symbols": [{"symbol": k, "meaning": v} for k, v in _CARE.items()]}, limits)
    if p["mode"] == "symbol":
        return rep(p, {"answer": f"{p['symbol'].title()}: {_CARE[p['symbol']]}", "symbol": p["symbol"], "meaning": _CARE[p["symbol"]]}, limits)
    steps = _STAIN[p["stain"]]
    fab = _FAB[p["fabric"]]
    return rep(p, {"answer": f"{p['stain'].title()} on {p['fabric']}", "stain": p["stain"], "fabric": p["fabric"], "steps": steps, "fabricNote": fab or "-", "tip": "Act fast, work from the back of the fabric, test on a hidden spot first, and check the label before you use heat."}, limits)


# ------------------------------------------------------------------ 9
@tool(CAT, "pet-age-calorie-feeding-calculator", "life", "Pet Age & Calorie Feeding Calculator", "ឧបករណ៍គណនាអាយុ និងកាឡូរីចិញ្ចឹមសត្វចិញ្ចឹម",
      "Convert a dog's or cat's age to human years and work out resting (RER) and daily (DER) calories and daily grams of food from the weight, age, neutered status and activity.",
      "បំលែងអាយុឆ្កែ ឬឆ្មាទៅជាឆ្នាំមនុស្ស ហើយគណនាកាឡូរីសម្រាក (RER) និងប្រចាំថ្ងៃ (DER) និងក្រាមអាហារក្នុងមួយថ្ងៃតាមទម្ងន់ អាយុ ការកាត់ និងសកម្មភាព។",
      [sel("species", "Pet", "dog", [("dog", "Dog"), ("cat", "Cat")]), num("weight", "Weight (kg)", 12.0, 0.2, 120), num("age", "Age in years", 5.0, 0, 30), sel("size", "Dog size", "medium", [("small", "Small (under 10 kg)"), ("medium", "Medium (10-25 kg)"), ("large", "Large (over 25 kg)")]),
       boolean("neutered", "Spayed or neutered", True), sel("activity", "Activity", "normal", [("low", "Low"), ("normal", "Normal"), ("high", "High / working")]), sel("goal", "Goal", "maintain", [("lose", "Lose weight"), ("maintain", "Maintain"), ("gain", "Gain weight")]), num("kcal_per_100g", "Food energy (kcal per 100 g, see the bag)", 370, 50, 700)])
def pet_age_calorie_feeding_calculator(p, files_in, limits):
    a, w = p["age"], p["weight"]
    if p["species"] == "cat":
        human = 15 if a <= 1 else 24 if a <= 2 else 24 + (a - 2) * 4
    else:
        per = {"small": 4, "medium": 5, "large": 6}[p["size"]]
        human = 15 * a if a <= 1 else 15 + 9 * (a - 1) if a <= 2 else 24 + per * (a - 2)
    rer = 70 * w ** 0.75
    if a < 0.33:
        f, stage = 3.0, "young puppy or kitten"
    elif a < 1:
        f, stage = 2.0, "growing"
    elif p["species"] == "dog":
        f, stage = {"low": 1.2 if p["neutered"] else 1.4, "normal": 1.6 if p["neutered"] else 1.8, "high": 3.0}[p["activity"]], "adult"
    else:
        f, stage = {"low": 1.0, "normal": 1.2 if p["neutered"] else 1.4, "high": 1.6}[p["activity"]], "adult"
    f *= {"lose": 0.8, "maintain": 1.0, "gain": 1.2}[p["goal"]]
    der = rer * f
    g = der / p["kcal_per_100g"] * 100
    notes = ["A starting point only. Adjust by body condition every 2 to 4 weeks.", "Treats should be under 10% of daily calories."]
    if a >= (7 if p["species"] == "dog" else 10):
        notes.append("Your pet is a senior. Ask a vet about senior diets and check-ups.")
    return rep(p, {"answer": f"About {round(der)} kcal and {round(g)} g of food a day; human age about {round(human)}", "humanAgeYears": round(human, 1), "lifeStage": stage, "rerKcal": round(rer), "factor": _r(f, 2), "derKcal": round(der), "dailyGrams": round(g), "gramsPerMeal2": round(g / 2), "notes": "\n".join(notes)}, limits)


# ------------------------------------------------------------------ 10
@tool(CAT, "garden-soil-mulch-plant-spacing-calculator", "home", "Garden Soil, Mulch & Plant Spacing Calculator", "ឧបករណ៍គណនាដី ជីស្រោប និងគម្លាតដំណាំសួន",
      "Enter a bed's size and depth to get soil or mulch volume in liters, cubic feet and bags, and how many plants fit in a grid at your spacing.",
      "បញ្ចូលទំហំគ្រែដាំ និងជម្រៅ ដើម្បីទទួលបានបរិមាណដី ឬជីស្រោបជាលីត្រ ហ្វីតគូប និងថង់ ហើយចំនួនដំណាំដែលអាចដាំជាក្រឡាតាមគម្លាត។",
      [sel("unit", "Units", "metric", [("metric", "Meters and centimeters"), ("imperial", "Feet and inches")]), num("length", "Bed length (m or ft)", 3.0, 0.1, 500), num("width", "Bed width (m or ft)", 1.2, 0.1, 500), num("depth", "Soil depth (cm or in)", 30.0, 1, 200), num("mulch_depth", "Mulch depth (cm or in)", 5.0, 0, 50),
       num("spacing", "Plant spacing (cm or in)", 30.0, 2, 300), num("bag_l", "Bag size (liters)", 40, 5, 2000), num("waste", "Extra for settling (%)", 10, 0, 50), sel("layout", "Planting layout", "square", [("square", "Square grid"), ("staggered", "Staggered (denser)")])])
def garden_soil_mulch_plant_spacing_calculator(p, files_in, limits):
    if p["unit"] == "metric":
        L, W, sp = p["length"], p["width"], p["spacing"] / 100
        soil_m3, mul_m3 = L * W * p["depth"] / 100, L * W * p["mulch_depth"] / 100
    else:
        L, W, sp = p["length"] * 0.3048, p["width"] * 0.3048, p["spacing"] * 0.0254
        soil_m3, mul_m3 = L * W * p["depth"] * 0.0254, L * W * p["mulch_depth"] * 0.0254
    k = 1 + p["waste"] / 100
    soil_l, mul_l = soil_m3 * 1000 * k, mul_m3 * 1000 * k
    cols, rows_ = int((L + 1e-9) // sp) if sp <= L + 1e-9 else 0, int((W + 1e-9) // sp) if sp <= W + 1e-9 else 0
    plants = cols * rows_
    if p["layout"] == "staggered" and rows_ > 0:
        rr = int((W - sp + 1e-9) // (sp * 0.866)) + 1 if W >= sp - 1e-9 else 0
        plants = sum(max(cols - (1 if i % 2 and (L - cols * sp) < sp / 2 else 0), 0) for i in range(rr))
    return rep(p, {"answer": f"{_r(soil_l, 0):g} L soil ({math.ceil(soil_l / p['bag_l'])} bags), {_r(mul_l, 0):g} L mulch, {plants} plants", "bedAreaM2": _r(L * W, 2), "soilLiters": _r(soil_l, 1), "soilCubicFeet": _r(soil_l / 28.3168, 1), "soilCubicYards": _r(soil_l / 764.555, 2), "soilBags": math.ceil(soil_l / p["bag_l"]), "mulchLiters": _r(mul_l, 1), "mulchCubicFeet": _r(mul_l / 28.3168, 1), "mulchBags": math.ceil(mul_l / p["bag_l"]) if mul_l else 0, "plantsAcross": cols, "plantRows": rows_, "totalPlants": plants}, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "car-ev-vs-gas-cost-depreciation-calculator", "money", "EV vs Gas Car Cost & Depreciation Calculator", "ឧបករណ៍ប្រៀបធៀបថ្លៃឡាន EV និងសាំង ព្រមទាំងការធ្លាក់តម្លៃ",
      "Compare a gas car and an EV over several years: fuel or electricity, maintenance, depreciation and purchase price, with total cost of ownership and the break-even.",
      "ប្រៀបធៀបឡានសាំង និង EV ក្នុងរយៈពេលច្រើនឆ្នាំ៖ ឥន្ធនៈ ឬអគ្គិសនី ការថែទាំ ការធ្លាក់តម្លៃ និងតម្លៃទិញ ជាមួយថ្លៃសរុប និងចំណុចស្មើគ្នា។",
      [num("km", "Distance per year (km)", 15000, 1000, 200000), num("years", "Years to compare", 5, 1, 20), num("gas_price", "Fuel price per liter", 1.1, 0, 1000), num("l100", "Gas car use (liters per 100 km)", 7.5, 1, 40), num("kwh_price", "Electricity price per kWh", 0.15, 0, 100), num("kwh100", "EV use (kWh per 100 km)", 17.0, 5, 60),
       num("gas_buy", "Gas car purchase price", 25000, 0, 1e8), num("ev_buy", "EV purchase price", 35000, 0, 1e8), num("gas_maint", "Gas car maintenance per year", 600, 0, 1e6), num("ev_maint", "EV maintenance per year", 300, 0, 1e6), num("gas_dep", "Gas car depreciation per year (%)", 12.0, 0, 50), num("ev_dep", "EV depreciation per year (%)", 15.0, 0, 50)])
def car_ev_vs_gas_cost_depreciation_calculator(p, files_in, limits):
    def side(buy, energy, maint, dep):
        resale = buy * (1 - dep / 100) ** p["years"]
        run = (energy + maint) * p["years"]
        return {"purchase": _r(buy), "energyPerYear": _r(energy), "maintenancePerYear": _r(maint), "energyAndMaintenance": _r(run), "resaleValue": _r(resale), "depreciation": _r(buy - resale), "totalCostOfOwnership": _r(buy - resale + run), "perKm": _r((buy - resale + run) / (p["km"] * p["years"]), 3)}
    g = side(p["gas_buy"], p["km"] / 100 * p["l100"] * p["gas_price"], p["gas_maint"], p["gas_dep"])
    e = side(p["ev_buy"], p["km"] / 100 * p["kwh100"] * p["kwh_price"], p["ev_maint"], p["ev_dep"])
    diff = g["totalCostOfOwnership"] - e["totalCostOfOwnership"]
    run_save = (g["energyPerYear"] + g["maintenancePerYear"]) - (e["energyPerYear"] + e["maintenancePerYear"])
    be = ""
    if run_save > 0 and p["ev_buy"] > p["gas_buy"]:
        be = _r((p["ev_buy"] - p["gas_buy"]) / run_save, 1)
    return rep(p, {"answer": f"{'EV' if diff > 0 else 'Gas car'} is cheaper by {_r(abs(diff))} over {p['years']} years", "cheaper": "EV" if diff > 0 else "Gas car", "difference": _r(abs(diff)), "yearlyRunningSavingWithEv": _r(run_save), "breakEvenYearsOnPurchaseGap": be if be != "" else "n/a", "gasCar": g, "ev": e, "note": "Depreciation is shown as a yearly percent of the previous value. Insurance, tax and charger installation are not included."}, limits)


# ------------------------------------------------------------------ 12
_PACK = {
    "basics": ["Passport / ID", "Phone and charger", "Wallet, cards and some cash", "Medication and small first-aid kit", "Toothbrush and toiletries", "Travel insurance details", "Power adapter", "Reusable water bottle"],
    "hot": ["Light breathable clothes", "Sunscreen", "Sunglasses and hat", "Sandals", "Swimwear", "Insect repellent"],
    "mild": ["Layers: t-shirts and a light jacket", "Comfortable walking shoes", "Compact umbrella"],
    "cold": ["Warm coat", "Thermal base layers", "Gloves, scarf and beanie", "Warm socks", "Waterproof boots", "Lip balm and moisturizer"],
    "beach": ["Swimwear and cover-up", "Beach towel", "Flip-flops", "Waterproof phone pouch"],
    "hiking": ["Hiking boots", "Daypack", "Rain shell", "Headlamp", "Blister plasters", "Trail snacks"],
    "business": ["Formal outfits", "Laptop and charger", "Business cards", "Notebook and pen", "Dress shoes"],
    "city": ["Comfortable shoes", "Small crossbody bag", "Portable battery pack", "Offline maps downloaded"],
}


@tool(CAT, "travel-packing-checklist-budget-pdf", "life", "Travel Packing Checklist & Budget PDF", "ឧបករណ៍បញ្ជីវ៉ាលីធ្វើដំណើរ និងថវិកា PDF",
      "Enter trip length, climate and activities to get a tailored packing checklist and a daily budget split, as a clear report and a printable PDF.",
      "បញ្ចូលរយៈពេលដំណើរ អាកាសធាតុ និងសកម្មភាព ដើម្បីទទួលបានបញ្ជីវ៉ាលីតាមតម្រូវ និងការបែងចែកថវិកាប្រចាំថ្ងៃ ជារបាយការណ៍ច្បាស់លាស់ និង PDF សម្រាប់បោះពុម្ព។",
      [text("destination", "Destination", "Siem Reap", "City or country", "Siem Reap"), num("days", "Trip days", 5, 1, 90), sel("climate", "Climate", "hot", [("hot", "Hot"), ("mild", "Mild"), ("cold", "Cold")]), area("activities", "Activities (comma separated: beach, hiking, business, city)", "city, hiking", required=False),
       num("budget", "Total trip budget", 600.0, 0, 1e8), text("currency", "Currency", "USD", "USD", "USD"), area("extras", "Your own items (one per line)", "Camera\nBook", required=False), sel("output", "Result", "report", [("report", "Report"), ("pdf", "Printable PDF")])])
def travel_packing_checklist_budget_pdf(p, files_in, limits):
    acts = [a.strip().lower() for a in re.split(r"[,\n]+", p["activities"]) if a.strip()]
    for a in acts:
        if a not in _PACK:
            raise err("UNKNOWN_ACTIVITY", f"'{a[:20]}' is not known. Use: beach, hiking, business, city.")
    groups = OrderedDict([("Essentials", list(_PACK["basics"])), ("Clothes for " + p["climate"] + " weather", list(_PACK[p["climate"]]))])
    for a in acts:
        groups[a.title()] = list(_PACK[a])
    ex = lines_of(p["extras"], cap=100)
    if ex:
        groups["My items"] = ex
    days = p["days"]
    if days > 7:
        groups["Essentials"].append(f"Laundry plan: pack for 7 days and wash (trip is {days} days)")
    clothes = min(days, 7)
    groups["Clothes for " + p["climate"] + " weather"] += [f"{clothes} tops", f"{clothes} underwear and socks", f"{max(1, clothes // 2)} bottoms"]
    split = OrderedDict([("Stay", 0.40), ("Food", 0.25), ("Transport", 0.15), ("Activities", 0.12), ("Buffer", 0.08)])
    daily = p["budget"] / days
    bud = [{"category": k, "percent": int(v * 100), "perDay": _r(daily * v), "total": _r(p["budget"] * v)} for k, v in split.items()]
    n = sum(len(v) for v in groups.values())
    if p["output"] == "pdf":
        secs = [(g.upper(), "\n".join("[  ] " + i for i in v)) for g, v in groups.items()]
        secs.append(("DAILY BUDGET", "\n".join(f"{b['category']} ({b['percent']}%): {b['perDay']} {p['currency']} per day" for b in bud)))
        pdf = build_pdf(title="Packing checklist", from_block=p["destination"], to_block="", meta=[("Days", str(days)), ("Climate", p["climate"]), ("Budget", f"{p['budget']:.2f} {p['currency']}"), ("Per day", f"{daily:.2f} {p['currency']}")], sections=secs, footer="Packing checklist - ShadowTools")
        return binary(p, pdf, "packing-checklist.pdf", "application/pdf", limits, {"answer": f"{n} items, {_r(daily)} {p['currency']} per day"})
    return rep(p, {"answer": f"{n} items to pack; budget {_r(daily)} {p['currency']} per day", "perDayBudget": _r(daily), "checklist": [{"section": g, "items": "\n".join("[ ] " + i for i in v)} for g, v in groups.items()], "budgetSplit": bud}, limits)


# ------------------------------------------------------------------ 13
@tool(CAT, "subscription-tracker-annual-cost-auditor", "money", "Subscription Tracker & Annual Cost Auditor", "ឧបករណ៍តាមដាន និងត្រួតពិនិត្យថ្លៃជាវប្រចាំឆ្នាំ",
      "List your subscriptions with price and billing period to see the total per month, year and 5 years, the biggest spenders, and what you save by cancelling the top ones.",
      "រាយការជាវរបស់អ្នកជាមួយតម្លៃ និងរយៈពេលបង់ ដើម្បីមើលសរុបក្នុងមួយខែ ឆ្នាំ និង 5 ឆ្នាំ អ្នកចំណាយច្រើនបំផុត និងការសន្សំពេលលុបចោល។",
      [area("subs", "Subscriptions (name | price | monthly, yearly, weekly or quarterly)", "Netflix | 15.49 | monthly\nSpotify | 10.99 | monthly\nCloud storage | 99.99 | yearly\nGym | 30 | monthly\nNews | 5 | weekly"), text("currency", "Currency symbol", "$", "$", "$"), num("cancel_top", "If you cancel the top N spenders", 2, 0, 50)])
def subscription_tracker_annual_cost_auditor(p, files_in, limits):
    mult = {"monthly": 12, "month": 12, "yearly": 1, "annual": 1, "year": 1, "weekly": 52, "week": 52, "quarterly": 4, "quarter": 4}
    rows = []
    for n, pr, per, *_ in _rows(p["subs"], 3, "subscription"):
        if per.lower() not in mult:
            raise err("INVALID_PERIOD", f"'{per[:15]}' must be weekly, monthly, quarterly or yearly.")
        yr = _f(pr, f"Price for {n[:20]}", 0) * mult[per.lower()]
        rows.append({"name": n, "price": _r(_f(pr)), "period": per.lower(), "perMonth": _r(yr / 12), "perYear": _r(yr)})
    rows.sort(key=lambda r: -r["perYear"])
    tot = sum(r["perYear"] for r in rows)
    for r in rows:
        r["share"] = f"{_r(100 * r['perYear'] / tot, 1) if tot else 0}%"
    top = rows[:p["cancel_top"]]
    save = sum(r["perYear"] for r in top)
    return rep(p, {"answer": f"{p['currency']}{_r(tot / 12)} per month, {p['currency']}{_r(tot)} per year", "count": len(rows), "perMonth": _r(tot / 12), "perYear": _r(tot), "perFiveYears": _r(tot * 5), "biggestSpender": rows[0]["name"], "yearlySavingIfTopCancelled": _r(save), "cancelledNames": ", ".join(r["name"] for r in top) or "-", "subscriptions": rows}, limits)


# ------------------------------------------------------------------ 14
@tool(CAT, "roommate-chore-rotation-schedule-pdf", "life", "Roommate Chore Rotation Schedule PDF", "ឧបករណ៍កាលវិភាគបង្វិលការងារផ្ទះជាមួយមិត្តរួមបន្ទប់ PDF",
      "Enter roommates, chores and number of weeks to get a fair rotating schedule (everyone does each chore evenly) as a table and a printable PDF.",
      "បញ្ចូលមិត្តរួមបន្ទប់ ការងារ និងចំនួនសប្តាហ៍ ដើម្បីទទួលបានកាលវិភាគបង្វិលដោយយុត្តិធម៌ (ម្នាក់ៗធ្វើការងារនីមួយៗស្មើគ្នា) ជាតារាង និង PDF សម្រាប់បោះពុម្ព។",
      [area("people", "Roommates (one per line)", "Dara\nSokha\nVanna\nMony"), area("chores", "Chores (one per line)", "Kitchen\nBathroom\nTrash and recycling\nFloors"), num("weeks", "Weeks", 8, 1, 52), text("start", "First week label (any text)", "Week 1", "Week 1", "Week 1"), sel("output", "Result", "report", [("report", "Report"), ("pdf", "Printable PDF")])])
def roommate_chore_rotation_schedule_pdf(p, files_in, limits):
    ppl, chs = lines_of(p["people"], cap=30), lines_of(p["chores"], cap=30)
    if len(ppl) < 2 or len(set(ppl)) != len(ppl):
        raise err("INVALID_PEOPLE", "Enter at least two different roommates.")
    if not chs:
        raise err("EMPTY_INPUT", "Enter at least one chore.")
    n = len(ppl)
    sched = [[ppl[(w + i) % n] for i in range(len(chs))] if len(chs) <= n else [ppl[(w * len(chs) + i) % n] for i in range(len(chs))] for w in range(p["weeks"])]
    cnt = {x: 0 for x in ppl}
    for r in sched:
        for x in r:
            cnt[x] += 1
    spread = max(cnt.values()) - min(cnt.values())
    m = re.match(r"^(.*?)(\d+)$", p["start"].strip())
    lab = (lambda w: f"{m.group(1)}{int(m.group(2)) + w}") if m else (lambda w: f"{p['start'].strip() or 'Week'} {w + 1}")
    if p["output"] == "pdf":
        pdf = build_pdf(title="Chore schedule", from_block=", ".join(ppl), to_block="", columns=["Week"] + chs, rows=[[lab(w)] + r for w, r in enumerate(sched)], col_widths=[0.16] + [0.84 / len(chs)] * len(chs), meta=[("Weeks", str(p["weeks"])), ("Roommates", str(n))], sections=[("Fair share", "; ".join(f"{k}: {v} chore turns" for k, v in cnt.items()))], footer="Chore rotation - ShadowTools")
        return binary(p, pdf, "chore-schedule.pdf", "application/pdf", limits, {"answer": f"{p['weeks']} weeks, {len(chs)} chores, {n} people"})
    return rep(p, {"answer": f"{p['weeks']} weeks; chore turns differ by at most {spread}", "turnsPerPerson": [{"person": k, "turns": v} for k, v in cnt.items()], "schedule": [dict([("week", lab(w))] + list(zip(chs, r))) for w, r in enumerate(sched)]}, limits)


# ------------------------------------------------------------------ 15
def _alloc(total, weights):
    """Split an integer total across weights by largest remainder so the parts add up exactly."""
    s = sum(weights)
    if s <= 0:
        return [0] * len(weights)
    raw = [total * w / s for w in weights]
    out = [int(math.floor(x)) for x in raw]
    for i in sorted(range(len(raw)), key=lambda i: -(raw[i] - out[i]))[:total - sum(out)]:
        out[i] += 1
    return out


@tool(CAT, "itemized-receipt-tax-tip-splitter", "money", "Itemized Receipt Tax & Tip Splitter", "ឧបករណ៍ចែកវិក្កយបត្រតាមមុខទំនិញ ពន្ធ និងទឹកប្រាក់ទេ",
      "Assign each receipt item to the people who shared it, then add tax and tip in proportion to what each person ordered. Totals add up to the cent.",
      "កំណត់មុខទំនិញនីមួយៗទៅអ្នកដែលចែករំលែក ហើយបន្ថែមពន្ធ និងទឹកប្រាក់ទេតាមសមាមាត្រនៃអ្វីដែលម្នាក់ៗកុម្ម៉ង់។ សរុបត្រឹមត្រូវដល់សេន។",
      [area("people", "People (one per line)", "Ann\nBen\nCy"), area("items", "Items (item | price | who shares it, or blank for everyone)", "Pizza | 24 | Ann, Ben, Cy\nSalad | 11.5 | Ann\nBurger | 15 | Ben\nDrinks | 9 | Ben, Cy\nDessert | 8 |"), num("tax_pct", "Tax (%)", 8.0, 0, 100), num("tip_pct", "Tip (% of the pre-tax subtotal)", 15.0, 0, 100), text("currency", "Currency symbol", "$", "$", "$")])
def itemized_receipt_tax_tip_splitter(p, files_in, limits):
    ppl = lines_of(p["people"], cap=50)
    if len(ppl) < 1 or len(set(ppl)) != len(ppl):
        raise err("INVALID_PEOPLE", "List each person once.")
    sub = [0] * len(ppl)
    lines = []
    for n, pr, who, *_ in _rows(p["items"], 3, "item", minc=2):
        cents = round(_f(pr, f"Price of {n[:20]}", 0) * 100)
        sh = [x.strip() for x in who.split(",") if x.strip()] or ppl
        idx = []
        for x in sh:
            if x not in ppl:
                raise err("UNKNOWN_PERSON", f"'{x[:20]}' is not in the people list.")
            idx.append(ppl.index(x))
        for i, c in zip(idx, _alloc(cents, [1] * len(idx))):
            sub[i] += c
        lines.append(cents)
    tot_sub = sum(sub)
    tax, tip = round(tot_sub * p["tax_pct"] / 100), round(tot_sub * p["tip_pct"] / 100)
    taxes, tips = _alloc(tax, sub), _alloc(tip, sub)
    rows = [{"person": ppl[i], "items": sub[i] / 100, "tax": taxes[i] / 100, "tip": tips[i] / 100, "total": (sub[i] + taxes[i] + tips[i]) / 100} for i in range(len(ppl))]
    grand = tot_sub + tax + tip
    assert sum(r["total"] * 100 for r in rows) - grand < 1
    return rep(p, {"answer": f"Grand total {p['currency']}{grand / 100:.2f} for {len(ppl)} people", "subtotal": tot_sub / 100, "tax": tax / 100, "tip": tip / 100, "grandTotal": grand / 100, "perPerson": rows}, limits)


# ------------------------------------------------------------------ 16
@tool(CAT, "emergency-fund-runway-calculator", "money", "Emergency Fund Runway Calculator", "ឧបករណ៍គណនារយៈពេលមូលនិធិសង្គ្រោះបន្ទាន់",
      "From your essential monthly expenses, target months (3 to 12) and current savings, see how many months you could cover, the gap and the monthly saving needed.",
      "ពីការចំណាយចាំបាច់ប្រចាំខែ ចំនួនខែគោលដៅ (3 ដល់ 12) និងប្រាក់សន្សំបច្ចុប្បន្ន មើលថាអាចគ្របដណ្តប់បានប៉ុន្មានខែ គម្លាត និងប្រាក់សន្សំប្រចាំខែដែលត្រូវការ។",
      [area("expenses", "Essential monthly expenses (name | amount)", "Rent | 450\nFood | 250\nUtilities | 80\nTransport | 70\nInsurance | 50"), num("target_months", "Target months of cover (3 to 12)", 6, 3, 12), num("savings", "Current emergency savings", 1200.0, 0, 1e9), num("goal_months", "Months you want to reach the goal in", 12, 1, 240), num("monthly_save", "What you can save each month (0 = skip)", 150.0, 0, 1e9)])
def emergency_fund_runway_calculator(p, files_in, limits):
    ex = _rows(p["expenses"], 2, "expense")
    mon = sum(_f(a, f"Amount for {n[:20]}", 0) for n, a, *_ in ex)
    if mon <= 0:
        raise err("INVALID_NUMBER", "Essential expenses must add up to more than zero.")
    target = mon * p["target_months"]
    gap = max(0.0, target - p["savings"])
    need = gap / p["goal_months"]
    d = {"answer": f"Runway {_r(p['savings'] / mon, 1)} months; gap {_r(gap)}; save {_r(need)} per month", "monthlyEssentials": _r(mon), "targetAmount": _r(target), "currentRunwayMonths": _r(p["savings"] / mon, 1), "percentOfGoal": _r(min(100, 100 * p["savings"] / target), 1), "gap": _r(gap), "monthlySavingNeeded": _r(need), "goalReached": "yes" if gap == 0 else "no"}
    if p["monthly_save"] > 0 and gap > 0:
        m = math.ceil(gap / p["monthly_save"])
        d["monthsAtYourSavingRate"] = m
        d["onTrackForGoal"] = "yes" if m <= p["goal_months"] else "no"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 17
_TIRE = re.compile(r"^\s*(\d{3})\s*/\s*(\d{2})\s*(?:Z?R|-)\s*(\d{2})\s*$", re.I)


def _tire(code, label):
    m = _TIRE.match(code)
    if not m:
        raise err("INVALID_TIRE", f"{label} must look like 205/55R16 (width/aspect R rim).")
    w, a, r = (int(x) for x in m.groups())
    if not (125 <= w <= 395 and 20 <= a <= 90 and 10 <= r <= 28):
        raise err("INVALID_TIRE", f"{label} has values outside the normal range.")
    dia = 2 * w * a / 100 + r * 25.4
    return {"code": f"{w}/{a}R{r}", "widthMm": w, "sidewallMm": _r(w * a / 100, 1), "rimInch": r, "diameterMm": _r(dia, 1), "diameterInch": _r(dia / 25.4, 2), "circumferenceMm": _r(dia * math.pi, 0), "revsPerKm": _r(1e6 / (dia * math.pi), 1)}


@tool(CAT, "tire-size-speedometer-error-calculator", "home", "Tire Size & Speedometer Error Calculator", "ឧបករណ៍គណនាទំហំកង់ និងកំហុសកុងទ័រល្បឿន",
      "Compare your original and new tire sizes (like 205/55R16 and 225/45R17): diameter, circumference, the change, and what your speedometer shows against the real speed.",
      "ប្រៀបធៀបទំហំកង់ដើម និងកង់ថ្មី (ដូច 205/55R16 និង 225/45R17)៖ អង្កត់ផ្ចិត បរិមាត្រ ការផ្លាស់ប្តូរ និងកុងទ័រល្បឿនបង្ហាញធៀបនឹងល្បឿនពិត។",
      [text("oem", "Original tire", "205/55R16", "205/55R16", "205/55R16"), text("new", "New tire", "225/45R17", "225/45R17", "225/45R17"), num("speed", "Speedometer shows (km/h or mph)", 100.0, 1, 400)])
def tire_size_speedometer_error_calculator(p, files_in, limits):
    a, b = _tire(p["oem"], "The original tire"), _tire(p["new"], "The new tire")
    ratio = b["diameterMm"] / a["diameterMm"]
    true_speed = p["speed"] * ratio
    err_pct = (ratio - 1) * 100
    notes = []
    if abs(err_pct) > 3:
        notes.append("More than 3% diameter change can upset the speedometer, ABS and traction control, and may cause rubbing. Check with a tire shop.")
    if b["widthMm"] > a["widthMm"] + 30:
        notes.append("The new tire is much wider. Check the rim width and wheel-well clearance.")
    return rep(p, {"answer": f"Diameter {err_pct:+.2f}%: when the speedometer reads {p['speed']:g} the true speed is {true_speed:.1f}", "diameterChangePct": _r(err_pct, 2), "speedometerError": "reads LOW (you go faster than shown)" if err_pct > 0.05 else "reads HIGH (you go slower than shown)" if err_pct < -0.05 else "no real change", "trueSpeedWhenShown": _r(true_speed, 1), "originalTire": a, "newTire": b, "circumferenceChangeMm": _r(b["circumferenceMm"] - a["circumferenceMm"], 0), "notes": "\n".join(notes) or "(within the usual 3% guide)"}, limits)


# ------------------------------------------------------------------ 18
@tool(CAT, "gift-event-budget-planner", "money", "Gift & Event Budget Planner", "ឧបករណ៍រៀបចំថវិកាអំណោយ និងព្រឹត្តិការណ៍",
      "List gifts or events with a budget cap and what you spent. See what is left per item and overall, which are over budget, and the total remaining.",
      "រាយអំណោយ ឬព្រឹត្តិការណ៍ជាមួយកម្រិតថវិកា និងអ្វីដែលបានចំណាយ។ មើលអ្វីដែលនៅសល់តាមមុខ និងសរុប មុខណាលើសថវិកា និងសមតុល្យសរុប។",
      [area("items", "Gifts or events (occasion or recipient | budget cap | spent so far)", "Mom birthday | 80 | 65\nDad birthday | 80 | 95\nOffice party | 40 | 0\nAnniversary | 150 | 120"), num("total_budget", "Overall budget for all of them (0 = use the sum of caps)", 0.0, 0, 1e9), text("currency", "Currency symbol", "$", "$", "$")])
def gift_event_budget_planner(p, files_in, limits):
    rows, caps, spent = [], 0.0, 0.0
    for n, c, s, *_ in _rows(p["items"], 3, "item", minc=2):
        c, s = _f(c, f"Budget for {n[:20]}", 0), _f(s or "0", f"Spent for {n[:20]}", 0)
        caps += c
        spent += s
        rows.append({"item": n, "budget": _r(c), "spent": _r(s), "remaining": _r(c - s), "status": "over budget" if s > c else "not started" if s == 0 else "ok"})
    total = p["total_budget"] or caps
    return rep(p, {"answer": f"{p['currency']}{_r(total - spent)} left of {p['currency']}{_r(total)}; {sum(r['status'] == 'over budget' for r in rows)} over budget", "totalBudget": _r(total), "sumOfCaps": _r(caps), "totalSpent": _r(spent), "totalRemaining": _r(total - spent), "overallStatus": "over" if spent > total else "within budget", "overBudgetItems": ", ".join(r["item"] for r in rows if r["status"] == "over budget") or "-", "items": rows}, limits)


# ------------------------------------------------------------------ 19
_MAINT = {
    "Spring": ["Check the roof, gutters and downspouts for winter damage", "Service the air conditioner before the hot season", "Inspect windows, doors and seals", "Test smoke and carbon monoxide alarms; change batteries", "Clean outdoor furniture, deck and patio", "Look for pests, leaks and damp in the basement or loft", "Fertilize the lawn and prune shrubs"],
    "Summer": ["Clean AC filters monthly", "Check outdoor lights and fences", "Clean the barbecue and outdoor kitchen", "Inspect and repair caulking around windows", "Water the garden early in the morning", "Check the sprinklers and irrigation timers", "Clean the dryer vent"],
    "Fall": ["Clean gutters after the leaves fall", "Service the heating system", "Seal gaps and add weather-stripping", "Drain and store garden hoses", "Test the sump pump", "Rake leaves and aerate the lawn", "Stock emergency supplies and a flashlight"],
    "Winter": ["Insulate exposed pipes", "Check for ice dams and clear snow from vents", "Replace furnace filters", "Test smoke and carbon monoxide alarms", "Reverse ceiling fans for warmth", "Check for drafts around windows", "Keep a spare key and a torch ready"],
}
_MAINT_EXTRA = {"garden": ["Prune trees away from the house and wires", "Mulch beds and weed"], "pool": ["Test and balance pool water weekly", "Clean pool filter and skimmer"], "fireplace": ["Have the chimney swept and inspected", "Check the damper and use dry wood"], "garage": ["Test the garage door auto-reverse", "Sort and clear stored items"]}
_APT = ("roof", "gutter", "lawn", "sump", "hose", "fence", "barbecue", "sprinkler", "basement", "deck", "shrub", "leaves", "snow")


@tool(CAT, "home-maintenance-seasonal-checklist-pdf", "life", "Seasonal Home Maintenance Checklist PDF", "ឧបករណ៍បញ្ជីថែទាំផ្ទះតាមរដូវ PDF",
      "Choose a season or all four and your home type to get a checklist of maintenance jobs, as a report or printable PDF. Add pool, garden, fireplace or garage jobs.",
      "ជ្រើសរដូវ ឬទាំងបួន និងប្រភេទផ្ទះ ដើម្បីទទួលបានបញ្ជីការងារថែទាំ ជារបាយការណ៍ ឬ PDF សម្រាប់បោះពុម្ព។ បន្ថែមការងារអាងហែលទឹក សួន ចង្ក្រានអុស ឬយានដ្ឋាន។",
      [sel("season", "Season", "all", [("all", "All four seasons"), ("Spring", "Spring"), ("Summer", "Summer"), ("Fall", "Fall"), ("Winter", "Winter")]), sel("home_type", "Home type", "house", [("house", "House"), ("apartment", "Apartment or condo")]), boolean("garden", "Garden or trees", True), boolean("pool", "Pool", False), boolean("fireplace", "Fireplace", False), boolean("garage", "Garage", True),
       text("address", "Home name or address (printed on the PDF)", "My home", "My home", "My home"), sel("output", "Result", "report", [("report", "Report"), ("pdf", "Printable PDF")])])
def home_maintenance_seasonal_checklist_pdf(p, files_in, limits):
    seasons = list(_MAINT) if p["season"] == "all" else [p["season"]]
    data = OrderedDict()
    for s in seasons:
        jobs = list(_MAINT[s])
        if p["home_type"] == "apartment":
            jobs = [j for j in jobs if not any(k in j.lower() for k in _APT)]
        for k in ("garden", "pool", "fireplace", "garage"):
            if p[k]:
                jobs += _MAINT_EXTRA[k]
        data[s] = jobs
    n = sum(len(v) for v in data.values())
    if p["output"] == "pdf":
        pdf = build_pdf(title="Home maintenance", from_block=p["address"], to_block="", meta=[("Home type", p["home_type"]), ("Jobs", str(n))], sections=[(s, "\n".join("[  ] " + j for j in v)) for s, v in data.items()], footer="Home maintenance checklist - ShadowTools")
        return binary(p, pdf, "home-maintenance-checklist.pdf", "application/pdf", limits, {"answer": f"{n} jobs in {len(data)} season(s)"})
    return rep(p, {"answer": f"{n} jobs in {len(data)} season(s)", "checklist": [{"season": s, "jobs": "\n".join("[ ] " + j for j in v)} for s, v in data.items()]}, limits)


# ------------------------------------------------------------------ 20
_KIDS = [(50, "0-1 month", "Newborn"), (56, "1-2 months", "0-3 months"), (62, "3 months", "3 months"), (68, "6 months", "6 months"), (74, "9 months", "9 months"), (80, "12 months", "12 months"), (86, "18-24 months", "18-24 months"), (92, "2-3 years", "2T"), (98, "3-4 years", "3T"), (104, "4-5 years", "4T"), (110, "5-6 years", "5"), (116, "6-7 years", "6"), (122, "7-8 years", "7"), (128, "8-9 years", "8"), (134, "9-10 years", "10"), (140, "10-11 years", "10-12"), (146, "11-12 years", "12"), (152, "12-13 years", "12-14"), (158, "13-14 years", "14"), (164, "14-15 years", "14-16")]


@tool(CAT, "shoe-ring-clothing-gift-size-finder", "life", "Shoe, Ring, Hat & Kids Size Finder", "ឧបករណ៍រកទំហំស្បែកជើង ចិញ្ចៀន មួក និងសម្លៀកបំពាក់កុមារ",
      "Quick offline size cross-reference: ring (US, UK, EU, mm), hat from head circumference, shoes from foot length, and kids' clothing from height. Good for gifts.",
      "ឧបករណ៍ប្រៀបធៀបទំហំរហ័ស៖ ចិញ្ចៀន (US UK EU mm) មួកពីបរិមាត្រក្បាល ស្បែកជើងពីប្រវែងជើង និងសម្លៀកបំពាក់កុមារពីកម្ពស់។ សមស្របសម្រាប់ជាអំណោយ។",
      [sel("mode", "Find a size for", "ring", [("ring", "Ring"), ("hat", "Hat"), ("shoe", "Shoe"), ("kids", "Kids' clothing")]), sel("ring_from", "Ring: my number is", "us", [("us", "US size"), ("circumference", "Finger circumference (mm)"), ("diameter", "Inside diameter (mm)")]), num("value", "The number (ring size or mm; head cm; foot cm; child height cm)", 7.0, 1, 250)])
def shoe_ring_clothing_gift_size_finder(p, files_in, limits):
    v, m = p["value"], p["mode"]
    if m == "ring":
        if p["ring_from"] == "us":
            d = 11.63 + 0.8128 * v
        elif p["ring_from"] == "diameter":
            d = v
        else:
            d = v / math.pi
        c = d * math.pi
        if not 12 <= d <= 25:
            raise err("OUT_OF_RANGE", "That ring size is outside the usual range (inside diameter 12 to 25 mm).")
        us = (d - 11.63) / 0.8128
        idx = round((c - 37.8) / 1.2827)
        uk = (chr(65 + idx) if 0 <= idx <= 25 else "-") + ("" if abs((c - 37.8) / 1.2827 - idx) < 0.25 else "½") if 0 <= idx <= 25 else "-"
        return rep(p, {"answer": f"US {round(us * 4) / 4:g} / UK {uk} / EU {round(c):d}", "usSize": round(us * 4) / 4, "ukSize": uk, "euSize": round(c), "circumferenceMm": _r(c, 1), "diameterMm": _r(d, 2), "note": "UK letters and half sizes are approximate. Measure at the end of the day, when fingers are largest, and allow for a wide band."}, limits)
    if m == "hat":
        if not 40 <= v <= 70:
            raise err("OUT_OF_RANGE", "Head circumference should be 40 to 70 cm.")
        us = v / 2.54 / math.pi
        frac = lambda x: f"{int(x)} {['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'][round((x - int(x)) * 8) % 8]}".strip() if round((x - int(x)) * 8) < 8 else f"{int(x) + 1}"
        return rep(p, {"answer": f"US {frac(us)}, EU {round(v)}", "headCm": v, "headInches": _r(v / 2.54, 1), "usSize": frac(us), "ukSize": frac(us - 1 / 8), "euSize": round(v), "sizeLabel": "XS" if v < 53 else "S" if v < 55 else "M" if v < 57 else "L" if v < 59 else "XL" if v < 61 else "XXL"}, limits)
    if m == "shoe":
        if not 8 <= v <= 36:
            raise err("OUT_OF_RANGE", "Foot length should be 8 to 36 cm.")
        inch = v / 2.54
        men = 3 * inch - 22
        return rep(p, {"answer": f"EU {_r((v + 1.5) * 1.5, 1):g}, US men {_r(men, 1):g}, US women {_r(men + 1.5, 1):g}, UK {_r(men - 1, 1):g}", "footLengthCm": v, "footLengthInches": _r(inch, 2), "euSize": _r((v + 1.5) * 1.5, 1), "usMen": _r(men, 1), "usWomen": _r(men + 1.5, 1), "ukSize": _r(men - 1, 1), "note": "Sizes differ by brand. Measure the longer foot and add about 1 cm of room. For children, check the brand chart."}, limits)
    if not 45 <= v <= 190:
        raise err("OUT_OF_RANGE", "Child height should be 45 to 190 cm.")
    pick = next(((h, e, u) for h, e, u in _KIDS if v <= h), _KIDS[-1])
    return rep(p, {"answer": f"Size {pick[0]} cm (EU) / {pick[2]} (US) for about {pick[1]}", "heightCm": v, "euSize": pick[0], "usSize": pick[2], "typicalAge": pick[1], "tip": "If your child is between sizes, buy the larger one. Check the brand's own chart."}, limits)
