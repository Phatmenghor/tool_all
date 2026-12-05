"""Unit Conversion Tools, part 2 - mechanics, physics and engineering (9): pressure-converter, energy-work-converter, power-converter, force-converter,
torque-converter, density-converter, flow-rate-converter, frequency-converter, fuel-economy-converter. Standard library only (Decimal, exact definitions)."""
from __future__ import annotations

from decimal import Decimal

from . import unit_common as uc


@uc.engine
def pressure_converter(o, limits):
    return uc.linear("pressure-converter", o, limits, notes={"Pressure": "Values are absolute pressure. A gauge reading is the difference from the air around it (about 101.325 kPa at sea level)."})


@uc.engine
def energy_work_converter(o, limits):
    return uc.linear("energy-work-converter", o, limits, notes={"Energy": "Calories use the thermochemical definition (1 cal = 4.184 J); a food Calorie is a kilocalorie. BTU is the International Table BTU."})


@uc.engine
def power_converter(o, limits):
    return uc.linear("power-converter", o, limits, notes={"Power": "Mechanical horsepower is 745.7 W; metric horsepower (PS) is 735.49875 W."})


@uc.engine
def force_converter(o, limits):
    return uc.linear("force-converter", o, limits, notes={"Force": "Kilogram-force and pound-force use standard gravity (9.80665 m/s²)."})


@uc.engine
def torque_converter(o, limits):
    return uc.linear("torque-converter", o, limits)


@uc.engine
def density_converter(o, limits):
    return uc.linear("density-converter", o, limits, notes={"Density": "Water at about 4 °C is 1 g/cm³ = 1000 kg/m³ = 62.43 lb/ft³."})


@uc.engine
def flow_rate_converter(o, limits):
    return uc.linear("flow-rate-converter", o, limits)


def _frequency_extra(v, f, t, base, out, sig):
    if base > 0:
        return {"periodSeconds": uc.fmt(1 / base, sig), "wavelengthMetres": uc.fmt(uc.ev("299792458") / base, sig)}
    return {}


@uc.engine
def frequency_converter(o, limits):
    return uc.linear("frequency-converter", o, limits, extra=_frequency_extra,
                     notes={"Frequency": "Wavelength is for a wave travelling at the speed of light (radio, light); sound waves are much slower."})


def _fuel_extra(v, f, t, base, out, sig):
    return {"costNote": "Lower is better for L/100 km and gal/100 mi; higher is better for km/L and mpg."}


@uc.engine
def fuel_economy_converter(o, limits):
    return uc.linear("fuel-economy-converter", o, limits, extra=_fuel_extra,
                     notes={"Fuel economy": "US and UK (imperial) gallons are different sizes, so mpg (US) and mpg (UK) differ by about 20%."})
