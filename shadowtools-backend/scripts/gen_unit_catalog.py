#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/unit-conversion-tools.json (28 tools, en + kh).

Unit Conversion Tools: core physical and geometric units (length, mass, temperature, area, volume, speed, angle), mechanics, physics and engineering (pressure, energy, power, force,
torque, density, flow rate, frequency, fuel economy), computing and print (data storage, transfer rates, CSS units, DPI / PPI) and electricity, light, sound, radiation and everyday
(electrical units, lux and nits, decibels, radiation dose, cooking, clothing and shoe sizes, paper sizes, SI prefixes). Everything runs on the server with the Python standard library
only (decimal, re): exact factors, no network, no AI, no files.
The unit lists are read from the worker's own table (shadowtools-worker/app/tools/unit_data.py), so the catalog and the engines can never disagree.
Usage: python3 gen_unit_catalog.py <destination.json>"""
import importlib.util
import json
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "shadowtools-worker" / "app" / "tools" / "unit_data.py"
_spec = importlib.util.spec_from_file_location("unit_data", DATA)
D = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(D)


def sel(name, label, default, choices, help=None):
    o = {"name": name, "label": label, "type": "select", "default": default, "options": [{"value": v, "label": l} for v, l in choices]}
    if help:
        o["help"] = help
    return o


def num(name, label, default, lo, hi, help=None):
    o = {"name": name, "label": label, "type": "number", "min": lo, "max": hi, "default": default}
    if help:
        o["help"] = help
    return o


def boolean(name, label, default=True, help=None):
    o = {"name": name, "label": label, "type": "boolean", "default": default}
    if help:
        o["help"] = help
    return o


def text(name, label, required=False, default=None, placeholder=None, example=None, help=None):
    o = {"name": name, "label": label, "type": "text", "required": required}
    if default is not None:
        o["default"] = default
    if placeholder:
        o["placeholder"] = placeholder
    if example is not None:
        o["example"] = example
    if help:
        o["help"] = help
    return o


def unit_choices(slug):
    q = D.U[slug]["quantities"]
    multi = len(q) > 1
    out = []
    for qty, spec in q.items():
        for row in spec["units"]:
            key, sym, label = row[0], row[1], row[2]
            name = f"{label} ({sym})" if sym and sym != label else label
            out.append((key, f"{qty} - {name}" if multi else name))
    return out


def value_opt(slug, label="Value", help=None, required=True):
    ex = D.U[slug]["example"]
    return text("value", label, required=required, placeholder=f"For example {ex}", example=str(ex),
                help=help or "A plain number such as 12.5, -3 or 1e6. Commas for thousands are fine.")


def standard(slug, label_from="Convert from", label_to="Convert to", value_label="Value", extra=None, value_help=None):
    d = D.U[slug]["default"]
    opts = [value_opt(slug, value_label, value_help), sel("from_unit", label_from, d[0], unit_choices(slug)), sel("to_unit", label_to, d[1], unit_choices(slug))]
    opts += extra or []
    opts += [num("digits", "Significant digits", 12, 3, 30, "How many meaningful digits to show in the answers."), boolean("all_units", "Show the value in every unit", True, "Adds a table with the same amount in all the units.")]
    return opts


GL = {
    "physical": "Converted with exact decimal maths and internationally defined factors (for example 1 in = 2.54 cm, 1 lb = 0.45359237 kg), so there are no rounding surprises. Numbers up to 1e60 are accepted; words, NaN and Infinity are refused. Answers show up to 12 significant digits (3 to 30 on request).",
    "engineering": "Converted with exact decimal maths using standard definitions (standard gravity 9.80665 m/s², 1 cal = 4.184 J, international BTU). Numbers up to 1e60 are accepted; words, NaN and Infinity are refused. These are conversions, not engineering safety checks: always follow your own standards for design work.",
    "digital": "Calculated with exact decimal maths, no AI and no network. Numbers up to 1e60 are accepted; words, NaN and Infinity are refused. Sizes and speeds must not be zero or negative where that makes no sense.",
    "everyday": "Calculated with exact decimal maths, no AI and no network. Numbers up to 1e60 are accepted; words, NaN and Infinity are refused. Different kinds of quantity are never mixed: a unit of the wrong kind is refused with a clear message.",
}
T = []


def add(slug, group, en, kh, den, dkh, options, limits=None):
    T.append({"slug": slug, "group": group, "en": en, "kh": kh, "den": den, "dkh": dkh, "options": options, "limits": limits})


# ===================================================================================================== 1. core physical and geometric (7)
add("length-distance-converter", "physical", "Length & Distance Converter", "ឧបករណ៍បំលែងប្រវែង និងចម្ងាយ",
    "Convert between metres, kilometres, miles, feet, inches, nautical miles and more, with exact factors and a table of every length unit at once.",
    "បំលែងរវាងម៉ែត្រ គីឡូម៉ែត្រ ម៉ាយល៍ ហ្វីត អ៊ីង ម៉ាយល៍សមុទ្រ និងច្រើនទៀត ដោយប្រើមេគុណដែលត្រឹមត្រូវ ព្រមទាំងបង្ហាញតារាងឯកតាប្រវែងទាំងអស់ក្នុងពេលតែមួយ។",
    standard("length-distance-converter", value_label="Length"), GL["physical"] + " A light year uses the exact 9,460,730,472,580,800 m; an astronomical unit uses the exact 149,597,870,700 m.")
add("weight-mass-converter", "physical", "Weight & Mass Converter", "ឧបករណ៍បំលែងទម្ងន់ និងម៉ាស",
    "Convert kilograms, grams, pounds, ounces, stones, tonnes and carats exactly (1 lb = 0.45359237 kg).",
    "បំលែងគីឡូក្រាម ក្រាម ផោន អោន ស្តូន តោន និងការ៉ាត់ ដោយភាពត្រឹមត្រូវ (1 ផោន = 0.45359237 គីឡូក្រាម)។",
    standard("weight-mass-converter", value_label="Weight or mass"), GL["physical"] + " Everyday weight and mass are treated as the same thing on Earth.")
add("temperature-converter", "physical", "Temperature Converter", "ឧបករណ៍បំលែងសីតុណ្ហភាព",
    "Convert Celsius, Fahrenheit, Kelvin, Rankine and Réaumur, with the formula shown. Temperatures below absolute zero are refused.",
    "បំលែងរវាងសែលស្យូស ហ្វារិនហៃ កែលវិន រ៉ានគីន និងរ៉េអូមឺរ ព្រមទាំងបង្ហាញរូបមន្ត។ សីតុណ្ហភាពក្រោមសូន្យដាច់ខាតនឹងត្រូវបដិសេធ។",
    standard("temperature-converter", value_label="Temperature"), GL["physical"] + " Anything below absolute zero (0 K, −273.15 °C, −459.67 °F) is refused with the code BELOW_ABSOLUTE_ZERO.")
add("area-converter", "physical", "Area Converter", "ឧបករណ៍បំលែងផ្ទៃក្រឡា",
    "Convert square metres, hectares, acres, square feet, square kilometres and square miles. Land and room sizes made simple.",
    "បំលែងម៉ែត្រការ៉េ ហិកតា អាក្រ ហ្វីតការ៉េ គីឡូម៉ែត្រការ៉េ និងម៉ាយល៍ការ៉េ។ ងាយស្រួលសម្រាប់វាស់ដី និងបន្ទប់។",
    standard("area-converter", value_label="Area"), GL["physical"] + " An area cannot be negative.")
add("volume-capacity-converter", "physical", "Volume & Capacity Converter", "ឧបករណ៍បំលែងមាឌ និងចំណុះ",
    "Convert litres, millilitres, cubic metres, US and UK gallons, quarts, pints, cups, cubic feet and oil barrels.",
    "បំលែងលីត្រ មីលីលីត្រ ម៉ែត្រគូប ហ្គាឡុងអាមេរិក និងអង់គ្លេស ក្វាត ផាញ់ កែវ ហ្វីតគូប និងបារ៉ែលប្រេង។",
    standard("volume-capacity-converter", value_label="Volume"), GL["physical"] + " US and imperial (UK) gallons, pints and fluid ounces are different sizes and are labelled separately. A volume cannot be negative.")
add("speed-velocity-converter", "physical", "Speed & Velocity Converter", "ឧបករណ៍បំលែងល្បឿន",
    "Convert km/h, mph, m/s, knots, feet per second and Mach for driving, flying, sailing and sport.",
    "បំលែងគីឡូម៉ែត្រក្នុងមួយម៉ោង ម៉ាយល៍ក្នុងមួយម៉ោង ម៉ែត្រក្នុងមួយវិនាទី ណុត និងម៉ាក់ សម្រាប់ការបើកបរ ការហោះហើរ ការជិះទូក និងកីឡា។",
    standard("speed-velocity-converter", value_label="Speed"), GL["physical"] + " Mach is shown at sea level and 15 °C (340.29 m/s); the real speed of sound changes with temperature and height.")
add("angle-converter", "physical", "Angle Converter", "ឧបករណ៍បំលែងមុំ",
    "Convert degrees, radians, gradians, arcminutes, arcseconds and full turns.",
    "បំលែងដឺក្រេ រ៉ាដ្យង់ ក្រាដ្យង់ នាទីមុំ វិនាទីមុំ និងរង្វិលពេញមួយជុំ។",
    standard("angle-converter", value_label="Angle"), GL["physical"] + " Radians use π to 50 digits.")

# ===================================================================================================== 2. mechanics, physics and engineering (9)
add("pressure-converter", "engineering", "Pressure Converter", "ឧបករណ៍បំលែងសម្ពាធ",
    "Convert pascals, bar, atmospheres, psi, mmHg, torr and more for tyres, weather and engineering.",
    "បំលែងប៉ាស្កាល់ បារ អាត់ម៉ូស្ហ្វែរ psi mmHg ទ័រ និងច្រើនទៀត សម្រាប់កង់ ធាតុអាកាស និងវិស្វកម្ម។",
    standard("pressure-converter", value_label="Pressure"), GL["engineering"] + " Values are absolute pressure; a gauge reading is measured from the air around it.")
add("energy-work-converter", "engineering", "Energy & Work Converter", "ឧបករណ៍បំលែងថាមពល និងការងារ",
    "Convert joules, calories, kilowatt-hours, BTU, electronvolts and foot-pounds of energy and work.",
    "បំលែងជូល កាឡូរី គីឡូវ៉ាត់ម៉ោង BTU អេឡិចត្រុងវ៉ុល និងហ្វីត-ផោន សម្រាប់ថាមពល និងការងារ។",
    standard("energy-work-converter", value_label="Energy"), GL["engineering"] + " A food Calorie is a kilocalorie (4,184 J).")
add("power-converter", "engineering", "Power Converter", "ឧបករណ៍បំលែងអានុភាព",
    "Convert watts, kilowatts, horsepower (mechanical and metric), BTU per hour and refrigeration tons.",
    "បំលែងវ៉ាត់ គីឡូវ៉ាត់ កម្លាំងសេះ (មេកានិច និងម៉ែត្រិក) BTU ក្នុងមួយម៉ោង និងតោនទូរទឹកកក។",
    standard("power-converter", value_label="Power"), GL["engineering"])
add("force-converter", "engineering", "Force Converter", "ឧបករណ៍បំលែងកម្លាំង",
    "Convert newtons, kilonewtons, kilogram-force, pound-force, dynes and kips.",
    "បំលែងញូតុន គីឡូញូតុន គីឡូក្រាម-កម្លាំង ផោន-កម្លាំង ឌីន និងគីប។",
    standard("force-converter", value_label="Force"), GL["engineering"])
add("torque-converter", "engineering", "Torque Converter", "ឧបករណ៍បំលែងកម្លាំងបង្វិល",
    "Convert newton-metres, pound-feet, kilogram-force metres and more for wheel nuts and engines.",
    "បំលែងញូតុន-ម៉ែត្រ ផោន-ហ្វីត គីឡូក្រាម-កម្លាំងម៉ែត្រ និងច្រើនទៀត សម្រាប់ការរឹតគ្រាប់ និងម៉ាស៊ីន។",
    standard("torque-converter", value_label="Torque"), GL["engineering"])
add("density-converter", "engineering", "Density Converter", "ឧបករណ៍បំលែងដង់ស៊ីតេ",
    "Convert kg/m³, g/cm³, g/mL, lb/ft³ and lb/gal for materials, liquids and cooking.",
    "បំលែង kg/m³ g/cm³ g/mL lb/ft³ និង lb/gal សម្រាប់វត្ថុធាតុ វត្ថុរាវ និងការធ្វើម្ហូប។",
    standard("density-converter", value_label="Density"), GL["engineering"] + " A density cannot be negative.")
add("flow-rate-converter", "engineering", "Flow Rate Converter", "ឧបករណ៍បំលែងអត្រាលំហូរ",
    "Convert L/min, m³/h, gallons per minute, CFM and more for pumps, pipes and airflow.",
    "បំលែង L/min m³/h ហ្គាឡុងក្នុងមួយនាទី CFM និងច្រើនទៀត សម្រាប់ម៉ាស៊ីនបូម បំពង់ និងលំហូរខ្យល់។",
    standard("flow-rate-converter", value_label="Flow rate"), GL["engineering"] + " A flow rate cannot be negative.")
add("frequency-converter", "engineering", "Frequency Converter", "ឧបករណ៍បំលែងប្រេកង់",
    "Convert Hz, kHz, MHz, GHz, rpm and radians per second, with the wave period and wavelength.",
    "បំលែង Hz kHz MHz GHz rpm និងរ៉ាដ្យង់ក្នុងមួយវិនាទី ព្រមទាំងបង្ហាញខួប និងប្រវែងរលក។",
    standard("frequency-converter", value_label="Frequency"), GL["engineering"] + " Wavelength is for light or radio waves travelling at the speed of light.")
add("fuel-economy-converter", "engineering", "Fuel Economy Converter", "ឧបករណ៍បំលែងការប្រើប្រាស់ឥន្ធនៈ",
    "Convert mpg (US and UK), L/100 km, km/L and miles per litre. Handles the reciprocal maths correctly.",
    "បំលែង mpg (អាមេរិក និងអង់គ្លេស) L/100 km km/L និងម៉ាយល៍ក្នុងមួយលីត្រ ដោយគណនាត្រឹមត្រូវសម្រាប់ឯកតាបញ្ច្រាស។",
    standard("fuel-economy-converter", value_label="Fuel economy", value_help="Must be greater than zero."), GL["engineering"] + " Fuel economy must be greater than zero, because L/100 km and mpg are reciprocals of each other.")

# ===================================================================================================== 3. computing, digital and print (4)
add("data-storage-converter", "digital", "Data Storage Converter", "ឧបករណ៍បំលែងទំហំទិន្នន័យ",
    "Convert bits, bytes, KB, MB, GB, TB and KiB, MiB, GiB, TiB. Keeps the decimal (1,000) and binary (1,024) standards apart.",
    "បំលែងប៊ីត បៃ KB MB GB TB និង KiB MiB GiB TiB ដោយញែកស្តង់ដារទសភាគ (1,000) និងគោលពីរ (1,024) ឱ្យច្បាស់។",
    standard("data-storage-converter", value_label="Data size"), GL["digital"] + " Decimal (SI) units use powers of 1,000 (1 GB = 1,000,000,000 bytes); binary (IEC) units use powers of 1,024 (1 GiB = 1,073,741,824 bytes). A size cannot be negative.")
add("data-transfer-rate-converter", "digital", "Data Transfer Rate Converter", "ឧបករណ៍បំលែងល្បឿនផ្ទេរទិន្នន័យ",
    "Convert Mbit/s, MB/s, Gbit/s and MiB/s, so internet speeds match download speeds.",
    "បំលែង Mbit/s MB/s Gbit/s និង MiB/s ដើម្បីឱ្យល្បឿនអ៊ីនធឺណិតត្រូវនឹងល្បឿនទាញយក។",
    standard("data-transfer-rate-converter", value_label="Transfer rate"), GL["digital"] + " 8 bits = 1 byte, so 100 Mbit/s is 12.5 MB/s. A rate cannot be negative.")
add("css-typography-unit-converter", "digital", "CSS & Typography Unit Converter", "ឧបករណ៍បំលែងឯកតា CSS និងអក្សរ",
    "Convert px, rem, em, pt, %, vw, vh, cm, mm and inches for web design, using your own base font size and screen size.",
    "បំលែង px rem em pt % vw vh cm mm និងអ៊ីង សម្រាប់ការរចនាវេប ដោយប្រើទំហំអក្សរមូលដ្ឋាន និងទំហំអេក្រង់ផ្ទាល់ខ្លួន។",
    standard("css-typography-unit-converter", value_label="Size", extra=[
        num("base_font_px", "Root font size (px, for rem)", 16, 1, 10000, "The font size of the html element. Browsers use 16 px by default."),
        num("parent_font_px", "Parent font size (px, for em and %)", 16, 1, 10000, "The font size of the element's parent."),
        num("viewport_width_px", "Viewport width (px)", 1920, 1, 100000, "The browser window width, used for vw, vmin and vmax."),
        num("viewport_height_px", "Viewport height (px)", 1080, 1, 100000, "The browser window height, used for vh, vmin and vmax.")]),
    GL["digital"] + " Font sizes and viewport sizes must be greater than zero. Absolute units follow the CSS standard (1 in = 96 px = 72 pt), so cm and mm on screen are not guaranteed to match a real ruler.")
add("resolution-dpi-ppi-converter", "digital", "Resolution DPI/PPI Converter", "ឧបករណ៍បំលែងភាពច្បាស់ DPI/PPI",
    "Convert pixels, inches and centimetres at any DPI, or work out a screen's pixel density (PPI) from its size.",
    "បំលែងភីកសែល អ៊ីង និងសង់ទីម៉ែត្រតាម DPI ណាមួយ ឬគណនាដង់ស៊ីតេភីកសែល (PPI) របស់អេក្រង់ពីទំហំរបស់វា។",
    [sel("mode", "What do you want to do?", "convert", [("convert", "Convert pixels, inches and cm at a DPI"), ("screen_ppi", "Find a screen's pixel density (PPI)")]),
     value_opt("resolution-dpi-ppi-converter", "Length (for the converter)", "Used when converting pixels, inches and cm. Not needed for the screen PPI calculation.", False),
     sel("from_unit", "Convert from", "px", unit_choices("resolution-dpi-ppi-converter")), sel("to_unit", "Convert to", "in", unit_choices("resolution-dpi-ppi-converter")),
     num("dpi", "Resolution (DPI or PPI)", 300, 1, 100000, "300 is sharp for print; 72 or 96 is typical for screens."),
     num("width_px", "Screen width (pixels)", 1920, 1, 100000, "Used only for the screen PPI calculation."), num("height_px", "Screen height (pixels)", 1080, 1, 100000, "Used only for the screen PPI calculation."),
     num("diagonal_in", "Screen diagonal (inches)", 24, 0.1, 1000, "Used only for the screen PPI calculation."),
     num("digits", "Significant digits", 12, 3, 30, "How many meaningful digits to show in the answers."), boolean("all_units", "Show the value in every unit", True)],
    GL["digital"] + " DPI, screen sizes and the diagonal must be greater than zero; a length cannot be negative.")

# ===================================================================================================== 4. electricity, light, sound, radiation and everyday (8)
add("electrical-unit-converter", "everyday", "Electrical Unit Converter", "ឧបករណ៍បំលែងឯកតាអគ្គិសនី",
    "Convert volts, amps, ohms, farads, henries, coulombs, mAh and siemens, including milli, micro and kilo units.",
    "បំលែងវ៉ុល អំពែរ អូម ហ្វារ៉ាដ អង់រី កូឡុំ mAh និងស៊ីម៉ិន រួមទាំងឯកតាមីលី មីក្រូ និងគីឡូ។",
    standard("electrical-unit-converter", "Convert from", "Convert to", "Value"), GL["everyday"] + " Pick two units of the same kind (for example volts and millivolts); volts cannot be converted into amps without Ohm's law.")
add("luminance-illuminance-converter", "everyday", "Luminance & Illuminance Converter", "ឧបករណ៍បំលែងពន្លឺភ្លឺ និងពន្លឺបំភ្លឺ",
    "Convert lux, foot-candles, nits (cd/m²), foot-lamberts and more for lighting and screens.",
    "បំលែងឡុច ហ្វីត-ខែនដល នីត (cd/m²) ហ្វីត-ឡាំប៊ឺត និងច្រើនទៀត សម្រាប់ការបំភ្លឺ និងអេក្រង់។",
    standard("luminance-illuminance-converter", value_label="Value"), GL["everyday"] + " Illuminance (lux, foot-candle) and luminance (nit, cd/m²) are different quantities and cannot be converted into each other.")
add("sound-decibel-converter", "everyday", "Sound & Decibel Converter", "ឧបករណ៍បំលែងសំឡេង និងដេស៊ីប៊ែល",
    "Convert sound level (dB SPL) to pressure and intensity, decibels to power and voltage ratios, and dBm to milliwatts.",
    "បំលែងកម្រិតសំឡេង (dB SPL) ទៅជាសម្ពាធ និងអាំងតង់ស៊ីតេ ដេស៊ីប៊ែលទៅជាសមាមាត្រថាមពល និងវ៉ុល និង dBm ទៅមីលីវ៉ាត់។",
    [sel("mode", "Conversion", "spl_to_pa", D.SOUND_MODES), value_opt("sound-decibel-converter", "Value", "The number to convert, in the unit on the left of the conversion you chose."),
     num("digits", "Significant digits", 12, 3, 30, "How many meaningful digits to show in the answers."), boolean("all_units", "Show typical sounds", True, "For sound levels, lists what common sounds measure.")],
    GL["everyday"] + " Decibel values must be between −400 and 400; ratios, pressures, intensities and powers must be greater than zero because a logarithm needs a positive number. Sound level uses the standard 20 µPa and 10⁻¹² W/m² references.")
add("radiation-dose-converter", "everyday", "Radiation Dose Converter", "ឧបករណ៍បំលែងកម្រិតវិទ្យុសកម្ម",
    "Convert grays, sieverts, rem, rad, becquerels, curies and roentgens, and keep different kinds of dose apart.",
    "បំលែងហ្គ្រេ ស៊ីវើត រ៉ែម រ៉ាត ប៊ិចកឺរែល គុយរី និងរ៉ុងហ្សិន ព្រមទាំងញែកប្រភេទកម្រិតវិទ្យុសកម្មផ្សេងៗគ្នាឱ្យច្បាស់។",
    standard("radiation-dose-converter", value_label="Value"),
    GL["everyday"] + " Only units of the same kind are converted: gray (absorbed dose), sievert (equivalent dose), becquerel (activity) and roentgen (exposure) need extra information to convert between kinds. For information only, not medical or safety advice.")
add("cooking-measurement-converter", "everyday", "Cooking Measurement Converter", "ឧបករណ៍បំលែងរង្វាស់ចម្អិនអាហារ",
    "Convert cups, spoons, millilitres, grams and ounces, change oven temperatures and gas marks, and turn cups of flour or sugar into grams.",
    "បំលែងកែវ ស្លាបព្រា មីលីលីត្រ ក្រាម និងអោន ប្តូរសីតុណ្ហភាពឡ និងកម្រិតហ្គាស ព្រមទាំងបំលែងកែវម្សៅ ឬស្ករទៅជាក្រាម។",
    standard("cooking-measurement-converter", value_label="Amount", extra=[
        sel("ingredient", "Ingredient (for cups to grams)", "none", [("none", "None - convert volume to volume or weight to weight")] + [(k, v[0]) for k, v in D.INGREDIENTS.items()],
            "Needed only when you convert between volume (cups, spoons, mL) and weight (grams, ounces).")]),
    GL["everyday"] + " Ingredient weights are typical averages (scooped and levelled) and vary 5-15% with packing and brand. Gas marks are fixed steps from 1/4 to 9, so other temperatures show the nearest gas mark.")
add("clothing-shoe-size-converter", "everyday", "Clothing & Shoe Size Converter", "ឧបករណ៍បំលែងទំហំសម្លៀកបំពាក់ និងស្បែកជើង",
    "Convert shoe sizes (US, UK, EU, foot length) and clothing sizes (US, UK, EU, XS to XXL). Sizes are approximate.",
    "បំលែងទំហំស្បែកជើង (US UK EU និងប្រវែងជើង) និងទំហំសម្លៀកបំពាក់ (US UK EU និង XS ដល់ XXL)។ ទំហំគឺប្រហាក់ប្រហែល។",
    [sel("category", "What are you sizing?", "mens-shoes", D.CLOTHING_TYPES), text("value", "Size", True, None, "For example 9 or M", "9", "A number such as 9 or 42.5, or a letter size (XS, S, M, L, XL, XXL) for clothing."),
     sel("from_system", "From system", "US", D.CLOTHING_SYSTEMS, "Foot length is for shoes only; letter sizes are for clothing only."), sel("to_system", "To system", "EU", D.CLOTHING_SYSTEMS),
     boolean("all_units", "Show every system", True)],
    GL["everyday"] + " Size charts differ between brands and countries, so these are close estimates, not guarantees. Foot length must be 8 to 40 cm; sizes must be greater than zero.")
add("paper-size-converter", "everyday", "Paper Size Converter", "ឧបករណ៍បំលែងទំហំក្រដាស",
    "See the exact size of A0 to A10, B, C and US paper (Letter, Legal, Tabloid) in mm, cm, inches, points and pixels, and compare two sizes.",
    "មើលទំហំពិតប្រាកដនៃក្រដាស A0 ដល់ A10 B C និងក្រដាសអាមេរិក (Letter, Legal, Tabloid) ជាមីលីម៉ែត្រ សង់ទីម៉ែត្រ អ៊ីង ពិន្ទុ និងភីកសែល ព្រមទាំងប្រៀបធៀបទំហំពីរ។",
    [sel("size", "Paper size", "a4", [(k, v[0]) for k, v in D.PAPER.items()]), sel("compare_to", "Compare with", "letter", [("none", "No comparison")] + [(k, v[0]) for k, v in D.PAPER.items()]),
     sel("unit", "Show the size in", "mm", D.PAPER_UNITS), sel("orientation", "Orientation", "portrait", [("portrait", "Portrait (tall)"), ("landscape", "Landscape (wide)")]),
     num("dpi", "Resolution for pixels (DPI)", 300, 1, 100000, "Used for the pixel size and when you pick pixels."), boolean("all_units", "List every paper size", True)],
    GL["everyday"] + " ISO sizes (A, B, C) and US sizes are exact standard sizes. DPI must be greater than zero.")
add("metric-si-prefix-converter", "everyday", "Metric & SI Prefix Converter", "ឧបករណ៍បំលែងបុព្វបទម៉ែត្រ និង SI",
    "Convert between SI prefixes from yotta (10²⁴) to yocto (10⁻²⁴), such as kilo to mega or micro to nano, with scientific notation.",
    "បំលែងរវាងបុព្វបទ SI ពី yotta (10²⁴) ដល់ yocto (10⁻²⁴) ដូចជា kilo ទៅ mega ឬ micro ទៅ nano ជាមួយនឹងសញ្ញាណវិទ្យាសាស្ត្រ។",
    standard("metric-si-prefix-converter", "Convert from prefix", "Convert to prefix", "Value"), GL["everyday"] + " Very small and very large answers are shown in scientific notation (for example 1e-9).")

assert len(T) == 28 and len({t["slug"] for t in T}) == 28 and {t["slug"] for t in T} == set(D.ALL_SLUGS), len(T)
out = []
for i, t in enumerate(T, 1):
    out.append({
        "code": f"unit_{i:03d}", "slug": t["slug"], "categoryCode": "cat_unit", "name": t["en"], "khName": t["kh"], "shortDescription": t["den"], "khShortDesc": t["dkh"],
        "limitations": t["limits"] or GL[t["group"]], "group": t["group"], "strategy": "SERVER_PYTHON", "engineCode": t["slug"], "status": "READY", "sortOrder": i,
        "definition": {"files": None, "options": t["options"], "output": "json"},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
