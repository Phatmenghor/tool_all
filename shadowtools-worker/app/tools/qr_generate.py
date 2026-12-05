"""QR & Barcode Tools - QR code generators (10): wifi-qr-generator, vcard-qr-generator, email-qr-generator, sms-qr-generator, phone-qr-generator,
geo-location-qr-generator, calendar-event-qr-generator, whatsapp-qr-generator, styled-qr-code-generator, bulk-qr-code-generator.

Every user field is escaped for its payload format (Wi-Fi, vCard, iCalendar, mailto) so a typed newline or semicolon cannot add a forged field."""
from __future__ import annotations

import datetime as dt
import hashlib
import io
import math
from urllib.parse import quote

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import file_tabular as ft
from . import image_common as ic
from . import qr_common as q


def _reject_files(files) -> None:
    if files:
        raise ToolError("WRONG_FILE_COUNT", "This tool does not take files.")


# ---------------------------------------------------------------------------------------------------------------------------- Wi-Fi
def wifi_qr_generator(files, extra, options, limits):
    _reject_files(files)
    o = Opts(options)
    ssid = q.clean_line(o.str("ssid", ""), label="the network name", max_len=64, required=True)
    if len(ssid.encode("utf-8")) > 32:
        raise ToolError("INVALID_OPTION", "A Wi-Fi network name can be 32 bytes at most.")
    sec = o.str("security", "WPA", choices=("WPA", "WEP", "nopass")) or "WPA"
    pw = q.clean_line(o.str("password", ""), label="the password", max_len=100)
    if sec == "WPA" and not (8 <= len(pw) <= 63):
        raise ToolError("INVALID_PASSWORD", "A WPA / WPA2 / WPA3 password must be 8 to 63 characters.")
    if sec == "WEP" and not (len(pw) in (5, 13) or (len(pw) in (10, 26) and all(c in "0123456789abcdefABCDEF" for c in pw))):
        raise ToolError("INVALID_PASSWORD", "A WEP key is 5 or 13 characters, or 10 or 26 hexadecimal digits.")
    hidden = o.bool("hidden", False)

    def field(v: str) -> str:
        e = q.esc_wifi(v)
        return f'"{e}"' if v and all(c in "0123456789abcdefABCDEF" for c in v) else e   # a value that looks like hex is quoted so readers do not decode it as hex

    parts = [f"T:{sec}", f"S:{field(ssid)}"]
    if sec != "nopass":
        parts.append(f"P:{field(pw)}")
    if hidden:
        parts.append("H:true")
    text = "WIFI:" + ";".join(parts) + ";;"
    return q.qr_result(text, o, limits, suffix="wifi-qr", meta={"network": ssid, "security": sec, "hidden": hidden, "hasPassword": sec != "nopass"})


# ---------------------------------------------------------------------------------------------------------------------------- vCard
def vcard_qr_generator(files, extra, options, limits):
    _reject_files(files)
    o = Opts(options)
    first = q.clean_line(o.str("firstName", ""), label="the first name", max_len=100)
    last = q.clean_line(o.str("lastName", ""), label="the last name", max_len=100)
    org = q.clean_line(o.str("organization", ""), label="the organization", max_len=150)
    title = q.clean_line(o.str("jobTitle", ""), label="the job title", max_len=150)
    if not (first or last or org):
        raise ToolError("MISSING_OPTION", "Please fill in at least a name or an organization.")
    phone = q.phone_number(o.str("phone", ""), min_digits=5) if (o.str("phone", "") or "").strip() else ""
    mobile = q.phone_number(o.str("mobile", ""), min_digits=5) if (o.str("mobile", "") or "").strip() else ""
    email = q.email_addr(o.str("email", ""), required=False)
    site = q.web_url(o.str("website", ""), label="website")
    street = q.clean_line(o.str("street", ""), label="the street", max_len=200)
    city = q.clean_line(o.str("city", ""), label="the city", max_len=100)
    region = q.clean_line(o.str("region", ""), label="the province or state", max_len=100)
    postal = q.clean_line(o.str("postalCode", ""), label="the postal code", max_len=20)
    country = q.clean_line(o.str("country", ""), label="the country", max_len=100)
    note = q.clean_block(o.str("note", ""), label="the note", max_len=400)
    e = q.esc_vcard
    full = " ".join(x for x in (first, last) if x) or org
    lines = ["BEGIN:VCARD", "VERSION:3.0", f"N:{e(last)};{e(first)};;;", f"FN:{e(full)}"]
    if org:
        lines.append(f"ORG:{e(org)}")
    if title:
        lines.append(f"TITLE:{e(title)}")
    if phone:
        lines.append(f"TEL;TYPE=WORK,VOICE:{phone}")
    if mobile:
        lines.append(f"TEL;TYPE=CELL:{mobile}")
    if email:
        lines.append(f"EMAIL;TYPE=INTERNET:{email}")
    if site:
        lines.append(f"URL:{site}")
    if any((street, city, region, postal, country)):
        lines.append("ADR;TYPE=WORK:;;" + ";".join(e(x) for x in (street, city, region, postal, country)))
    if note:
        lines.append(f"NOTE:{e(note)}")
    lines.append("END:VCARD")
    return q.qr_result("\r\n".join(lines), o, limits, suffix="vcard-qr", meta={"contact": full, "fields": len(lines) - 4})


# ---------------------------------------------------------------------------------------------------------------------------- email / SMS / phone
def email_qr_generator(files, extra, options, limits):
    _reject_files(files)
    o = Opts(options)
    to = q.email_addr(o.str("to", ""), label="the recipient email address")
    subject = q.clean_line(o.str("subject", ""), label="the subject", max_len=200)
    body = q.clean_block(o.str("body", ""), label="the message", max_len=800)
    cc = q.email_addr(o.str("cc", ""), label="the Cc address", required=False)
    pairs = [("cc", cc), ("subject", subject), ("body", body)]
    query = "&".join(f"{k}={quote(v, safe='')}" for k, v in pairs if v)
    text = f"mailto:{to}" + (f"?{query}" if query else "")
    return q.qr_result(text, o, limits, suffix="email-qr", meta={"to": to})


def sms_qr_generator(files, extra, options, limits):
    _reject_files(files)
    o = Opts(options)
    num = q.phone_number(o.str("number", ""))
    msg = q.clean_block(o.str("message", ""), label="the message", max_len=500).replace("\n", " ")
    return q.qr_result(f"SMSTO:{num}:{msg}", o, limits, suffix="sms-qr", meta={"number": num})


def phone_qr_generator(files, extra, options, limits):
    _reject_files(files)
    o = Opts(options)
    num = q.phone_number(o.str("number", ""))
    return q.qr_result(f"tel:{num}", o, limits, suffix="phone-qr", meta={"number": num})


# ---------------------------------------------------------------------------------------------------------------------------- location
def _coord(o: Opts, name: str, lo: float, hi: float, label: str) -> float:
    raw = (o.str(name, "") or "").strip().replace(",", ".")
    if not raw:
        raise ToolError("INVALID_COORDINATES", f"Please enter the {label}.")
    try:
        v = float(raw)
    except ValueError:
        raise ToolError("INVALID_COORDINATES", f"The {label} must be a number such as 11.5564.") from None
    if math.isnan(v) or math.isinf(v) or not (lo <= v <= hi):
        raise ToolError("INVALID_COORDINATES", f"The {label} must be between {lo:g} and {hi:g}.")
    return v


def geo_location_qr_generator(files, extra, options, limits):
    _reject_files(files)
    o = Opts(options)
    lat = _coord(o, "latitude", -90, 90, "latitude")
    lon = _coord(o, "longitude", -180, 180, "longitude")
    label = q.clean_line(o.str("label", ""), label="the place name", max_len=120).replace("(", " ").replace(")", " ").strip()
    style = o.str("style", "geo", choices=("geo", "maps")) or "geo"
    f = lambda v: f"{v:.6f}".rstrip("0").rstrip(".")  # noqa: E731
    pos = f"{f(lat)},{f(lon)}"
    if style == "maps":
        text = f"https://www.google.com/maps?q={pos}"
    else:
        text = f"geo:{pos}" + (f"?q={pos}({quote(label, safe='')})" if label else "")
    return q.qr_result(text, o, limits, suffix="location-qr", meta={"latitude": float(f(lat)), "longitude": float(f(lon)), "style": style})


# ---------------------------------------------------------------------------------------------------------------------------- calendar
def _date(s: str, label: str) -> dt.date:
    try:
        return dt.date.fromisoformat((s or "").strip())
    except ValueError:
        raise ToolError("INVALID_DATE", f"Please enter the {label} as YYYY-MM-DD, for example 2026-12-31.") from None


def _time(s: str, label: str) -> dt.time:
    try:
        t = dt.time.fromisoformat((s or "").strip() or "00:00")
    except ValueError:
        raise ToolError("INVALID_DATE", f"Please enter the {label} as HH:MM, for example 14:30.") from None
    return t.replace(second=0, microsecond=0)


def calendar_event_qr_generator(files, extra, options, limits):
    _reject_files(files)
    o = Opts(options)
    title = q.clean_line(o.str("title", ""), label="the event title", max_len=200, required=True)
    location = q.clean_line(o.str("location", ""), label="the location", max_len=200)
    desc = q.clean_block(o.str("description", ""), label="the description", max_len=500)
    all_day = o.bool("allDay", False)
    tz = o.str("timezone", "floating", choices=("floating", "utc")) or "floating"
    sd = _date(o.str("startDate", ""), "start date")
    ed = _date(o.str("endDate", "") or sd.isoformat(), "end date")
    e = q.esc_ical
    if all_day:
        if ed < sd:
            raise ToolError("INVALID_DATE", "The end date cannot be before the start date.")
        start, end = f"DTSTART;VALUE=DATE:{sd:%Y%m%d}", f"DTEND;VALUE=DATE:{ed + dt.timedelta(days=1):%Y%m%d}"
        stamp = f"{sd:%Y%m%d}T000000Z"
    else:
        st = _time(o.str("startTime", ""), "start time")
        en = _time(o.str("endTime", "") or st.strftime("%H:%M"), "end time")
        a, b = dt.datetime.combine(sd, st), dt.datetime.combine(ed, en)
        if b < a:
            raise ToolError("INVALID_DATE", "The event cannot end before it starts.")
        z = "Z" if tz == "utc" else ""
        start, end = f"DTSTART:{a:%Y%m%dT%H%M%S}{z}", f"DTEND:{b:%Y%m%dT%H%M%S}{z}"
        stamp = f"{a:%Y%m%dT%H%M%S}Z"
    uid = hashlib.sha1(f"{title}|{start}|{location}".encode("utf-8")).hexdigest()[:24] + "@shadowtools"
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ShadowTools//QR//EN", "BEGIN:VEVENT", f"UID:{uid}", f"DTSTAMP:{stamp}", start, end, f"SUMMARY:{e(title)}"]
    if location:
        lines.append(f"LOCATION:{e(location)}")
    if desc:
        lines.append(f"DESCRIPTION:{e(desc)}")
    lines += ["END:VEVENT", "END:VCALENDAR"]
    return q.qr_result("\r\n".join(q.fold_ical(x) for x in lines), o, limits, suffix="event-qr", meta={"event": title, "allDay": all_day})


# ---------------------------------------------------------------------------------------------------------------------------- WhatsApp
def whatsapp_qr_generator(files, extra, options, limits):
    _reject_files(files)
    o = Opts(options)
    num = q.phone_number(o.str("number", ""), label="WhatsApp number", min_digits=7).lstrip("+")
    if num.startswith("0"):
        raise ToolError("INVALID_OPTION", "Write the number with its country code and without a leading 0, for example 85512345678 for Cambodia.")
    msg = q.clean_block(o.str("message", ""), label="the message", max_len=500)
    text = f"https://wa.me/{num}" + (f"?text={quote(msg, safe='')}" if msg else "")
    return q.qr_result(text, o, limits, suffix="whatsapp-qr", meta={"number": num})


# ---------------------------------------------------------------------------------------------------------------------------- styled QR
def _finder(x: int, y: int, n: int) -> bool:
    return (x < 8 and y < 8) or (x >= n - 8 and y < 8) or (x < 8 and y >= n - 8)


def styled_qr_code_generator(files, extra, options, limits):
    from PIL import Image, ImageDraw
    o = Opts(options)
    text = q.clean_block(o.str("text", "", required=True), label="the text or link", max_len=q.MAX_QR_BYTES)
    if not text:
        raise ToolError("MISSING_OPTION", "Please enter the text or link to encode.")
    shape = o.str("shape", "rounded", choices=("square", "rounded", "dots")) or "rounded"
    eyes = o.str("eyes", "rounded", choices=("square", "rounded")) or "rounded"
    dark = q.hex_color(o, "dark", "#111827")
    dark2 = q.hex_color(o, "dark2", dark) if (o.str("dark2", "") or "").strip() else dark
    light = q.hex_color(o, "light", "#ffffff")
    q.check_colors(dark, light)
    q.check_colors(dark2, light)
    scale = o.int("scale", 12, 4, 30) or 12
    border = o.int("border", 4, 2, 12) or 4
    pct = o.int("logoSize", 20, 10, 24) or 20
    logo = None
    if files:
        if len(files) != 1:
            raise ToolError("WRONG_FILE_COUNT", "Upload at most one logo picture.")
        loaded = ic.load_all(files, [".png", ".jpg", ".jpeg", ".webp"], limits, 1, 1)
        logo = loaded[0][1]
    ec = o.str("errorCorrection", "H" if logo else "M", choices=("L", "M", "Q", "H")) or "M"
    if logo is not None and ec not in ("Q", "H"):
        ec = "H"   # a logo covers modules, so the code needs the strongest error correction
    qr = q.make_qr(text, ec)
    m = q.qr_matrix(qr)
    n = len(m)
    ss = 2
    side = (n + 2 * border) * scale
    if side * side * ss * ss > 90_000_000:
        raise ToolError("IMAGE_TOO_LARGE", "The picture would be too large. Lower the size per square.", 413)
    S = scale * ss
    mask = Image.new("L", (side * ss, side * ss), 0)
    d = ImageDraw.Draw(mask)
    off = border * S
    for y in range(n):
        for x in range(n):
            if not m[y][x] or _finder(x, y, n):
                continue
            x0, y0 = off + x * S, off + y * S
            if shape == "dots":
                pad = S * 0.08
                d.ellipse([x0 + pad, y0 + pad, x0 + S - pad - 1, y0 + S - pad - 1], fill=255)
            elif shape == "rounded":
                d.rounded_rectangle([x0, y0, x0 + S - 1, y0 + S - 1], radius=S * 0.35, fill=255)
            else:
                d.rectangle([x0, y0, x0 + S - 1, y0 + S - 1], fill=255)
    for ex, ey in ((0, 0), (n - 7, 0), (0, n - 7)):
        x0, y0 = off + ex * S, off + ey * S
        r1, r2 = (S * 2.0, S * 0.9) if eyes == "rounded" else (0, 0)
        d.rounded_rectangle([x0, y0, x0 + 7 * S - 1, y0 + 7 * S - 1], radius=r1, fill=255)
        d.rounded_rectangle([x0 + S, y0 + S, x0 + 6 * S - 1, y0 + 6 * S - 1], radius=max(r1 - S, 0), fill=0)
        d.rounded_rectangle([x0 + 2 * S, y0 + 2 * S, x0 + 5 * S - 1, y0 + 5 * S - 1], radius=r2, fill=255)
    base = Image.new("RGB", mask.size, q.rgb(light))
    c1, c2 = q.rgb(dark), q.rgb(dark2)
    if c1 == c2:
        fg = Image.new("RGB", mask.size, c1)
    else:
        col = Image.linear_gradient("L").resize(mask.size).rotate(0)
        fg = Image.composite(Image.new("RGB", mask.size, c2), Image.new("RGB", mask.size, c1), col)
    base.paste(fg, mask=mask)
    if logo is not None:
        lw = int(base.width * pct / 100)
        lg = logo.convert("RGBA")
        lg.thumbnail((lw, lw))
        pad = max(S // 2, 4)
        bw, bh = lg.width + 2 * pad, lg.height + 2 * pad
        bx, by = (base.width - bw) // 2, (base.height - bh) // 2
        box = Image.new("RGBA", base.size, (0, 0, 0, 0))
        ImageDraw.Draw(box).rounded_rectangle([bx, by, bx + bw, by + bh], radius=pad, fill=q.rgb(light) + (255,))
        base = Image.alpha_composite(base.convert("RGBA"), box).convert("RGB")
        base.paste(lg, (bx + pad, by + pad), lg)
    img = base.resize((side, side), Image.LANCZOS)
    out = io.BytesIO()
    img.save(out, "PNG", optimize=True)
    verified = False
    try:
        verified = any(r["text"] == text for r in q.decode_image(img, qr=True, barcodes=False))
    except ToolError:
        verified = False
    meta = {"version": qr.version, "errorCorrection": ec, "widthPx": side, "heightPx": side, "shape": shape, "hasLogo": logo is not None, "scansBack": verified}
    if not verified:
        meta["note"] = "This design could not be read back by our scanner. Try square dots, a smaller logo, a larger size or stronger error correction before printing."
    return fc.result(out.getvalue(), "styled-qr.png", "image/png", meta, limits)


# ---------------------------------------------------------------------------------------------------------------------------- bulk
def bulk_qr_code_generator(files, extra, options, limits):
    _reject_files(files)
    o = Opts(options)
    items = q.lines_in(o, "values", label="line of text or link")
    kind = o.str("format", "png", choices=("png", "svg")) or "png"
    prefix = fc.ascii_stem(o.str("prefix", "qr", max_len=40) or "qr", "qr")
    ec = o.str("errorCorrection", "M", choices=("L", "M", "Q", "H")) or "M"
    scale = o.int("scale", 6, 1, 20) or 6
    border = o.int("border", 4, 0, 10)
    border = 4 if border is None else border
    dark, light = q.hex_color(o, "dark", "#000000"), q.hex_color(o, "light", "#ffffff")
    q.check_colors(dark, light)
    members, used, rows = [], set(), [["number", "file", "text"]]
    for i, text in enumerate(items, 1):
        try:
            qr = q.make_qr(text, ec)
        except ToolError as e:
            raise ToolError(e.code, f"Line {i}: {e.message}", e.status) from None
        name = fc.unique_name(f"{prefix}-{i:03d}-{fc.ascii_stem(text[:30], 'item')}.{kind}", used)
        members.append(fc.Member(name, q.qr_bytes(qr, kind, scale, border, dark, light)))
        rows.append([str(i), name, text])
    members.append(fc.Member("list.csv", ft.to_csv_text(rows, ",", protect=True).encode("utf-8-sig")))
    return fc.result(fc.build_zip(members), "qr-codes.zip", "application/zip", {"files": len(items), "format": kind}, limits)
