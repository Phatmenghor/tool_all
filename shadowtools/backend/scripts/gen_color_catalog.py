#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/color-tools.json (22 tools, en + kh).

Color Tools: palettes and accessibility (harmony, tints and shades, colour-vision simulation, readable text colour, CSS names, brand export, contrast matrix), mixing and adjustments (mixer and blend modes,
invert and complement, brightness and saturation, Kelvin, rgba flattening), gradients and swatches (CSS gradients, steps, mesh gradients, swatch cards, inspector) and colour spaces and print (OKLCH, Lab / LCH,
HSV, CMYK ink coverage, Delta E). Everything runs on the server with the Python standard library (plus Pillow for the PNG previews): no network, no AI, no files.
Usage: python3 gen_color_catalog.py <destination.json>"""
import json
import sys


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


def text(name, label, default=None, placeholder=None, example=None, help=None, required=False):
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


def area(name, label, placeholder, example, help=None):
    o = {"name": name, "label": label, "type": "textarea", "required": True, "placeholder": placeholder, "example": example}
    if help:
        o["help"] = help
    return o




def col(name="color", label="Color", example="#1E90FF", req=True, default=None, help=None):
    return text(name, label, default, "For example #1E90FF, rgb(30, 144, 255) or dodgerblue", example, help or "HEX (#RGB, #RRGGBB, #RRGGBBAA), rgb(), hsl(), oklch() or a CSS name such as dodgerblue.", req)


def colors_area(example, label="Colors (one per line)", help=None):
    return area("colors", label, "One colour per line, for example Brand blue, #1E90FF", example, help or "Write a colour, or a name and a colour such as Brand blue, #1E90FF.")


GL = {
    "palettes": "Calculated with published colour formulas (WCAG 2.x contrast, Machado 2009 colour-vision matrices, CIE Lab). Colours can be HEX (#RGB, #RRGGBB, #RRGGBBAA), rgb(), hsl(), oklch() or a CSS name; anything else is refused with INVALID_COLOR. Lists are limited (at most 50 lines, 12 colours for the contrast matrix, 24 for exports).",
    "mixing": "Calculated with standard colour maths in sRGB, linear light, OKLab, HSL or OKLCH. Colours can be HEX, rgb(), hsl(), oklch() or a CSS name; anything else is refused with INVALID_COLOR. Percentages, steps and Kelvin values must stay in range (Kelvin 1,000 to 40,000).",
    "gradients": "Gradients and swatches are built with the Python standard library and Pillow, with no network and no AI. Stops need 2 to 12 colours with positions from 0% to 100% going up. A PNG can have at most 1,000,000 pixels and 2,000 pixels on a side.",
    "spaces": "Converted with published formulas (CSS Color 4 Lab/LCH with D50 or D65, OKLab by Bjorn Ottosson, CIEDE2000). Colours outside the sRGB range are moved to the nearest sRGB colour and a note says so. CMYK here is the simple screen-to-print formula, not a printer profile.",
}
T = []


def add(slug, group, en, kh, den, dkh, options, limits=None, output="json"):
    T.append({"slug": slug, "group": group, "en": en, "kh": kh, "den": den, "dkh": dkh, "options": options, "limits": limits, "output": output})


SCHEMES = [("complementary", "Complementary (opposite)"), ("analogous", "Analogous (neighbours)"), ("triadic", "Triadic (3 colours)"), ("tetradic", "Tetradic (rectangle, 4 colours)"),
           ("square", "Square (4 colours)"), ("split-complementary", "Split-complementary"), ("monochromatic", "Monochromatic (same hue)")]
LEVELS = [("aa", "AA - normal text (4.5:1)"), ("aa-large", "AA - large text (3:1)"), ("aaa", "AAA - normal text (7:1)"), ("aaa-large", "AAA - large text (4.5:1)")]
SPACES = [("srgb", "sRGB (like most editors)"), ("linear", "Linear light (physically correct)"), ("oklab", "OKLab (looks smooth)"), ("hsl", "HSL (around the colour wheel)"), ("oklch", "OKLCH (around the colour wheel)")]
STOPS_EX = "#FF512F\n#DD2476 50%\n#1E90FF"
STOPS_AREA = lambda: area("stops", "Colors and positions (one per line)", "A colour, then an optional position, for example #FF0000 40%", STOPS_EX, "2 to 12 lines. A line like #FF0000 40% puts that colour at 40%. Lines without a position are spread evenly.")
SIZE = lambda w, h: [num("width", "Width (pixels)", w, 16, 2000, "Used for PNG. At most 1,000,000 pixels in total."), num("height", "Height (pixels)", h, 16, 2000)]

# ============================================================================== 1. palettes and accessibility (7)
add("color-harmony-generator", "palettes", "Color Harmony Generator", "ឧបករណ៍បង្កើតភាពចុះសម្រុងពណ៌",
    "Build complementary, analogous, triadic, tetradic, square, split-complementary and monochromatic palettes from one colour.",
    "បង្កើតក្រុមពណ៌បំពេញគ្នា ជិតគ្នា ត្រីអាដិក ត្រែត្រាឌិក ការ៉េ បំពេញបំបែក និងពណ៌តែមួយពីពណ៌មួយ។",
    [col(), sel("scheme", "Scheme", "triadic", SCHEMES), num("angle", "Spread for analogous (degrees)", 30, 5, 90, "Only used by the analogous scheme.")], GL["palettes"] + " Hue is rotated in HSL.")
add("tints-and-shades-generator", "palettes", "Tints & Shades Generator", "ឧបករណ៍បង្កើតពណ៌ស្រាល និងងងឹត",
    "Make lighter tints (mixed with white) and darker shades (mixed with black) of any colour, in as many steps as you like.",
    "បង្កើតពណ៌ស្រាល (លាយជាមួយពណ៌ស) និងពណ៌ងងឹត (លាយជាមួយពណ៌ខ្មៅ) នៃពណ៌ណាមួយ ក្នុងជំហានច្រើនតាមចិត្ត។",
    [col(), num("steps", "Steps on each side", 5, 1, 12), sel("mode", "Make", "both", [("both", "Tints and shades"), ("tints", "Tints only (lighter)"), ("shades", "Shades only (darker)")])], GL["palettes"])
add("color-blindness-simulator", "palettes", "Color Blindness Simulator", "ឧបករណ៍ក្លែងធ្វើការមិនស្គាល់ពណ៌",
    "See how a colour looks with protanopia, deuteranopia, tritanopia, weak-cone types and full colour blindness.",
    "មើលពណ៌មួយមើលទៅយ៉ាងណាសម្រាប់អ្នកពិបាកមើលពណ៌ក្រហម បៃតង ខៀវ ប្រភេទខ្សោយ និងអ្នកមិនឃើញពណ៌ទាំងស្រុង។",
    [col(), num("severity", "Strength for the weak types (%)", 60, 10, 100, "Used for protanomaly, deuteranomaly and tritanomaly.")], GL["palettes"] + " A simulation is a design guide, not a medical test.")
add("accessible-text-color-finder", "palettes", "Accessible Text Color Finder", "ឧបករណ៍រកពណ៌អក្សរដែលអានបាន",
    "Pick black or white text that is readable on any background, check it against WCAG AA and AAA, and fix your own text colour.",
    "ជ្រើសរើសអក្សរខ្មៅ ឬសដែលអានបានលើផ្ទៃពណ៌ណាមួយ ពិនិត្យតាម WCAG AA និង AAA និងកែពណ៌អក្សររបស់អ្នក។",
    [col("background", "Background color"), sel("level", "Target", "aa", LEVELS), col("text_color", "Your text color (optional)", "#7FB8FF", False, None, "If you give one, the tool suggests the closest readable version with the same hue.")], GL["palettes"])
add("css-named-color-lookup", "palettes", "CSS Named Color Lookup", "ឧបករណ៍ស្វែងរកឈ្មោះពណ៌ CSS",
    "Find the HEX of a CSS colour name, or the closest CSS names to any colour, among the 148 standard names.",
    "រក HEX នៃឈ្មោះពណ៌ CSS ឬឈ្មោះ CSS ជិតបំផុតនឹងពណ៌ណាមួយ ក្នុងចំណោមឈ្មោះស្តង់ដារ ១៤៨។",
    [text("query", "Name or color", None, "For example tomato or #FF6347", "tomato", "A CSS name such as tomato, or any colour to find the closest names."), num("matches", "Closest names to show", 5, 1, 20), boolean("list_all", "List all 148 names (leave the box above empty)", False)], GL["palettes"])
add("brand-palette-export-generator", "palettes", "Brand Palette Export Generator", "ឧបករណ៍នាំចេញក្រុមពណ៌ម៉ាក",
    "Turn a list of brand colours into CSS variables, SCSS, Tailwind config, design-token JSON or Android XML.",
    "បំលែងបញ្ជីពណ៌ម៉ាកទៅជាអថេរ CSS SCSS ការកំណត់ Tailwind JSON តូខឹនរចនា ឬ XML របស់ Android។",
    [colors_area("Brand blue, #1E90FF\nAccent, #FF6347\nDark, #1B1F3B"), sel("format", "Export as", "css", [("css", "CSS variables"), ("scss", "SCSS variables"), ("tailwind", "Tailwind config"), ("json", "Design tokens (JSON)"), ("android", "Android colors.xml")]),
     text("prefix", "Name prefix", "brand", "brand", None, "Letters, numbers and dashes.")], GL["palettes"] + " At most 24 colours.")
add("color-contrast-matrix-checker", "palettes", "Color Contrast Matrix Checker", "ឧបករណ៍ពិនិត្យតារាងកម្រិតពណ៌",
    "Check every text and background pair in a palette at once, with the WCAG contrast ratio and AA / AAA results.",
    "ពិនិត្យគូអក្សរ និងផ្ទៃខាងក្រោយទាំងអស់ក្នុងក្រុមពណ៌ក្នុងពេលតែមួយ ជាមួយសមាមាត្រកម្រិត WCAG និងលទ្ធផល AA / AAA។",
    [colors_area("#FFFFFF\n#1E90FF\n#111827\n#FFD700", "Colors (2 to 12, one per line)")], GL["palettes"])

# ============================================================================== 2. mixing and adjustments (5)
add("color-mixer-blender", "mixing", "Color Mixer & Blender", "ឧបករណ៍លាយ និងបញ្ចូលពណ៌",
    "Mix two colours in the amount you choose, or blend them with multiply, screen, overlay, darken, lighten and difference.",
    "លាយពណ៌ពីរតាមបរិមាណដែលអ្នកជ្រើស ឬបញ្ចូលវាដោយ multiply screen overlay darken lighten និង difference។",
    [col("color_a", "First color", "#FF0000"), col("color_b", "Second color", "#0000FF"), sel("mode", "Mode", "mix", [("mix", "Mix"), ("multiply", "Multiply"), ("screen", "Screen"), ("overlay", "Overlay"), ("darken", "Darken"), ("lighten", "Lighten"), ("difference", "Difference")]),
     sel("space", "Mix in", "srgb", SPACES, "Used by Mix mode."), num("amount", "Amount of the second color (%)", 50, 0, 100), num("steps", "Steps in the table", 5, 2, 25)], GL["mixing"])
add("color-inverter-complement", "mixing", "Color Inverter & Complement", "ឧបករណ៍ប្តូរពណ៌ត្រឡប់ និងពណ៌បំពេញ",
    "Invert a colour, find its complement, invert only the lightness, or turn it to grayscale.",
    "ប្តូរពណ៌ត្រឡប់ រកពណ៌បំពេញរបស់វា ប្តូរតែភាពភ្លឺត្រឡប់ ឬបំលែងទៅជាពណ៌ប្រផេះ។",
    [col()], GL["mixing"])
add("color-brightness-saturation-adjuster", "mixing", "Color Brightness & Saturation Adjuster", "ឧបករណ៍កែភាពភ្លឺ និងភាពឆ្អែតពណ៌",
    "Make a colour lighter or darker, more vivid or more muted, and shift its hue, with a before and after.",
    "ធ្វើឱ្យពណ៌ស្រាល ឬងងឹតជាង ច្បាស់ ឬស្រពិចស្រពិលជាង និងប្តូរទិសពណ៌ ជាមួយមុន និងក្រោយ។",
    [col(), num("brightness", "Brightness change (%)", 0, -100, 100), num("saturation", "Saturation change (%)", 0, -100, 100), num("hue_shift", "Hue shift (degrees)", 0, -180, 180)], GL["mixing"])
add("color-temperature-kelvin-converter", "mixing", "Color Temperature (Kelvin) Converter", "ឧបករណ៍បំលែងសីតុណ្ហភាពពណ៌ (ខែលវិន)",
    "Turn a Kelvin colour temperature into its colour, or estimate the Kelvin of a colour, with light-bulb references.",
    "បំលែងសីតុណ្ហភាពពណ៌ខែលវិនទៅជាពណ៌ ឬប៉ាន់ស្មានខែលវិនរបស់ពណ៌ ជាមួយឯកសារយោងអំពូលភ្លើង។",
    [sel("mode", "What do you want?", "kelvin_to_color", [("kelvin_to_color", "Kelvin to color"), ("color_to_kelvin", "Color to Kelvin")]), num("kelvin", "Kelvin (1,000 to 40,000)", 6500, 1000, 40000), col("color", "Color (for Color to Kelvin)", "#FFE4CE", False)],
    GL["mixing"] + " Kelvin must be from 1,000 to 40,000 (INVALID_RANGE otherwise).")
add("alpha-rgba-to-hex-flattener", "mixing", "Alpha (RGBA) to HEX Flattener", "ឧបករណ៍បំលែង RGBA ទៅជា HEX ពណ៌ពេញ",
    "Flatten a transparent colour (rgba or #RRGGBBAA) over a background into one solid HEX, and see its 8-digit HEX.",
    "ធ្វើឱ្យពណ៌ថ្លា (rgba ឬ #RRGGBBAA) លើផ្ទៃខាងក្រោយទៅជា HEX រឹងតែមួយ ហើយមើល HEX ៨ ខ្ទង់របស់វា។",
    [col("color", "Color with transparency", "rgba(255, 0, 0, 0.5)"), col("background", "Background color", "#FFFFFF", False, "#FFFFFF")], GL["mixing"])

# ============================================================================== 3. gradients and swatches (5)
add("css-gradient-generator", "gradients", "CSS Gradient Generator", "ឧបករណ៍បង្កើតជម្រាលពណ៌ CSS",
    "Build linear, radial and conic CSS gradients with exact stops, copy the CSS or download a PNG.",
    "បង្កើតជម្រាលពណ៌ CSS ជាបន្ទាត់ រង្វង់ និងកោណ ជាមួយចំណុចពណ៌ពិតប្រាកដ ចម្លង CSS ឬទាញយក PNG។",
    [STOPS_AREA(), sel("type", "Type", "linear", [("linear", "Linear"), ("radial", "Radial"), ("conic", "Conic")]), num("angle", "Angle (degrees)", 90, 0, 360, "Linear direction, or where a conic gradient starts."),
     sel("shape", "Radial shape", "ellipse", [("ellipse", "Ellipse"), ("circle", "Circle")]), boolean("repeating", "Repeating", False), sel("format", "Result", "css", [("css", "CSS code"), ("png", "PNG picture")]), *SIZE(800, 400)],
    GL["gradients"], "json|png")
add("gradient-midpoint-steps-generator", "gradients", "Gradient Midpoint & Steps Generator", "ឧបករណ៍បង្កើតចំណុចកណ្តាល និងជំហានជម្រាលពណ៌",
    "Get the exact colours between two or more colours in a number of equal steps, in the colour space you choose.",
    "ទទួលបានពណ៌ពិតប្រាកដរវាងពណ៌ពីរ ឬច្រើនក្នុងជំហានស្មើគ្នា ក្នុងលំហពណ៌ដែលអ្នកជ្រើស។",
    [colors_area("#FF0000\n#FFFF00\n#0000FF", "Colors (2 to 8, one per line)"), num("steps", "Number of colours", 7, 2, 100), sel("space", "Mix in", "oklab", SPACES)], GL["gradients"])
add("css-mesh-gradient-generator", "gradients", "CSS Mesh Gradient Generator", "ឧបករណ៍បង្កើតជម្រាលពណ៌បែបបណ្តាញ CSS",
    "Make soft mesh-style gradients from several colours, as ready-to-paste CSS or a PNG picture.",
    "បង្កើតជម្រាលពណ៌បែបបណ្តាញទន់ៗពីពណ៌ច្រើន ជា CSS ដែលអាចបិទភ្ជាប់បាន ឬរូបភាព PNG។",
    [colors_area("#FF9A9E\n#FAD0C4\n#A18CD1\n#FBC2EB", "Colors (2 to 8, one per line)"), sel("layout", "Layout", "scatter", [("scatter", "Scatter"), ("grid", "Grid"), ("diagonal", "Diagonal")]), text("layout_seed", "Layout seed", "shadow", "shadow", None, "The same seed always makes the same layout."),
     num("spread", "Spread (%)", 55, 20, 90), sel("format", "Result", "css", [("css", "CSS code"), ("png", "PNG picture")]), *SIZE(800, 500)], GL["gradients"], "json|png")
add("color-swatch-card-generator", "gradients", "Color Swatch Card Generator", "ឧបករណ៍បង្កើតកាតគំរូពណ៌",
    "Make a printable swatch card (PNG) of your colours with names and HEX codes, or get the swatches as a table.",
    "បង្កើតកាតគំរូពណ៌ (PNG) ដែលអាចបោះពុម្ពបាន ជាមួយឈ្មោះ និងកូដ HEX ឬទទួលបានគំរូជាតារាង។",
    [colors_area("Brand blue, #1E90FF\nAccent, #FF6347\nDark, #1B1F3B\nLight, #F5F7FA", "Colors (1 to 24, one per line)"), sel("format", "Result", "png", [("png", "PNG card"), ("table", "Table only")]),
     num("columns", "Columns", 4, 1, 8), num("tile_size", "Tile size (pixels)", 160, 60, 400), boolean("show_labels", "Show names and HEX codes", True)], GL["gradients"], "json|png")
add("color-picker-inspector", "gradients", "Color Picker & Inspector", "ឧបករណ៍ជ្រើសរើស និងពិនិត្យពណ៌",
    "Type any colour and see it as HEX, RGB, HSL, HSV, CMYK, Lab and OKLCH, its closest CSS name, and its best text colour.",
    "វាយពណ៌ណាមួយ ហើយមើលវាជា HEX RGB HSL HSV CMYK Lab និង OKLCH ឈ្មោះ CSS ជិតបំផុត និងពណ៌អក្សរល្អបំផុត។",
    [col()], GL["gradients"])

# ============================================================================== 4. colour spaces and print (5)
add("oklch-oklab-color-converter", "spaces", "OKLCH & OKLab Color Converter", "ឧបករណ៍បំលែងពណ៌ OKLCH និង OKLab",
    "Convert any colour to OKLCH and OKLab, or turn oklch() and oklab() values back to HEX, with the CSS ready to copy.",
    "បំលែងពណ៌ណាមួយទៅជា OKLCH និង OKLab ឬបំលែងតម្លៃ oklch() និង oklab() ត្រឡប់ទៅជា HEX ជាមួយ CSS ដែលអាចចម្លងបាន។",
    [col("color", "Color", "oklch(0.7 0.15 150)", True, None, "Any colour, including oklch(0.7 0.15 150) or oklab(0.7 -0.1 0.05)."), num("digits", "Decimal places", 4, 1, 8)], GL["spaces"])
add("lab-lch-color-converter", "spaces", "Lab & LCH Color Converter", "ឧបករណ៍បំលែងពណ៌ Lab និង LCH",
    "Convert any colour to CIE Lab and LCH (D50 like CSS, or D65), or turn lab() and lch() values back to HEX.",
    "បំលែងពណ៌ណាមួយទៅជា CIE Lab និង LCH (D50 ដូច CSS ឬ D65) ឬបំលែងតម្លៃ lab() និង lch() ត្រឡប់ទៅជា HEX។",
    [col("color", "Color", "lab(54.29 80.8 69.89)", True, None, "Any colour, including lab(54.29 80.8 69.89) or lch(54 105 40)."), sel("white_point", "White point", "d50", [("d50", "D50 (CSS lab and lch)"), ("d65", "D65 (most online calculators)")]), num("digits", "Decimal places", 2, 0, 6)], GL["spaces"])
add("hsv-hsb-color-converter", "spaces", "HSV & HSB Color Converter", "ឧបករណ៍បំលែងពណ៌ HSV និង HSB",
    "Convert any colour to HSV / HSB, HSL and HWB, or turn hsv() and hsb() values to HEX.",
    "បំលែងពណ៌ណាមួយទៅជា HSV / HSB HSL និង HWB ឬបំលែងតម្លៃ hsv() និង hsb() ទៅជា HEX។",
    [col("color", "Color", "hsv(210, 88%, 100%)")], GL["spaces"])
add("cmyk-ink-coverage-calculator", "spaces", "CMYK Ink Coverage Calculator", "ឧបករណ៍គណនាការគ្របដណ្តប់ទឹកថ្នាំ CMYK",
    "Convert a colour to CMYK and check the total ink coverage against your printer's limit.",
    "បំលែងពណ៌ទៅជា CMYK ហើយពិនិត្យការគ្របដណ្តប់ទឹកថ្នាំសរុបធៀបនឹងកម្រិតកំណត់របស់ម៉ាស៊ីនបោះពុម្ព។",
    [col(), num("max_coverage", "Ink limit (%)", 300, 100, 400, "Ask your printer. Coated paper is often 300%, newsprint about 240%.")], GL["spaces"])
add("color-difference-delta-e-calculator", "spaces", "Color Difference (Delta E) Calculator", "ឧបករណ៍គណនាភាពខុសគ្នាពណ៌ (Delta E)",
    "Measure how different two colours look with CIE76, CIE94 and CIEDE2000, and what the number means.",
    "វាស់ថាពណ៌ពីរមើលទៅខុសគ្នាប៉ុណ្ណា ដោយ CIE76 CIE94 និង CIEDE2000 និងអត្ថន័យនៃលេខ។",
    [col("color_a", "First color", "#FF0000"), col("color_b", "Second color", "#FF3B30"), sel("formula", "Main formula", "ciede2000", [("ciede2000", "CIEDE2000 (best)"), ("cie94", "CIE94"), ("cie76", "CIE76")])], GL["spaces"])

assert len(T) == 22 and len({t["slug"] for t in T}) == 22, len(T)
out = []
for i, t in enumerate(T, 1):
    out.append({
        "code": f"color_{i:03d}", "slug": t["slug"], "categoryCode": "cat_color", "name": t["en"], "khName": t["kh"], "shortDescription": t["den"], "khShortDesc": t["dkh"],
        "limitations": t["limits"] or GL[t["group"]], "group": t["group"], "strategy": "SERVER_PYTHON", "engineCode": t["slug"], "status": "READY", "sortOrder": i,
        "definition": {"files": None, "options": t["options"], "output": t["output"]},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
