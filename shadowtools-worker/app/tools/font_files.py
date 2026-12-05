"""Font & Typography Tools - group "font files" (6 tools): font-metadata-license-inspector, font-metrics-baseline-analyzer, font-glyph-unicode-coverage-checker,
font-file-converter, font-subsetter, font-base64-data-uri-encoder.

An upload is only PARSED by fontTools (never installed or executed). Supported: .ttf, .otf, .woff. WOFF2 needs the optional Brotli library, so it is refused with a clear message.
A font that cannot be read is refused with INVALID_FONT."""
from __future__ import annotations

import base64
import io
import logging
import re
import unicodedata

from fontTools import subset as ftsubset
from fontTools.misc.timeTools import timestampToString
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import newTable

from ..errors import ToolError
from . import file_common as fc
from .font_common import (
    choice, cmap_of, err, family_of, flag, font_engine, fval, ival, name_of, open_font, outline_kind, plain_name, pretty, report, safe_table, text, check_signature,
)
from .font_css import PRESET_RANGES

logging.getLogger("fontTools.subset").setLevel(logging.ERROR)
logging.getLogger("fontTools.ttLib").setLevel(logging.ERROR)

WEIGHT_NAMES = {100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black"}
WIDTH_NAMES = {1: "UltraCondensed", 2: "ExtraCondensed", 3: "Condensed", 4: "SemiCondensed", 5: "Normal", 6: "SemiExpanded", 7: "Expanded", 8: "ExtraExpanded", 9: "UltraExpanded"}
KIND_LABEL = {"ttf": "TrueType (.ttf)", "otf": "OpenType (.otf)", "woff": "WOFF (.woff)"}


def _kind_of(font, data: bytes) -> str:
    if data[:4] == b"wOFF":
        return "woff"
    return "otf" if data[:4] == b"OTTO" else "ttf"


def _date(font, which: str) -> str | None:
    t = safe_table(font, "head")
    try:
        v = getattr(t, which)
        return timestampToString(v) if v else None
    except Exception:  # noqa: BLE001
        return None


def _feature_tags(font, table: str):
    t = safe_table(font, table)
    try:
        fl = t.table.FeatureList
        sl = t.table.ScriptList
        return sorted({r.FeatureTag for r in fl.FeatureRecord}) if fl else [], sorted({r.ScriptTag for r in sl.ScriptRecord}) if sl else []
    except Exception:  # noqa: BLE001
        return [], []


def _embedding(fs: int) -> str:
    if fs & 0x0002:
        base = "Restricted: the font must not be embedded"
    elif fs & 0x0004:
        base = "Preview and print: it may be embedded for viewing and printing only"
    elif fs & 0x0008:
        base = "Editable: it may be embedded and the document may be edited"
    else:
        base = "Installable: it may be embedded and installed"
    extra = []
    if fs & 0x0100:
        extra.append("subsetting is not allowed")
    if fs & 0x0200:
        extra.append("only bitmap embedding is allowed")
    return base + (f" ({'; '.join(extra)})" if extra else "")


# ---------------------------------------------------------------------------------------------------------------------------- metadata & license
@font_engine
def font_metadata_license_inspector(name, data, o, limits):
    font = open_font(data)
    kind = _kind_of(font, data)
    os2, head, post, hhea, maxp = (safe_table(font, t) for t in ("OS/2", "head", "post", "hhea", "maxp"))
    wc = getattr(os2, "usWeightClass", None)
    wd = getattr(os2, "usWidthClass", None)
    fs_sel = getattr(os2, "fsSelection", 0) or 0
    fs_type = getattr(os2, "fsType", 0) or 0
    fvar = safe_table(font, "fvar")
    axes = []
    instances = []
    if fvar is not None:
        for a in fvar.axes:
            axes.append({"axis": a.axisTag, "name": name_of(font, a.axisNameID) or a.axisTag, "min": a.minValue, "default": a.defaultValue, "max": a.maxValue})
        for inst in fvar.instances[:60]:
            try:
                instances.append({"instance": font["name"].getDebugName(inst.subfamilyNameID) or "", "coordinates": ", ".join(f"{k} {pretty(v)}" for k, v in inst.coordinates.items())})
            except Exception:  # noqa: BLE001
                continue
    gsub, gscripts = _feature_tags(font, "GSUB")
    gpos, pscripts = _feature_tags(font, "GPOS")
    reader_tables = getattr(getattr(font, "reader", None), "tables", {}) or {}
    tables = [{"table": t, "bytes": getattr(reader_tables[t], "length", 0)} for t in sorted(reader_tables)]
    lic = name_of(font, 13)
    lic_url = name_of(font, 14)
    data_out = {
        "answer": f"{family_of(font)} {name_of(font, 17, 2)}".strip() + f" - {KIND_LABEL[kind]}, {getattr(maxp, 'numGlyphs', 0):,} glyphs",
        "file": fc.ascii_name(name), "format": KIND_LABEL[kind], "fileSize": fc.human_size(len(data)), "outlines": outline_kind(font), "glyphs": getattr(maxp, "numGlyphs", 0),
        "variableFont": "Yes" if fvar is not None else "No",
        "family": family_of(font), "style": name_of(font, 17, 2), "fullName": name_of(font, 4), "postScriptName": name_of(font, 6), "version": name_of(font, 5), "uniqueId": name_of(font, 3),
        "copyright": name_of(font, 0), "trademark": name_of(font, 7), "manufacturer": name_of(font, 8), "designer": name_of(font, 9), "description": name_of(font, 10),
        "vendorUrl": name_of(font, 11), "designerUrl": name_of(font, 12),
        "license": lic or "No license text is stored in this font.", "licenseUrl": lic_url or "No license URL is stored in this font.",
        "embeddingPermission": _embedding(fs_type) if os2 is not None else "Unknown (no OS/2 table)", "embeddingFlags": f"fsType = {fs_type}",
        "weightClass": f"{wc} ({WEIGHT_NAMES.get(wc, 'custom')})" if wc else "Unknown", "widthClass": f"{wd} ({WIDTH_NAMES.get(wd, 'custom')})" if wd else "Unknown",
        "italic": "Yes" if fs_sel & 1 or (getattr(head, "macStyle", 0) or 0) & 2 else "No", "bold": "Yes" if fs_sel & 32 or (getattr(head, "macStyle", 0) or 0) & 1 else "No",
        "monospaced": "Yes" if getattr(post, "isFixedPitch", 0) else "No", "italicAngle": getattr(post, "italicAngle", 0),
        "unitsPerEm": getattr(head, "unitsPerEm", None), "created": _date(font, "created"), "modified": _date(font, "modified"), "vendorId": (getattr(os2, "achVendID", "") or "").strip() or None,
        "scripts": ", ".join(sorted(set(gscripts + pscripts))) or "none listed", "layoutFeatures": ", ".join(sorted(set(gsub + gpos))) or "none",
        "licenseNote": "The license text and embedding flags come from the font itself. They are a guide, not legal advice: read the real license before you use a font on a website, in an app or in print.",
        "axesTable": axes or None, "instancesTable": instances or None, "tablesTable": tables,
    }
    return report("font-metadata-license-inspector", {k: v for k, v in data_out.items() if v is not None and v != ""}, limits)


# ---------------------------------------------------------------------------------------------------------------------------- metrics
def _glyph_height(font, ch: str, top: bool = True):
    cm = cmap_of(font)
    gname = cm.get(ord(ch))
    if not gname:
        return None
    try:
        gs = font.getGlyphSet()
        pen = BoundsPen(gs)
        gs[gname].draw(pen)
        if pen.bounds:
            return pen.bounds[3] if top else pen.bounds[1]
    except Exception:  # noqa: BLE001
        return None
    return None


@font_engine
def font_metrics_baseline_analyzer(name, data, o, limits):
    font = open_font(data)
    kind = _kind_of(font, data)
    head, hhea, os2, post = (safe_table(font, t) for t in ("head", "hhea", "OS/2", "post"))
    if head is None or hhea is None:
        raise err("INVALID_FONT", "This font has no 'head' or 'hhea' table, so its metrics cannot be read.")
    upm = head.unitsPerEm or 1000
    asc, desc, gap = hhea.ascent, hhea.descent, hhea.lineGap
    t_asc = getattr(os2, "sTypoAscender", None)
    t_desc = getattr(os2, "sTypoDescender", None)
    t_gap = getattr(os2, "sTypoLineGap", None)
    w_asc = getattr(os2, "usWinAscent", None)
    w_desc = getattr(os2, "usWinDescent", None)
    use_typo = bool((getattr(os2, "fsSelection", 0) or 0) & 128)
    cap = getattr(os2, "sCapHeight", 0) if getattr(os2, "version", 0) >= 2 else 0
    xh = getattr(os2, "sxHeight", 0) if getattr(os2, "version", 0) >= 2 else 0
    cap_source = xh_source = "OS/2 table"
    if not cap:
        cap, cap_source = _glyph_height(font, "H"), "measured from the glyph H"
    if not xh:
        xh, xh_source = _glyph_height(font, "x"), "measured from the glyph x"
    def em(v):
        return None if v is None else round(v / upm, 4)
    rows = [("unitsPerEm", upm, "Size of the design grid")]
    rows += [("hhea ascender", asc, "Used by macOS, iOS and Linux browsers"), ("hhea descender", desc, ""), ("hhea lineGap", gap, "Extra space between lines")]
    if t_asc is not None:
        rows += [("typo ascender", t_asc, "Used by Windows when USE_TYPO_METRICS is on"), ("typo descender", t_desc, ""), ("typo lineGap", t_gap, "")]
    if w_asc is not None:
        rows += [("win ascent", w_asc, "Used by Windows browsers (clips glyphs beyond it)"), ("win descent", w_desc, "")]
    if cap:
        rows.append(("capHeight", cap, f"Height of capitals ({cap_source})"))
    if xh:
        rows.append(("xHeight", xh, f"Height of lowercase x ({xh_source})"))
    rows.append(("bounding box", f"{head.xMin}, {head.yMin} to {head.xMax}, {head.yMax}", "Smallest box that holds every glyph"))
    table = [{"metric": k, "units": v, "inEm": em(v) if isinstance(v, (int, float)) else "", "meaning": m} for k, v, m in rows]
    line_normal = (asc - desc + gap) / upm
    warnings = []
    if t_asc is not None and (t_asc != asc or t_desc != desc or t_gap != gap):
        warnings.append({"warning": "hhea and typo metrics differ", "detail": "Windows and macOS may space lines differently. Check the font on both."})
    if w_asc is not None and (w_asc < max(asc, 0) or w_desc < abs(min(desc, 0))):
        warnings.append({"warning": "Windows metrics are smaller than hhea", "detail": "Tall letters or marks (for example Khmer vowels) can be clipped on Windows."})
    overrides = (f"@font-face {{\n  font-family: \"{family_of(font)} Fallback\";\n  src: local(\"Arial\");\n  ascent-override: {pretty(asc / upm * 100, 2)}%;\n"
                 f"  descent-override: {pretty(abs(desc) / upm * 100, 2)}%;\n  line-gap-override: {pretty(gap / upm * 100, 2)}%;\n}}")
    return report("font-metrics-baseline-analyzer", {
        "answer": f"{upm} units per em, ascender {asc}, descender {desc}, line height normal {line_normal:.3f}",
        "family": family_of(font), "format": KIND_LABEL[kind], "unitsPerEm": upm, "ascender": asc, "descender": desc, "lineGap": gap, "lineHeightNormal": round(line_normal, 4),
        "capHeight": cap, "xHeight": xh, "capHeightEm": em(cap), "xHeightEm": em(xh), "useTypoMetrics": "Yes" if use_typo else "No",
        "underlinePosition": getattr(post, "underlinePosition", None), "underlineThickness": getattr(post, "underlineThickness", None), "italicAngle": getattr(post, "italicAngle", None),
        "formula": "CSS line-height: normal = (ascender - descender + lineGap) / unitsPerEm, from the hhea table. Em ratios divide a value by unitsPerEm.",
        "metricsTable": table, "warningsTable": warnings or None, "fallbackOverrideCss": overrides,
        "note": "The override descriptors above make a fallback font take the same space as this font, which reduces layout shift while the web font loads.",
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- coverage
BLOCKS = [
    ("Basic Latin", 0x0000, 0x007F), ("Latin-1 Supplement", 0x0080, 0x00FF), ("Latin Extended-A", 0x0100, 0x017F), ("Latin Extended-B", 0x0180, 0x024F), ("IPA Extensions", 0x0250, 0x02AF),
    ("Spacing Modifier Letters", 0x02B0, 0x02FF), ("Combining Diacritical Marks", 0x0300, 0x036F), ("Greek and Coptic", 0x0370, 0x03FF), ("Cyrillic", 0x0400, 0x04FF), ("Armenian", 0x0530, 0x058F),
    ("Hebrew", 0x0590, 0x05FF), ("Arabic", 0x0600, 0x06FF), ("Devanagari", 0x0900, 0x097F), ("Bengali", 0x0980, 0x09FF), ("Tamil", 0x0B80, 0x0BFF), ("Thai", 0x0E00, 0x0E7F), ("Lao", 0x0E80, 0x0EFF),
    ("Myanmar", 0x1000, 0x109F), ("Georgian", 0x10A0, 0x10FF), ("Hangul Jamo", 0x1100, 0x11FF), ("Khmer", 0x1780, 0x17FF), ("Khmer Symbols", 0x19E0, 0x19FF), ("Latin Extended Additional", 0x1E00, 0x1EFF),
    ("Greek Extended", 0x1F00, 0x1FFF), ("General Punctuation", 0x2000, 0x206F), ("Superscripts and Subscripts", 0x2070, 0x209F), ("Currency Symbols", 0x20A0, 0x20CF), ("Letterlike Symbols", 0x2100, 0x214F),
    ("Number Forms", 0x2150, 0x218F), ("Arrows", 0x2190, 0x21FF), ("Mathematical Operators", 0x2200, 0x22FF), ("Box Drawing", 0x2500, 0x257F), ("Geometric Shapes", 0x25A0, 0x25FF),
    ("Miscellaneous Symbols", 0x2600, 0x26FF), ("Dingbats", 0x2700, 0x27BF), ("CJK Symbols and Punctuation", 0x3000, 0x303F), ("Hiragana", 0x3040, 0x309F), ("Katakana", 0x30A0, 0x30FF),
    ("CJK Unified Ideographs", 0x4E00, 0x9FFF), ("Hangul Syllables", 0xAC00, 0xD7AF), ("Alphabetic Presentation Forms", 0xFB00, 0xFB4F), ("Arabic Presentation Forms-B", 0xFE70, 0xFEFF),
    ("Halfwidth and Fullwidth Forms", 0xFF00, 0xFFEF), ("Emoticons (emoji)", 0x1F600, 0x1F64F),
]
_ASSIGNED_CACHE: dict[tuple[int, int], list[int]] = {}


def _assigned(lo: int, hi: int) -> list[int]:
    key = (lo, hi)
    if key not in _ASSIGNED_CACHE:
        _ASSIGNED_CACHE[key] = [c for c in range(lo, hi + 1) if unicodedata.category(chr(c)) not in ("Cn", "Cs", "Co", "Cc")]
    return _ASSIGNED_CACHE[key]


@font_engine
def font_glyph_unicode_coverage_checker(name, data, o, limits):
    font = open_font(data)
    cm = cmap_of(font)
    maxp = safe_table(font, "maxp")
    sample = str(o.raw.get("text") or "")
    if len(sample) > 5000:
        raise err("INVALID_RANGE", "Please enter at most 5,000 characters to check.")
    show_blocks = flag(o, "show_blocks", True)
    uniq = sorted({ord(c) for c in sample if c not in "\r\n\t"})
    missing = [c for c in uniq if c not in cm]
    rows = []
    if show_blocks:
        for bname, lo, hi in BLOCKS:
            assigned = _assigned(lo, hi)
            have = sum(1 for c in assigned if c in cm)
            if have:
                rows.append({"block": bname, "range": f"U+{lo:04X}-{hi:04X}", "supported": have, "characters": len(assigned), "coverage": f"{have / len(assigned) * 100:.1f}%"})
    _, gscripts = _feature_tags(font, "GSUB")
    khmer_cm = sum(1 for c in _assigned(0x1780, 0x17FF) if c in cm)
    khmer_total = len(_assigned(0x1780, 0x17FF))
    checks = [
        {"script": "Latin (A-Z, a-z, digits)", "result": "Full" if all(c in cm for c in list(range(0x41, 0x5B)) + list(range(0x61, 0x7B)) + list(range(0x30, 0x3A))) else "Incomplete"},
        {"script": "Khmer", "result": "Full" if khmer_cm == khmer_total else f"{khmer_cm} of {khmer_total}" if khmer_cm else "None"},
        {"script": "Cyrillic", "result": "Full" if all(c in cm for c in _assigned(0x0410, 0x044F)) else "Partial" if any(c in cm for c in _assigned(0x0400, 0x04FF)) else "None"},
        {"script": "Greek", "result": "Full" if all(c in cm for c in _assigned(0x0391, 0x03C9)) else "Partial" if any(c in cm for c in _assigned(0x0370, 0x03FF)) else "None"},
        {"script": "Thai", "result": "Full" if all(c in cm for c in _assigned(0x0E01, 0x0E3A)) else "Partial" if any(c in cm for c in _assigned(0x0E00, 0x0E7F)) else "None"},
        {"script": "CJK ideographs", "result": "Yes" if sum(1 for c in range(0x4E00, 0x4E80) if c in cm) > 64 else "Partial" if any(c in cm for c in range(0x4E00, 0x9FFF + 1, 64)) else "No"},
    ]
    out = {
        "answer": (f"{len(uniq) - len(missing)} of {len(uniq)} characters supported" if uniq else f"{len(cm):,} characters mapped to {getattr(maxp, 'numGlyphs', 0):,} glyphs"),
        "family": family_of(font), "glyphs": getattr(maxp, "numGlyphs", 0), "mappedCharacters": len(cm), "scriptTags": ", ".join(gscripts) or "none",
        "khmerShaping": ("Khmer layout tables found (khmr / khm2)" if any(s in ("khmr", "khm2") for s in gscripts) else "No Khmer layout script found: Khmer vowels and subscripts may not form correctly") if khmer_cm else None,
        "scriptChecks": checks,
    }
    if uniq:
        out.update({"checkedCharacters": len(uniq), "supportedCharacters": len(uniq) - len(missing), "missingCount": len(missing), "textCoverage": f"{(len(uniq) - len(missing)) / len(uniq) * 100:.1f}%",
                    "missingCharacters": " ".join(chr(c) for c in missing) if missing else None,
                    "missingTable": [{"character": chr(c) if chr(c).isprintable() else "", "code": f"U+{c:04X}", "name": unicodedata.name(chr(c), "unnamed")} for c in missing[:100]] or None})
    if rows:
        out["blockTable"] = rows
    return report("font-glyph-unicode-coverage-checker", {k: v for k, v in out.items() if v is not None}, limits)


# ---------------------------------------------------------------------------------------------------------------------------- converter
def _otf_to_ttf(font):
    glyph_order = font.getGlyphOrder()
    gs = font.getGlyphSet()
    quad = {}
    for gname in glyph_order:
        pen = TTGlyphPen(gs)
        gs[gname].draw(Cu2QuPen(pen, 1.0, reverse_direction=True))
        quad[gname] = pen.glyph()
    font["loca"] = newTable("loca")
    font["glyf"] = glyf = newTable("glyf")
    glyf.glyphOrder = glyph_order
    glyf.glyphs = quad
    del font["CFF "]
    if "VORG" in font:
        del font["VORG"]
    glyf.compile(font)
    hmtx = font["hmtx"]
    for gname, g in glyf.glyphs.items():
        if hasattr(g, "xMin"):
            hmtx[gname] = (hmtx[gname][0], g.xMin)
    font["maxp"] = maxp = newTable("maxp")
    maxp.tableVersion = 0x00010000
    maxp.numGlyphs = len(glyph_order)
    maxp.maxZones = 1
    for attr in ("maxTwilightPoints", "maxStorage", "maxFunctionDefs", "maxInstructionDefs", "maxStackElements", "maxSizeOfInstructions"):
        setattr(maxp, attr, 0)
    maxp.maxPoints = maxp.maxContours = maxp.maxCompositePoints = maxp.maxCompositeContours = maxp.maxComponentElements = maxp.maxComponentDepth = 0
    font["head"].glyphDataFormat = 0
    post = font["post"]
    post.formatType = 2.0
    post.extraNames = []
    post.mapping = {}
    post.glyphOrder = glyph_order
    font.sfntVersion = "\x00\x01\x00\x00"


def _ttf_to_otf(font):
    glyph_order = font.getGlyphOrder()
    gs = font.getGlyphSet()
    strings = {}
    for gname in glyph_order:
        pen = T2CharStringPen(gs[gname].width, gs)
        gs[gname].draw(pen)
        strings[gname] = pen.getCharString()
    ps = name_of(font, 6) or "Converted-Regular"
    info = {"FullName": name_of(font, 4) or ps, "FamilyName": name_of(font, 1) or ps, "version": name_of(font, 5) or "1.0"}
    from fontTools.fontBuilder import FontBuilder
    fb = FontBuilder(font=font, isTTF=False)
    for t in ("glyf", "loca", "fpgm", "prep", "cvt ", "hdmx", "LTSH", "VDMX", "gasp"):
        if t in font:
            del font[t]
    fb.isTTF = False
    fb.setupCFF(ps.replace(" ", "-")[:63], info, strings, {})
    font.sfntVersion = "OTTO"
    font["maxp"] = maxp = newTable("maxp")
    maxp.tableVersion = 0x00005000
    maxp.numGlyphs = len(glyph_order)
    font["head"].glyphDataFormat = 0
    font["post"].formatType = 3.0
    font["post"].extraNames = []
    font["post"].mapping = {}


@font_engine
def font_file_converter(name, data, o, limits):
    target = choice(o, "target", ["ttf", "otf", "woff"], "woff")
    kind = check_signature(name, data)
    font = open_font(data, lazy=False)
    is_cff = "CFF " in font or "CFF2" in font
    is_glyf = "glyf" in font
    src_outline = "otf" if is_cff else "ttf"
    if kind == target:
        raise err("INVALID_OPTION", f"This font is already a {target.upper()} file. Choose a different target format.")
    if target != "woff" and target != src_outline:
        if "fvar" in font or "CFF2" in font:
            raise err("INVALID_OPTION", "Variable fonts can be wrapped as TTF/OTF and WOFF but their outlines cannot be converted between TrueType and CFF here.")
        if target == "ttf" and not is_cff or target == "otf" and not is_glyf:
            raise err("INVALID_FONT", "This font has no outlines to convert.")
        try:
            (_otf_to_ttf if target == "ttf" else _ttf_to_otf)(font)
        except ToolError:
            raise
        except Exception as e:  # noqa: BLE001
            raise err("INVALID_FONT", f"The outlines of this font could not be converted ({type(e).__name__}).") from None
    font.flavor = "woff" if target == "woff" else None
    buf = io.BytesIO()
    try:
        font.save(buf)
    except Exception as e:  # noqa: BLE001
        raise err("INVALID_FONT", f"The converted font could not be written ({type(e).__name__}).") from None
    out = buf.getvalue()
    mime = {"ttf": "font/ttf", "otf": "font/otf", "woff": "font/woff"}[target]
    stem = fc.ascii_stem(name, "font")
    notes = []
    if target != "woff" and target != src_outline:
        notes.append("Outlines were converted; TrueType hinting instructions are dropped." if target == "otf" else "Curves were converted from cubic to quadratic within 1 font unit; PostScript hinting is dropped.")
    return fc.result(out, f"{stem}.{target}", mime, {"fromFormat": kind.upper(), "toFormat": target.upper(), "originalBytes": len(data), "newBytes": len(out), "note": " ".join(notes) or "Only the container changed; the outlines are identical."}, limits)


# ---------------------------------------------------------------------------------------------------------------------------- subsetter
def parse_unicodes(spec: str) -> set[int]:
    out: set[int] = set()
    for tok in re.split(r"[,\s]+", spec.strip()):
        if not tok:
            continue
        m = re.fullmatch(r"(?:[Uu]\+|0[xX])?([0-9A-Fa-f]{1,6})(?:-(?:[Uu]\+|0[xX])?([0-9A-Fa-f]{1,6}))?", tok)
        if not m:
            raise err("INVALID_RANGE", f"'{tok[:20]}' is not a Unicode code or range. Write U+0020-007E or U+1780.")
        a = int(m.group(1), 16)
        b = int(m.group(2), 16) if m.group(2) else a
        if b < a or b > 0x10FFFF:
            raise err("INVALID_RANGE", f"The range '{tok[:20]}' is not valid.")
        if len(out) + (b - a + 1) > 200000:
            raise err("INVALID_RANGE", "That selects too many characters (at most 200,000).")
        out.update(range(a, b + 1))
    return out


@font_engine
def font_subsetter(name, data, o, limits):
    kind = check_signature(name, data)
    sample = str(o.raw.get("text") or "")
    if len(sample) > 20000:
        raise err("INVALID_RANGE", "Please enter at most 20,000 characters.")
    unicodes = {ord(c) for c in sample if c not in "\r\n\t"}
    unicodes |= parse_unicodes(str(o.raw.get("unicodes") or ""))
    presets = [s.strip() for s in str(o.raw.get("presets") or "").split(",") if s.strip()]
    for p in presets:
        if p not in PRESET_RANGES:
            raise err("INVALID_OPTION", f"Unknown preset '{p[:30]}'. Choose from: {', '.join(PRESET_RANGES)}.")
        unicodes |= parse_unicodes(PRESET_RANGES[p])
    if not unicodes:
        raise err("INVALID_SELECTION", "Choose what to keep: type some text, a Unicode range such as U+0020-007E, or a preset such as latin.")
    keep_layout = flag(o, "keep_layout", True)
    keep_hinting = flag(o, "keep_hinting", False)
    out_fmt = choice(o, "output", ["same", "woff"], "same")
    font = open_font(data, lazy=False)
    cm = cmap_of(font)
    before_glyphs = font["maxp"].numGlyphs
    found = sorted(u for u in unicodes if u in cm)
    if not found:
        raise err("INVALID_SELECTION", "None of the characters you chose exist in this font, so there would be nothing left to keep.")
    opts = ftsubset.Options()
    opts.layout_features = ["*"] if keep_layout else ["kern", "liga", "clig", "calt", "ccmp", "locl", "mark", "mkmk", "abvs", "blws", "pres", "psts", "rlig", "rclt"]
    opts.hinting = keep_hinting
    opts.notdef_outline = True
    opts.name_IDs = ["*"]
    opts.name_legacy = True
    opts.name_languages = ["*"]
    opts.glyph_names = False
    opts.flavor = "woff" if out_fmt == "woff" or kind == "woff" else None
    try:
        sub = ftsubset.Subsetter(opts)
        sub.populate(unicodes=sorted(unicodes))
        sub.subset(font)
        buf = io.BytesIO()
        font.flavor = opts.flavor
        font.save(buf)
    except Exception as e:  # noqa: BLE001
        raise err("INVALID_FONT", f"This font could not be subset ({type(e).__name__}). It may be damaged.") from None
    out = buf.getvalue()
    ext = "woff" if opts.flavor else ("otf" if ("CFF " in font or "CFF2" in font) else "ttf")
    missing = sorted(u for u in unicodes if u not in cm and u >= 32)
    after_glyphs = font["maxp"].numGlyphs
    saved = round((1 - len(out) / len(data)) * 100, 1)
    meta = {"originalBytes": len(data), "newBytes": len(out), "savedPercent": saved, "glyphsBefore": before_glyphs, "glyphsAfter": after_glyphs, "charactersKept": len(found), "charactersNotInFont": len(missing),
            "note": "Keep a copy of the original font. A subset can only show the characters you chose. Check the font license: a few fonts do not allow subsetting."}
    return fc.result(out, f"{fc.ascii_stem(name, 'font')}-subset.{ext}", {"ttf": "font/ttf", "otf": "font/otf", "woff": "font/woff"}[ext], meta, limits)


# ---------------------------------------------------------------------------------------------------------------------------- base64
MAX_B64_BYTES = 3 * 1024 * 1024


@font_engine
def font_base64_data_uri_encoder(name, data, o, limits):
    kind = check_signature(name, data)
    if len(data) > MAX_B64_BYTES:
        raise err("FILE_TOO_LARGE", "Fonts over 3 MB make very large CSS. Subset the font first (Font Subsetter) or link it as a file instead.", 413)
    font = open_font(data)
    family = text(o, "family", "", 80) or family_of(font, "My Font")
    if not re.fullmatch(r"[^\x00-\x1f\x7f\"'`;{}<>\\()]{1,80}", family):
        raise err("INVALID_FONT_NAME", "The font family can use letters, numbers, spaces and dashes only: no quotes, brackets or semicolons.")
    weight = ival(o, "weight", "font weight", 400, 1, 1000)
    style = choice(o, "style", ["normal", "italic"], "normal")
    display = choice(o, "display", ["swap", "block", "fallback", "optional", "auto"], "swap")
    mime, fmt = {"ttf": ("font/ttf", "truetype"), "otf": ("font/otf", "opentype"), "woff": ("font/woff", "woff")}[kind]
    b64 = base64.b64encode(data).decode("ascii")
    css = (f"@font-face {{\n  font-family: \"{family}\";\n  font-style: {style};\n  font-weight: {weight};\n  font-display: {display};\n"
           f"  src: url(\"data:{mime};base64,{b64}\") format(\"{fmt}\");\n}}\n")
    inc = round((len(css) / len(data) - 1) * 100, 1)
    return fc.result(css.encode("ascii"), f"{fc.ascii_stem(name, 'font')}-base64.css", "text/css", {
        "fontBytes": len(data), "cssBytes": len(css), "sizeIncrease": f"{inc}%", "family": family,
        "note": "Base64 makes the font about 33% bigger and it cannot be cached on its own. Use it for small fonts (icons, one heading) or single-file emails and demos; use a normal file for the rest."}, limits)
