"""Real-input tests for the 12 Health & Fitness Tools: published-formula known answers."""
from __future__ import annotations

import json

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("hlth")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json"
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    import pytest
    from app.errors import ToolError
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)


def near(a, b, tol=0.005):
    assert abs(float(a) - b) <= tol * max(1, abs(b)), (a, b)


def test_macros():
    d = jcall("macro-nutrient-split-calculator")
    near(d["proteinG"], 150.0); near(d["carbsG"], 200.0); near(d["fatG"], 66.67, 0.001)
    cal = sum(float(r["calories"]) for r in d["macros"]); near(cal, 2000.0, 0.001)
    d = jcall("macro-nutrient-split-calculator", goal="cut", weight=80.0, meals=4)
    near(d["proteinG"], 200.0); near(d["proteinPerKg"], 2.5); assert d["macros"][0]["grams per meal"] == "50.0"


def test_running():
    d = jcall("running-pace-split-race-predictor")
    assert d["paceMinPerKm"] == "5:00" and d["paceMinPerMile"] == "8:03" and len(d["splits"]) == 5
    pred = {r["race"]: r["predicted time"] for r in d["racePredictions"]}
    assert pred["5K"] == "25:00" and pred["10K"] == "52:07" and pred["Marathon"].startswith("3:")
    d = jcall("running-pace-split-race-predictor", time="", pace="5:30", distance=10.0)
    assert d["totalTime"] == "55:00"
    d = jcall("running-pace-split-race-predictor", distance=1.0, unit="mi", time="8:00")
    assert d["paceMinPerMile"] == "8:00"
    fails("running-pace-split-race-predictor", "INVALID_TIME", time="abc")
    fails("running-pace-split-race-predictor", "UNREALISTIC", time="0:30")


def test_hr_zones():
    d = jcall("heart-rate-training-zones-calculator", formula="classic")
    assert d["maxHeartRate"] == 190 and d["zones"][1]["from bpm"] == 138 and d["zones"][1]["to bpm"] == 151 and d["zones"][4]["to bpm"] == 190
    assert jcall("heart-rate-training-zones-calculator")["maxHeartRate"] == 187
    assert jcall("heart-rate-training-zones-calculator", formula="custom", max_hr=200)["maxHeartRate"] == 200
    fails("heart-rate-training-zones-calculator", "INVALID_HEART_RATE", formula="custom", max_hr=100, resting=90)


def test_one_rep_max():
    d = jcall("one-rep-max-strength-calculator")
    near(d["epley"], 116.7, 0.001); near(d["brzycki"], 112.5, 0.001)
    assert d["trainingLoads"][0]["percent of 1RM"] == "95%"
    near(jcall("one-rep-max-strength-calculator", reps=1)["averageOneRepMax"], 100.0)


def test_hydration():
    d = jcall("daily-water-hydration-calculator")
    assert d["totalMl"] == 2850 and d["bottlesNeeded"] == 6 and d["totalFlOz"] == "96.4"
    assert jcall("daily-water-hydration-calculator", climate="hot")["totalMl"] == 3135
    assert len(d["schedule"]) == 6 and d["schedule"][0]["time"] == "07:30"
    fails("daily-water-hydration-calculator", "INVALID_TIME", wake="22:00", sleep="07:00")


def test_ibw():
    d = jcall("ideal-body-weight-lean-mass-calculator")
    devine = next(r for r in d["formulas"] if r["formula"] == "Devine")["ideal weight kg"]
    near(devine, 50 + 2.3 * (175 / 2.54 - 60), 0.001)
    near(d["leanBodyMassBoerKg"], 0.407 * 75 + 0.267 * 175 - 19.2, 0.001)
    f = jcall("ideal-body-weight-lean-mass-calculator", sex="female", height=160.0, weight=60.0)
    near(next(r for r in f["formulas"] if r["formula"] == "Robinson")["ideal weight kg"], 49 + 1.7 * (160 / 2.54 - 60), 0.001)


def test_whr():
    d = jcall("waist-to-hip-height-ratio-calculator")
    assert d["waistToHipRatio"] == "0.800" and d["whrCategory"] == "moderate risk" and d["whtrCategory"].startswith("healthy")
    assert jcall("waist-to-hip-height-ratio-calculator", waist=100.0, sex="male")["whrCategory"] == "high risk"


def test_vo2():
    near(jcall("vo2-max-fitness-estimator")["vo2MaxMlKgMin"], (2400 - 504.9) / 44.73, 0.001)
    d = jcall("vo2-max-fitness-estimator", method="hr")
    near(d["vo2MaxMlKgMin"], 48.5, 0.001)
    d = jcall("vo2-max-fitness-estimator", method="rockport")
    near(d["vo2MaxMlKgMin"], 132.853 - 0.0769 * 70 * 2.20462 - 0.3877 * 30 + 6.315 - 3.2649 * 14.5 - 0.1565 * 130, 0.001)
    assert 0 < float(jcall("vo2-max-fitness-estimator")["approxPercentile"]) < 100
    lo, hi = jcall("vo2-max-fitness-estimator", distance=1800.0), jcall("vo2-max-fitness-estimator", distance=3200.0)
    assert float(lo["approxPercentile"]) < float(hi["approxPercentile"])
    fails("vo2-max-fitness-estimator", "UNREALISTIC", distance=500.0)


def test_calories():
    d = jcall("calories-burned-activity-calculator")
    near(d["caloriesBurned"], 8.3 * 70 * 0.5, 0.002)
    near(jcall("calories-burned-activity-calculator", custom_met=4.0, minutes=60)["caloriesBurned"], 280.0)
    assert len(_META["calories-burned-activity-calculator"]["options"][0]["options"]) >= 30


def test_pregnancy():
    d = jcall("pregnancy-due-date-trimester-calculator")
    assert d["estimatedDueDate"] == "2026-10-08" and d["gestationalAge"] == "10 weeks 0 days" and d["trimester"] == "first trimester"
    d = jcall("pregnancy-due-date-trimester-calculator", method="conception", date="2026-01-15")
    assert d["estimatedDueDate"] == "2026-10-08"
    d = jcall("pregnancy-due-date-trimester-calculator", method="ivf", date="2026-01-20", embryo="5")
    assert d["estimatedDueDate"] == "2026-10-08"
    assert jcall("pregnancy-due-date-trimester-calculator", cycle=32)["estimatedDueDate"] == "2026-10-12"
    assert jcall("pregnancy-due-date-trimester-calculator", as_of="2026-09-01")["trimester"] == "third trimester"
    fails("pregnancy-due-date-trimester-calculator", "INVALID_DATE", date="soon")


def test_caffeine_sleep():
    d = jcall("sleep-debt-caffeine-half-life-calculator", intake="18:00 200")
    near(d["caffeineRemainingAtBedtimeMg"], 100.0, 0.001)
    d = jcall("sleep-debt-caffeine-half-life-calculator")
    assert d["sleepDebtHours"] == "8.00" and d["nightsEntered"] == 7
    near(d["caffeineBeforeBedtimeMg"], 270.0)
    d = jcall("sleep-debt-caffeine-half-life-calculator", intake="23:30 100")
    assert d["caffeineBeforeBedtimeMg"] == "0"
    fails("sleep-debt-caffeine-half-life-calculator", "INVALID_LINE", intake="coffee")


def test_bp():
    d = jcall("blood-pressure-map-pp-classifier")
    near(d["meanArterialPressure"], 90.0); assert d["pulsePressure"] == 42 and d["category"] == "Normal"
    for s, dia, c in ((125, 75, "Elevated"), (120, 80, "Hypertension stage 1"), (135, 70, "Hypertension stage 1"), (150, 85, "Hypertension stage 2"), (130, 95, "Hypertension stage 2"), (190, 100, "Hypertensive crisis")):
        assert jcall("blood-pressure-map-pp-classifier", systolic=s, diastolic=dia)["category"] == c
    fails("blood-pressure-map-pp-classifier", "INVALID_READING", systolic=80, diastolic=90)


def test_topup_tdee_protein():
    d = jcall("tdee-daily-calorie-goal-calculator")
    assert d["bmr"] == 1780 and d["tdee"] == 2759 and d["targetCalories"] == 2209
    d = jcall("tdee-daily-calorie-goal-calculator", sex="female", age=40, weight=50.0, height=150.0, goal="lose_half", activity="sedentary")
    assert d["belowSuggestedFloor"] == "yes" and "warning" in d
    d = jcall("protein-intake-goal-calculator", weight=70.0, profile="active")
    assert d["lowGrams"] == 84 and d["highGrams"] == 112 and d["middleGrams"] == 98


def test_topup_cycling_swim():
    d = jcall("cycling-power-watts-ftp-zones-calculator", watts=250.0, weight=70.0)
    z3 = d["zones"][2]
    assert z3["from watts"] == 190 and z3["to watts"] == 225
    near(d["wattsPerKg"], 3.57)
    d = jcall("cycling-power-watts-ftp-zones-calculator", source="test20", watts=300.0)
    assert d["ftpWatts"] == 285
    d = jcall("swim-pace-css-split-calculator")
    assert d["cssPacePer100m"].startswith("1:35") and abs(d["cssMetersPerSecond"] - 1.053) < 0.001
    fails("swim-pace-css-split-calculator", "INVALID_TIMES", t400="2:00", t200="2:50")


def test_topup_bac_bsa_steps():
    d = jcall("blood-alcohol-bac-estimator", drinks=4.0, weight=80.0, hours=2.0)
    near(d["peakBacPercent"], 0.1029, 0.01)
    near(d["estimatedBacPercent"], 0.0729, 0.01)
    assert d["overCommonLimit0_05"] == "yes" and d["overCommonLimit0_08"] == "no"
    assert jcall("blood-alcohol-bac-estimator", drinks=1.0, hours=10.0)["estimatedBacPercent"] == 0
    d = jcall("body-surface-area-bsa-calculator")
    assert d["mosteller"] == 2.0 and 1.95 < d["duBois"] < 2.1
    d = jcall("target-steps-distance-calories-converter", value=10000.0)
    near(d["distanceKm"], 7.2625, 0.001)
    d2 = jcall("target-steps-distance-calories-converter", **{"from": "km"}, value=7.2625)
    assert abs(d2["steps"] - 10000) <= 2


def test_topup_sleep():
    d = jcall("sleep-efficiency-schedule-analyzer", nights="Mon | 23:00 | 06:30 | 15 | 20")
    assert d["nightsTable"][0]["efficiency"] == "92.2%" and d["nightsTable"][0]["time in bed"] == "7h 30m"
    fails("sleep-efficiency-schedule-analyzer", "INVALID_TIME", nights="Mon | 25:00 | 06:30")
    fails("sleep-efficiency-schedule-analyzer", "INVALID_NUMBER", nights="Mon | 23:00 | 06:30 | 300 | 200")


xcat.install(globals(), "hlth", "hlth", "cat_health", "health-fitness-tools", 20, ("hlth_tools",), {})
