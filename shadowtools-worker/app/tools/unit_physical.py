"""Unit Conversion Tools, part 1 - core physical and geometric (7): length-distance-converter, weight-mass-converter, temperature-converter, area-converter,
volume-capacity-converter, speed-velocity-converter, angle-converter. Standard library only (Decimal, exact definitions)."""
from __future__ import annotations

from decimal import Decimal

from . import calc_common as cc
from . import unit_common as uc
from . import unit_data as D

_NOTES_SPEED = {"Speed": "Mach is shown at sea level and 15 °C (340.29 m/s); the real speed of sound changes with temperature and altitude."}


@uc.engine
def length_distance_converter(o, limits):
    return uc.linear("length-distance-converter", o, limits)


@uc.engine
def weight_mass_converter(o, limits):
    return uc.linear("weight-mass-converter", o, limits, notes={"Mass": "Mass is shown in avoirdupois units (1 lb = 0.45359237 kg); troy ounces and carats are for metals and gems."})


@uc.engine
def area_converter(o, limits):
    return uc.linear("area-converter", o, limits)


@uc.engine
def volume_capacity_converter(o, limits):
    return uc.linear("volume-capacity-converter", o, limits, notes={"Volume": "US and imperial (UK) pints, quarts and gallons are different sizes, so each is labelled."})


@uc.engine
def speed_velocity_converter(o, limits):
    return uc.linear("speed-velocity-converter", o, limits, notes=_NOTES_SPEED)


@uc.engine
def angle_converter(o, limits):
    return uc.linear("angle-converter", o, limits)


# ------------------------------------------------------------------------------------------------------------ temperature
_K = Decimal("273.15")
_TO_K = {"C": lambda v: v + _K, "F": lambda v: (v + Decimal("459.67")) * 5 / 9, "K": lambda v: v, "R": lambda v: v * 5 / 9, "Re": lambda v: v * 5 / 4 + _K}
_FROM_K = {"C": lambda k: k - _K, "F": lambda k: k * 9 / 5 - Decimal("459.67"), "K": lambda k: k, "R": lambda k: k * 9 / 5, "Re": lambda k: (k - _K) * 4 / 5}
_TO_K_TEXT = {"C": "K = °C + 273.15", "F": "K = (°F + 459.67) × 5/9", "K": "K = K", "R": "K = °R × 5/9", "Re": "K = °Ré × 5/4 + 273.15"}
_FROM_K_TEXT = {"C": "°C = K − 273.15", "F": "°F = K × 9/5 − 459.67", "K": "K = K", "R": "°R = K × 9/5", "Re": "°Ré = (K − 273.15) × 4/5"}
_PAIR_TEXT = {("C", "F"): "°F = °C × 9/5 + 32", ("F", "C"): "°C = (°F − 32) × 5/9", ("C", "K"): "K = °C + 273.15", ("K", "C"): "°C = K − 273.15",
              ("F", "K"): "K = (°F − 32) × 5/9 + 273.15", ("K", "F"): "°F = (K − 273.15) × 9/5 + 32"}
_LANDMARKS = (("Absolute zero", Decimal("-273.15")), ("Water freezes", Decimal(0)), ("Room temperature", Decimal(20)), ("Human body", Decimal("37")), ("Water boils (sea level)", Decimal(100)))


@uc.engine
def temperature_converter(o, limits):
    slug = "temperature-converter"
    sig = uc.digits(o)
    f, t = uc.unit_opts(o, slug)
    v = uc.num(o, "value", "the temperature")
    k = _TO_K[f.key](v)
    if k < 0:
        raise uc.err("BELOW_ABSOLUTE_ZERO", f"{uc.fmt(v, sig)} {f.symbol} is below absolute zero (0 K = −273.15 °C = −459.67 °F), which cannot exist.")
    out = _FROM_K[t.key](k)
    formula = _PAIR_TEXT.get((f.key, t.key)) or f"{_TO_K_TEXT[f.key]}, then {_FROM_K_TEXT[t.key]}"
    data = {"answer": f"{uc.fmt(out, sig)} {t.symbol}", "summary": f"{uc.fmt(v, sig)} {f.symbol} = {uc.fmt(out, sig)} {t.symbol}", "quantity": "Temperature", "value": uc.fmt(v, sig),
            "from": f.name, "to": t.name, "converted": uc.fmt(out, sig), "factor": "Temperature scales have different zero points, so one factor is not enough.", "formula": formula,
            "baseUnit": "kelvin (K)", "inBaseUnit": f"{uc.fmt(k, sig)} K"}
    if o.bool("all_units", True):
        data["allUnits"] = [{"unit": u.label, "symbol": u.symbol, "value": uc.fmt(_FROM_K[u.key](k), sig)} for u in uc.units(slug)]
        data["landmarks"] = [{"point": name, "celsius": uc.fmt(c), "fahrenheit": uc.fmt(_FROM_K["F"](_TO_K["C"](c))), "kelvin": uc.fmt(_TO_K["C"](c))} for name, c in _LANDMARKS]
    return cc.report(slug, data, limits)
