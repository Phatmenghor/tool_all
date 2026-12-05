"""Real-input tests for the 12 Cooking & Recipe Tools: exact fractions and kitchen known answers."""
from __future__ import annotations

import json

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("cook")}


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


def test_scaler():
    d = jcall("recipe-serving-scaler")
    lines = d["scaledList"].splitlines()
    assert lines == ["2 1/4 cups flour", "3 eggs", "3/8 tsp salt", "1/2 cup sugar", "1 1/2 tbsp butter", "vanilla to taste"], lines
    d = jcall("recipe-serving-scaler", ingredients="1½ cups milk\n2-3 cloves garlic\n0.5 kg beef", from_servings=3.0, to_servings=2.0)
    assert d["scaledList"].splitlines() == ["1 cup milk", "1 1/3-2 cloves garlic", "1/3 kg beef"], d["scaledList"]
    d = jcall("recipe-serving-scaler", ingredients="1/3 cup sugar", from_servings=1.0, to_servings=2.0)
    assert d["scaledList"] == "2/3 cup sugar" and d["linesLeftAsIs"] == 0
    fails("recipe-serving-scaler", "EMPTY_INPUT", ingredients="  ")


def test_bakers():
    d = jcall("bakers-percentage-dough-calculator")
    near(d["waterGrams"], 700.0); near(d["totalDoughGrams"], 1730.0); assert d["ingredients"][2]["grams"] == "20.00"
    d = jcall("bakers-percentage-dough-calculator", basis="total", amount=1730.0)
    near(d["flourGrams"], 1000.0, 0.0005)
    d = jcall("bakers-percentage-dough-calculator", levain=20.0, hydration=70.0)
    near(d["totalHydrationPercent"], (700 + 100) / (1000 + 100) * 100, 0.002)


def test_pan():
    d = jcall("baking-pan-size-converter", to_shape="round", to_a=9.0)
    near(d["volumeRatio"], 1.0)
    d = jcall("baking-pan-size-converter")
    near(d["areaRatio"], 117 / 63.617, 0.001); near(d["volumeRatio"], 117 / 63.617, 0.001)
    assert "minutes" in d["ifSameBatterAmount"]
    d = jcall("baking-pan-size-converter", unit="cm", from_shape="square", from_a=20.0, to_shape="round", to_a=22.0, to_depth=5.08, from_depth=5.08)
    near(d["areaRatio"], (3.14159265 * 11 ** 2) / 400, 0.001)
    d = jcall("baking-pan-size-converter", to_shape="bundt", to_a=10.0)
    near(d["yourVolumeCups"], 10.0, 0.001)


def test_sourdough():
    d = jcall("sourdough-hydration-levain-calculator")
    near(d["trueHydrationPercent"], 400 / 550 * 100, 0.001); near(d["inoculationPercent"], 100 / 550 * 100, 0.001)
    d = jcall("sourdough-hydration-levain-calculator", target=75.0)
    near(d["waterToAddForTarget"], 0.75 * 550 - 50, 0.001)


def test_coffee():
    d = jcall("coffee-brew-ratio-calculator")
    assert d["waterMl"] == "320" and d["ratio"] == "1:16"
    d = jcall("coffee-brew-ratio-calculator", method="espresso", amount=18.0)
    assert d["waterMl"] == "36"
    d = jcall("coffee-brew-ratio-calculator", start="water", amount=500.0)
    near(d["coffeeGrams"], 31.25)
    assert jcall("coffee-brew-ratio-calculator", method="custom", ratio=17.0, amount=10.0)["waterMl"] == "170"


def test_pizza():
    d = jcall("pizza-dough-ball-calculator")
    near(d["flourGrams"], 1000 / (1 + 0.65 + 0.028 + 0.002), 0.001); near(d["totalDoughGrams"], 1000.0)
    tot = sum(float(r["grams"]) for r in d["ingredients"]); near(tot, 1000.0, 0.002)
    near(jcall("pizza-dough-ball-calculator", extra=10.0)["totalDoughGrams"], 1100.0)
    near(d["freshYeastGrams"], float(d["ingredients"][3]["grams"]) * 3, 0.02)


def test_roast():
    d = jcall("meat-roast-cooking-time-calculator", meat="chicken")
    assert d["cookingMinutes"] == 108 and d["targetInternalTempC"] == 74
    d = jcall("meat-roast-cooking-time-calculator")
    assert d["targetInternalTempC"] == 63 and d["cookingMinutes"] == 135
    hot = jcall("meat-roast-cooking-time-calculator", oven=200)["cookingMinutes"]; assert hot < 135
    assert jcall("meat-roast-cooking-time-calculator", doneness="rare")["targetInternalTempC"] == 52
    d = jcall("meat-roast-cooking-time-calculator", weight=4.4, unit="lb", meat="pork")
    near(d["weightKg"], 2.0, 0.005)


def test_brine():
    d = jcall("brine-cure-salt-ratio-calculator")
    near(d["saltGrams"], 50.0); near(d["finalSaltPercentOfSolution"], 50 / 1050 * 100, 0.002); near(d["saltTeaspoons"], 8.3, 0.01)
    d = jcall("brine-cure-salt-ratio-calculator", mode="dry", sugar=0.5)
    near(d["saltGrams"], 30.0); near(d["sugarGrams"], 10.0); near(d["saltPerKgOfMeat"], 15.0)


def test_substitutions():
    d = jcall("ingredient-substitution-finder")
    assert d["substitutes"][0]["substitute"] == "2 cups milk + 2 tbsp lemon juice or white vinegar (rest 5 minutes)", d["substitutes"][0]
    assert d["substitutes"][1]["substitute"].startswith("1 1/2 cups plain yogurt")
    d = jcall("ingredient-substitution-finder", ingredient="Egg (1 large)", amount=1.0)
    assert d["substitutes"][0]["substitute"] == "1 tbsp ground flax + 3 tbsp water (rest 5 minutes)"
    assert len(_META["ingredient-substitution-finder"]["options"][0]["options"]) >= 30


def test_cost():
    d = jcall("recipe-cost-per-serving-calculator")
    assert d["totalCost"] == "2.30" and d["costPerServing"] == "0.58"
    near(d["menuPriceAtTargetFoodCost"], 0.575 / 0.3, 0.003)
    assert jcall("recipe-cost-per-serving-calculator", lines="Cheese, 8.00, 1 kg, 1 lb", servings=1, extra=1.0)["totalCost"] == "4.63"
    fails("recipe-cost-per-serving-calculator", "UNIT_MISMATCH", lines="Flour, 2, 1 kg, 1 cup")
    fails("recipe-cost-per-serving-calculator", "INVALID_LINE", lines="Flour 2")
    fails("recipe-cost-per-serving-calculator", "INVALID_QUANTITY", lines="Flour, 2, kg, 1 kg")


def test_nutrition():
    d = jcall("food-nutrition-macro-per-serving-calculator")
    total = 165 * 2 + 130 * 3 + 88.4 + 40 * 0.5 * 0 + 80 * 0.5
    near(d["totalKcal"], total, 0.002)
    near(d["kcalPerServing"], total / 2, 0.002)
    d = jcall("food-nutrition-macro-per-serving-calculator", lines="Chicken breast, 200\nWhite rice cooked, 300", servings=2)
    near(d["kcalPerServing"], 360.0); near(d["proteinPerServingG"], 35.05, 0.002); near(d["carbsPerServingG"], 42.0)
    fails("food-nutrition-macro-per-serving-calculator", "UNKNOWN_FOOD", lines="dragonfruit smoothie, 100")


def test_oven():
    d = jcall("oven-convection-air-fryer-converter")
    assert d["newTemperature"] == 160 and d["newMinutes"] == 34
    d = jcall("oven-convection-air-fryer-converter", direction="conv-air")
    assert d["newTemperature"] == 160 and d["newMinutes"] == 32
    d = jcall("oven-convection-air-fryer-converter", direction="conv-fan", temp=350.0, unit="F")
    assert d["newTemperature"] == 325
    d = jcall("oven-convection-air-fryer-converter", direction="air-conv", temp=160.0, minutes=20)
    assert d["newTemperature"] == 180 and d["newMinutes"] == 25


def test_topup_yeast_fat_sugar():
    d = jcall("yeast-fresh-active-instant-converter")
    assert d["freshGrams"] == 30.0 and d["activeDryGrams"] == 12.0 and d["instantGrams"] == 10.0
    d = jcall("yeast-fresh-active-instant-converter", **{"from": "instant"}, grams=7.0)
    assert d["freshGrams"] == 21.0
    d = jcall("butter-oil-converter".replace("-converter", "-cup-stick-gram-converter"))
    assert abs(d["grams"] - 226.8) < 0.01 and d["sticks"] == 2.0 and d["tablespoons"] == 16.0
    d = jcall("butter-oil-cup-stick-gram-converter", unit="stick", amount=2.0)
    assert d["cups"] == 1.0
    d = jcall("sugar-sweetener-conversion-calculator")
    honey = [r for r in d["replacements"] if r["sweetener"] == "Honey"][0]
    assert honey["cups"] == 0.75 and d["sugarGrams"] == 200


def test_topup_pasta_cocktail():
    d = jcall("pasta-rice-dry-to-cooked-calculator")
    assert d["cookedGrams"] == 450 and d["servings"] == 2.4
    d = jcall("pasta-rice-dry-to-cooked-calculator", food="rice-white", mode="dry", value=4.0)
    assert d["dryGrams"] == 300 and d["cookedGrams"] == 900
    d = jcall("cocktail-batch-party-scaler")
    assert abs(d["liquidMlPerDrink"] - 3.5 * 29.5735) < 0.1
    assert d["ingredients"][0]["batch"] == "40 oz" and d["ingredients"][1]["batch"] == "15 oz"
    near(d["dilutionWaterMl"], 3.5 * 29.5735 * 0.25 * 20, 0.01)
    fails("cocktail-batch-party-scaler", "INVALID_LINE", recipe="a splash of gin")


def test_topup_cookers_thaw_list():
    d = jcall("pressure-cooker-slow-cooker-converter")
    assert d["slowCookerLowHours"] == 7 and d["slowCookerHighHours"] == 3.5 and d["pressureCookerMinutes"] == 20
    d = jcall("pressure-cooker-slow-cooker-converter", **{"from": "pressure"}, time=10.0)
    assert d["ovenOrStovetopMinutes"] == 30
    d = jcall("freezing-thawing-time-calculator")
    near(d["fridgeHours"], 19.8, 0.01)
    assert d["bestFreezerMonths"] == 12
    d = jcall("freezing-thawing-time-calculator", food="bread", kg=0.5)
    assert d["fridgeHours"] == 6.0
    d = jcall("meal-prep-grocery-list-aggregator")
    got = {r["item"]: r["total"] for r in d["items"]}
    assert got["rice"] == "3 cups" and got["chicken"] == "1.5 kg" and got["eggs"] == "9"
    fails("meal-prep-grocery-list-aggregator", "INVALID_LINE", items="some salt")


xcat.install(globals(), "cook", "cook", "cat_cooking", "cooking-recipe-tools", 20, ("cook_tools",), {})
