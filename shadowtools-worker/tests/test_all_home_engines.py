"""Real-input tests for the 20 Household & Daily Life Tools."""
from __future__ import annotations

import json

import pytest

import xcat
from app.errors import ToolError
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("home")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json", r.mime
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)


def test_budget_50_30_20():
    d = jcall("household-50-30-20-budget-planner")
    n, w, s = d["categories"]
    assert n["actual"] == 780 and n["target"] == 750 and n["status"] == "over" and w["actual"] == 140 and w["target"] == 450 and s["actual"] == 150 and s["status"] == "short" and d["unallocated"] == 430
    fails("household-50-30-20-budget-planner", "INVALID_TYPE", expenses="Rent | 100 | luxury")
    fails("household-50-30-20-budget-planner", "INVALID_LINE", expenses="Rent only")


def test_settler():
    d = jcall("group-expense-debt-settler")
    bal = {b["person"]: b["balance"] for b in d["balances"]}
    assert bal == {"Alice": 25.0, "Bob": 10.0, "Carol": -35.0} and sum(bal.values()) == 0
    assert sorted((t["from"], t["to"], t["amount"]) for t in d["transfers"]) == [("Carol", "Alice", 25.0), ("Carol", "Bob", 10.0)]
    fails("group-expense-debt-settler", "UNKNOWN_PERSON", expenses="Zed | 10 | |")
    fails("group-expense-debt-settler", "INVALID_PEOPLE", people="Alice")


def test_electricity():
    d = jcall("multi-appliance-electricity-bill-estimator")
    assert d["kWhMonth"] == 381.9 and abs(d["billMonth"] - 52.785) < 0.01 and d["appliances"][0]["appliance"] == "Air conditioner" and len(d["tiers"]) == 3
    fails("multi-appliance-electricity-bill-estimator", "INVALID_TIERS", tiers="100 | 0.1\n50 | 0.2")
    fails("multi-appliance-electricity-bill-estimator", "INVALID_NUMBER", appliances="TV | abc | 4")


def test_water():
    d = jcall("water-usage-drip-leak-cost-calculator")
    assert abs(d["dripLitersPerMonth"] - 64.8) < 0.1 and abs(d["monthlyVolume"] - (6840 + 1285.7 + 257.1 + 8400 + 64.8)) < 1
    g = jcall("water-usage-drip-leak-cost-calculator", unit="gallons")
    assert abs(g["monthlyVolume"] - d["monthlyVolume"] * 0.264172) < 1


def test_ac_btu():
    d = jcall("ac-btu-room-cooling-calculator")
    assert d["recommendedBtuPerHour"] == 15000 and d["coolingKw"] == 4.4 and d["tons"] == 1.25 and d["roomAreaM2"] == 20.0
    assert jcall("ac-btu-room-cooling-calculator", sun="shaded", kitchen=True)["recommendedBtuPerHour"] != 15000


def test_solar():
    d = jcall("home-solar-backup-sizing-calculator")
    assert d["dailyWh"] == 4160 and d["totalPeakWatts"] == 450 and d["inverterWatts"] == 600 and d["batteryAh"] == 255 and d["solarKwp"] == 1.45
    fails("home-solar-backup-sizing-calculator", "INVALID_NUMBER", loads="Fan | 50 | 30")


def test_moving():
    d = jcall("moving-box-truck-volume-estimator")
    assert d["itemsVolumeM3"] == 13.0 and d["boxCount"] == 36 and d["totalWithMarginM3"] == 17.85 and d["suggestedTruck"] == "7.5 t truck"
    fails("moving-box-truck-volume-estimator", "UNKNOWN_ITEM", items="piano | 1")


def test_laundry():
    d = jcall("laundry-care-symbol-stain-guide")
    assert "salt" in d["steps"]
    assert "40 C" in jcall("laundry-care-symbol-stain-guide", mode="symbol", symbol="wash 40")["meaning"]
    assert len(jcall("laundry-care-symbol-stain-guide", mode="all_symbols")["symbols"]) == 20


def test_pet():
    d = jcall("pet-age-calorie-feeding-calculator")
    assert d["humanAgeYears"] == 39 and abs(d["rerKcal"] - 451) <= 1 and abs(d["derKcal"] - 722) <= 2 and abs(d["dailyGrams"] - 195) <= 2
    c = jcall("pet-age-calorie-feeding-calculator", species="cat", weight=4.0, age=2.0, kcal_per_100g=400)
    assert c["humanAgeYears"] == 24 and c["derKcal"] > 0
    assert jcall("pet-age-calorie-feeding-calculator", goal="lose")["derKcal"] < d["derKcal"]


def test_garden():
    d = jcall("garden-soil-mulch-plant-spacing-calculator")
    assert d["soilLiters"] == 1188.0 and d["soilBags"] == 30 and d["mulchLiters"] == 198.0 and d["totalPlants"] == 40
    assert jcall("garden-soil-mulch-plant-spacing-calculator", layout="staggered")["totalPlants"] >= 36


def test_ev_vs_gas():
    d = jcall("car-ev-vs-gas-cost-depreciation-calculator")
    assert d["cheaper"] == "Gas car" and abs(d["gasCar"]["totalCostOfOwnership"] - 20994.2) < 1 and abs(d["ev"]["totalCostOfOwnership"] - 22882.8) < 1 and d["breakEvenYearsOnPurchaseGap"] > 8
    assert jcall("car-ev-vs-gas-cost-depreciation-calculator", ev_buy=25000)["cheaper"] == "EV"


def test_packing():
    d = jcall("travel-packing-checklist-budget-pdf")
    assert d["perDayBudget"] == 120 and any("Passport" in c["items"] for c in d["checklist"]) and sum(b["percent"] for b in d["budgetSplit"]) == 100
    r = call("travel-packing-checklist-budget-pdf", output="pdf")
    assert r.data[:5] == b"%PDF-" and r.mime == "application/pdf"
    fails("travel-packing-checklist-budget-pdf", "UNKNOWN_ACTIVITY", activities="skydiving")


def test_subscriptions():
    d = jcall("subscription-tracker-annual-cost-auditor")
    assert abs(d["perYear"] - 1037.75) < 0.02 and d["biggestSpender"] == "Gym" and d["subscriptions"][0]["name"] == "Gym" and abs(d["perFiveYears"] - 5188.75) < 0.1
    fails("subscription-tracker-annual-cost-auditor", "INVALID_PERIOD", subs="X | 5 | daily")


def test_chores():
    d = jcall("roommate-chore-rotation-schedule-pdf")
    assert d["schedule"][0]["Kitchen"] == "Dara" and d["schedule"][1]["Kitchen"] == "Sokha" and all(t["turns"] == 8 for t in d["turnsPerPerson"]) and d["schedule"][1]["week"] == "Week 2"
    assert call("roommate-chore-rotation-schedule-pdf", output="pdf").data[:5] == b"%PDF-"
    fails("roommate-chore-rotation-schedule-pdf", "INVALID_PEOPLE", people="Solo")


def test_receipt_split():
    d = jcall("itemized-receipt-tax-tip-splitter")
    assert d["subtotal"] == 67.5 and d["tax"] == 5.4 and d["grandTotal"] == 83.02
    assert round(sum(r["total"] for r in d["perPerson"]), 2) == 83.02 and {r["person"]: r["items"] for r in d["perPerson"]} == {"Ann": 22.17, "Ben": 30.17, "Cy": 15.16}
    fails("itemized-receipt-tax-tip-splitter", "UNKNOWN_PERSON", items="Cake | 5 | Zed")


def test_emergency_fund():
    d = jcall("emergency-fund-runway-calculator")
    assert d["monthlyEssentials"] == 900 and d["targetAmount"] == 5400 and d["gap"] == 4200 and d["monthlySavingNeeded"] == 350 and d["monthsAtYourSavingRate"] == 28 and d["onTrackForGoal"] == "no"
    assert jcall("emergency-fund-runway-calculator", savings=9000.0)["goalReached"] == "yes"


def test_tire():
    d = jcall("tire-size-speedometer-error-calculator")
    assert d["originalTire"]["diameterMm"] == 631.9 and d["newTire"]["diameterMm"] == 634.3 and abs(d["diameterChangePct"] - 0.38) < 0.01 and abs(d["trueSpeedWhenShown"] - 100.4) < 0.1
    assert "LOW" in d["speedometerError"]
    fails("tire-size-speedometer-error-calculator", "INVALID_TIRE", new="abc")


def test_gift_budget():
    d = jcall("gift-event-budget-planner")
    assert d["totalBudget"] == 350 and d["totalSpent"] == 280 and d["totalRemaining"] == 70 and d["overBudgetItems"] == "Dad birthday"


def test_maintenance():
    d = jcall("home-maintenance-seasonal-checklist-pdf")
    assert len(d["checklist"]) == 4
    apt = jcall("home-maintenance-seasonal-checklist-pdf", home_type="apartment", garden=False, garage=False, season="Spring")
    assert "roof" not in apt["checklist"][0]["jobs"].lower()
    assert call("home-maintenance-seasonal-checklist-pdf", output="pdf").data[:5] == b"%PDF-"


def test_sizes():
    d = jcall("shoe-ring-clothing-gift-size-finder")
    assert d["usSize"] == 7 and d["euSize"] == 54 and "N" in d["ukSize"]
    h = jcall("shoe-ring-clothing-gift-size-finder", mode="hat", value=58.0)
    assert h["usSize"] == "7 1/4" and h["euSize"] == 58
    s = jcall("shoe-ring-clothing-gift-size-finder", mode="shoe", value=26.0)
    assert abs(s["euSize"] - 41.25) < 0.1 and abs(s["usMen"] - 8.7) < 0.05
    assert jcall("shoe-ring-clothing-gift-size-finder", mode="kids", value=110.0)["euSize"] == 110
    fails("shoe-ring-clothing-gift-size-finder", "OUT_OF_RANGE", mode="hat", value=5.0)


xcat.install(globals(), "home", "home", "cat_home", "household-daily-life-tools", 20, ("home_tools",), {})
