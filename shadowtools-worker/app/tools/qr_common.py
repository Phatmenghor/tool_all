"""Shared helpers for the 22 QR & Barcode Tools (qr_generate, barcode_generate, qr_scan, qr_sheets).

Everything is local: segno draws QR codes, python-barcode encodes 1D symbols (bars are drawn here with Pillow / SVG / reportlab so the look is
controlled), and zxing-cpp reads both back. Payload builders escape every user field, so a newline or semicolon typed into a name, password or
description can never add a forged field to a Wi-Fi, vCard or calendar payload."""
from __future__ import annotations

import io
import re
import unicodedata
from dataclasses import dataclass

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc

MAX_BATCH = 200                 # items in one bulk ZIP or label sheet
MAX_PAGES = 40                  # pages in one label sheet PDF
MAX_QR_BYTES = 2_000            # one QR payload
MAX_LINE = 1_000                # one bulk line
MAX_SCAN_FILES = 10
MAX_SCAN_PAGES = 50
IMAGE_EXT = [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".tif", ".tiff"]
_CTRL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_HEX = re.compile(r"#[0-9a-fA-F]{6}")
_EMAIL = re.compile(r"[^\s@<>\"',;:\\]+@[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?\.[A-Za-z]{2,}")


# ----------------------------------------------------------------------------------------------------------------------- options
def _bare(label: str) -> str:
    """'the recipient email address' -> 'recipient email address', so 'a valid ...' reads correctly."""
    return label[4:] if label.lower().startswith("the ") else label


def clean_line(s: str | None, *, label: str = "value", max_len: int = 500, required: bool = False) -> str:
    """One line of text: control characters removed, line breaks turned into spaces."""
    s = unicodedata.normalize("NFC", (s or ""))
    s = re.sub(r"[\r\n  ]+", " ", s)
    s = _CTRL.sub("", s).strip()
    if required and not s:
        raise ToolError("MISSING_OPTION", f"Please fill in {label}.")
    if len(s) > max_len:
        raise ToolError("INVALID_OPTION", f"{label[:1].upper() + label[1:]} is too long (at most {max_len} characters).")
    return s


def clean_block(s: str | None, *, label: str = "text", max_len: int = 1000) -> str:
    """Multi-line text: control characters removed, line breaks normalised to \\n."""
    s = unicodedata.normalize("NFC", (s or "")).replace("\r\n", "\n").replace("\r", "\n")
    s = _CTRL.sub("", s).strip()
    if len(s) > max_len:
        raise ToolError("INVALID_OPTION", f"{label[:1].upper() + label[1:]} is too long (at most {max_len} characters).")
    return s


def hex_color(o: Opts, name: str, default: str) -> str:
    v = (o.str(name, default, max_len=20) or default).strip()
    if not _HEX.fullmatch(v):
        raise ToolError("INVALID_OPTION", f"The {name} colour must be a hex colour like {default}.")
    return v.lower()


def rgb(hexcolor: str) -> tuple[int, int, int]:
    return int(hexcolor[1:3], 16), int(hexcolor[3:5], 16), int(hexcolor[5:7], 16)


def lum(hexcolor: str) -> float:
    def ch(c: int) -> float:
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb(hexcolor)
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast(a: str, b: str) -> float:
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def check_colors(dark: str, light: str) -> str | None:
    """A QR or barcode needs a dark foreground on a light background; returns a warning when the colours would be hard to scan."""
    ratio = contrast(dark, light)
    if ratio < 2.5:
        raise ToolError("LOW_CONTRAST", "The two colours are too close, so the code could not be scanned. Use a dark colour on a light background.")
    if lum(dark) > lum(light):
        return "The code is lighter than its background (inverted). Many scanners cannot read inverted codes."
    return None


def lines_in(o: Opts, name: str, *, label: str, max_items: int = MAX_BATCH, max_line: int = MAX_LINE) -> list[str]:
    raw = o.str(name, "", max_len=max_items * (max_line + 2) + 10_000) or ""
    out = [clean_line(ln, label=label, max_len=max_line) for ln in raw.replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    out = [ln for ln in out if ln]
    if not out:
        raise ToolError("MISSING_OPTION", f"Please enter at least one {label}, one per line.")
    if len(out) > max_items:
        raise ToolError("TOO_MANY_ITEMS", f"You entered {len(out)} lines. The limit is {max_items} per batch. Split the list and run it again.", 413)
    return out


# ----------------------------------------------------------------------------------------------------------------------- payload escaping
def esc_wifi(s: str) -> str:
    """Wi-Fi QR fields: backslash, semicolon, comma, colon and double quote are escaped with a backslash."""
    return re.sub(r'([\\;,:"])', r"\\\1", s)


def esc_vcard(s: str) -> str:
    """vCard 3.0 text values: backslash, semicolon and comma are escaped; line breaks become \\n."""
    s = s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
    return s.replace("\r\n", "\n").replace("\r", "\n").replace("\n", "\\n")


def esc_ical(s: str) -> str:
    """iCalendar TEXT values: same rules as vCard (RFC 5545 section 3.3.11)."""
    return esc_vcard(s)


def fold_ical(line: str) -> str:
    """RFC 5545 folds lines longer than 75 octets; the fold never splits a UTF-8 character."""
    raw = line.encode("utf-8")
    if len(raw) <= 75:
        return line
    parts, cur, cur_len = [], "", 0
    limit = 75
    for ch in line:
        n = len(ch.encode("utf-8"))
        if cur_len + n > limit:
            parts.append(cur)
            cur, cur_len, limit = "", 0, 74
        cur += ch
        cur_len += n
    parts.append(cur)
    return "\r\n ".join(parts)


def phone_number(s: str, *, label: str = "phone number", min_digits: int = 5, max_digits: int = 15) -> str:
    s = clean_line(s, label=label, max_len=40, required=True)
    plus = s.startswith("+")
    digits = re.sub(r"\D", "", s)
    if not re.fullmatch(r"[+\d\s().-]+", s) or not (min_digits <= len(digits) <= max_digits):
        raise ToolError("INVALID_OPTION", f"Please enter a valid {_bare(label)} with {min_digits}-{max_digits} digits, for example +85512345678.")
    return ("+" if plus else "") + digits


def email_addr(s: str, *, label: str = "email address", required: bool = True) -> str:
    s = clean_line(s, label=label, max_len=254, required=required)
    if s and not _EMAIL.fullmatch(s):
        raise ToolError("INVALID_OPTION", f"Please enter a valid {_bare(label)}, for example name@example.com.")
    return s


def web_url(s: str, *, label: str = "web address", required: bool = False) -> str:
    s = clean_line(s, label=label, max_len=1500, required=required)
    if s and not re.fullmatch(r"https?://[^\s<>\"']+", s, re.I):
        raise ToolError("INVALID_OPTION", f"The {label} must start with http:// or https:// and contain no spaces.")
    return s


# ----------------------------------------------------------------------------------------------------------------------- QR
def make_qr(text: str, ec: str = "M"):
    import segno
    if not text:
        raise ToolError("MISSING_OPTION", "There is nothing to encode.")
    if len(text.encode("utf-8")) > MAX_QR_BYTES:
        raise ToolError("INPUT_TOO_LARGE", "A QR code can hold about 2,000 characters at most. Shorten the text.", 413)
    try:
        return segno.make(text, error=ec.lower(), micro=False, boost_error=False)
    except (segno.DataOverflowError, ValueError):
        raise ToolError("INPUT_TOO_LARGE", "This text is too long for a QR code at this error-correction level. Shorten it or choose a lower level.", 413) from None


def qr_matrix(qr) -> list[list[int]]:
    return [list(row) for row in qr.matrix]


def qr_bytes(qr, kind: str, scale: int, border: int, dark: str, light: str) -> bytes:
    buf = io.BytesIO()
    if kind == "svg":
        qr.save(buf, kind="svg", scale=scale, border=border, dark=dark, light=light, xmldecl=True, nl=False)
    else:
        qr.save(buf, kind="png", scale=scale, border=border, dark=dark, light=light)
    return buf.getvalue()


def qr_result(text: str, o: Opts, limits, *, suffix: str, meta: dict | None = None, filename: str | None = None) -> fc.Result:
    """The common 'make a QR code from this payload' tail used by every specialised QR generator: format, size, colours and error correction."""
    ec = o.str("errorCorrection", "M", choices=("L", "M", "Q", "H")) or "M"
    kind = o.str("format", "png", choices=("png", "svg")) or "png"
    scale = o.int("scale", 8, 1, 40) or 8
    border = o.int("border", 4, 0, 20)
    border = 4 if border is None else border
    dark, light = hex_color(o, "dark", "#000000"), hex_color(o, "light", "#ffffff")
    warn = check_colors(dark, light)
    qr = make_qr(text, ec)
    w, h = qr.symbol_size(scale=scale, border=border)
    if w * h > 60_000_000:
        raise ToolError("IMAGE_TOO_LARGE", "The picture would be too large. Lower the size per square.", 413)
    data = qr_bytes(qr, kind, scale, border, dark, light)
    m = {"version": qr.version, "errorCorrection": ec, "widthPx": w, "heightPx": h, "characters": len(text)}
    if warn:
        m["note"] = warn
    m.update(meta or {})
    mime = "image/svg+xml" if kind == "svg" else "image/png"
    return fc.result(data, filename or f"{suffix}.{kind}", mime, m, limits)


QR_STYLE_OPTIONS = ("errorCorrection", "format", "scale", "border", "dark", "light")


# ----------------------------------------------------------------------------------------------------------------------- 1D barcodes
def _ean_check(body: str) -> int:
    """GTIN / EAN / UPC check digit for a body without its check digit (weights 3,1 from the right)."""
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(body)))
    return (10 - total % 10) % 10


def isbn10_check(body9: str) -> str:
    total = sum((10 - i) * int(d) for i, d in enumerate(body9))
    c = (11 - total % 11) % 11
    return "X" if c == 10 else str(c)


@dataclass
class Code:
    kind: str          # code128, code39, ean13, ean8, upca, itf, isbn13, isbn10
    text: str          # the full human-readable code, check digit included
    encode: str        # what python-barcode encodes
    bits: str          # modules, '1' = bar
    note: str | None = None
    check_digit: str | None = None
    computed: bool = False


KINDS = ("code128", "code39", "ean13", "ean8", "upca", "itf", "isbn13", "isbn10")
FIXED = {"ean13": 13, "ean8": 8, "upca": 12}


def normalise_digits(raw: str, kind: str) -> str:
    s = re.sub(r"[\s-]", "", raw or "")
    if kind == "isbn10":
        s = s.upper()
        if not re.fullmatch(r"\d{9}[\dX]|\d{9}", s):
            raise ToolError("INVALID_BARCODE", "An ISBN-10 has 9 digits plus a check digit (0-9 or X). Spaces and hyphens are ignored.")
        return s
    if not s.isdigit():
        raise ToolError("INVALID_BARCODE", f"{kind.upper()} codes contain digits only (0-9). Spaces and hyphens are ignored.")
    return s


def _bits(kind_lib: str, value: str, **kw) -> str:
    import barcode
    try:
        cls = barcode.get_barcode_class(kind_lib)
        built = cls(value, **kw).build()
    except ToolError:
        raise
    except Exception as e:  # python-barcode raises IllegalCharacterError / NumberOfDigitsError / BarcodeError
        raise ToolError("INVALID_BARCODE", f"This value cannot be encoded as {kind_lib.upper()}: {str(e)[:160]}") from None
    return "".join(built)


def build_code(kind: str, raw: str) -> Code:
    """Validate `raw` for `kind` and produce its modules. EAN / UPC / ISBN accept the body (check digit is added) or the full code (check digit is verified)."""
    if kind not in KINDS:
        raise ToolError("INVALID_OPTION", f"Unknown barcode type '{kind}'.")
    raw = (raw or "").strip()
    if not raw:
        raise ToolError("MISSING_OPTION", "Please enter the value to encode.")
    if kind in ("ean13", "ean8", "upca", "isbn13"):
        n = {"ean13": 13, "ean8": 8, "upca": 12, "isbn13": 13}[kind]
        s = normalise_digits(raw, kind)
        if len(s) not in (n - 1, n):
            raise ToolError("INVALID_BARCODE", f"{kind.upper()} needs {n - 1} digits (the check digit is added for you) or all {n} digits. You entered {len(s)}.")
        if kind == "isbn13" and not s.startswith(("978", "979")):
            raise ToolError("INVALID_BARCODE", "An ISBN-13 starts with 978 or 979.")
        body = s[: n - 1]
        check = str(_ean_check(body))
        computed = len(s) == n - 1
        if not computed and s[-1] != check:
            raise ToolError("INVALID_CHECKSUM", f"The check digit is wrong: {s} ends in {s[-1]} but should end in {check}. Remove the last digit to have it added for you.")
        full = body + check
        lib = {"ean13": "ean13", "isbn13": "ean13", "ean8": "ean8", "upca": "upca"}[kind]
        return Code(kind, full, body, _bits(lib, body), None, check, computed)
    if kind == "isbn10":
        s = normalise_digits(raw, kind)
        body = s[:9]
        check = isbn10_check(body)
        computed = len(s) == 9
        if not computed and s[-1] != check:
            raise ToolError("INVALID_CHECKSUM", f"The ISBN-10 check digit is wrong: it should be {check}. Remove the last character to have it added for you.")
        isbn13_body = "978" + body
        c13 = str(_ean_check(isbn13_body))
        note = f"An ISBN-10 is printed as the EAN-13 barcode {isbn13_body + c13}."
        return Code(kind, body + check, isbn13_body, _bits("ean13", isbn13_body), note, check, computed)
    if kind == "itf":
        s = normalise_digits(raw, kind)
        note = None
        if len(s) % 2:
            s, note = "0" + s, "ITF needs an even number of digits, so a leading 0 was added."
        if len(s) > 80:
            raise ToolError("INVALID_BARCODE", "An ITF barcode can hold at most 80 digits.")
        return Code(kind, s, s, _bits("itf", s), note)
    if kind == "code39":
        s = raw.upper()
        if not re.fullmatch(r"[0-9A-Z \-.$/+%]+", s):
            raise ToolError("INVALID_BARCODE", "Code 39 can hold digits, capital letters, space and - . $ / + % only.")
        if len(s) > 80:
            raise ToolError("INVALID_BARCODE", "A Code 39 barcode can hold at most 80 characters.")
        return Code(kind, s, s, _bits("code39", s, add_checksum=False), "Letters were turned into capitals." if s != raw else None)
    # code128
    try:
        raw.encode("ascii")
    except UnicodeEncodeError:
        raise ToolError("INVALID_BARCODE", "Code 128 can hold standard keyboard characters (ASCII) only. Khmer and accented letters need a QR code instead.") from None
    if any(ord(c) < 32 or ord(c) == 127 for c in raw):
        raise ToolError("INVALID_BARCODE", "Code 128 text cannot contain control characters or line breaks.")
    if len(raw) > 80:
        raise ToolError("INVALID_BARCODE", "A Code 128 barcode can hold at most 80 characters.")
    return Code(kind, raw, raw, _bits("code128", raw))


def runs(bits: str) -> list[tuple[int, int]]:
    """(start, length) of every run of bars in the module string."""
    out, i = [], 0
    while i < len(bits):
        if bits[i] == "1":
            j = i
            while j < len(bits) and bits[j] == "1":
                j += 1
            out.append((i, j - i))
            i = j
        else:
            i += 1
    return out


def _font(size: int):
    from PIL import ImageFont
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # very old Pillow
        return ImageFont.load_default()


def barcode_png(code: Code, *, module: int, height: int, quiet: int, dark: str, light: str, show_text: bool) -> bytes:
    from PIL import Image, ImageDraw
    n = len(code.bits)
    text_h = max(14, module * 7) if show_text else 0
    w = (n + 2 * quiet) * module
    h = height + text_h + (module * 2 if show_text else 0) + module * 2
    if w * h > 40_000_000:
        raise ToolError("IMAGE_TOO_LARGE", "The picture would be too large. Lower the bar width or the height.", 413)
    img = Image.new("RGB", (w, h), rgb(light))
    d = ImageDraw.Draw(img)
    top = module * 2
    for start, ln in runs(code.bits):
        x0 = (quiet + start) * module
        d.rectangle([x0, top, x0 + ln * module - 1, top + height - 1], fill=rgb(dark))
    if show_text:
        f = _font(text_h)
        tw = d.textlength(code.text, font=f)
        d.text(((w - tw) / 2, top + height + module), code.text, fill=rgb(dark), font=f)
    out = io.BytesIO()
    img.save(out, "PNG", optimize=True)
    return out.getvalue()


def _xml(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def barcode_svg(code: Code, *, module: int, height: int, quiet: int, dark: str, light: str, show_text: bool) -> str:
    n = len(code.bits)
    text_h = max(14, module * 7) if show_text else 0
    w = (n + 2 * quiet) * module
    h = height + text_h + (module * 2 if show_text else 0) + module * 2
    top = module * 2
    path = "".join(f"M{(quiet + s) * module} {top}h{ln * module}v{height}h-{ln * module}z" for s, ln in runs(code.bits))
    parts = [f'<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
             f'<rect width="100%" height="100%" fill="{light}"/>', f'<path d="{path}" fill="{dark}"/>']
    if show_text:
        parts.append(f'<text x="{w / 2}" y="{top + height + module + text_h * 0.8:.1f}" font-family="monospace" font-size="{text_h}" text-anchor="middle" fill="{dark}">{_xml(code.text)}</text>')
    parts.append("</svg>\n")
    return "".join(parts)


def barcode_options(o: Opts) -> dict:
    return {
        "module": o.int("barWidth", 3, 1, 12) or 3,
        "height": o.int("height", 100, 20, 600) or 100,
        "quiet": o.int("quietZone", 10, 4, 30) or 10,
        "show_text": o.bool("showText", True),
    }


def barcode_file(code: Code, o: Opts, limits, *, fmt: str | None = None, name: str | None = None, meta: dict | None = None) -> fc.Result:
    fmt = fmt or (o.str("format", "png", choices=("png", "svg")) or "png")
    dark, light = hex_color(o, "dark", "#000000"), hex_color(o, "light", "#ffffff")
    check_colors(dark, light)
    kw = barcode_options(o)
    m = {"type": code.kind, "code": code.text, "modules": len(code.bits)}
    if code.check_digit is not None:
        m["checkDigit"] = code.check_digit
        m["checkDigitAdded"] = code.computed
    if code.note:
        m["note"] = code.note
    m.update(meta or {})
    stem = name or f"{code.kind}-{fc.ascii_stem(code.text, 'code')}"
    if fmt == "svg":
        data = barcode_svg(code, dark=dark, light=light, **kw).encode("utf-8")
        return fc.result(data, f"{stem}.svg", "image/svg+xml", m, limits)
    return fc.result(barcode_png(code, dark=dark, light=light, **kw), f"{stem}.png", "image/png", m, limits)


# ----------------------------------------------------------------------------------------------------------------------- decoding
def classify(text: str) -> dict:
    """Describe what a scanned text is (a link, Wi-Fi, vCard ...) without ever opening or following it."""
    t = text.strip()
    low = t.lower()
    if low.startswith("wifi:"):
        fields: dict[str, str] = {}
        body, buf, key, esc = t[5:], "", None, False
        # parse KEY:VALUE; pairs honouring backslash escapes
        cur = ""
        for ch in body:
            if esc:
                cur += ch
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == ";":
                if ":" in cur:
                    k, _, v = cur.partition(":")
                    fields[k] = v
                cur = ""
            else:
                cur += ch
        return {"contentType": "wifi", "wifi": {"network": fields.get("S", ""), "security": fields.get("T", ""), "hidden": fields.get("H", "").lower() == "true", "hasPassword": bool(fields.get("P"))}}
    if low.startswith(("http://", "https://")):
        return {"contentType": "url", "url": t}
    if low.startswith("begin:vcard"):
        names = [ln.split(":", 1)[1] for ln in t.splitlines() if ln.upper().startswith("FN:")]
        return {"contentType": "vcard", "name": names[0] if names else ""}
    if low.startswith("begin:vcalendar") or low.startswith("begin:vevent"):
        sm = [ln.split(":", 1)[1] for ln in t.splitlines() if ln.upper().startswith("SUMMARY")]
        return {"contentType": "calendar", "summary": sm[0] if sm else ""}
    if low.startswith("mailto:"):
        return {"contentType": "email", "address": t[7:].split("?", 1)[0]}
    if low.startswith(("tel:",)):
        return {"contentType": "phone", "number": t[4:]}
    if low.startswith(("sms:", "smsto:")):
        return {"contentType": "sms", "number": re.split(r"[:?]", t, 2)[1] if ":" in t else ""}
    if low.startswith("geo:"):
        return {"contentType": "location", "coordinates": t[4:].split("?", 1)[0]}
    if re.fullmatch(r"\d{8}|\d{12}|\d{13}", t):
        return {"contentType": "number", "digits": len(t)}
    return {"contentType": "text"}


def decode_image(img, *, qr: bool, barcodes: bool, hard: bool = True) -> list[dict]:
    """Read every code in a Pillow image. Nothing is opened or followed: results are only text and shapes."""
    import zxingcpp
    BF = zxingcpp.BarcodeFormat
    fmts = BF.NONE
    if qr:
        for name in ("QRCode", "MicroQRCode", "rMQRCode"):
            if hasattr(BF, name):
                fmts = fmts | getattr(BF, name)
    if barcodes:
        fmts = fmts | BF.LinearCodes
    from PIL import Image
    if img.mode not in ("L", "RGB"):
        bg = Image.new("RGB", img.size, (255, 255, 255))
        rgba = img.convert("RGBA")
        bg.paste(rgba, mask=rgba.getchannel("A"))
        img = bg
    try:
        found = zxingcpp.read_barcodes(img, formats=fmts, try_rotate=hard, try_downscale=hard, try_invert=hard)
    except Exception:
        raise ToolError("SCAN_FAILED", "The scanner could not read this picture. Try a clearer or larger picture.", 422) from None
    out = []
    for r in found:
        if not r.valid:
            continue
        p = r.position
        try:
            box = {"x": min(p.top_left.x, p.bottom_left.x), "y": min(p.top_left.y, p.top_right.y), "width": abs(p.top_right.x - p.top_left.x), "height": abs(p.bottom_left.y - p.top_left.y)}
        except Exception:
            box = None
        text = r.text
        item = {"type": r.format.name, "text": text, "characters": len(text)}
        if r.format.name.endswith("QRCode") or r.format.name == "QRCode":
            item.update(classify(text))
        elif r.format.name in ("EAN13", "EAN8", "UPCA", "UPCE", "ITF", "Code128", "Code39"):
            item["contentType"] = "barcode"
        if box:
            item["position"] = box
        out.append(item)
    return out
