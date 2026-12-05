"""Real-input tests for the 16 Engineering & Science Tools: textbook known answers."""
from __future__ import annotations

import json
import math

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("sci")}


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


def test_ohms():
    d = jcall("ohms-law-electrical-power-calculator")
    assert d["resistanceOhm"] == "6" and d["powerW"] == "24"
    d = jcall("ohms-law-electrical-power-calculator", voltage=0.0, current=0.0, resistance=10.0, power=1000.0)
    near(d["voltageV"], 100.0)
    d = jcall("ohms-law-electrical-power-calculator", voltage=400.0, current=10.0, phase="three", pf=0.8)
    near(d["apparentPowerKva"], 6.928) ; near(d["realPowerKw"], 5.5426)
    d = jcall("ohms-law-electrical-power-calculator", voltage=230.0, current=10.0, phase="single", pf=0.8)
    near(d["realPowerKw"], 1.84)
    fails("ohms-law-electrical-power-calculator", "NEED_TWO_VALUES", resistance=5.0)


def test_resistor_codes():
    d = jcall("resistor-color-code-smd-decoder")
    near(d["ohms"], 1000.0); assert d["tolerancePercent"] == "5"
    d = jcall("resistor-color-code-smd-decoder", bands="yellow violet red gold")
    near(d["ohms"], 4700.0)
    d = jcall("resistor-color-code-smd-decoder", bands="brown black black brown brown")
    near(d["ohms"], 1000.0); assert d["tolerancePercent"] == "1"
    d = jcall("resistor-color-code-smd-decoder", bands="brown black black red brown red")
    assert d["tempcoPpmPerC"] == 50 and d["bandCount"] == 6
    d = jcall("resistor-color-code-smd-decoder", mode="value")
    assert d["bands"] == "yellow violet red gold"
    d = jcall("resistor-color-code-smd-decoder", mode="value", ohms=0.47, tolerance="10")
    assert d["bands"].startswith("yellow violet silver")
    for code, ohms in (("103", 10000), ("4R7", 4.7), ("R47", 0.47), ("1002", 10000), ("01C", 10000), ("68X", 49.9), ("1K5", 1500)):
        near(jcall("resistor-color-code-smd-decoder", mode="smd", smd=code)["ohms"], ohms, 0.001)
    fails("resistor-color-code-smd-decoder", "INVALID_COLOR", bands="brown pink red gold")
    fails("resistor-color-code-smd-decoder", "INVALID_SMD", mode="smd", smd="9Z9Z")


def test_led_divider():
    d = jcall("voltage-divider-led-resistor-calculator")
    near(d["exactResistorOhm"], 150.0); near(d["resistorPowerW"], 0.06); near(d["nearestE24AtOrAboveOhm"], 150.0)
    d = jcall("voltage-divider-led-resistor-calculator", vin=9.0, vf=3.2, ma=15.0)
    near(d["exactResistorOhm"], 386.67, 0.001); near(d["nearestE24AtOrAboveOhm"], 390.0)
    d = jcall("voltage-divider-led-resistor-calculator", mode="divider", vin=12.0, r1=10000.0, r2=5000.0)
    near(d["voutV"], 4.0)
    d = jcall("voltage-divider-led-resistor-calculator", mode="divider", vin=5.0, r1=10000.0, target=3.3)
    near(d["r2NeededForTargetOhm"], 19411.76, 0.001)
    fails("voltage-divider-led-resistor-calculator", "VOLTAGE_TOO_LOW", vin=1.5)


def test_filters():
    d = jcall("rc-rl-lc-filter-frequency-calculator")
    near(d["cutoffHz"], 1591.55, 0.001); near(d["timeConstantMs"], 0.1)
    d = jcall("rc-rl-lc-filter-frequency-calculator", type="lc", r=10.0, c=1.0, l=10.0)
    near(d["resonantHz"], 1591.55, 0.001); near(d["qFactorSeries"], 10.0)
    d = jcall("rc-rl-lc-filter-frequency-calculator", type="rl", r=100.0, l=10.0)
    near(d["cutoffHz"], 1591.55, 0.001)


def test_wire():
    from app.tools import sci_tools as s
    assert abs(s.awg_mm(12) - 2.0525) < 0.001 and abs(s.awg_area(10) - 5.2612) < 0.002
    d = jcall("wire-gauge-awg-voltage-drop-calculator")
    near(d["areaMm2"], 3.3088, 0.002); near(d["resistanceOhmPerKm"], 5.21, 0.01); near(d["voltageDropV"], 2.084, 0.01); assert d["typicalAmpacityA"] == 20
    d = jcall("wire-gauge-awg-voltage-drop-calculator", area=2.5)
    assert d["awg"] == 13
    d = jcall("wire-gauge-awg-voltage-drop-calculator", system="three", volts=400.0, current=10.0, length=100.0, awg=10)
    near(d["voltageDropV"], math.sqrt(3) * 10 * 1.724e-8 / (s.awg_area(10) * 1e-6) * 100, 0.001)


def test_battery_solar():
    d = jcall("battery-runtime-solar-sizing-calculator")
    near(d["batteryBankWh"], 2777.78, 0.001); near(d["batteryBankAh"], 231.48, 0.001); near(d["solarArrayWatts"], 555.56, 0.001); assert d["panelsNeeded"] == 2
    d = jcall("battery-runtime-solar-sizing-calculator", load_w=100.0)
    near(d["runtimeHoursAtLoad"], 2777.78 * 0.8 * 0.9 / 100, 0.001)


def test_series_parallel():
    near(jcall("capacitor-series-parallel-reactance-calculator")["equivalent"], 5.0)
    near(jcall("capacitor-series-parallel-reactance-calculator", mode="parallel")["equivalent"], 20.0)
    d = jcall("capacitor-series-parallel-reactance-calculator", values="1\n1000000", mode="series")
    near(d["capacitiveReactanceOhm"], 1 / (2 * math.pi * 1000 * float(d["equivalent"]) * 1e-6), 0.001)
    d = jcall("capacitor-series-parallel-reactance-calculator", kind="resistor", mode="parallel", values="100\n100")
    near(d["equivalent"], 50.0)
    d = jcall("capacitor-series-parallel-reactance-calculator", kind="inductor", mode="series", values="10\n20", freq=1000.0)
    near(d["equivalent"], 30.0); near(d["inductiveReactanceOhm"], 2 * math.pi * 1000 * 0.03, 0.001)
    fails("capacitor-series-parallel-reactance-calculator", "TOO_FEW_VALUES", values="5")
    fails("capacitor-series-parallel-reactance-calculator", "INVALID_NUMBER", values="5\nabc")


def test_kinematics():
    d = jcall("physics-kinematics-projectile-calculator")
    assert d["endSpeed"] == "30" and d["distanceM"] == "45"
    d = jcall("physics-kinematics-projectile-calculator", u="0", a="10", t="", v="30")
    assert d["timeS"] == "3" and d["distanceM"] == "45"
    d = jcall("physics-kinematics-projectile-calculator", u="10", v="20", t="", a="", s="75")
    near(d["timeS"], 5.0); near(d["acceleration"], 2.0)
    d = jcall("physics-kinematics-projectile-calculator", mode="projectile")
    near(d["rangeM"], 400 / 9.80665); near(d["maxHeightM"], 10.194, 0.001); near(d["flightTimeS"], 2.8845, 0.001)
    d = jcall("physics-kinematics-projectile-calculator", mode="projectile", speed=0.0, angle=0.0, height=20.0)
    near(d["flightTimeS"], math.sqrt(40 / 9.80665))
    fails("physics-kinematics-projectile-calculator", "NEED_THREE_VALUES", u="1", a="2", t="")
    fails("physics-kinematics-projectile-calculator", "INVALID_NUMBER", u="x")


def test_gas():
    d = jcall("ideal-gas-law-calculator")
    near(d["volumeL"], 22.414, 0.0005)
    d = jcall("ideal-gas-law-calculator", pressure="", volume="22.414", moles="1", temp="0", t_unit="C")
    near(d["pressureAtm"], 1.0, 0.0005)
    d = jcall("ideal-gas-law-calculator", pressure="101.325", p_unit="kPa", volume="22.414", moles="", temp="273.15")
    near(d["moles"], 1.0, 0.001)
    fails("ideal-gas-law-calculator", "LEAVE_ONE_EMPTY", volume="5")
    fails("ideal-gas-law-calculator", "INVALID_NUMBER", moles="-1", pressure="1", temp="", volume="1")


def test_molarity():
    near(jcall("chemistry-molarity-dilution-calculator")["molarityMolPerL"], 1.0, 0.001)
    d = jcall("chemistry-molarity-dilution-calculator", mode="mass", molarity="0.5", volume="2", mw="C6H12O6")
    near(d["gramsNeeded"], 180.156, 0.001)
    d = jcall("chemistry-molarity-dilution-calculator", mode="dilution")
    near(d["v1"], 10.0); near(d["solventToAdd"], 90.0)
    fails("chemistry-molarity-dilution-calculator", "NOT_A_DILUTION", mode="dilution", c1="1", c2="5", v1="", v2="10")
    fails("chemistry-molarity-dilution-calculator", "LEAVE_ONE_EMPTY", mode="dilution", v1="5")


def test_molar_mass():
    near(jcall("molar-mass-formula-parser", formula="H2O")["molarMassGramsPerMol"], 18.015, 0.0001)
    d = jcall("molar-mass-formula-parser")
    near(d["molarMassGramsPerMol"], 74.092, 0.0001); assert d["totalAtoms"] == 5
    near(jcall("molar-mass-formula-parser", formula="CuSO4·5H2O")["molarMassGramsPerMol"], 249.677, 0.0001)
    near(jcall("molar-mass-formula-parser", formula="CuSO4.5H2O")["molarMassGramsPerMol"], 249.677, 0.0001)
    near(jcall("molar-mass-formula-parser", formula="Fe2(SO4)3")["molarMassGramsPerMol"], 399.858, 0.0001)
    near(jcall("molar-mass-formula-parser", formula="K4[Fe(CN)6]")["molarMassGramsPerMol"], 368.344, 0.0001)
    d = jcall("molar-mass-formula-parser", formula="H2O", grams=18.015)
    near(d["molesFromGrams"], 1.0)
    comp = {r["element"]: float(r["percent by mass"]) for r in jcall("molar-mass-formula-parser", formula="H2O")["composition"]}
    near(comp["O"], 88.81, 0.001)
    fails("molar-mass-formula-parser", "UNKNOWN_ELEMENT", formula="Xx2")
    fails("molar-mass-formula-parser", "INVALID_FORMULA", formula="Ca(OH")
    fails("molar-mass-formula-parser", "INVALID_FORMULA", formula="H2O$")


def test_ph():
    d = jcall("ph-poh-buffer-henderson-calculator")
    near(d["pOH"], 11.0); near(d["hydrogenIonMolPerL"], 0.001); near(d["hydroxideIonMolPerL"], 1e-11, 0.001)
    near(jcall("ph-poh-buffer-henderson-calculator", mode="h", value="1e-7")["pH"], 7.0)
    near(jcall("ph-poh-buffer-henderson-calculator", mode="acid", value="0.01")["pH"], 2.0)
    near(jcall("ph-poh-buffer-henderson-calculator", mode="base", value="0.001")["pH"], 11.0)
    near(jcall("ph-poh-buffer-henderson-calculator", mode="buffer")["pH"], 4.76)
    near(jcall("ph-poh-buffer-henderson-calculator", mode="buffer", base_conc="1")["pH"], 5.76)
    near(jcall("ph-poh-buffer-henderson-calculator", mode="acid", value="1e-8")["pH"], 6.978, 0.001)
    fails("ph-poh-buffer-henderson-calculator", "INVALID_NUMBER", mode="h", value="-1")


def test_half_life():
    d = jcall("radioactive-half-life-decay-calculator")
    near(d["remaining"], 50.0); near(d["timeToReachTarget"].split()[0], 5730 * math.log2(10), 0.001)
    near(jcall("radioactive-half-life-decay-calculator", t=11460.0)["remaining"], 25.0)
    d = jcall("radioactive-half-life-decay-calculator", n0=1.0, t=0.0, half=1600.0, molar=226.0)
    near(d["initialActivityBq"], 3.66e10, 0.03); near(d["initialActivityCi"], 0.99, 0.03)
    near(jcall("radioactive-half-life-decay-calculator", half=8.0, unit="d", t=24.0)["remaining"], 12.5)


def test_gear():
    d = jcall("gear-ratio-pulley-rpm-torque-calculator")
    near(d["gearRatio"], 3.0); near(d["outputRpm"], 600.0); near(d["outputTorqueNm"], 30.0)
    near(jcall("gear-ratio-pulley-rpm-torque-calculator", eff=90.0)["outputTorqueNm"], 27.0)
    near(jcall("gear-ratio-pulley-rpm-torque-calculator", driver=100.0, driven=200.0, center=500.0)["openBeltLength"], 1476.24, 0.001)
    fails("gear-ratio-pulley-rpm-torque-calculator", "CENTRE_TOO_SMALL", driver=100.0, driven=300.0, center=50.0)


def test_reynolds():
    d = jcall("fluid-reynolds-pipe-flow-calculator")
    near(d["reynoldsNumber"], 1 * 998.2 * 0.05 / 1.002e-3, 0.001); assert d["regime"] == "turbulent"
    assert jcall("fluid-reynolds-pipe-flow-calculator", velocity=0.01)["regime"] == "laminar"
    assert jcall("fluid-reynolds-pipe-flow-calculator", velocity=0.07)["regime"] == "transitional"
    d = jcall("fluid-reynolds-pipe-flow-calculator", velocity=0.02, length=10.0)
    near(d["darcyFrictionFactor"], 64 / float(d["reynoldsNumber"]), 0.001)
    near(d["flowRateM3S"], 0.02 * math.pi * 0.05 ** 2 / 4, 0.001)
    d = jcall("fluid-reynolds-pipe-flow-calculator", fluid="custom", density=1000.0, viscosity=0.001, velocity=2.0, diameter=100.0)
    near(d["reynoldsNumber"], 200000.0)


def test_rf():
    d = jcall("decibel-rf-link-budget-calculator")
    near(d["fsplDb"], 100.04, 0.0005); near(d["transmitMilliwatts"], 100.0); near(d["receivedPowerDbm"], 20 + 3 + 3 - 100.04 - 2, 0.001)
    near(d["linkMarginDb"], 20 + 6 - 100.04 - 2 + 90, 0.001)
    assert d["linkStatus"] == "OK" or d["linkStatus"].startswith("marginal")
    near(jcall("decibel-rf-link-budget-calculator", dbm=0.0)["transmitMilliwatts"], 1.0)
    assert jcall("decibel-rf-link-budget-calculator", km=100.0)["linkStatus"].startswith("FAILS")


xcat.install(globals(), "sci", "sci", "cat_science", "engineering-science-tools", 20, ("sci_tools",), {})


# ------------------------------------------------------------------ top-up: tools 17-20
def test_transformer_ratio_and_currents():
    r = jcall("transformer-turns-ratio-calculator")
    assert abs(float(r["turnsRatio"]) - 230 / 12) < 1e-4 and r["type"] == "step-down" and r["secondaryTurnsRounded"] == 52 and abs(float(r["secondaryTurns"]) - 1000 * 12 / 230) < 1e-3
    assert abs(float(r["secondaryCurrentA"]) - 100 / 12) < 1e-4 and abs(float(r["primaryCurrentA"]) - 100 / 0.95 / 230) < 1e-4 and abs(float(r["lossesW"]) - (100 / 0.95 - 100)) < 1e-3
    up = jcall("transformer-turns-ratio-calculator", vp=12.0, vs=230.0, load_kind="amps", load=0.5)
    assert up["type"] == "step-up" and abs(float(up["outputVA"]) - 115) < 1e-6
    assert jcall("transformer-turns-ratio-calculator", vp=24.0, vs=24.0)["type"].startswith("isolation")


def test_power_factor_correction_known_answer():
    r = jcall("three-phase-power-factor-correction-calculator")
    qc = 100 * (0.75 - math.tan(math.acos(0.95)))
    assert abs(float(r["capacitorBankKvar"]) - qc) < 0.01 and abs(qc - 42.13) < 0.01
    c_delta = qc * 1000 / (3 * 2 * math.pi * 50 * 400 ** 2) * 1e6
    assert abs(float(r["capacitorPerPhaseDeltaMicroF"]) - c_delta) < 0.1 and abs(float(r["capacitorPerPhaseStarMicroF"]) - 3 * c_delta) < 0.3
    assert abs(float(r["lineCurrentBeforeA"]) - 100000 / (math.sqrt(3) * 400 * 0.8)) < 0.01 and r["kvaFreed"] == "19.7368" and r["currentReductionPercent"] == "15.8"
    fails("three-phase-power-factor-correction-calculator", "INVALID_TARGET", pf_now=0.9, pf_target=0.85)


def test_torque_power_rpm_round_trip():
    r = jcall("torque-horsepower-rpm-calculator")
    assert abs(float(r["powerKw"]) - 62.832) < 0.001 and abs(float(r["powerHp"]) - 84.26) < 0.01 and abs(float(r["powerPs"]) - 85.43) < 0.01
    t = jcall("torque-horsepower-rpm-calculator", solve="torque", power=62.832, power_unit="kw")
    assert abs(float(t["torqueNm"]) - 200) < 0.01 and abs(float(t["torqueLbFt"]) - 147.51) < 0.01
    s = jcall("torque-horsepower-rpm-calculator", solve="rpm", torque=200.0, power=62.832)
    assert abs(float(s["speedRpm"]) - 3000) < 0.5
    hp = jcall("torque-horsepower-rpm-calculator", torque=100.0, torque_unit="lbft", rpm=5252.0)
    assert abs(float(hp["powerHp"]) - 100) < 0.01


def test_stoichiometry_limiting_reactant():
    r = jcall("stoichiometry-limiting-reactant-calculator", actual=30.0, product="H2O")
    mh2, mo2, mw = 2 * 1.008, 2 * 15.999, 2 * 1.008 + 15.999
    mol = 4 / mh2 / 2
    assert r["limitingReactant"] == "H2" and abs(float(r["reactionExtentMol"]) - mol) < 1e-4
    assert abs(float(r["products"][0]["theoretical yield grams"]) - 2 * mol * mw) < 0.01
    left = {x["reactant"]: float(x["left over grams"]) for x in r["usedAndLeftOver"]}
    assert left["H2"] == 0.0 and abs(left["O2"] - (40 - mol * mo2)) < 0.01 and abs(float(r["percentYield"]) - 30 / (2 * mol * mw) * 100) < 0.01
    assert jcall("stoichiometry-limiting-reactant-calculator", amounts="H2 = 40\nO2 = 8")["limitingReactant"] == "O2"
    fails("stoichiometry-limiting-reactant-calculator", "UNBALANCED", equation="H2 + O2 -> H2O")
    fails("stoichiometry-limiting-reactant-calculator", "INVALID_EQUATION", equation="H2 + O2")
    fails("stoichiometry-limiting-reactant-calculator", "MISSING_AMOUNT", amounts="H2 = 4")
    fails("stoichiometry-limiting-reactant-calculator", "UNKNOWN_PRODUCT", actual=5.0, product="CO2")
    fails("stoichiometry-limiting-reactant-calculator", "UNKNOWN_ELEMENT", equation="2Xx + O2 -> 2XxO", amounts="Xx = 1\nO2 = 1")
