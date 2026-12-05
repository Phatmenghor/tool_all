#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/font-typography-tools.json (22 tools, en + kh).

Font & Typography Tools: font pairing, specimens and glyph sheets, type scales, fluid clamp(), line height and measure, variable-font CSS, @font-face, system font stacks, Google Fonts snippets (text only),
text shadow / stroke, gradient text, OpenType features, unicode-range, font file inspection (metadata and license, metrics, Unicode coverage), conversion (TTF / OTF / WOFF), subsetting, Base64 data URIs,
readability and tracking maths. 14 tools take no file; 8 read one uploaded .ttf / .otf / .woff. Everything runs on the server with Python, fontTools and Pillow: no network, no AI.
Usage: python3 gen_font_catalog.py <destination.json>"""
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






FONT_FILES = ("Font file", [".ttf", ".otf", ".woff"], 1, 1)
GL = {
    "preview": "Pairings come from a curated built-in list of Google Fonts families, and nothing is loaded from the network. Calculators refuse numbers out of range with a clear message. Uploaded fonts must be .ttf, .otf or .woff (WOFF2 needs Brotli and is refused).",
    "css": "These tools only write text snippets and, for the text-shadow tool, an optional preview picture. Names and URLs are checked first: quotes, brackets and scripts are refused. Nothing is fetched from the network, including Google Fonts.",
    "files": "Reads one .ttf, .otf or .woff font (WOFF2 and font collections are not supported). The file is only parsed: nothing in it is run or installed. A renamed or damaged font is refused with INVALID_FONT. Check the font's license before you convert or subset it.",
    "math": "Pure calculators. Numbers must stay in range, colours must be HEX, rgb(), hsl() or a CSS name, and anything else is refused with a clear message. Formulas are shown in the result so you can check them.",
}
T = []


def add(slug, group, en, kh, den, dkh, options, limits=None, output="json", files=None):
    T.append({"slug": slug, "group": group, "en": en, "kh": kh, "den": den, "dkh": dkh, "options": options, "limits": limits, "output": output, "files": files})


def fcol(name, label, default, help=None):
    return text(name, label, default, default, default, help or "HEX (#RRGGBB), rgb(), hsl() or a CSS name such as black.")


DISPLAYS = [("swap", "swap (show text at once)"), ("block", "block"), ("fallback", "fallback"), ("optional", "optional"), ("auto", "auto")]
WEIGHTS = [(str(w), str(w)) for w in (100, 200, 300, 400, 500, 600, 700, 800, 900)]
RATIOS = [("minor-second", "Minor second (1.067)"), ("major-second", "Major second (1.125)"), ("minor-third", "Minor third (1.2)"), ("major-third", "Major third (1.25)"), ("perfect-fourth", "Perfect fourth (1.333)"),
          ("augmented-fourth", "Augmented fourth (1.414)"), ("perfect-fifth", "Perfect fifth (1.5)"), ("golden-ratio", "Golden ratio (1.618)"), ("octave", "Octave (2)"), ("custom", "Custom ratio")]
PRESET_NAMES = "latin, latin-ext, khmer, cyrillic, greek, vietnamese, thai, digits, basic-ascii"

# ============================================================================== 1. preview, testing and pairing (7)
add("font-pairing-recommender", "preview", "Font Pairing Recommender", "ឧបករណ៍ណែនាំការផ្គូផ្គងពុម្ពអក្សរ",
    "Get matching heading and body fonts from a curated Google Fonts list, by mood and use, with CSS and the link tags. Khmer pairings included.",
    "ទទួលបានពុម្ពអក្សរចំណងជើង និងអត្ថបទដែលសមគ្នាពីបញ្ជី Google Fonts តាមអារម្មណ៍ និងការប្រើប្រាស់ ជាមួយ CSS និងតំណ។ មានការផ្គូផ្គងអក្សរខ្មែរ។",
    [sel("mood", "Mood", "any", [("any", "Any")] + [(m, m.capitalize()) for m in ("modern", "classic", "elegant", "friendly", "playful", "bold", "technical")]),
     sel("use_case", "Use", "any", [("any", "Any")] + [(u, u.capitalize()) for u in ("blog", "saas", "app", "portfolio", "ecommerce", "news", "business", "docs", "education", "kids", "event", "sport")]),
     sel("language", "Language", "any", [("any", "Any"), ("latin", "English / Latin only"), ("khmer", "Khmer pairings only")]), num("count", "How many pairings", 5, 1, 12),
     sel("heading_weight", "Heading weight", "700", [(w, w) for w in ("400", "500", "600", "700", "800")]), sel("body_weight", "Body weight", "400", [(w, w) for w in ("300", "400", "500")])], GL["preview"])
add("font-specimen-waterfall-generator", "preview", "Font Specimen & Waterfall Generator", "ឧបករណ៍បង្កើតគំរូពុម្ពអក្សរ និងទំហំជាជណ្តើរ",
    "Upload a font and get a PNG waterfall: your sample text in many sizes, one under the other, so you can judge the font before you use it.",
    "ផ្ទុកឡើងពុម្ពអក្សរ ហើយទទួលបាន PNG ជាជណ្តើរ៖ អត្ថបទគំរូរបស់អ្នកក្នុងទំហំជាច្រើន ដាក់ជាជួរ ដើម្បីវិនិច្ឆ័យពុម្ពអក្សរមុនប្រើ។",
    [text("text", "Sample text", "The quick brown fox jumps over the lazy dog", "Type your own sample", "The quick brown fox jumps over the lazy dog", "Up to 120 characters."),
     text("sizes", "Sizes (px)", "12, 14, 16, 18, 24, 32, 48, 64", "12, 16, 24, 48", "12, 14, 16, 18, 24, 32, 48, 64", "Up to 14 sizes between 6 and 200."),
     fcol("text_color", "Text color", "#111111"), fcol("background", "Background color", "#FFFFFF"), boolean("show_labels", "Show the size above each line", True), num("width", "Picture width (px)", 1200, 400, 2400)],
    GL["files"], "png", FONT_FILES)
add("font-glyph-sheet-generator", "preview", "Font Glyph Sheet Generator", "ឧបករណ៍បង្កើតតារាងអក្សរក្នុងពុម្ពអក្សរ",
    "Upload a font and get a PNG grid of its characters with their Unicode codes, for the whole font or one range such as Khmer.",
    "ផ្ទុកឡើងពុម្ពអក្សរ ហើយទទួលបាន PNG តារាងអក្សររបស់វាជាមួយកូដ Unicode សម្រាប់ពុម្ពអក្សរទាំងមូល ឬជួរមួយដូចជាអក្សរខ្មែរ។",
    [text("range", "Unicode range (optional)", "", "U+1780-17FF", "U+0041-007A", "Leave empty to show everything. Example: U+1780-17FF for Khmer."), num("max_glyphs", "Glyphs per sheet", 240, 12, 600),
     num("start_at", "Start at glyph number", 1, 1, 100000, "Use this to see the next sheet."), num("columns", "Columns", 12, 4, 24), num("cell_size", "Cell size (px)", 72, 40, 140), boolean("show_codes", "Show the Unicode code under each glyph", True),
     fcol("text_color", "Text color", "#111111"), fcol("background", "Background color", "#FFFFFF")], GL["files"], "png", FONT_FILES)
add("typography-scale-generator", "preview", "Typography Scale Generator", "ឧបករណ៍បង្កើតមាត្រដ្ឋានទំហំអក្សរ",
    "Build a modular type scale (minor third, major third, perfect fourth, golden ratio and more) as a px / rem table, CSS variables, Tailwind config and SCSS.",
    "បង្កើតមាត្រដ្ឋានទំហំអក្សរជាប្រព័ន្ធ (minor third, major third, perfect fourth, golden ratio និងផ្សេងទៀត) ជាតារាង px / rem អថេរ CSS ការកំណត់ Tailwind និង SCSS។",
    [num("base", "Base size (px)", 16, 8, 48), sel("ratio", "Scale", "major-third", RATIOS), num("custom_ratio", "Custom ratio", 1.25, 1.01, 3, "Only used when the scale is Custom."), num("steps_up", "Steps up", 6, 0, 10),
     num("steps_down", "Steps down", 2, 0, 5), num("root", "Root font size (px)", 16, 8, 32, "Used to turn px into rem."), num("decimals", "Decimal places", 2, 0, 4), text("prefix", "Variable prefix", "text", "text", "text", "Letters, numbers and dashes.")], GL["math"])
add("fluid-typography-clamp-calculator", "preview", "Fluid Typography Clamp Calculator", "ឧបករណ៍គណនា clamp សម្រាប់អក្សរបត់បែន",
    "Make clamp(min, preferred, max) CSS so text grows smoothly between two screen widths, for as many sizes as you need.",
    "បង្កើត CSS clamp(min, preferred, max) ដើម្បីឱ្យអក្សរធំឡើងរលូនរវាងទទឹងអេក្រង់ពីរ សម្រាប់ទំហំច្រើនតាមត្រូវការ។",
    [area("sizes", "Sizes (one per line)", "name, smallest px, largest px", "body 16 20\nh1 32 56", "Write a name, then the smallest and largest size in px. Up to 12 lines."), num("min_viewport", "Smallest screen width (px)", 320, 200, 4000),
     num("max_viewport", "Largest screen width (px)", 1280, 300, 8000), num("root", "Root font size (px)", 16, 8, 32), sel("property", "CSS property", "font-size", [(p, p) for p in ("font-size", "line-height", "margin", "padding", "gap", "width")])], GL["math"])
add("line-height-measure-calculator", "preview", "Line Height & Measure Calculator", "ឧបករណ៍គណនាចន្លោះបន្ទាត់ និងប្រវែងបន្ទាត់",
    "Find the best line-height and line length (max-width in ch) for your text size, with a readability score and tips.",
    "រកចន្លោះបន្ទាត់ និងប្រវែងបន្ទាត់ (max-width ជា ch) ដែលល្អបំផុតសម្រាប់ទំហំអក្សររបស់អ្នក ជាមួយពិន្ទុនៃការអាន និងគន្លឹះ។",
    [num("font_size", "Font size (px)", 16, 8, 120), sel("content", "Text type", "body", [("body", "Body text"), ("heading", "Heading"), ("caption", "Caption")]), sel("family", "Font style", "sans", [("sans", "Sans-serif"), ("serif", "Serif"), ("mono", "Monospace")]),
     num("measure", "Line length (characters)", 66, 20, 120), num("line_height", "Your line height (0 = suggest one)", 0, 0, 4), num("column_width", "Your column width (px, 0 = not set)", 0, 0, 4000)], GL["math"])
add("variable-font-css-previewer", "preview", "Variable Font Axis & CSS Previewer", "ឧបករណ៍មើលអ័ក្ស និង CSS ពុម្ពអក្សរអថេរ",
    "Build font-variation-settings for wght, wdth, slnt, opsz, ital and custom axes, with the matching font-weight, font-stretch and @font-face ranges.",
    "បង្កើត font-variation-settings សម្រាប់អ័ក្ស wght, wdth, slnt, opsz, ital និងអ័ក្សផ្ទាល់ខ្លួន ជាមួយ font-weight, font-stretch និងជួរ @font-face ដែលត្រូវគ្នា។",
    [area("axes", "Axes (one per line)", "axis tag, then a number", "wght 650\nwdth 87.5\nslnt -8", "For example wght 650. Custom axes use 4 UPPERCASE letters, like GRAD.")], GL["math"])

# ============================================================================== 2. CSS and web fonts (7)
add("css-font-face-rule-generator", "css", "CSS @font-face Rule Generator", "ឧបករណ៍បង្កើតច្បាប់ CSS @font-face",
    "Write clean @font-face rules with the right formats, font-display, unicode-range and local() sources, plus the preload tags.",
    "សរសេរច្បាប់ @font-face ស្អាតៗជាមួយទ្រង់ទ្រាយត្រឹមត្រូវ font-display unicode-range និងប្រភព local() ព្រមទាំងស្លាក preload។",
    [text("family", "Font family name", "My Font", "My Font", "Inter", "Letters, numbers, spaces and dashes."),
     area("files", "Font files (one per line)", "weight style url", "400 /fonts/Inter-Regular.woff2\n400 /fonts/Inter-Regular.woff\n700 /fonts/Inter-Bold.woff2", "Write an optional weight (400, 700 or 100-900), an optional italic, then the URL ending in .woff2, .woff, .ttf or .otf."),
     sel("display", "font-display", "swap", DISPLAYS), sel("default_weight", "Weight when a line has none", "400", WEIGHTS), sel("default_style", "Style when a line has none", "normal", [("normal", "Normal"), ("italic", "Italic")]),
     text("unicode_range", "unicode-range (optional)", "", "U+0020-007E, U+00A0", "U+0020-007E", "For example U+0020-007E, U+00A0."), text("local_names", "local() names (optional)", "", "Inter, Inter Regular", "Inter", "Comma separated. Uses an installed copy first."),
     boolean("preload", "Write preload tags", True)], GL["css"])
add("system-font-stack-generator", "css", "System Font Stack Generator", "ឧបករណ៍បង្កើតបញ្ជីពុម្ពអក្សរប្រព័ន្ធ",
    "Get a modern system font-family stack (UI, sans, serif, mono, rounded, Khmer, CJK) as CSS, a CSS variable and Tailwind config.",
    "ទទួលបានបញ្ជី font-family របស់ប្រព័ន្ធទំនើប (UI, sans, serif, mono, rounded, ខ្មែរ, CJK) ជា CSS អថេរ CSS និងការកំណត់ Tailwind។",
    [sel("category", "Type of stack", "system-ui", [("system-ui", "Modern system UI"), ("sans-serif", "Classic sans-serif"), ("serif", "Transitional serif"), ("monospace", "Monospace (code)"), ("rounded", "Rounded sans"), ("humanist", "Humanist sans"),
                                                 ("geometric", "Geometric sans"), ("khmer", "Khmer (Cambodia)"), ("cjk", "Chinese, Japanese, Korean")]),
     text("custom_first", "Your own font first (optional)", "", "Inter", "Inter", "Added at the front of the stack."), boolean("add_khmer", "Add Khmer fallback fonts", False), boolean("emoji", "Add emoji fonts", False)], GL["css"])
add("google-fonts-import-snippet-generator", "css", "Google Fonts Import Snippet Generator", "ឧបករណ៍បង្កើតកូដនាំចូល Google Fonts",
    "Write the link tags, @import and next/font/google code for Google Fonts, without any network call. Weights, italics and variable ranges supported.",
    "សរសេរស្លាក link @import និងកូដ next/font/google សម្រាប់ Google Fonts ដោយមិនហៅបណ្តាញ។ គាំទ្រទម្ងន់ អក្សរទ្រេត និងជួរអថេរ។",
    [area("fonts", "Fonts (one per line)", "Family: weights", "Inter: 400,700\nPlayfair Display: 400,400i\nOpen Sans: 300..800", "Weights like 400,700. Add i for italic (400i). Use 300..800 for a variable range."), sel("display", "font-display", "swap", DISPLAYS),
     text("subsets", "Subsets", "latin", "latin, khmer", "latin", "Comma separated, for example latin, khmer.")], GL["css"])
add("css-text-shadow-stroke-generator", "css", "CSS Text Shadow & Stroke Generator", "ឧបករណ៍បង្កើតស្រមោល និងគ្រោងអក្សរ CSS",
    "Design layered text-shadow and -webkit-text-stroke with presets like neon and long shadow, and download a PNG preview or copy the CSS.",
    "រចនា text-shadow ច្រើនស្រទាប់ និង -webkit-text-stroke ជាមួយគំរូដូចជា neon និងស្រមោលវែង ហើយទាញយក PNG ឬចម្លង CSS។",
    [sel("preset", "Preset", "soft", [("soft", "Soft"), ("hard", "Hard"), ("long", "Long shadow"), ("neon", "Neon"), ("glow", "Glow"), ("emboss", "Emboss"), ("retro", "Retro"), ("outline", "Outline"), ("custom", "Custom layers")]),
     area("layers", "Custom layers (one per line)", "x y blur color", "2 2 4 #00000080\n0 0 12 #1E90FF", "Used only when the preset is Custom. Up to 10 layers."), fcol("text_color", "Text color", "#1E90FF"), fcol("background", "Preview background", "#FFFFFF"),
     num("stroke_width", "Stroke width (px)", 0, 0, 20), fcol("stroke_color", "Stroke color", "#000000"), num("font_size", "Preview font size (px)", 72, 16, 200), text("text", "Preview text", "Typography", "Typography", "Typography", "Up to 40 characters."),
     sel("format", "Result", "css", [("css", "CSS code"), ("png", "PNG preview")])], GL["css"], "json|png")
add("css-gradient-text-effects-generator", "css", "CSS Gradient Text & Typography Effects Generator", "ឧបករណ៍បង្កើតអក្សរជម្រាលពណ៌ និងបែបផែនអក្សរ CSS",
    "Make gradient text with background-clip, an optional animation, and tidy letter-spacing, kerning and line-height presets.",
    "បង្កើតអក្សរជម្រាលពណ៌ជាមួយ background-clip ចលនាតាមជម្រើស និងគំរូស្អាតៗសម្រាប់ letter-spacing kerning និង line-height។",
    [area("colors", "Gradient colors (2 to 6, one per line)", "One color per line", "#FF512F\n#DD2476", "HEX, rgb(), hsl() or a CSS name."), num("angle", "Angle (degrees)", 90, 0, 360),
     sel("typography", "Typography preset", "tight-headline", [("none", "None"), ("tight-headline", "Tight headline"), ("loose-caps", "Spaced capitals"), ("display", "Display"), ("body", "Comfortable body")]),
     boolean("animate", "Animate the gradient", False), text("text", "Sample text for the HTML", "Gradient text", "Gradient text", "Gradient text", "Up to 60 characters.")], GL["css"])
add("opentype-feature-settings-builder", "css", "OpenType Feature (font-feature-settings) Builder", "ឧបករណ៍បង្កើតលក្ខណៈពិសេស OpenType (font-feature-settings)",
    "Build font-feature-settings for liga, smcp, tnum, onum, frac, zero and ss01 to ss20, with the matching font-variant CSS and a table.",
    "បង្កើត font-feature-settings សម្រាប់ liga, smcp, tnum, onum, frac, zero និង ss01 ដល់ ss20 ជាមួយ font-variant CSS ដែលត្រូវគ្នា និងតារាង។",
    [area("features", "Features", "Tags like liga, smcp, tnum=1, ss01 off", "liga, smcp, tnum, onum, ss01 off", "Separate with commas or new lines. Add =0 or off to turn a feature off, or a number such as ss01=2.")], GL["css"])
add("font-unicode-range-generator", "css", "Font Unicode Range Generator", "ឧបករណ៍បង្កើតជួរ Unicode របស់ពុម្ពអក្សរ",
    "Turn your text or a preset (Latin, Khmer, Cyrillic, Greek and more) into a compact unicode-range for @font-face.",
    "បំលែងអត្ថបទរបស់អ្នក ឬគំរូ (Latin, ខ្មែរ, Cyrillic, Greek និងផ្សេងទៀត) ទៅជា unicode-range តូចសម្រាប់ @font-face។",
    [area("text", "Text to cover (optional)", "Paste the characters you use", "Hello ខ្មែរ", "Every different character becomes part of the range."), text("presets", "Presets (optional)", "khmer", PRESET_NAMES, "latin, khmer", "Comma separated: " + PRESET_NAMES + ".")], GL["css"])

# ============================================================================== 3. font file inspection and conversion (6)
add("font-metadata-license-inspector", "files", "Font Metadata & License Inspector", "ឧបករណ៍ពិនិត្យទិន្នន័យ និងអាជ្ញាប័ណ្ណពុម្ពអក្សរ",
    "Upload a TTF, OTF or WOFF and read its names, version, designer, license text, embedding permission, weights, axes and tables.",
    "ផ្ទុកឡើង TTF OTF ឬ WOFF ហើយអានឈ្មោះ កំណែ អ្នករចនា អត្ថបទអាជ្ញាប័ណ្ណ ការអនុញ្ញាតបង្កប់ ទម្ងន់ អ័ក្ស និងតារាងរបស់វា។",
    [], GL["files"], "json", FONT_FILES)
add("font-metrics-baseline-analyzer", "files", "Font Metrics & Baseline Analyzer", "ឧបករណ៍វិភាគរង្វាស់ និងបន្ទាត់មូលដ្ឋានពុម្ពអក្សរ",
    "Read unitsPerEm, ascender, descender, line gap, x-height, cap height and bounding box, with the CSS fallback overrides.",
    "អាន unitsPerEm ascender descender line gap x-height cap height និងប្រអប់ព័ទ្ធជុំវិញ ជាមួយការជំនួស fallback ក្នុង CSS។",
    [], GL["files"], "json", FONT_FILES)
add("font-glyph-unicode-coverage-checker", "files", "Font Glyph & Unicode Coverage Checker", "ឧបករណ៍ពិនិត្យការគ្របដណ្តប់អក្សរ និង Unicode",
    "Count a font's glyphs, see which Unicode blocks (Latin, Khmer, Cyrillic, CJK and more) it covers, and check that your own text is supported.",
    "រាប់អក្សររបស់ពុម្ពអក្សរ មើលប្លុក Unicode ដែលវាគ្របដណ្តប់ (Latin, ខ្មែរ, Cyrillic, CJK និងផ្សេងទៀត) និងពិនិត្យថាអត្ថបទរបស់អ្នកត្រូវបានគាំទ្រ។",
    [area("text", "Text to check (optional)", "Paste text, for example Khmer", "Hello សួស្តី", "Every different character is checked."), boolean("show_blocks", "Show the Unicode block table", True)], GL["files"], "json", FONT_FILES)
add("font-file-converter", "files", "Font File Converter", "ឧបករណ៍បំលែងឯកសារពុម្ពអក្សរ",
    "Convert a font between TTF, OTF and WOFF. WOFF wrapping keeps the outlines exactly; TTF and OTF convert the outlines.",
    "បំលែងពុម្ពអក្សររវាង TTF OTF និង WOFF។ ការរុំ WOFF រក្សាគ្រោងដដែល ហើយ TTF និង OTF បំលែងគ្រោង។",
    [sel("target", "Convert to", "woff", [("woff", "WOFF (web)"), ("ttf", "TTF (TrueType)"), ("otf", "OTF (OpenType CFF)")])], GL["files"], "ttf|otf|woff", FONT_FILES)
add("font-subsetter", "files", "Font Subsetter", "ឧបករណ៍កាត់បន្ថយពុម្ពអក្សរ (Subset)",
    "Keep only the characters you need from a font, by text, Unicode range or preset, and see the size before and after.",
    "រក្សាតែអក្សរដែលអ្នកត្រូវការពីពុម្ពអក្សរ តាមអត្ថបទ ជួរ Unicode ឬគំរូ ហើយមើលទំហំមុន និងក្រោយ។",
    [area("text", "Characters to keep (optional)", "Paste the text you use", "Hello World 0123456789", "Every different character is kept."), text("unicodes", "Unicode ranges (optional)", "", "U+0020-007E, U+1780-17FF", "U+0020-007E", "For example U+0020-007E, U+00A0."),
     text("presets", "Presets (optional)", "", PRESET_NAMES, "latin", "Comma separated: " + PRESET_NAMES + "."), boolean("keep_layout", "Keep all OpenType features (ligatures, marks)", True), boolean("keep_hinting", "Keep hinting instructions", False),
     sel("output", "Output format", "same", [("same", "Same as the upload"), ("woff", "WOFF")])], GL["files"], "ttf|otf|woff", FONT_FILES)
add("font-base64-data-uri-encoder", "files", "Font Base64 Data URI Encoder", "ឧបករណ៍បំលែងពុម្ពអក្សរទៅជា Base64 Data URI",
    "Embed a small font in your CSS: get a ready @font-face rule with a base64 data: URI, as a .css file.",
    "បង្កប់ពុម្ពអក្សរតូចក្នុង CSS របស់អ្នក៖ ទទួលបានច្បាប់ @font-face ជាមួយ data: URI ជា base64 ជាឯកសារ .css។",
    [text("family", "Font family name (optional)", "", "Leave empty to use the name inside the font", "My Font", "Letters, numbers, spaces and dashes."), num("weight", "Font weight", 400, 1, 1000), sel("style", "Font style", "normal", [("normal", "Normal"), ("italic", "Italic")]),
     sel("display", "font-display", "swap", DISPLAYS)], GL["files"] + " Fonts over 3 MB are refused: subset them first.", "css", FONT_FILES)

# ============================================================================== 4. readability and type maths (2)
add("font-size-contrast-readability-checker", "math", "Font Size & Contrast Readability Checker", "ឧបករណ៍ពិនិត្យទំហំអក្សរ និងកម្រិតពណ៌សម្រាប់ការអាន",
    "Check text color, background, size and weight against WCAG AA and AAA, including the large-text and bold thresholds.",
    "ពិនិត្យពណ៌អក្សរ ផ្ទៃខាងក្រោយ ទំហំ និងទម្ងន់ ធៀបនឹង WCAG AA និង AAA រួមទាំងកម្រិតអក្សរធំ និងអក្សរដិត។",
    [num("font_size", "Font size (px)", 16, 4, 300), num("weight", "Font weight", 400, 100, 900), fcol("text_color", "Text color", "#595959"), fcol("background", "Background color", "#FFFFFF")], GL["math"])
add("kerning-tracking-letter-spacing-calculator", "math", "Kerning & Tracking (Letter-Spacing) Calculator", "ឧបករណ៍គណនា Kerning និងគម្លាតអក្សរ (Letter-Spacing)",
    "Convert tracking between Adobe / Sketch units (1/1000 em), Figma percent, CSS em and px, with a table for common sizes.",
    "បំលែងគម្លាតអក្សររវាងឯកតា Adobe / Sketch (1/1000 em) ភាគរយ Figma em និង px របស់ CSS ជាមួយតារាងសម្រាប់ទំហំទូទៅ។",
    [sel("from", "Convert from", "tracking", [("tracking", "Tracking units (1/1000 em)"), ("em", "CSS em"), ("px", "Pixels"), ("percent", "Figma percent")]), num("font_size", "Font size (px)", 16, 1, 1000), num("value", "Value", 50, -1000, 1000)], GL["math"])

assert len(T) == 22 and len({t["slug"] for t in T}) == 22, len(T)
out = []
for i, t in enumerate(T, 1):
    f = t["files"]
    out.append({
        "code": f"font_{i:03d}", "slug": t["slug"], "categoryCode": "cat_font", "name": t["en"], "khName": t["kh"], "shortDescription": t["den"], "khShortDesc": t["dkh"],
        "limitations": t["limits"] or GL[t["group"]], "group": t["group"], "strategy": "SERVER_PYTHON", "engineCode": t["slug"], "status": "READY", "sortOrder": i,
        "definition": {"files": None if f is None else {"label": f[0], "accept": f[1], "min": f[2], "max": f[3]}, "options": t["options"], "output": t["output"]},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as fh:
    json.dump(out, fh, ensure_ascii=False, indent=2)
    fh.write("\n")
print("wrote", len(out), dest)
