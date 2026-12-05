"""Font & Typography Tools - group "CSS & web fonts" (7 tools): css-font-face-rule-generator, system-font-stack-generator, google-fonts-import-snippet-generator,
css-text-shadow-stroke-generator, css-gradient-text-effects-generator, opentype-feature-settings-builder, font-unicode-range-generator.

These tools only WRITE text (CSS / HTML / JS snippets) and optionally draw a preview picture. Nothing is fetched from the network: the Google Fonts links are
plain text for you to paste. Every name and URL that ends up inside a snippet is validated first, so a snippet can never carry a quote, a bracket or a script."""
from __future__ import annotations

import re

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

from . import file_common as fc
from .font_common import (
    MAX_PIXELS, choice, css_family, engine, err, family_name, flag, fval, hex_of, ival, lines_in, parse_color, pretty, report, text,
)

# ---------------------------------------------------------------------------------------------------------------------------- @font-face
FORMATS = {".woff2": ("woff2", "font/woff2", 0), ".woff": ("woff", "font/woff", 1), ".ttf": ("truetype", "font/ttf", 2), ".otf": ("opentype", "font/otf", 3)}
DISPLAYS = ["swap", "block", "fallback", "optional", "auto"]
_URL_BAD = re.compile(r"[\s\x00-\x1f\x7f\"'`()<>\\{};,]")
_WEIGHT = re.compile(r"^(?:\d{1,4}(?:[-.]{1,2}\d{1,4})?|normal|bold)$", re.I)


def check_url(u: str) -> tuple[str, str]:
    if not u or len(u) > 500 or _URL_BAD.search(u):
        raise err("INVALID_URL", "A font URL cannot contain spaces, quotes, brackets, commas or semicolons.")
    low = u.lower()
    if re.match(r"^[a-z][a-z0-9+.-]*:", low) and not low.startswith(("https://", "http://")):
        raise err("INVALID_URL", "Only https:// (or http://) addresses and relative paths such as /fonts/Inter.woff2 are allowed in a font URL.")
    if low.startswith("//"):
        raise err("INVALID_URL", "Start the URL with https:// or with a single / for a path on your own site.")
    path = low.split("?", 1)[0].split("#", 1)[0]
    ext = next((e for e in FORMATS if path.endswith(e)), None)
    if not ext:
        raise err("INVALID_URL", f"'{u[:60]}' must end with .woff2, .woff, .ttf or .otf so the format can be set correctly.")
    return u, ext


def _weight_css(w: str) -> str:
    w = w.lower()
    if w == "normal":
        return "400"
    if w == "bold":
        return "700"
    if "-" in w or ".." in w:
        a, b = re.split(r"-|\.\.", w, maxsplit=1)
        lo, hi = int(a), int(b)
        if not (1 <= lo <= hi <= 1000):
            raise err("INVALID_RANGE", f"The weight range '{w}' must go up, from 1 to 1000.")
        return f"{lo} {hi}"
    v = int(w)
    if not 1 <= v <= 1000:
        raise err("INVALID_RANGE", f"The font weight {v} must be between 1 and 1000.")
    return str(v)


@engine
def css_font_face_rule_generator(o, limits):
    family = family_name(o, "family", "font family", "My Font")
    display = choice(o, "display", DISPLAYS, "swap")
    default_weight = choice(o, "default_weight", ["100", "200", "300", "400", "500", "600", "700", "800", "900"], "400")
    default_style = choice(o, "default_style", ["normal", "italic"], "normal")
    urange = text(o, "unicode_range", "", 400)
    if urange and not re.fullmatch(r"(?:[Uu]\+[0-9A-Fa-f?]{1,6}(?:-[0-9A-Fa-f]{1,6})?)(?:\s*,\s*[Uu]\+[0-9A-Fa-f?]{1,6}(?:-[0-9A-Fa-f]{1,6})?)*", urange):
        raise err("INVALID_RANGE", "The unicode range must look like U+0020-007E, U+00A0 (comma separated).")
    local = [s.strip() for s in text(o, "local_names", "", 200).split(",") if s.strip()]
    for s in local:
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 _-]{0,60}", s):
            raise err("INVALID_FONT_NAME", f"The local font name '{s[:30]}' can use letters, numbers, spaces and dashes only.")
    preload = flag(o, "preload", True)
    faces: dict[tuple[str, str], list[tuple[str, str]]] = {}
    for ln in lines_in(o, "files", "font file", min_n=1, max_n=24):
        toks = ln.split()
        url, ext = check_url(toks[-1])
        weight, style = _weight_css(default_weight), default_style
        for t in toks[:-1]:
            tl = t.lower()
            if tl in ("italic", "oblique"):
                style = "italic"
            elif tl == "normal":
                continue
            elif _WEIGHT.match(t):
                weight = _weight_css(t)
            else:
                raise err("INVALID_OPTION", f"'{t[:20]}' is not a weight (400, 700, 100-900) or a style (normal, italic) in: {ln[:50]}")
        faces.setdefault((weight, style), []).append((url, ext))
    blocks, links, rows = [], [], []
    for (weight, style), srcs in faces.items():
        srcs = sorted(set(srcs), key=lambda s: FORMATS[s[1]][2])
        parts = [f'local("{n}")' for n in local] + [f'url("{u}") format("{FORMATS[e][0]}")' for u, e in srcs]
        body = [f"  font-family: {css_family(family)};", f"  font-style: {style};", f"  font-weight: {weight};", f"  font-display: {display};", "  src: " + ",\n       ".join(parts) + ";"]
        if urange:
            body.append(f"  unicode-range: {urange};")
        blocks.append("@font-face {\n" + "\n".join(body) + "\n}")
        best = srcs[0]
        if preload and best[1] in (".woff2", ".woff"):
            links.append(f'<link rel="preload" href="{best[0]}" as="font" type="{FORMATS[best[1]][1]}" crossorigin>')
        rows.append({"weight": weight, "style": style, "files": len(srcs), "formats": ", ".join(FORMATS[e][0] for _, e in srcs), "preload": "Yes" if preload and best[1] in (".woff2", ".woff") else "No"})
    usage = f"body {{\n  font-family: {css_family(family)}, system-ui, sans-serif;\n}}"
    return report("css-font-face-rule-generator", {
        "answer": f"{len(blocks)} @font-face rule{'s' if len(blocks) != 1 else ''} for {family}", "family": family, "fontDisplay": display, "rules": len(blocks),
        "faces": rows, "fontFaceCss": "\n\n".join(blocks), "preloadTags": "\n".join(links) if links else "No preload tags (preload is off, or no WOFF2/WOFF file was given).",
        "usageCss": usage,
        "note": "font-display: swap shows text at once in a fallback font. Preload only the one or two fonts used above the fold, and keep crossorigin on the tag even for your own site, otherwise the font is downloaded twice.",
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- system font stacks
EMOJI = ['"Apple Color Emoji"', '"Segoe UI Emoji"', '"Noto Color Emoji"']
KHMER = ['"Noto Sans Khmer"', '"Khmer UI"', '"Leelawadee UI"', '"Khmer OS System"', '"Kantumruy Pro"']
STACKS = {
    "system-ui": ("Modern system UI", ["system-ui", "-apple-system", '"Segoe UI"', "Roboto", '"Helvetica Neue"', "Arial", '"Noto Sans"', "sans-serif"],
                  "San Francisco on Apple devices, Segoe UI on Windows, Roboto on Android and Chrome OS"),
    "sans-serif": ("Classic sans-serif", ['"Helvetica Neue"', "Helvetica", "Arial", '"Liberation Sans"', "sans-serif"], "Helvetica Neue on Apple devices, Arial on Windows, Liberation Sans on Linux"),
    "serif": ("Transitional serif", ['"Iowan Old Style"', '"Apple Garamond"', "Baskerville", '"Times New Roman"', '"Droid Serif"', "Times", '"Source Serif Pro"', "serif"],
              "Iowan Old Style on Apple devices, Times New Roman on Windows"),
    "monospace": ("Monospace (code)", ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", '"Liberation Mono"', '"Courier New"', "monospace"], "SF Mono / Menlo on Apple devices, Consolas on Windows"),
    "rounded": ("Rounded sans", ["ui-rounded", '"Hiragino Maru Gothic ProN"', "Quicksand", "Comfortaa", "Manjari", '"Arial Rounded MT"', '"Arial Rounded MT Bold"', "Calibri", "sans-serif"],
                "SF Rounded on Apple devices, Arial Rounded on others"),
    "humanist": ("Humanist sans", ["Seravek", '"Gill Sans Nova"', "Ubuntu", "Calibri", '"DejaVu Sans"', "sans-serif"], "Seravek on Apple devices, Calibri on Windows, Ubuntu on Ubuntu"),
    "geometric": ("Geometric sans", ["Avenir", "Montserrat", "Corbel", '"URW Gothic"', "sans-serif"], "Avenir on Apple devices, Corbel on Windows"),
    "khmer": ("Khmer (Cambodia)", KHMER + ["system-ui", "sans-serif"], "Noto Sans Khmer, Khmer UI on Windows, Leelawadee UI on Windows 8 and later"),
    "cjk": ("Chinese, Japanese, Korean", ['"Noto Sans CJK SC"', '"PingFang SC"', '"Hiragino Sans GB"', '"Microsoft YaHei"', '"Hiragino Kaku Gothic ProN"', "Meiryo", '"Malgun Gothic"', "system-ui", "sans-serif"],
             "PingFang on Apple devices, Microsoft YaHei, Meiryo and Malgun Gothic on Windows"),
}


@engine
def system_font_stack_generator(o, limits):
    key = choice(o, "category", list(STACKS), "system-ui")
    first = text(o, "custom_first", "", 80)
    if first and not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 _-]{0,60}", first):
        raise err("INVALID_FONT_NAME", "Your own font name can use letters, numbers, spaces and dashes only.")
    add_khmer = flag(o, "add_khmer", False)
    emoji = flag(o, "emoji", key in ("system-ui", "sans-serif"))
    label, fonts, note = STACKS[key]
    generic = fonts[-1]
    body = list(fonts[:-1])
    if add_khmer and key != "khmer":
        body += [k for k in KHMER if k not in body]
    if emoji:
        body += EMOJI
    stack = ([css_family(first)] if first else []) + body + [generic]
    value = ", ".join(stack)
    var = key.replace("-", "")
    return report("system-font-stack-generator", {
        "answer": value, "category": label, "fonts": len(stack), "genericFamily": generic, "platformNote": note,
        "css": f"font-family: {value};", "cssVariable": f":root {{\n  --font-{var}: {value};\n}}\nbody {{ font-family: var(--font-{var}); }}",
        "tailwindConfig": "fontFamily: {\n  " + f"{var}: [" + ", ".join(s.replace('"', "'") for s in stack) + "],\n}",
        "stackTable": [{"order": i + 1, "family": s.strip('"'), "type": "Generic fallback" if i == len(stack) - 1 else "Named font"} for i, s in enumerate(stack)],
        "advice": "The browser uses the first font in the list that is installed, so the order matters. System stacks need no download, load instantly and look native on every device.",
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- Google Fonts snippets (text only)
GF_NAME = re.compile(r"^[A-Za-z][A-Za-z0-9 ]{1,40}$")
SUBSETS = ["latin", "latin-ext", "cyrillic", "cyrillic-ext", "greek", "greek-ext", "vietnamese", "khmer", "thai", "devanagari", "arabic", "hebrew", "japanese", "korean", "chinese-simplified"]


def _parse_weights(spec: str, family: str):
    """'400,700i' / '100..900' / '' -> (weights set of (italic, w), range or None)."""
    spec = spec.strip()
    if not spec:
        return {(0, 400)}, None
    m = re.fullmatch(r"(\d{3,4})\s*\.\.\s*(\d{3,4})(i?)", spec)
    if m:
        lo, hi = int(m.group(1)), int(m.group(2))
        if not (1 <= lo < hi <= 1000):
            raise err("INVALID_RANGE", f"The weight range for {family} must go up, within 1 to 1000.")
        return set(), (lo, hi, 1 if m.group(3) else 0)
    out = set()
    for tok in re.split(r"[,\s]+", spec):
        m = re.fullmatch(r"(\d{3,4})(i?)", tok)
        if not m or not 1 <= int(m.group(1)) <= 1000:
            raise err("INVALID_RANGE", f"'{tok[:20]}' is not a weight for {family}. Use numbers like 400,700, add i for italic (400i), or a range like 100..900.")
        out.add((1 if m.group(2) else 0, int(m.group(1))))
    if len(out) > 12:
        raise err("INVALID_RANGE", f"{family} can have at most 12 weight and style combinations.")
    return out, None


@engine
def google_fonts_import_snippet_generator(o, limits):
    display = choice(o, "display", DISPLAYS, "swap")
    subsets = [s.strip() for s in text(o, "subsets", "latin", 100).split(",") if s.strip()] or ["latin"]
    for s in subsets:
        if s not in SUBSETS:
            raise err("INVALID_OPTION", f"Unknown subset '{s[:30]}'. Choose from: {', '.join(SUBSETS)}.")
    fams = []
    for ln in lines_in(o, "fonts", "font", min_n=1, max_n=8):
        name, _, spec = ln.partition(":")
        name = name.strip()
        if not GF_NAME.match(name):
            raise err("INVALID_FONT_NAME", f"'{name[:40]}' is not a font family name. Use letters, numbers and spaces only, for example: Open Sans: 400,700")
        weights, rng = _parse_weights(spec, name)
        fams.append((name, weights, rng))
    params, rows, nexts, uses = [], [], [], []
    for name, weights, rng in fams:
        q = name.replace(" ", "+")
        italics = (rng and rng[2]) or any(i for i, _ in weights)
        if rng:
            lo, hi, it = rng
            axis = f"ital,wght@0,{lo}..{hi};1,{lo}..{hi}" if it else f"wght@{lo}..{hi}"
            wtxt = f"{lo}..{hi} (variable)"
        else:
            ordered = sorted(weights)
            axis = ("ital,wght@" + ";".join(f"{i},{w}" for i, w in ordered)) if italics else ("wght@" + ";".join(str(w) for _, w in ordered))
            wtxt = ", ".join(f"{w}{'i' if i else ''}" for i, w in ordered)
        params.append(f"family={q}:{axis}")
        ident = name.replace(" ", "_")
        opts = [f"subsets: [{', '.join(repr(s) for s in subsets)}]"]
        if not rng:
            opts.append(f"weight: [{', '.join(repr(str(w)) for w in sorted({w for _, w in weights}))}]")
        if italics:
            opts.append("style: ['normal', 'italic']")
        opts.append(f"display: '{display}'")
        var = "--font-" + re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        opts.append(f"variable: '{var}'")
        camel = "".join(ident.split("_"))
        nexts.append((ident, f"const {camel[0].lower() + camel[1:]} = {ident}({{ {', '.join(opts)} }});"))
        uses.append(f"font-family: {css_family(name)}, system-ui, sans-serif;")
        rows.append({"family": name, "weights": wtxt, "italic": "Yes" if italics else "No", "nextFontImport": ident})
    url = "https://fonts.googleapis.com/css2?" + "&".join(params) + f"&display={display}"
    link = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
            f'<link href="{url}" rel="stylesheet">')
    names = ", ".join(i for i, _ in nexts)
    nextjs = f"import {{ {names} }} from 'next/font/google';\n\n" + "\n".join(s for _, s in nexts)
    return report("google-fonts-import-snippet-generator", {
        "answer": url, "families": len(fams), "display": display, "subsets": ", ".join(subsets), "stylesheetUrl": url, "linkTags": link, "cssImport": f"@import url('{url}');",
        "cssUsage": "\n".join(uses), "nextFont": nextjs, "familyTable": rows,
        "note": "These are text snippets only: nothing was fetched from Google. Link tags are the fastest option. @import blocks rendering, so avoid it when you can. next/font downloads the fonts at build time and serves them from your own site, which is better for privacy and speed.",
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- text shadow & stroke
PRESETS = {
    "soft": [(0, 2, 6, "#00000066")], "hard": [(3, 3, 0, "#000000")], "long": [(i, i, 0, "#00000040") for i in range(1, 9)],
    "neon": [(0, 0, 4, "#FFFFFF"), (0, 0, 12, "#FF00DE"), (0, 0, 24, "#FF00DE"), (0, 0, 48, "#FF00DE")], "glow": [(0, 0, 8, "#FFD700"), (0, 0, 20, "#FFA500")],
    "emboss": [(1, 1, 0, "#FFFFFF99"), (-1, -1, 0, "#00000066")], "retro": [(1, 1, 0, "#FF6B6B"), (2, 2, 0, "#FFD93D"), (3, 3, 0, "#6BCB77"), (4, 4, 0, "#4D96FF")],
    "outline": [(-1, -1, 0, "#000000"), (1, -1, 0, "#000000"), (-1, 1, 0, "#000000"), (1, 1, 0, "#000000")],
}
_NUM = r"-?\d+(?:\.\d+)?"


def _color_css(c):
    return hex_of(c) if c.a >= 1 else f"rgba({round(c.r)}, {round(c.g)}, {round(c.b)}, {pretty(c.a, 3)})"


def parse_layers(o, preset: str):
    if preset != "custom":
        return [(x, y, b, parse_color(c, "shadow color")) for x, y, b, c in PRESETS[preset]]
    out = []
    for ln in lines_in(o, "layers", "shadow layer", min_n=1, max_n=10):
        m = re.fullmatch(rf"({_NUM})(?:px)?\s+({_NUM})(?:px)?(?:\s+({_NUM})(?:px)?)?\s+(.+)", ln)
        if not m:
            raise err("INVALID_RANGE", f"'{ln[:40]}' is not a shadow line. Write: x y blur color, for example: 2 2 4 #00000080")
        x, y, b = float(m.group(1)), float(m.group(2)), float(m.group(3) or 0)
        if abs(x) > 100 or abs(y) > 100 or not 0 <= b <= 200:
            raise err("INVALID_RANGE", "A shadow offset must be within 100px and the blur between 0 and 200px.")
        out.append((x, y, b, parse_color(m.group(4), "shadow color")))
    return out


@engine
def css_text_shadow_stroke_generator(o, limits):
    preset = choice(o, "preset", ["custom"] + list(PRESETS), "soft")
    layers = parse_layers(o, preset)
    fill = parse_color(o.raw.get("text_color") or "#1E90FF", "text color")
    bg = parse_color(o.raw.get("background") or "#FFFFFF", "background color")
    sw = fval(o, "stroke_width", "stroke width (px)", 0, 0, 20)
    stroke = parse_color(o.raw.get("stroke_color") or "#000000", "stroke color")
    size = ival(o, "font_size", "preview font size (px)", 72, 16, 200)
    sample = text(o, "text", "Typography", 40) or "Typography"
    fmt = choice(o, "format", ["css", "png"], "css")
    ts = ",\n    ".join(f"{pretty(x)}px {pretty(y)}px {pretty(b)}px {_color_css(c)}" for x, y, b, c in layers)
    css = [f"color: {_color_css(fill)};", f"text-shadow: {ts};"]
    if sw > 0:
        css += [f"-webkit-text-stroke: {pretty(sw)}px {_color_css(stroke)};", "paint-order: stroke fill; /* keeps the stroke outside, so thin letters stay readable */"]
    css_text = ".headline {\n  " + "\n  ".join(css) + "\n}"
    data = {"answer": layers and "text-shadow: " + ts.replace(",\n    ", ", "), "preset": preset, "layers": len(layers), "css": css_text, "textColor": hex_of(fill), "strokeColor": hex_of(stroke) if sw > 0 else None,
            "layerTable": [{"layer": i + 1, "x": f"{pretty(x)}px", "y": f"{pretty(y)}px", "blur": f"{pretty(b)}px", "color": hex_of(c)} for i, (x, y, b, c) in enumerate(layers)],
            "note": "The first shadow is drawn on top. Many layers with large blurs are slow to paint, so keep them for headlines. The preview picture uses a built-in font and your own font will look different."}
    if fmt == "css":
        return report("css-text-shadow-stroke-generator", {k: v for k, v in data.items() if v is not None}, limits)
    font = ImageFont.load_default(size=size)
    probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    l, t, r, b = probe.textbbox((0, 0), sample, font=font, stroke_width=int(sw))
    pad = int(max([abs(x) + c for x, y, c, _ in layers] + [abs(y) + c for _, y, c, _ in layers] + [8])) + 12
    w, h = (r - l) + 2 * pad, (b - t) + 2 * pad
    if w * h > MAX_PIXELS or w > 3000 or h > 1200:
        raise err("INVALID_RANGE", "The preview would be too large. Use fewer characters, a smaller font size or smaller shadow blurs.")
    canvas = Image.new("RGBA", (w, h), (bg.r, bg.g, bg.b, 255) if False else (round(bg.r), round(bg.g), round(bg.b), 255))
    ox, oy = pad - l, pad - t
    for x, y, blur, c in reversed(layers):
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).text((ox + x, oy + y), sample, font=font, fill=255, stroke_width=int(sw))
        if blur > 0:
            mask = mask.filter(ImageFilter.GaussianBlur(blur / 2))
        mask = mask.point(lambda v, a=c.a: int(v * a))
        canvas.paste(Image.new("RGBA", (w, h), (round(c.r), round(c.g), round(c.b), 255)), (0, 0), mask)
    ImageDraw.Draw(canvas).text((ox, oy), sample, font=font, fill=(round(fill.r), round(fill.g), round(fill.b), 255),
                                stroke_width=int(sw), stroke_fill=(round(stroke.r), round(stroke.g), round(stroke.b), 255))
    import io
    buf = io.BytesIO()
    canvas.convert("RGB").save(buf, "PNG", optimize=True)
    return fc.result(buf.getvalue(), "text-shadow-preview.png", "image/png", {"widthPx": w, "heightPx": h, "css": css_text}, limits)


# ---------------------------------------------------------------------------------------------------------------------------- gradient text
TYPO = {
    "none": ("No extra typography", []), "tight-headline": ("Tight headline", ["letter-spacing: -0.03em;", "line-height: 1.1;", "font-kerning: normal;", "text-wrap: balance;"]),
    "loose-caps": ("Spaced capitals", ["text-transform: uppercase;", "letter-spacing: 0.12em;", "font-variant-caps: normal;", "font-kerning: normal;"]),
    "display": ("Display", ["letter-spacing: -0.02em;", "line-height: 1;", "font-weight: 800;", "text-rendering: optimizeLegibility;", "font-kerning: normal;"]),
    "body": ("Comfortable body", ["letter-spacing: 0.005em;", "line-height: 1.6;", "font-kerning: normal;", "font-variant-ligatures: common-ligatures;", "text-rendering: optimizeLegibility;"]),
}


@engine
def css_gradient_text_effects_generator(o, limits):
    cols = [parse_color(ln, "gradient color") for ln in lines_in(o, "colors", "color", min_n=2, max_n=6)]
    angle = ival(o, "angle", "angle (degrees)", 90, 0, 360)
    key = choice(o, "typography", list(TYPO), "tight-headline")
    animate = flag(o, "animate", False)
    sample = text(o, "text", "Gradient text", 60) or "Gradient text"
    sample = sample.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    stops = ", ".join(_color_css(c) for c in cols)
    body = [f"color: {_color_css(cols[0])}; /* fallback for old browsers */", f"background-image: linear-gradient({angle}deg, {stops});", "-webkit-background-clip: text;", "background-clip: text;", "-webkit-text-fill-color: transparent;", "color: transparent;"]
    if animate:
        body = body[:1] + [f"background-image: linear-gradient({angle}deg, {stops}, {_color_css(cols[0])});", "background-size: 200% 100%;", "-webkit-background-clip: text;", "background-clip: text;",
                           "-webkit-text-fill-color: transparent;", "color: transparent;", "animation: gradient-shift 6s linear infinite;"]
    css = ".gradient-text {\n  " + "\n  ".join(body + TYPO[key][1]) + "\n}"
    if animate:
        css += "\n@keyframes gradient-shift {\n  to { background-position: 200% 0; }\n}\n@media (prefers-reduced-motion: reduce) {\n  .gradient-text { animation: none; }\n}"
    return report("css-gradient-text-effects-generator", {
        "answer": f"linear-gradient({angle}deg, {stops})", "colors": len(cols), "firstColor": hex_of(cols[0]), "lastColor": hex_of(cols[-1]), "typographyPreset": TYPO[key][0],
        "css": css, "html": f'<h1 class="gradient-text">{sample}</h1>',
        "swatches": [{"no": i + 1, "color": hex_of(c)} for i, c in enumerate(cols)],
        "note": "Gradient text must keep enough contrast with the page behind it. Test the lightest stop against your background. The animation switches off for visitors who ask for reduced motion.",
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- OpenType features
FEATURES = {
    "liga": ("Standard ligatures", "font-variant-ligatures", "common-ligatures", "no-common-ligatures"), "clig": ("Contextual ligatures", "font-variant-ligatures", "contextual", "no-contextual"),
    "dlig": ("Discretionary ligatures", "font-variant-ligatures", "discretionary-ligatures", "no-discretionary-ligatures"), "hlig": ("Historical ligatures", "font-variant-ligatures", "historical-ligatures", "no-historical-ligatures"),
    "calt": ("Contextual alternates", "font-variant-ligatures", "contextual", "no-contextual"), "kern": ("Kerning", "font-kerning", "normal", "none"),
    "smcp": ("Small capitals", "font-variant-caps", "small-caps", None), "c2sc": ("Capitals to small capitals", "font-variant-caps", "all-small-caps", None),
    "pcap": ("Petite capitals", "font-variant-caps", "petite-caps", None), "c2pc": ("Capitals to petite capitals", "font-variant-caps", "all-petite-caps", None),
    "unic": ("Unicase", "font-variant-caps", "unicase", None), "titl": ("Titling capitals", "font-variant-caps", "titling-caps", None),
    "tnum": ("Tabular figures (same width)", "font-variant-numeric", "tabular-nums", None), "pnum": ("Proportional figures", "font-variant-numeric", "proportional-nums", None),
    "lnum": ("Lining figures", "font-variant-numeric", "lining-nums", None), "onum": ("Old-style figures", "font-variant-numeric", "oldstyle-nums", None),
    "frac": ("Diagonal fractions", "font-variant-numeric", "diagonal-fractions", None), "afrc": ("Stacked fractions", "font-variant-numeric", "stacked-fractions", None),
    "ordn": ("Ordinals (1st, 2nd)", "font-variant-numeric", "ordinal", None), "zero": ("Slashed zero", "font-variant-numeric", "slashed-zero", None),
    "sups": ("Superscript", "font-variant-position", "super", None), "subs": ("Subscript", "font-variant-position", "sub", None),
    "swsh": ("Swashes", None, None, None), "cswh": ("Contextual swashes", None, None, None), "salt": ("Stylistic alternates", None, None, None), "case": ("Case-sensitive forms", None, None, None),
    "cpsp": ("Capital spacing", None, None, None), "hist": ("Historical forms", None, None, None), "locl": ("Localized forms", None, None, None), "ccmp": ("Glyph composition", None, None, None),
    "mark": ("Mark positioning", None, None, None), "mkmk": ("Mark-to-mark positioning", None, None, None), "rlig": ("Required ligatures", None, None, None), "sinf": ("Scientific inferiors", None, None, None),
    "init": ("Initial forms (Arabic)", None, None, None), "medi": ("Medial forms (Arabic)", None, None, None), "fina": ("Final forms (Arabic)", None, None, None),
}
for _i in range(1, 21):
    FEATURES[f"ss{_i:02d}"] = (f"Stylistic set {_i}", None, None, None)


@engine
def opentype_feature_settings_builder(o, limits):
    raw = " ".join(lines_in(o, "features", "feature", min_n=1, max_n=40)).replace(",", " ")
    toks = raw.split()
    parsed: dict[str, int] = {}
    i = 0
    while i < len(toks):
        t = toks[i]
        i += 1
        m = re.fullmatch(r"[\"']?([A-Za-z0-9]{4})[\"']?(?:=(\d{1,2}|on|off))?", t)
        if not m:
            raise err("INVALID_OPTION", f"'{t[:20]}' is not an OpenType feature tag. Tags have 4 letters or digits, for example liga, smcp or ss01.")
        tag, val = m.group(1), m.group(2)
        if val is None and i < len(toks) and re.fullmatch(r"\d{1,2}|on|off", toks[i], re.I):
            val = toks[i]
            i += 1
        v = 0 if (val or "").lower() == "off" else 1 if val is None or val.lower() == "on" else int(val)
        if v > 99:
            raise err("INVALID_RANGE", "A feature value must be between 0 and 99.")
        parsed[tag if tag in FEATURES or tag.lower() not in FEATURES else tag.lower()] = v
    if len(parsed) > 30:
        raise err("INVALID_RANGE", "Please use at most 30 features.")
    rows, props = [], {}
    for tag, v in parsed.items():
        name, prop, on, off = FEATURES.get(tag, (None, None, None, None))
        if name is None:
            name = "Custom character variant" if re.fullmatch(r"cv\d\d", tag) else "Not in the common list (the font must define it)"
            if re.fullmatch(r"cv\d\d", tag):
                name = f"Character variant {int(tag[2:])}"
        rows.append({"tag": tag, "value": v, "name": name, "highLevelProperty": prop or "font-feature-settings only"})
        if prop:
            val = on if v else off
            if val:
                props.setdefault(prop, []).append(val)
    low = ", ".join(f'"{t}" {v}' for t, v in parsed.items())
    high = "\n".join(f"{p}: {' '.join(dict.fromkeys(vals))};" for p, vals in props.items()) or "None of these features has a dedicated CSS property. Use font-feature-settings."
    return report("opentype-feature-settings-builder", {
        "answer": f"font-feature-settings: {low};", "features": len(parsed), "fontFeatureSettings": f"font-feature-settings: {low};", "highLevelCss": high, "featureTable": rows,
        "note": "The font must contain a feature for it to have an effect: ss01 to ss20, swashes and small capitals are only in some fonts. Prefer the font-variant-* properties when one exists, because they are easier to override than font-feature-settings.",
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- unicode-range
PRESET_RANGES = {
    "latin": "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    "latin-ext": "U+0100-02AF, U+0304, U+0308, U+0329, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
    "khmer": "U+1780-17FF, U+19E0-19FF, U+200C-200D, U+25CC",
    "cyrillic": "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116", "greek": "U+0370-03FF", "vietnamese": "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+1EA0-1EF9, U+20AB",
    "thai": "U+0E01-0E5B, U+200C-200D, U+25CC", "digits": "U+0030-0039", "basic-ascii": "U+0020-007E",
}
MAX_CODEPOINTS = 20000


def ranges_from(cps: list[int]) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    for c in sorted(set(cps)):
        if out and c == out[-1][1] + 1:
            out[-1] = (out[-1][0], c)
        else:
            out.append((c, c))
    return out


def fmt_range(a: int, b: int) -> str:
    return f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}"


@engine
def font_unicode_range_generator(o, limits):
    sample = str(o.raw.get("text") or "")
    if len(sample) > MAX_CODEPOINTS:
        raise err("INVALID_RANGE", f"Please enter at most {MAX_CODEPOINTS:,} characters.")
    chosen = [s.strip() for s in str(o.raw.get("presets") or "").split(",") if s.strip()]
    for s in chosen:
        if s not in PRESET_RANGES:
            raise err("INVALID_OPTION", f"Unknown preset '{s[:30]}'. Choose from: {', '.join(PRESET_RANGES)}.")
    cps = [ord(c) for c in sample if c not in "\r\n\t" and not (0xD800 <= ord(c) <= 0xDFFF)]
    if not cps and not chosen:
        raise err("EMPTY_LIST", "Type some text, or name at least one preset such as latin or khmer.")
    parts = []
    for s in chosen:
        parts.append(PRESET_RANGES[s])
    rng = ranges_from(cps)
    if rng:
        parts.append(", ".join(fmt_range(a, b) for a, b in rng))
    value = ", ".join(parts)
    if len(value) > 4000:
        raise err("INVALID_RANGE", "That makes a very long unicode-range. Use fewer different characters or a preset.")
    rows = [{"range": fmt_range(a, b), "characters": b - a + 1, "sample": "".join(chr(c) for c in range(a, min(b, a + 8) + 1) if c >= 32 and chr(c).isprintable())} for a, b in rng[:200]]
    return report("font-unicode-range-generator", {
        "answer": f"unicode-range: {value};", "uniqueCharacters": len(set(cps)), "rangesFromText": len(rng), "presetsUsed": ", ".join(chosen) or "none", "css": f"unicode-range: {value};",
        "fontFaceExample": f"@font-face {{\n  font-family: \"My Font\";\n  src: url(\"/fonts/my-font.woff\") format(\"woff\");\n  unicode-range: {value};\n}}",
        "rangeTable": rows,
        "note": "The browser downloads a font file only when the page uses a character inside its unicode-range. Split a big font into several files (for example Latin and Khmer), give each its own range, and visitors download only what they need.",
    }, limits)
