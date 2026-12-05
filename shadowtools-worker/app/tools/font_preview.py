"""Font & Typography Tools - group "preview & pairing" (3 tools): font-pairing-recommender, font-specimen-waterfall-generator, font-glyph-sheet-generator.

The pairing list is a curated, built-in table (no network). The specimen and the glyph sheet are drawn with Pillow from the font you upload: the font is only read
as data. Complex scripts such as Khmer are shaped with Raqm when it is installed on the server, and drawn letter by letter otherwise (a note says which)."""
from __future__ import annotations

import io
import re

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont, features

from . import file_common as fc
from .font_common import (
    MAX_PIXELS, choice, cmap_of, css_family, engine, err, family_of, font_engine, fval, hex_of, ival, open_font, parse_color, pretty, report, safe_table, text, lines_in,
)

# ---------------------------------------------------------------------------------------------------------------------------- pairing
# heading, body, moods, uses, note. Every family is on Google Fonts.
PAIRS = [
    ("Playfair Display", "Source Sans 3", {"elegant", "classic"}, {"blog", "portfolio", "news", "ecommerce"}, "A high-contrast serif headline over a calm, neutral sans body."),
    ("Montserrat", "Merriweather", {"modern", "classic"}, {"blog", "news", "business"}, "A geometric sans headline with a sturdy serif for long reading."),
    ("Poppins", "Inter", {"modern", "friendly"}, {"saas", "business", "app"}, "Round geometric headings with the most legible UI body font."),
    ("Space Grotesk", "IBM Plex Sans", {"technical", "modern"}, {"saas", "docs", "app"}, "A quirky tech heading with an engineered body font."),
    ("DM Serif Display", "DM Sans", {"elegant", "modern"}, {"portfolio", "ecommerce", "business"}, "One family designer, two voices: a showy serif and a clean sans."),
    ("Raleway", "Open Sans", {"modern", "friendly"}, {"business", "portfolio", "blog"}, "A thin, stylish heading with the most widely used body font."),
    ("Oswald", "Roboto", {"bold", "modern"}, {"news", "sport", "ecommerce"}, "A tall, condensed headline for punchy titles with a neutral body."),
    ("Lora", "Roboto", {"classic", "friendly"}, {"blog", "news"}, "A warm calligraphic serif with a neutral sans for captions."),
    ("Abril Fatface", "Poppins", {"bold", "playful"}, {"portfolio", "ecommerce", "event"}, "A heavy fashion headline with a friendly geometric body."),
    ("Fraunces", "Work Sans", {"playful", "elegant"}, {"blog", "portfolio", "ecommerce"}, "A soft, wonky serif with a plain, readable sans."),
    ("Nunito", "Nunito", {"friendly", "playful"}, {"kids", "app", "education"}, "One rounded family at different weights: simple and gentle."),
    ("Baloo 2", "Nunito", {"playful", "friendly"}, {"kids", "education", "event"}, "A chunky, cheerful heading with a rounded body for children."),
    ("Libre Baskerville", "Source Sans 3", {"classic", "elegant"}, {"news", "education", "business"}, "A traditional book serif with a modern sans."),
    ("Cormorant Garamond", "Montserrat", {"elegant", "classic"}, {"ecommerce", "event", "portfolio"}, "A delicate display serif for luxury with a clear sans body."),
    ("Bebas Neue", "Lato", {"bold", "modern"}, {"sport", "event", "ecommerce"}, "All-caps impact headings with a warm, rounded body."),
    ("Archivo", "Archivo", {"modern", "bold"}, {"business", "news", "saas"}, "A grotesque family with width variants, good for dense layouts."),
    ("Manrope", "Inter", {"modern", "technical"}, {"saas", "app", "docs"}, "Two clean UI sans fonts with subtle differences. Ideal for dashboards."),
    ("IBM Plex Serif", "IBM Plex Sans", {"technical", "classic"}, {"docs", "education", "business"}, "A matched serif and sans from one superfamily."),
    ("JetBrains Mono", "Inter", {"technical"}, {"docs", "saas", "app"}, "A code font for headings or snippets with a neutral body."),
    ("Josefin Sans", "Lato", {"elegant", "friendly"}, {"portfolio", "ecommerce", "blog"}, "A vintage geometric heading with a friendly body."),
    ("Roboto Slab", "Roboto", {"bold", "friendly"}, {"news", "blog", "education"}, "A sturdy slab serif with its sans sibling."),
    ("Rubik", "Karla", {"playful", "modern"}, {"app", "kids", "saas"}, "Soft-cornered headings with an easy grotesque body."),
    ("Noto Serif Khmer", "Noto Sans Khmer", {"classic", "elegant"}, {"news", "blog", "education"}, "Khmer serif headings with a Khmer sans body from one family."),
    ("Poppins", "Noto Sans Khmer", {"modern", "friendly"}, {"business", "app", "saas"}, "Latin and Khmer on one page: Poppins for English, Noto Sans Khmer for Khmer text."),
    ("Koulen", "Kantumruy Pro", {"bold", "modern"}, {"news", "event", "ecommerce"}, "A strong Khmer display headline over a modern Khmer sans body."),
    ("Inter", "Battambang", {"modern", "classic"}, {"business", "education", "docs"}, "A UI sans for English with a classic Khmer text face."),
    ("Moul", "Hanuman", {"classic", "elegant"}, {"event", "news", "education"}, "A traditional Khmer title face with a readable Khmer serif body."),
]
MOODS = ["any", "modern", "classic", "elegant", "friendly", "playful", "bold", "technical"]
USES = ["any", "blog", "saas", "app", "portfolio", "ecommerce", "news", "business", "docs", "education", "kids", "event", "sport"]


def _slug_family(f: str) -> str:
    return f.replace(" ", "+")


@engine
def font_pairing_recommender(o, limits):
    mood = choice(o, "mood", MOODS, "any")
    use = choice(o, "use_case", USES, "any")
    khmer = choice(o, "language", ["any", "latin", "khmer"], "any")
    n = ival(o, "count", "number of pairings", 5, 1, 12)
    heading_w = choice(o, "heading_weight", ["400", "500", "600", "700", "800"], "700")
    body_w = choice(o, "body_weight", ["300", "400", "500"], "400")
    scored = []
    for h, b, moods, uses, note in PAIRS:
        has_khmer = "Khmer" in h or "Khmer" in b or h in ("Koulen", "Moul") or b in ("Battambang", "Hanuman", "Kantumruy Pro")
        if khmer == "khmer" and not has_khmer:
            continue
        if khmer == "latin" and has_khmer:
            continue
        score = (2 if mood == "any" or mood in moods else 0) + (2 if use == "any" or use in uses else 0)
        if (mood != "any" and mood not in moods) and (use != "any" and use not in uses):
            continue
        scored.append((score, h, b, note, has_khmer))
    if not scored:
        raise err("INVALID_SELECTION", "No pairing matches those choices. Try 'any' for the mood or the use case.")
    scored.sort(key=lambda r: (-r[0], r[1], r[2]))
    picks = scored[:n]
    rows = []
    for rank, (score, h, b, note, k) in enumerate(picks, 1):
        rows.append({"rank": rank, "heading": h, "body": b, "match": "Best match" if score >= 4 else "Good match" if score >= 2 else "Possible", "khmer": "Yes" if k else "No", "why": note})
    h, b = picks[0][1], picks[0][2]
    fams = [f"family={_slug_family(h)}:wght@{heading_w}"] + ([] if b == h else [f"family={_slug_family(b)}:wght@{body_w}"])
    url = "https://fonts.googleapis.com/css2?" + "&".join(sorted(fams, key=lambda x: x.lower())) + "&display=swap"
    css = (f"h1, h2, h3 {{\n  font-family: {css_family(h)}, Georgia, serif;\n  font-weight: {heading_w};\n  line-height: 1.2;\n}}\n"
           f"body {{\n  font-family: {css_family(b)}, system-ui, sans-serif;\n  font-weight: {body_w};\n  line-height: 1.6;\n}}")
    html = (f'<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="{url}" rel="stylesheet">')
    return report("font-pairing-recommender", {
        "answer": f"{h} + {b}", "headingFont": h, "bodyFont": b, "matches": len(rows), "mood": mood, "useCase": use, "pairings": rows, "css": css, "htmlHead": html,
        "rules": "Pair fonts that contrast (serif with sans, display with plain) but share proportions. Use at most two families and vary size and weight for the rest.",
        "note": "Pairings are a curated list of Google Fonts families. Nothing was loaded from the network: the link is only text to paste into your page.",
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- drawing helpers
def _pil_font_bytes(data: bytes) -> bytes:
    """Pillow reads TTF/OTF directly. A WOFF is unwrapped to its plain TTF/OTF first (fontTools), so every supported upload can be drawn."""
    if data[:4] != b"wOFF":
        return data
    f = TTFont(io.BytesIO(data), lazy=False)
    f.flavor = None
    buf = io.BytesIO()
    f.save(buf)
    return buf.getvalue()


def _engine_name() -> tuple[object, str]:
    if features.check("raqm"):
        return ImageFont.Layout.RAQM, "Complex scripts such as Khmer are shaped with Raqm."
    return ImageFont.Layout.BASIC, "This server draws letters one by one (no Raqm), so Khmer and Arabic may not be shaped correctly in the picture. The font itself is not affected."


def load_pil_font(raw: bytes, size: float, layout):
    try:
        return ImageFont.truetype(io.BytesIO(raw), size=size, layout_engine=layout)
    except Exception:  # noqa: BLE001 - FreeType could not open it
        raise err("INVALID_FONT", "This font could not be drawn. It may be damaged or use an unsupported outline format.") from None


def _png(img: Image.Image, name: str, meta: dict, limits):
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "PNG", optimize=True)
    return fc.result(buf.getvalue(), name, "image/png", meta, limits)


# ---------------------------------------------------------------------------------------------------------------------------- specimen / waterfall
@font_engine
def font_specimen_waterfall_generator(name, data, o, limits):
    font = open_font(data)
    sample = text(o, "text", "The quick brown fox jumps over the lazy dog", 120) or "The quick brown fox jumps over the lazy dog"
    sample = " ".join(sample.split())
    sizes = []
    for tok in re.split(r"[,\s]+", str(o.raw.get("sizes") or "12, 14, 16, 18, 24, 32, 48, 64").strip()):
        if not tok:
            continue
        if not re.fullmatch(r"\d{1,3}(?:\.\d)?", tok):
            raise err("INVALID_NUMBER", f"'{tok[:12]}' is not a font size. Write sizes in pixels, like 12, 16, 24.")
        v = float(tok)
        if not 6 <= v <= 200:
            raise err("INVALID_RANGE", "Each size must be between 6 and 200 px.")
        sizes.append(v)
    if not sizes:
        raise err("EMPTY_LIST", "Please enter at least one size.")
    if len(sizes) > 14:
        raise err("INVALID_RANGE", "Please use at most 14 sizes.")
    sizes = sorted(set(sizes))
    fg = parse_color(o.raw.get("text_color") or "#111111", "text color")
    bg = parse_color(o.raw.get("background") or "#FFFFFF", "background color")
    show_labels = bool(o.bool("show_labels", True))
    width = ival(o, "width", "image width (px)", 1200, 400, 2400)
    layout, layout_note = _engine_name()
    raw = _pil_font_bytes(data)
    cm = cmap_of(font)
    missing = sorted({c for c in sample if c != " " and ord(c) not in cm})
    label_font = ImageFont.load_default(size=13)
    pad = 24
    heights = []
    fonts = []
    probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    for s in sizes:
        f = load_pil_font(raw, s, layout)
        fonts.append(f)
        l, t, r, b = probe.textbbox((0, 0), sample, font=f)
        heights.append((t, b, r - l))
    total = pad
    for (t, b, w_), s in zip(heights, sizes):
        total += (b - t) + (18 if show_labels else 0) + 22
    total += pad
    if width * total > MAX_PIXELS:
        raise err("INVALID_RANGE", "That picture would be too large. Use fewer or smaller sizes, or a narrower width.")
    img = Image.new("RGB", (width, total), (round(bg.r), round(bg.g), round(bg.b)))
    d = ImageDraw.Draw(img)
    y = pad
    clipped = 0
    for f, (t, b, w_), s in zip(fonts, heights, sizes):
        if show_labels:
            d.text((pad, y), f"{pretty(s)} px", font=label_font, fill=(128, 128, 128))
            y += 18
        d.text((pad, y - t), sample, font=f, fill=(round(fg.r), round(fg.g), round(fg.b)))
        if w_ > width - 2 * pad:
            clipped += 1
        y += (b - t) + 22
    meta = {"widthPx": width, "heightPx": total, "family": family_of(font), "sizes": ", ".join(pretty(s) for s in sizes), "missingCharacters": " ".join(missing) if missing else "none",
            "note": layout_note + (f" {clipped} line(s) are wider than the picture and are cut off." if clipped else "")}
    return _png(img, f"{fc.ascii_stem(name, 'font')}-specimen.png", meta, limits)


# ---------------------------------------------------------------------------------------------------------------------------- glyph sheet
def _range_list(spec: str) -> list[int]:
    cps: list[int] = []
    for tok in re.split(r"[,\s]+", spec.strip()):
        if not tok:
            continue
        m = re.fullmatch(r"(?:[Uu]\+)?([0-9A-Fa-f]{1,6})(?:-(?:[Uu]\+)?([0-9A-Fa-f]{1,6}))?", tok)
        if not m:
            raise err("INVALID_RANGE", f"'{tok[:20]}' is not a Unicode range. Write U+0020-007E or U+1780-17FF.")
        a = int(m.group(1), 16)
        b = int(m.group(2), 16) if m.group(2) else a
        if b < a or b > 0x10FFFF or b - a > 0x20000:
            raise err("INVALID_RANGE", f"The range '{tok[:20]}' is not valid or is too large.")
        cps.extend(range(a, b + 1))
    return cps


@font_engine
def font_glyph_sheet_generator(name, data, o, limits):
    font = open_font(data)
    cm = cmap_of(font)
    spec = str(o.raw.get("range") or "").strip()
    cps = [c for c in _range_list(spec) if c in cm] if spec else sorted(cm)
    cps = [c for c in cps if c >= 0x20 and not (0x7F <= c <= 0x9F) and not (0xD800 <= c <= 0xDFFF)]
    limit = ival(o, "max_glyphs", "glyphs per sheet", 240, 12, 600)
    start = ival(o, "start_at", "start at glyph number", 1, 1, 100000)
    if not cps:
        raise err("INVALID_SELECTION", "This font has no characters in that range. Leave the range empty to show everything.")
    if start > len(cps):
        raise err("INVALID_RANGE", f"This font has only {len(cps):,} glyphs in that range, so the sheet cannot start at {start:,}.")
    page = cps[start - 1:start - 1 + limit]
    cols = ival(o, "columns", "columns", 12, 4, 24)
    cell = ival(o, "cell_size", "cell size (px)", 72, 40, 140)
    labels = bool(o.bool("show_codes", True))
    fg = parse_color(o.raw.get("text_color") or "#111111", "text color")
    bg = parse_color(o.raw.get("background") or "#FFFFFF", "background color")
    rows_n = -(-len(page) // cols)
    label_h = 14 if labels else 0
    w, h = cols * cell + 2, rows_n * (cell + label_h) + 2
    if w * h > MAX_PIXELS or w > 3400:
        raise err("INVALID_RANGE", "That sheet would be too large. Use fewer columns, a smaller cell size or fewer glyphs.")
    layout, layout_note = _engine_name()
    pf = load_pil_font(_pil_font_bytes(data), cell * 0.5, layout)
    lf = ImageFont.load_default(size=9)
    img = Image.new("RGB", (w, h), (round(bg.r), round(bg.g), round(bg.b)))
    d = ImageDraw.Draw(img)
    line = (round(bg.r * 0.85 + 30), round(bg.g * 0.85 + 30), round(bg.b * 0.85 + 30))
    for i, cp in enumerate(page):
        cx, cy = (i % cols) * cell, (i // cols) * (cell + label_h)
        d.rectangle([cx, cy, cx + cell, cy + cell + label_h], outline=line)
        d.text((cx + cell / 2, cy + cell / 2), chr(cp), font=pf, fill=(round(fg.r), round(fg.g), round(fg.b)), anchor="mm")
        if labels:
            d.text((cx + cell / 2, cy + cell + label_h / 2), f"{cp:04X}", font=lf, fill=(128, 128, 128), anchor="mm")
    meta = {"widthPx": w, "heightPx": h, "family": family_of(font), "glyphsOnSheet": len(page), "glyphsInRange": len(cps), "firstCode": f"U+{page[0]:04X}", "lastCode": f"U+{page[-1]:04X}",
            "note": layout_note + (f" This is sheet 1 of {-(-len(cps) // limit)}: set 'Start at glyph number' to {start + limit} for the next one." if len(cps) > limit and start == 1 else "")}
    return _png(img, f"{fc.ascii_stem(name, 'font')}-glyphs.png", meta, limits)
