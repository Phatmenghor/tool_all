"""Category 25: Location & Geography Tools (cat_geo). 12 tools on pure maths and defusedxml; no network access and no map data."""
from __future__ import annotations

import csv as _csv
import datetime as dt
import html as _html
import io
import json
import math
import re
from xml.sax.saxutils import escape as _xesc

from defusedxml import ElementTree as DET

from . import xkit
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "geo"
xkit.group_limits(CAT, {
    "convert": "Paste up to 5,000 lines or upload a file of up to a few megabytes. Latitude must be between -90 and 90 and longitude between -180 and 180. Everything is calculated on our server with maths only: there is no map and no internet lookup.",
    "measure": "Latitude and longitude are checked, and up to 5,000 points are allowed. The Earth is modelled as the WGS 84 ellipsoid or a sphere of 6,371 km, so results are accurate for planning but not for surveying.",
    "analyze": "Uploads must be GPX, KML or GeoJSON text files (read safely: external entities and scripts are not allowed) with up to 200,000 points. Sun times are calculated, not looked up, and are accurate to about a minute.",
})
A_WGS, F_WGS = 6378137.0, 1 / 298.257223563
B_WGS = A_WGS * (1 - F_WGS)
R_MEAN = 6371008.8
TEXTFILE = xkit.files_spec("File (or paste the text below)", [".gpx", ".kml", ".geojson", ".json", ".xml", ".txt"], 0, 1)
MAX_PTS = 200000


def _chk(lat, lon, where=""):
    if not (-90 <= lat <= 90) or not (-180 <= lon <= 180) or not (math.isfinite(lat) and math.isfinite(lon)):
        raise err("INVALID_COORDINATE", f"{where}Latitude must be -90 to 90 and longitude -180 to 180 (got {lat:g}, {lon:g}).")
    return lat, lon


def _wrap(lon: float) -> float:
    return (lon + 180) % 360 - 180


# ------------------------------------------------------------------ parsing / formatting
_PLUS = "23456789CFGHJMPQRVWX"
_SYMS = str.maketrans({"′": "'", "’": "'", "‘": "'", "″": '"', "”": '"', "“": '"', "˚": "°", "º": "°", "–": "-", "−": "-", "，": ",", " ": " "})


def _dms_parts(part: str, where: str):
    nums = re.findall(r"-?\d+(?:\.\d+)?", part)
    if not 1 <= len(nums) <= 3:
        raise err("INVALID_COORDINATE", f"{where}'{part.strip()[:30]}' is not a coordinate.")
    sign = -1 if nums[0].startswith("-") else 1
    d = abs(float(nums[0]))
    mi = float(nums[1]) if len(nums) > 1 else 0.0
    se = float(nums[2]) if len(nums) > 2 else 0.0
    if mi < 0 or mi >= 60 or se < 0 or se >= 60:
        raise err("INVALID_COORDINATE", f"{where}minutes and seconds must be below 60 ('{part.strip()[:30]}').")
    return sign * (d + mi / 60 + se / 3600), len(nums)


def parse_coord(raw: str, lat_first=True, where=""):
    s = raw.translate(_SYMS).strip().strip("()[]")
    if not s:
        raise err("INVALID_COORDINATE", f"{where}the line is empty.")
    u = s.upper()
    m = re.search(r"\b([23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{0,7})\b", u)
    if m and ("+" in m.group(1)) and not re.search(r"[°'\"]", s):
        return olc_decode(m.group(1))[:2]
    m = re.match(r"^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d+(?:\.\d+)?)\s*M?E?\s*[, ]\s*(\d+(?:\.\d+)?)\s*M?N?$", u)
    if m:
        return utm_to_ll(int(m.group(1)), m.group(2), float(m.group(3)), float(m.group(4)))
    letters = re.findall(r"[NSEW]", re.sub(r"\b(?:DEG|MIN|SEC)\b", "", u))
    if letters:
        parts = re.findall(r"[NSEW][^NSEW]*", u) if u[0] in "NSEW" else re.findall(r"[^NSEW]*[NSEW]", u)
        parts = [p_ for p_ in parts if re.search(r"\d", p_)]
        if len(parts) != 2:
            raise err("INVALID_COORDINATE", f"{where}'{raw.strip()[:40]}' needs one latitude and one longitude, like 11.5564 N, 104.9282 E.")
        vals = {}
        for p_ in parts:
            h = re.search(r"[NSEW]", p_).group(0)
            v, _ = _dms_parts(re.sub(r"[NSEW]", " ", p_).replace(",", " "), where)
            v = abs(v) if h in "NE" or True else v
            axis = "lat" if h in "NS" else "lon"
            if axis in vals:
                raise err("INVALID_COORDINATE", f"{where}'{raw.strip()[:40]}' has two {axis}itude parts.")
            vals[axis] = -v if h in "SW" else v
        if len(vals) != 2:
            raise err("INVALID_COORDINATE", f"{where}'{raw.strip()[:40]}' needs both a N/S and an E/W part.")
        return _chk(vals["lat"], vals["lon"], where)
    chunks = [c for c in re.split(r"[,;\t]+", s) if c.strip()]
    if len(chunks) == 2:
        a, _ = _dms_parts(chunks[0], where)
        b, _ = _dms_parts(chunks[1], where)
    else:
        nums = re.findall(r"-?\d+(?:\.\d+)?", s)
        if len(nums) == 2:
            a, b = float(nums[0]), float(nums[1])
        elif len(nums) in (4, 6):
            h = len(nums) // 2
            a, _ = _dms_parts(" ".join(nums[:h]), where)
            b, _ = _dms_parts(" ".join(nums[h:]), where)
        else:
            raise err("INVALID_COORDINATE", f"{where}'{raw.strip()[:40]}' is not a coordinate pair I can read.")
    lat, lon = (a, b) if lat_first else (b, a)
    return _chk(lat, lon, where)


def fmt_dd(lat, lon, nd=6):
    return f"{lat:.{nd}f}, {lon:.{nd}f}"


def _dms(v: float, pos: str, neg: str, nd=2):
    h = pos if v >= 0 else neg
    v = abs(v)
    d = int(v)
    mi = int((v - d) * 60)
    se = round((v - d - mi / 60) * 3600, nd)
    if se >= 60:
        se, mi = 0.0, mi + 1
    if mi >= 60:
        mi, d = 0, d + 1
    return f"{d}°{mi:02d}'{se:0{nd + 3}.{nd}f}\"{h}"


def fmt_dms(lat, lon, nd=2):
    return f"{_dms(lat, 'N', 'S', nd)} {_dms(lon, 'E', 'W', nd)}"


def _ddm(v: float, pos: str, neg: str, nd=4):
    h = pos if v >= 0 else neg
    v = abs(v)
    d = int(v)
    mi = round((v - d) * 60, nd)
    if mi >= 60:
        mi, d = 0.0, d + 1
    return f"{d}°{mi:0{nd + 3}.{nd}f}'{h}"


def fmt_ddm(lat, lon, nd=4):
    return f"{_ddm(lat, 'N', 'S', nd)} {_ddm(lon, 'E', 'W', nd)}"


# ------------------------------------------------------------------ UTM (WGS 84, Snyder series, sub-millimetre inside a zone)
_E2 = F_WGS * (2 - F_WGS)
_EP2 = _E2 / (1 - _E2)
_K0 = 0.9996
_BANDS = "CDEFGHJKLMNPQRSTUVWX"


def utm_zone(lat, lon):
    z = int((lon + 180) // 6) + 1
    if 56 <= lat < 64 and 3 <= lon < 12:
        z = 32
    if 72 <= lat < 84:
        for lim, zz in ((9, 31), (21, 33), (33, 35), (42, 37)):
            if lon < lim:
                return zz if lon >= lim - 9 or zz == 31 else zz
    return min(z, 60)


def _meridional(phi):
    e2, e4, e6 = _E2, _E2 ** 2, _E2 ** 3
    return A_WGS * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * math.sin(2 * phi) + (15 * e4 / 256 + 45 * e6 / 1024) * math.sin(4 * phi) - (35 * e6 / 3072) * math.sin(6 * phi))


def ll_to_utm(lat, lon, zone=None):
    if not -80 <= lat <= 84:
        raise err("OUTSIDE_UTM", "UTM covers latitudes from 80°S to 84°N. Use another format near the poles.")
    z = zone or utm_zone(lat, lon)
    lon0 = (z - 1) * 6 - 180 + 3
    phi, dl = math.radians(lat), math.radians(lon - lon0)
    N = A_WGS / math.sqrt(1 - _E2 * math.sin(phi) ** 2)
    T, C = math.tan(phi) ** 2, _EP2 * math.cos(phi) ** 2
    A = dl * math.cos(phi)
    M = _meridional(phi)
    x = _K0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * _EP2) * A ** 5 / 120) + 500000
    y = _K0 * (M + N * math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * _EP2) * A ** 6 / 720))
    if lat < 0:
        y += 10000000
    return z, _BANDS[min(int((lat + 80) // 8), 19)], x, y


def utm_to_ll(zone, band, e, n):
    if not 1 <= zone <= 60 or band not in _BANDS:
        raise err("INVALID_UTM", "The UTM zone must be 1 to 60 and the band a letter from C to X (not I or O).")
    south = band < "N"
    x, y = e - 500000, n - (10000000 if south else 0)
    M = y / _K0
    e1 = (1 - math.sqrt(1 - _E2)) / (1 + math.sqrt(1 - _E2))
    mu = M / (A_WGS * (1 - _E2 / 4 - 3 * _E2 ** 2 / 64 - 5 * _E2 ** 3 / 256))
    p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu) + (151 * e1 ** 3 / 96) * math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * math.sin(8 * mu)
    N1 = A_WGS / math.sqrt(1 - _E2 * math.sin(p1) ** 2)
    T1, C1 = math.tan(p1) ** 2, _EP2 * math.cos(p1) ** 2
    R1 = A_WGS * (1 - _E2) / (1 - _E2 * math.sin(p1) ** 2) ** 1.5
    D = x / (N1 * _K0)
    lat = p1 - (N1 * math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * _EP2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * _EP2 - 3 * C1 * C1) * D ** 6 / 720)
    lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * _EP2 + 24 * T1 * T1) * D ** 5 / 120) / math.cos(p1)
    return _chk(math.degrees(lat), _wrap((zone - 1) * 6 - 180 + 3 + math.degrees(lon)), "UTM: ")


# ------------------------------------------------------------------ Open Location Code
_PAIR_PREC, _GRID_ROWS, _GRID_COLS = 8000, 5, 4
_LAT_PREC, _LNG_PREC = _PAIR_PREC * _GRID_ROWS ** 5, _PAIR_PREC * _GRID_COLS ** 5


def olc_encode(lat: float, lon: float, length: int = 10) -> str:
    if length < 2 or length > 15 or (length < 10 and length % 2):
        raise err("INVALID_LENGTH", "A Plus Code length must be 2, 4, 6, 8, 10 or 11 to 15 digits.")
    lat = min(max(lat, -90.0), 90.0)
    lon = _wrap(lon)
    if lat >= 90:
        lat -= 2.5 / (20 ** (min(length, 10) // 2 - 2)) if length <= 10 else 1 / _LAT_PREC * 0
        lat = min(lat, 90 - 1e-9)
    lat_v = int(round((lat + 90) * _LAT_PREC * 1e6) // 1000000) if False else int(math.floor(round((lat + 90) * _LAT_PREC, 6)))
    lng_v = int(math.floor(round((lon + 180) * _LNG_PREC, 6)))
    code = ""
    if length > 10:
        for _ in range(5):
            code = _PLUS[(lat_v % _GRID_ROWS) * _GRID_COLS + (lng_v % _GRID_COLS)] + code
            lat_v //= _GRID_ROWS
            lng_v //= _GRID_COLS
    else:
        lat_v //= _GRID_ROWS ** 5
        lng_v //= _GRID_COLS ** 5
    pairs = ""
    for _ in range(5):
        pairs = _PLUS[lat_v % 20] + _PLUS[lng_v % 20] + pairs
        lat_v //= 20
        lng_v //= 20
    full = pairs + code
    if length < 8:
        return full[:length] + "0" * (8 - length) + "+"
    return full[:8] + "+" + full[8:length]


def olc_decode(code: str):
    c = code.strip().upper()
    if "+" not in c or c.count("+") != 1 or c.index("+") != 8 and c.index("+") not in (2, 4, 6, 8):
        raise err("INVALID_PLUS_CODE", "A full Plus Code looks like 8FVC9G8F+6X (8 characters, a +, then 2 or more).")
    body = c.replace("+", "").rstrip("0")
    if c.index("+") < 8 and not c.endswith("+"):
        raise err("INVALID_PLUS_CODE", "Short Plus Codes need a reference place, which this offline tool does not have. Use the full code.")
    if any(ch not in _PLUS for ch in body) or len(body) < 2 or len(body) % 2 and len(body) < 10:
        raise err("INVALID_PLUS_CODE", "The Plus Code has characters outside 23456789CFGHJMPQRVWX or a bad length.")
    lat, lng = -90.0, -180.0
    res_lat = res_lng = 20.0
    for i in range(0, min(len(body), 10), 2):
        res_lat /= 20
        res_lng /= 20
        lat += _PLUS.index(body[i]) * res_lat * 20 / 20 * 1
        lng += _PLUS.index(body[i + 1]) * res_lng * 20 / 20 * 1
    # recompute precisely with integer cell sizes
    lat, lng, size_lat, size_lng = -90.0, -180.0, 20.0, 20.0
    for i in range(0, min(len(body), 10), 2):
        lat += _PLUS.index(body[i]) * size_lat
        lng += _PLUS.index(body[i + 1]) * size_lng
        if i + 2 < min(len(body), 10) or True:
            nxt_lat, nxt_lng = size_lat / 20, size_lng / 20
        size_lat, size_lng = (size_lat, size_lng) if False else (size_lat / 20, size_lng / 20)
    sl, sn = 20.0 / 20 ** (min(len(body), 10) // 2), 20.0 / 20 ** (min(len(body), 10) // 2)
    lat, lng = -90.0, -180.0
    for k in range(min(len(body), 10) // 2):
        cell = 20.0 / 20 ** k
        lat += _PLUS.index(body[2 * k]) * cell
        lng += _PLUS.index(body[2 * k + 1]) * cell
    if len(body) > 10:
        r, c_ = 0.000125, 0.000125
        sl, sn = 0.000125, 0.000125
        for ch in body[10:]:
            idx = _PLUS.index(ch)
            sl, sn = sl / _GRID_ROWS, sn / _GRID_COLS
            lat += (idx // _GRID_COLS) * sl
            lng += (idx % _GRID_COLS) * sn
    return lat + sl / 2, lng + sn / 2, sl, sn


# ------------------------------------------------------------------ geodesy
def haversine_m(lat1, lon1, lat2, lon2, r=R_MEAN):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def bearing_deg(lat1, lon1, lat2, lon2):
    p1, p2, dl = math.radians(lat1), math.radians(lat2), math.radians(lon2 - lon1)
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


def vincenty_inverse(lat1, lon1, lat2, lon2):
    if lat1 == lat2 and lon1 == lon2:
        return 0.0, 0.0, 0.0
    U1, U2 = math.atan((1 - F_WGS) * math.tan(math.radians(lat1))), math.atan((1 - F_WGS) * math.tan(math.radians(lat2)))
    L = math.radians(lon2 - lon1)
    lam = L
    sU1, cU1, sU2, cU2 = math.sin(U1), math.cos(U1), math.sin(U2), math.cos(U2)
    for _ in range(200):
        sl, cl = math.sin(lam), math.cos(lam)
        ss = math.hypot(cU2 * sl, cU1 * sU2 - sU1 * cU2 * cl)
        if ss == 0:
            return 0.0, 0.0, 0.0
        cs = sU1 * sU2 + cU1 * cU2 * cl
        sig = math.atan2(ss, cs)
        sa = cU1 * cU2 * sl / ss
        c2a = 1 - sa * sa
        c2sm = cs - 2 * sU1 * sU2 / c2a if c2a else 0.0
        C = F_WGS / 16 * c2a * (4 + F_WGS * (4 - 3 * c2a))
        lp = lam
        lam = L + (1 - C) * F_WGS * sa * (sig + C * ss * (c2sm + C * cs * (-1 + 2 * c2sm * c2sm)))
        if abs(lam - lp) < 1e-12:
            break
    else:
        return None
    u2 = c2a * (A_WGS ** 2 - B_WGS ** 2) / B_WGS ** 2
    A = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)))
    B = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)))
    ds = B * ss * (c2sm + B / 4 * (cs * (-1 + 2 * c2sm ** 2) - B / 6 * c2sm * (-3 + 4 * ss ** 2) * (-3 + 4 * c2sm ** 2)))
    s = B_WGS * A * (sig - ds)
    a1 = math.degrees(math.atan2(cU2 * math.sin(lam), cU1 * sU2 - sU1 * cU2 * math.cos(lam))) % 360
    a2 = math.degrees(math.atan2(cU1 * math.sin(lam), -sU1 * cU2 + cU1 * sU2 * math.cos(lam))) % 360
    return s, a1, a2


def vincenty_direct(lat, lon, brg, dist):
    a1 = math.radians(brg)
    U1 = math.atan((1 - F_WGS) * math.tan(math.radians(lat)))
    s1 = math.atan2(math.tan(U1), math.cos(a1))
    sa = math.cos(U1) * math.sin(a1)
    c2a = 1 - sa * sa
    u2 = c2a * (A_WGS ** 2 - B_WGS ** 2) / B_WGS ** 2
    A = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)))
    B = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)))
    sig = dist / (B_WGS * A)
    for _ in range(200):
        c2sm = math.cos(2 * s1 + sig)
        ds = B * math.sin(sig) * (c2sm + B / 4 * (math.cos(sig) * (-1 + 2 * c2sm ** 2) - B / 6 * c2sm * (-3 + 4 * math.sin(sig) ** 2) * (-3 + 4 * c2sm ** 2)))
        sp, sig = sig, dist / (B_WGS * A) + ds
        if abs(sig - sp) < 1e-12:
            break
    c2sm = math.cos(2 * s1 + sig)
    x = math.sin(U1) * math.sin(sig) - math.cos(U1) * math.cos(sig) * math.cos(a1)
    lat2 = math.atan2(math.sin(U1) * math.cos(sig) + math.cos(U1) * math.sin(sig) * math.cos(a1), (1 - F_WGS) * math.hypot(sa, x))
    lam = math.atan2(math.sin(sig) * math.sin(a1), math.cos(U1) * math.cos(sig) - math.sin(U1) * math.sin(sig) * math.cos(a1))
    C = F_WGS / 16 * c2a * (4 + F_WGS * (4 - 3 * c2a))
    L = lam - (1 - C) * F_WGS * sa * (sig + C * math.sin(sig) * (c2sm + C * math.cos(sig) * (-1 + 2 * c2sm ** 2)))
    a2 = math.degrees(math.atan2(sa, -x)) % 360
    return math.degrees(lat2), _wrap(lon + math.degrees(L)), a2


def dist_m(lat1, lon1, lat2, lon2, model="ellipsoid"):
    if model == "ellipsoid":
        v = vincenty_inverse(lat1, lon1, lat2, lon2)
        if v is not None:
            return v[0]
    return haversine_m(lat1, lon1, lat2, lon2)


_UNITS = {"km": 1000.0, "mi": 1609.344, "nmi": 1852.0, "m": 1.0, "ft": 0.3048}


def _compass(b: float) -> str:
    names = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
    return names[int((b % 360) / 22.5 + 0.5) % 16]


def _lines(p, files_in, field):
    if files_in:
        try:
            return files_in[0][1].decode("utf-8-sig")
        except UnicodeDecodeError:
            raise err("INVALID_FILE", "The file must be UTF-8 text.") from None
    return p[field]


def _points(raw: str, lat_first=True, cap=5000, minimum=1):
    pts = []
    for i, ln in enumerate(lines_of(raw, cap=cap + 1), 1):
        if i > cap:
            raise err("TOO_MANY_POINTS", f"The limit is {cap:,} points.")
        pts.append(parse_coord(ln, lat_first, f"Line {i}: "))
    if len(pts) < minimum:
        raise err("TOO_FEW_POINTS", f"Please give at least {minimum} coordinate{'s' if minimum > 1 else ''}, one per line.")
    return pts


# ------------------------------------------------------------------ 1
@tool(CAT, "coordinate-format-converter", "convert", "Coordinate Format Converter", "ឧបករណ៍បំលែងទម្រង់កូអរដោនេ",
      "Convert one coordinate between decimal degrees, degrees-minutes-seconds, degrees-decimal-minutes, UTM and Plus Code.",
      "បំលែងកូអរដោនេមួយរវាងដឺក្រេទសភាគ ដឺក្រេ-នាទី-វិនាទី ដឺក្រេ-នាទីទសភាគ UTM និង Plus Code។",
      [text("coordinate", "Coordinate (any format)", "11.5564, 104.9282", "11°33'23.0\"N 104°55'41.5\"E", "11.5564, 104.9282"), sel("order", "If it has no N/S/E/W, the order is", "lat-lon", [("lat-lon", "Latitude, longitude"), ("lon-lat", "Longitude, latitude")]),
       num("decimals", "Decimal places", 6, 0, 10), num("plus_length", "Plus Code length", 10, 2, 15)])
def coordinate_format_converter(p, files_in, limits):
    lat, lon = parse_coord(p["coordinate"], p["order"] == "lat-lon")
    d = {"answer": fmt_dd(lat, lon, p["decimals"]), "decimalDegrees": fmt_dd(lat, lon, p["decimals"]), "latitude": f"{lat:.{p['decimals']}f}", "longitude": f"{lon:.{p['decimals']}f}", "dms": fmt_dms(lat, lon), "ddm": fmt_ddm(lat, lon)}
    if -80 <= lat <= 84:
        z, b, e, n = ll_to_utm(lat, lon)
        d["utm"] = f"{z}{b} {e:.0f}mE {n:.0f}mN"
        d["utmEasting"], d["utmNorthing"], d["utmZone"] = f"{e:.2f}", f"{n:.2f}", f"{z}{b}"
    else:
        d["utm"] = "not available (UTM covers 80°S to 84°N)"
    code = olc_encode(lat, lon, p["plus_length"])
    clat, clon, sl, sn = olc_decode(code)
    d["plusCode"] = code
    d["plusCodeCell"] = f"about {sl * 111320:.1f} m by {sn * 111320 * math.cos(math.radians(clat)):.1f} m"
    d["googleMapsLink"] = f"https://www.google.com/maps?q={lat:.6f},{lon:.6f}"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 2
@tool(CAT, "geodesic-distance-bearing-calculator", "measure", "Distance & Bearing Calculator", "ឧបករណ៍គណនាចម្ងាយ និងទិសដៅ",
      "Get the distance between two points by Haversine and by Vincenty, in km, miles and nautical miles, plus the initial and final compass bearing.",
      "ទទួលបានចម្ងាយរវាងចំណុចពីរតាម Haversine និង Vincenty ជា គីឡូម៉ែត្រ ម៉ែល និងម៉ាយល៍ទឹក ព្រមទាំងទិសដៅត្រីវិស័យដំបូង និងចុងក្រោយ។",
      [text("a", "Point A", "40.6413, -73.7781", "40.6413, -73.7781", "40.6413, -73.7781"), text("b", "Point B", "51.4700, -0.4543", "51.4700, -0.4543", "51.4700, -0.4543")])
def geodesic_distance_bearing_calculator(p, files_in, limits):
    a, b = parse_coord(p["a"], where="Point A: "), parse_coord(p["b"], where="Point B: ")
    h = haversine_m(*a, *b)
    v = vincenty_inverse(*a, *b)
    best = v[0] if v else h
    ib = v[1] if v else bearing_deg(*a, *b)
    fb = v[2] if v else (bearing_deg(*b, *a) + 180) % 360
    d = {"answer": f"{best / 1000:,.3f} km, heading {ib:.1f}° ({_compass(ib)})", "distanceKm": f"{best / 1000:.3f}", "distanceMiles": f"{best / 1609.344:.3f}", "distanceNauticalMiles": f"{best / 1852:.3f}", "haversineKm": f"{h / 1000:.3f}", "vincentyKm": f"{v[0] / 1000:.3f}" if v else "did not converge (nearly opposite points): the Haversine value is used",
         "initialBearing": f"{ib:.2f}° {_compass(ib)}", "finalBearing": f"{fb:.2f}°", "reverseInitialBearing": f"{(fb + 180) % 360:.2f}°", "differenceHaversineVsVincentyM": f"{abs(h - best):.1f}"}
    return rep(p, d, limits)


# ------------------------------------------------------------------ 3
def _clean_ring(pts):
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]
    return pts


def ring_area_m2(pts):
    r = 6371007.2
    s = 0.0
    n = len(pts)
    for i in range(n):
        (la1, lo1), (la2, lo2) = pts[i], pts[(i + 1) % n]
        dl = math.radians(lo2 - lo1)
        dl = (dl + math.pi) % (2 * math.pi) - math.pi
        s += dl * (2 + math.sin(math.radians(la1)) + math.sin(math.radians(la2)))
    return abs(s) * r * r / 2


@tool(CAT, "gps-polygon-area-perimeter-calculator", "measure", "GPS Polygon Area & Perimeter", "ឧបករណ៍គណនាក្រឡាផ្ទៃ និងបរិមាត្រពហុកោណ GPS",
      "Measure the area and perimeter of a plot from its GPS corner points, in square metres, hectares, square kilometres and acres.",
      "វាស់ក្រឡាផ្ទៃ និងបរិមាត្រនៃដីពីចំណុចជ្រុង GPS របស់វា ជាម៉ែត្រការ៉េ ហិកតា គីឡូម៉ែត្រការ៉េ និងអាក។",
      [area("points", "Corner points (lat, lon), one per line, in order around the edge", "11.5000, 104.9000\n11.5000, 104.9100\n11.5100, 104.9100\n11.5100, 104.9000"), sel("order", "If there is no N/S/E/W, the order is", "lat-lon", [("lat-lon", "Latitude, longitude"), ("lon-lat", "Longitude, latitude")])])
def gps_polygon_area_perimeter_calculator(p, files_in, limits):
    pts = _clean_ring(_points(p["points"], p["order"] == "lat-lon", 5000, 3))
    if len(pts) < 3:
        raise err("TOO_FEW_POINTS", "A plot needs at least 3 different corner points.")
    a = ring_area_m2(pts)
    per = sum(dist_m(*pts[i], *pts[(i + 1) % len(pts)]) for i in range(len(pts)))
    # self-intersection check on the lon/lat plane
    def seg_x(p1, p2, p3, p4):
        def o(a_, b_, c_):
            return (b_[1] - a_[1]) * (c_[0] - b_[0]) - (b_[0] - a_[0]) * (c_[1] - b_[1])
        return o(p1, p2, p3) * o(p1, p2, p4) < 0 and o(p3, p4, p1) * o(p3, p4, p2) < 0
    crossed = False
    n = len(pts)
    if n <= 400:
        for i in range(n):
            for j in range(i + 2, n):
                if i == 0 and j == n - 1:
                    continue
                if seg_x(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]):
                    crossed = True
    d = {"answer": f"{a:,.1f} m² ({a / 10000:,.3f} ha), perimeter {per:,.1f} m", "corners": len(pts), "areaSquareMetres": f"{a:.2f}", "areaHectares": f"{a / 10000:.4f}", "areaSquareKilometres": f"{a / 1e6:.6f}", "areaAcres": f"{a / 4046.8564224:.4f}", "areaSquareFeet": f"{a / 0.09290304:.1f}",
         "perimeterMetres": f"{per:.2f}", "perimeterKilometres": f"{per / 1000:.4f}", "method": "area on a sphere of radius 6,371 km (within about 0.5% of the ellipsoid); edges measured on the WGS 84 ellipsoid"}
    if crossed:
        d["warning"] = "Two edges cross each other, so the area may not be what you expect. Check the order of the points."
    return rep(p, d, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "geographic-midpoint-bounding-box", "measure", "Geographic Midpoint & Bounding Box", "ឧបករណ៍រកចំណុចកណ្តាលភូមិសាស្ត្រ និងប្រអប់ព័ទ្ធជុំវិញ",
      "Find the geographic centre, the simple average and the bounding box of a list of coordinates, also across the 180° line.",
      "រកចំណុចកណ្តាលភូមិសាស្ត្រ មធ្យមធម្មតា និងប្រអប់ព័ទ្ធជុំវិញនៃបញ្ជីកូអរដោនេ ទាំងឆ្លងកាត់បន្ទាត់ 180°។",
      [area("points", "Coordinates (lat, lon), one per line", "11.5564, 104.9282\n13.3633, 103.8564\n10.6104, 103.5296\n12.5657, 104.9910"), sel("order", "If there is no N/S/E/W, the order is", "lat-lon", [("lat-lon", "Latitude, longitude"), ("lon-lat", "Longitude, latitude")])])
def geographic_midpoint_bounding_box(p, files_in, limits):
    pts = _points(p["points"], p["order"] == "lat-lon", 5000, 1)
    x = y = z = 0.0
    for la, lo in pts:
        pa, pl = math.radians(la), math.radians(lo)
        x += math.cos(pa) * math.cos(pl)
        y += math.cos(pa) * math.sin(pl)
        z += math.sin(pa)
    n = len(pts)
    x, y, z = x / n, y / n, z / n
    clat = math.degrees(math.atan2(z, math.hypot(x, y)))
    clon = math.degrees(math.atan2(y, x)) if abs(x) + abs(y) > 1e-12 else 0.0
    lats = [q[0] for q in pts]
    lons = sorted(q[1] for q in pts)
    gaps = [(lons[(i + 1) % n] - lons[i]) % 360 for i in range(n)]
    gi = max(range(n), key=lambda i: gaps[i]) if n > 1 else 0
    west, east = lons[(gi + 1) % n], lons[gi]
    cross = n > 1 and west > east
    width = (east - west) % 360 if n > 1 else 0.0
    cen_lon = _wrap(west + width / 2)
    d = {"answer": f"Centre {clat:.6f}, {clon:.6f}", "points": n, "geographicMidpoint": fmt_dd(clat, clon), "simpleAverage": fmt_dd(sum(lats) / n, sum(q[1] for q in pts) / n), "boxCentre": fmt_dd((min(lats) + max(lats)) / 2, cen_lon),
         "south": f"{min(lats):.6f}", "north": f"{max(lats):.6f}", "west": f"{west:.6f}", "east": f"{east:.6f}", "crossesAntimeridian": "yes" if cross else "no", "boxWidthDegrees": f"{width:.4f}", "boxHeightDegrees": f"{max(lats) - min(lats):.4f}",
         "diagonalKm": f"{dist_m(min(lats), west, max(lats), east) / 1000:.2f}", "bbox": f"{west:.6f},{min(lats):.6f},{east:.6f},{max(lats):.6f}", "farthestFromMidpointKm": f"{max(haversine_m(clat, clon, *q) for q in pts) / 1000:.2f}"}
    return rep(p, d, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "destination-point-bearing-calculator", "measure", "Destination Point Calculator", "ឧបករណ៍គណនាចំណុចគោលដៅតាមទិសដៅ",
      "From a start point, a compass bearing and a distance, find where you end up, on the WGS 84 ellipsoid or a sphere.",
      "ពីចំណុចចាប់ផ្តើម ទិសដៅត្រីវិស័យ និងចម្ងាយ រកកន្លែងដែលអ្នកទៅដល់ លើ ellipsoid WGS 84 ឬស្វ៊ែរ។",
      [text("start", "Start point", "11.5564, 104.9282", "11.5564, 104.9282", "11.5564, 104.9282"), num("bearing", "Bearing (degrees clockwise from north)", 45.0, 0, 360), num("distance", "Distance", 100.0, 0, 20015), sel("unit", "Distance unit", "km", [("km", "Kilometres"), ("mi", "Miles"), ("nmi", "Nautical miles"), ("m", "Metres"), ("ft", "Feet")]),
       sel("model", "Earth model", "ellipsoid", [("ellipsoid", "WGS 84 ellipsoid (Vincenty)"), ("sphere", "Sphere (6,371 km)")])])
def destination_point_bearing_calculator(p, files_in, limits):
    lat, lon = parse_coord(p["start"], where="Start: ")
    dist = p["distance"] * _UNITS[p["unit"]]
    if dist > 20037508:
        raise err("TOO_FAR", "The distance is more than half way around the Earth. Use a smaller distance.")
    if p["model"] == "ellipsoid":
        la, lo, fb = vincenty_direct(lat, lon, p["bearing"], dist)
    else:
        d = dist / R_MEAN
        b = math.radians(p["bearing"])
        p1, l1 = math.radians(lat), math.radians(lon)
        p2 = math.asin(math.sin(p1) * math.cos(d) + math.cos(p1) * math.sin(d) * math.cos(b))
        l2 = l1 + math.atan2(math.sin(b) * math.sin(d) * math.cos(p1), math.cos(d) - math.sin(p1) * math.sin(p2))
        la, lo = math.degrees(p2), _wrap(math.degrees(l2))
        fb = (bearing_deg(la, lo, lat, lon) + 180) % 360
    return rep(p, {"answer": fmt_dd(la, lo), "destination": fmt_dd(la, lo), "latitude": f"{la:.6f}", "longitude": f"{lo:.6f}", "dms": fmt_dms(la, lo), "finalBearing": f"{fb:.2f}°", "distanceMetres": f"{dist:.1f}", "model": p["model"], "mapLink": f"https://www.google.com/maps?q={la:.6f},{lo:.6f}"}, limits)


# ------------------------------------------------------------------ geometry model for file tools
def _f(name, geom, props=None):
    return {"name": name, "type": geom[0], "coords": geom[1], "props": props or {}}


def _geom_from_geojson(g, where="geometry"):
    t = g.get("type") if isinstance(g, dict) else None
    c = g.get("coordinates") if isinstance(g, dict) else None
    if t in ("Point", "LineString", "Polygon"):
        return [(t, c)]
    if t in ("MultiPoint", "MultiLineString", "MultiPolygon"):
        return [(t[5:], x) for x in (c or [])]
    if t == "GeometryCollection":
        return [x for sub in g.get("geometries", []) for x in _geom_from_geojson(sub, where)]
    raise err("INVALID_GEOJSON", f"The {where} type '{str(t)[:20]}' is not a GeoJSON geometry.")


def _parse_geojson(txt):
    try:
        obj = json.loads(txt)
    except ValueError:
        raise err("INVALID_JSON", "The text is not valid JSON.") from None
    feats = []
    if not isinstance(obj, dict):
        raise err("INVALID_GEOJSON", "GeoJSON must be a JSON object with a type.")
    items = obj.get("features", []) if obj.get("type") == "FeatureCollection" else [obj] if obj.get("type") == "Feature" else [{"type": "Feature", "geometry": obj, "properties": {}}]
    for i, ft in enumerate(items, 1):
        if not isinstance(ft, dict) or ft.get("type") != "Feature":
            raise err("INVALID_GEOJSON", f"Feature {i} is not a GeoJSON Feature.")
        props = ft.get("properties") or {}
        for gt, co in (_geom_from_geojson(ft["geometry"], f"feature {i} geometry") if ft.get("geometry") else []):
            feats.append(_f(str(props.get("name", f"Feature {i}")), (gt, co), props))
    return feats


def _lname(e):
    return e.tag.rsplit("}", 1)[-1].lower()


def _ftext(e, tag):
    for c in e:
        if _lname(c) == tag:
            return (c.text or "").strip()
    return ""


def _parse_xml(txt):
    try:
        root = DET.fromstring(txt.encode("utf-8"), forbid_dtd=True)
    except Exception as ex:
        raise err("INVALID_XML", "The XML could not be read safely (it may be damaged, or it uses forbidden DTD or entity tricks).") from None
    kind = _lname(root)
    feats = []
    if kind == "gpx":
        for w in root:
            n = _lname(w)
            if n == "wpt":
                feats.append(_f(_ftext(w, "name") or "Waypoint", ("Point", [float(w.get("lon")), float(w.get("lat"))] + ([float(_ftext(w, "ele"))] if _ftext(w, "ele") else [])), {"time": _ftext(w, "time")}))
            elif n in ("trk", "rte"):
                for seg in ([s for s in w if _lname(s) == "trkseg"] if n == "trk" else [w]):
                    pts, times = [], []
                    for q in seg:
                        if _lname(q) in ("trkpt", "rtept"):
                            c = [float(q.get("lon")), float(q.get("lat"))]
                            if _ftext(q, "ele"):
                                c.append(float(_ftext(q, "ele")))
                            pts.append(c)
                            times.append(_ftext(q, "time"))
                    if pts:
                        feats.append(_f(_ftext(w, "name") or ("Track" if n == "trk" else "Route"), ("LineString", pts), {"times": times}))
        return "gpx", feats
    if kind == "kml":
        def coords(txt_):
            out = []
            for tok in (txt_ or "").split():
                v = [float(x) for x in tok.split(",")]
                if len(v) >= 2:
                    out.append(v[:3])
            return out
        for pm in root.iter():
            if _lname(pm) != "placemark":
                continue
            nm = _ftext(pm, "name") or "Placemark"
            for g in pm.iter():
                gn = _lname(g)
                if gn == "point":
                    cs = [coords(c.text) for c in g.iter() if _lname(c) == "coordinates"]
                    if cs and cs[0]:
                        feats.append(_f(nm, ("Point", cs[0][0])))
                elif gn == "linestring":
                    cs = [coords(c.text) for c in g.iter() if _lname(c) == "coordinates"]
                    if cs and cs[0]:
                        feats.append(_f(nm, ("LineString", cs[0])))
                elif gn == "polygon":
                    rings = [coords(c.text) for c in g.iter() if _lname(c) == "coordinates"]
                    if rings:
                        feats.append(_f(nm, ("Polygon", rings)))
        return "kml", feats
    raise err("UNKNOWN_FORMAT", "The XML is not GPX or KML.")


def _read_geo(txt: str):
    s = txt.lstrip("﻿ \n\r\t")
    if not s:
        raise err("EMPTY_INPUT", "Please upload a file or paste GPX, KML or GeoJSON text.")
    if s[0] == "{":
        return "geojson", _parse_geojson(s)
    if s[0] == "<":
        return _parse_xml(s)
    raise err("UNKNOWN_FORMAT", "The text does not look like GPX, KML or GeoJSON.")


def _count_pts(feats):
    n = 0
    for f in feats:
        c = f["coords"]
        n += 1 if f["type"] == "Point" else len(c) if f["type"] == "LineString" else sum(len(r) for r in c)
    if n > MAX_PTS:
        raise err("TOO_MANY_POINTS", f"The file has {n:,} points. The limit is {MAX_PTS:,}.")
    return n


def _to_geojson(feats):
    return json.dumps({"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {"name": f["name"]}, "geometry": {"type": f["type"], "coordinates": f["coords"]}} for f in feats]}, ensure_ascii=False, indent=2)


def _kml(feats):
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>']
    cs = lambda pts: " ".join(",".join(f"{v:.8g}" if i < 2 else f"{v:g}" for i, v in enumerate(c)) for c in pts)
    for f in feats:
        if f["type"] == "Point":
            g = f"<Point><coordinates>{cs([f['coords']])}</coordinates></Point>"
        elif f["type"] == "LineString":
            g = f"<LineString><coordinates>{cs(f['coords'])}</coordinates></LineString>"
        else:
            g = "<Polygon>" + "".join(f"<{'outer' if k == 0 else 'inner'}BoundaryIs><LinearRing><coordinates>{cs(r)}</coordinates></LinearRing></{'outer' if k == 0 else 'inner'}BoundaryIs>" for k, r in enumerate(f["coords"])) + "</Polygon>"
        out.append(f"<Placemark><name>{_xesc(f['name'])}</name>{g}</Placemark>")
    return "\n".join(out + ["</Document></kml>"]) + "\n"


def _gpx(feats):
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<gpx version="1.1" creator="ShadowTools" xmlns="http://www.topografix.com/GPX/1/1">']
    dropped = 0
    for f in feats:
        def pt(tag, c, name=None):
            ele = f"<ele>{c[2]:g}</ele>" if len(c) > 2 else ""
            nm = f"<name>{_xesc(name)}</name>" if name else ""
            return f'<{tag} lat="{c[1]:.8g}" lon="{c[0]:.8g}">{nm}{ele}</{tag}>'
        if f["type"] == "Point":
            out.append(pt("wpt", f["coords"], f["name"]))
        elif f["type"] == "LineString":
            out.append(f"<trk><name>{_xesc(f['name'])}</name><trkseg>" + "".join(pt("trkpt", c) for c in f["coords"]) + "</trkseg></trk>")
        else:
            dropped += 1
            out.append(f"<trk><name>{_xesc(f['name'])} (outline)</name><trkseg>" + "".join(pt("trkpt", c) for c in f["coords"][0]) + "</trkseg></trk>")
    return "\n".join(out + ["</gpx>"]) + "\n", dropped


# ------------------------------------------------------------------ 6
@tool(CAT, "gpx-kml-geojson-converter", "convert", "GPX, KML & GeoJSON Converter", "ឧបករណ៍បំលែង GPX KML និង GeoJSON",
      "Convert between GPX, KML and GeoJSON files safely (XML is read with protection against entity attacks).",
      "បំលែងរវាងឯកសារ GPX KML និង GeoJSON ដោយសុវត្ថិភាព (XML ត្រូវបានអានដោយមានការការពារប្រឆាំងការវាយប្រហារ entity)។",
      [area("content", "Or paste the GPX, KML or GeoJSON text", '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"name":"Royal Palace"},"geometry":{"type":"Point","coordinates":[104.9310,11.5640]}},{"type":"Feature","properties":{"name":"Riverside walk"},"geometry":{"type":"LineString","coordinates":[[104.9310,11.5640],[104.9340,11.5600],[104.9380,11.5560]]}}]}', required=False),
       sel("to", "Convert to", "kml", [("geojson", "GeoJSON"), ("kml", "KML"), ("gpx", "GPX")])], TEXTFILE, "geojson|kml|gpx")
def gpx_kml_geojson_converter(p, files_in, limits):
    src, feats = _read_geo(_lines(p, files_in, "content"))
    if not feats:
        raise err("NO_FEATURES", "No points, lines or polygons were found in the file.")
    n = _count_pts(feats)
    meta = {"from": src, "to": p["to"], "features": len(feats), "points": n}
    if p["to"] == "geojson":
        return binary(p, _to_geojson(feats).encode(), "converted.geojson", "application/geo+json", limits, meta)
    if p["to"] == "kml":
        return binary(p, _kml(feats).encode(), "converted.kml", "application/vnd.google-earth.kml+xml", limits, meta)
    x, dropped = _gpx(feats)
    if dropped:
        meta["note"] = f"{dropped} polygon(s) were saved as track outlines because GPX has no polygons."
    return binary(p, x.encode(), "converted.gpx", "application/gpx+xml", limits, meta)


# ------------------------------------------------------------------ 7
def _parse_time(s):
    if not s:
        return None
    try:
        return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return None


@tool(CAT, "gpx-track-stats-analyzer", "analyze", "GPX Track Stats Analyzer", "ឧបករណ៍វិភាគស្ថិតិផ្លូវ GPX",
      "Read a GPX or KML track and get total distance, elevation gain and loss, duration, moving time, average and maximum speed and pace.",
      "អាន track GPX ឬ KML ហើយទទួលបានចម្ងាយសរុប កម្ពស់ឡើង និងចុះ រយៈពេល ពេលធ្វើចលនា ល្បឿនមធ្យម និងអតិបរមា និង pace។",
      [area("content", "Or paste the GPX or KML text", '<gpx version="1.1"><trk><trkseg><trkpt lat="0" lon="0"><ele>10</ele><time>2026-03-01T06:00:00Z</time></trkpt><trkpt lat="0" lon="0.01"><ele>25</ele><time>2026-03-01T06:05:00Z</time></trkpt><trkpt lat="0" lon="0.02"><ele>20</ele><time>2026-03-01T06:10:00Z</time></trkpt></trkseg></trk></gpx>', required=False),
       num("min_ele", "Ignore elevation changes smaller than (m)", 0.0, 0, 50), num("moving_kmh", "Count as moving above (km/h)", 1.0, 0, 50)], TEXTFILE, "json")
def gpx_track_stats_analyzer(p, files_in, limits):
    src, feats = _read_geo(_lines(p, files_in, "content"))
    if src == "geojson":
        raise err("UNKNOWN_FORMAT", "Please give a GPX or KML track. For GeoJSON use the validator.")
    lines = [f for f in feats if f["type"] == "LineString" and len(f["coords"]) >= 2]
    if not lines:
        raise err("NO_TRACK", "No track with at least two points was found.")
    _count_pts(lines)
    dist = gain = loss = mov_t = tot_t = 0.0
    eles, speeds, times_all = [], [], []
    for f in lines:
        pts = f["coords"]
        ts = f["props"].get("times", []) if src == "gpx" else []
        last_e = None
        for i in range(len(pts)):
            if len(pts[i]) > 2:
                eles.append(pts[i][2])
                if last_e is None:
                    last_e = pts[i][2]
                elif abs(pts[i][2] - last_e) >= max(p["min_ele"], 1e-9) or p["min_ele"] == 0:
                    dlt = pts[i][2] - last_e
                    gain += max(dlt, 0)
                    loss += max(-dlt, 0)
                    last_e = pts[i][2]
            if i == 0:
                continue
            seg = haversine_m(pts[i - 1][1], pts[i - 1][0], pts[i][1], pts[i][0])
            dist += seg
            t1, t2 = (_parse_time(ts[i - 1]), _parse_time(ts[i])) if ts and len(ts) == len(pts) else (None, None)
            if t1 and t2 and t2 > t1:
                dt_s = (t2 - t1).total_seconds()
                tot_t += dt_s
                v = seg / dt_s
                speeds.append(v)
                if v * 3.6 >= p["moving_kmh"]:
                    mov_t += dt_s
        times_all += [t for t in (_parse_time(x) for x in ts) if t]
    d = {"answer": f"{dist / 1000:.2f} km", "tracks": len(lines), "points": sum(len(f["coords"]) for f in lines), "distanceKm": f"{dist / 1000:.3f}", "distanceMiles": f"{dist / 1609.344:.3f}"}
    if eles:
        d.update({"elevationGainM": f"{gain:.1f}", "elevationLossM": f"{loss:.1f}", "minElevationM": f"{min(eles):.1f}", "maxElevationM": f"{max(eles):.1f}"})
    if times_all and tot_t > 0:
        el = (max(times_all) - min(times_all)).total_seconds()
        d.update({"startTime": min(times_all).isoformat(), "endTime": max(times_all).isoformat(), "durationSeconds": int(el), "duration": f"{int(el // 3600)}h {int(el % 3600 // 60):02d}m {int(el % 60):02d}s", "movingTime": f"{int(mov_t // 3600)}h {int(mov_t % 3600 // 60):02d}m {int(mov_t % 60):02d}s",
                  "averageSpeedKmh": f"{dist / tot_t * 3.6:.2f}", "movingAverageKmh": f"{dist / mov_t * 3.6:.2f}" if mov_t else "0", "maxSpeedKmh": f"{max(speeds) * 3.6:.2f}", "averagePaceMinPerKm": f"{tot_t / 60 / (dist / 1000):.2f}" if dist else "n/a"})
        d["answer"] = f"{dist / 1000:.2f} km in {d['duration']}, average {d['averageSpeedKmh']} km/h"
    else:
        d["note"] = "The track has no usable timestamps, so duration and speed are not available."
    return rep(p, d, limits)


# ------------------------------------------------------------------ 8
def _dp(pts, tol, to_xy):
    if len(pts) < 3:
        return pts
    xy = [to_xy(q) for q in pts]
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = xy[a], xy[b]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy)
        best, bi = -1.0, -1
        for i in range(a + 1, b):
            x0, y0 = xy[i]
            d = math.hypot(x0 - x1, y0 - y1) if L == 0 else abs(dy * x0 - dx * y0 + x2 * y1 - y2 * x1) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [q for q, k in zip(pts, keep) if k]


def _validate_geojson(obj):
    probs, counts, verts = [], {}, 0

    def pos(c, where):
        if not (isinstance(c, list) and len(c) >= 2 and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in c)):
            probs.append(f"{where}: a position must be [longitude, latitude].")
            return False
        if not -180 <= c[0] <= 180 or not -90 <= c[1] <= 90:
            probs.append(f"{where}: ({c[0]}, {c[1]}) is outside the valid range. GeoJSON order is longitude then latitude.")
            return False
        return True

    def geom(g, where):
        nonlocal verts
        if not isinstance(g, dict) or "type" not in g:
            probs.append(f"{where}: geometry is missing or has no type.")
            return
        t, c = g["type"], g.get("coordinates")
        counts[t] = counts.get(t, 0) + 1
        if t == "GeometryCollection":
            for k, s in enumerate(g.get("geometries", [])):
                geom(s, f"{where}/{k}")
            return
        if t == "Point":
            verts += 1
            pos(c, where)
        elif t in ("MultiPoint", "LineString"):
            if not isinstance(c, list) or (t == "LineString" and len(c) < 2):
                probs.append(f"{where}: {t} needs {'at least 2 ' if t == 'LineString' else ''}positions.")
                return
            for q in c:
                verts += 1
                pos(q, where)
        elif t in ("Polygon", "MultiLineString"):
            for k, r in enumerate(c or []):
                if t == "Polygon" and (len(r) < 4 or r[0] != r[-1]):
                    probs.append(f"{where} ring {k}: a polygon ring needs 4 or more positions and the first must equal the last.")
                for q in r:
                    verts += 1
                    pos(q, where)
        elif t == "MultiPolygon":
            for j, poly in enumerate(c or []):
                for k, r in enumerate(poly):
                    if len(r) < 4 or r[0] != r[-1]:
                        probs.append(f"{where} polygon {j} ring {k}: not a closed ring of 4 or more positions.")
                    for q in r:
                        verts += 1
                        pos(q, where)
        else:
            probs.append(f"{where}: '{str(t)[:20]}' is not a GeoJSON geometry type.")
    if not isinstance(obj, dict):
        return ["The top level must be a JSON object."], counts, 0
    t = obj.get("type")
    if t == "FeatureCollection":
        if not isinstance(obj.get("features"), list):
            probs.append("A FeatureCollection needs a 'features' list.")
        for i, f in enumerate(obj.get("features", []) if isinstance(obj.get("features"), list) else []):
            if not isinstance(f, dict) or f.get("type") != "Feature":
                probs.append(f"features/{i}: not a Feature.")
            else:
                counts["Feature"] = counts.get("Feature", 0) + 1
                if f.get("geometry") is not None:
                    geom(f["geometry"], f"features/{i}")
    elif t == "Feature":
        counts["Feature"] = 1
        geom(obj.get("geometry"), "feature")
    else:
        geom(obj, "geometry")
    return probs, counts, verts


@tool(CAT, "geojson-validator-simplifier", "convert", "GeoJSON Validator & Simplifier", "ឧបករណ៍ផ្ទៀងផ្ទាត់ និងសម្រួល GeoJSON",
      "Check a GeoJSON file for mistakes, count its geometries and vertices, and shrink lines and polygons with Douglas-Peucker simplification.",
      "ពិនិត្យឯកសារ GeoJSON រកកំហុស រាប់ធរណីមាត្រ និងចំណុចកំពូល ហើយបង្រួមបន្ទាត់ និងពហុកោណដោយការសម្រួល Douglas-Peucker។",
      [area("content", "Or paste the GeoJSON", '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"LineString","coordinates":[[104.90,11.50],[104.91,11.5000001],[104.92,11.50],[104.93,11.52],[104.94,11.50]]}}]}', required=False),
       sel("mode", "What to do", "validate", [("validate", "Validate only"), ("simplify", "Validate and simplify")]), num("tolerance", "Simplify tolerance (metres)", 5.0, 0.01, 100000)], TEXTFILE, "json|geojson")
def geojson_validator_simplifier(p, files_in, limits):
    txt = _lines(p, files_in, "content")
    if not txt.strip():
        raise err("EMPTY_INPUT", "Please upload a file or paste GeoJSON.")
    try:
        obj = json.loads(txt)
    except ValueError as e:
        raise err("INVALID_JSON", f"The text is not valid JSON ({str(e)[:60]}).") from None
    probs, counts, verts = _validate_geojson(obj)
    if verts > MAX_PTS:
        raise err("TOO_MANY_POINTS", f"The file has {verts:,} vertices. The limit is {MAX_PTS:,}.")
    valid = not probs
    base = {"valid": "yes" if valid else "no", "geometryCounts": ", ".join(f"{k}: {v}" for k, v in sorted(counts.items())) or "none", "vertices": verts, "problems": len(probs)}
    if probs:
        base["problemList"] = [{"problem": x} for x in probs[:100]]
    if p["mode"] == "validate":
        return rep(p, {"answer": "Valid GeoJSON" if valid else f"{len(probs)} problem(s) found", **base}, limits)
    if not valid:
        raise err("INVALID_GEOJSON", "Fix these problems before simplifying: " + " ".join(probs[:3]))
    tol = p["tolerance"]

    def simp(coords, ring):
        if len(coords) < (4 if ring else 3):
            return coords
        lat0 = sum(q[1] for q in coords) / len(coords)
        k = math.cos(math.radians(lat0))
        to_xy = lambda q: (q[0] * 111320.0 * k, q[1] * 110574.0)
        out = _dp(coords, tol, to_xy)
        if ring and len(out) < 4:
            out = [coords[0], coords[len(coords) // 3], coords[2 * len(coords) // 3], coords[-1]]
        return out

    def walk(g):
        t, c = g["type"], g.get("coordinates")
        if t == "LineString":
            g["coordinates"] = simp(c, False)
        elif t == "MultiLineString":
            g["coordinates"] = [simp(x, False) for x in c]
        elif t == "Polygon":
            g["coordinates"] = [simp(r, True) for r in c]
        elif t == "MultiPolygon":
            g["coordinates"] = [[simp(r, True) for r in poly] for poly in c]
        elif t == "GeometryCollection":
            for s in g.get("geometries", []):
                walk(s)
    items = obj["features"] if obj.get("type") == "FeatureCollection" else [obj] if obj.get("type") == "Feature" else [{"geometry": obj}]
    for f in items:
        if f.get("geometry"):
            walk(f["geometry"])
    _, _, after = _validate_geojson(obj)
    out = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    return binary(p, out.encode(), "simplified.geojson", "application/geo+json", limits, {**base, "verticesAfter": after, "verticesRemoved": verts - after, "reduction": f"{(1 - after / verts) * 100:.1f}%" if verts else "0%", "toleranceMetres": tol, "bytes": len(out)})


# ------------------------------------------------------------------ 9 sun
def _sun(lat, lon, utc_dt):
    jd = utc_dt.timestamp() / 86400 + 2440587.5
    T = (jd - 2451545.0) / 36525
    L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360
    M = 357.52911 + T * (35999.05029 - 0.0001537 * T)
    e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T)
    Mr = math.radians(M)
    C = math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + math.sin(3 * Mr) * 0.000289
    true_l = L0 + C
    om = 125.04 - 1934.136 * T
    app = true_l - 0.00569 - 0.00478 * math.sin(math.radians(om))
    eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60
    eps = eps0 + 0.00256 * math.cos(math.radians(om))
    decl = math.degrees(math.asin(math.sin(math.radians(eps)) * math.sin(math.radians(app))))
    y = math.tan(math.radians(eps / 2)) ** 2
    L0r = math.radians(L0)
    eqt = 4 * math.degrees(y * math.sin(2 * L0r) - 2 * e * math.sin(Mr) + 4 * e * y * math.sin(Mr) * math.cos(2 * L0r) - 0.5 * y * y * math.sin(4 * L0r) - 1.25 * e * e * math.sin(2 * Mr))
    return decl, eqt


def _solar_pos(lat, lon, utc_dt):
    decl, eqt = _sun(lat, lon, utc_dt)
    minutes = utc_dt.hour * 60 + utc_dt.minute + utc_dt.second / 60
    tst = (minutes + eqt + 4 * lon) % 1440
    ha = tst / 4 - 180
    ha = ha + 360 if ha < -180 else ha
    la, de, hr = math.radians(lat), math.radians(decl), math.radians(ha)
    cz = math.sin(la) * math.sin(de) + math.cos(la) * math.cos(de) * math.cos(hr)
    zen = math.degrees(math.acos(max(-1, min(1, cz))))
    az = (math.degrees(math.atan2(math.sin(hr), math.cos(hr) * math.sin(la) - math.tan(de) * math.cos(la))) + 180) % 360
    el = 90 - zen
    if el > -0.575:
        r = 1.02 / math.tan(math.radians(el + 10.3 / (el + 5.11))) / 60 if el > -0.575 else 0
        el += r
    return el, az, decl, eqt


@tool(CAT, "magnetic-sun-azimuth-solar-noon-helper", "analyze", "Sun Position & Solar Noon Helper", "ឧបករណ៍ជំនួយទីតាំងព្រះអាទិត្យ និងថ្ងៃត្រង់ព្រះអាទិត្យ",
      "For a place and date, get solar noon, sunrise, sunset, the sun's elevation and azimuth at a chosen time, and the shadow length ratio, with an optional compass declination.",
      "សម្រាប់កន្លែង និងកាលបរិច្ឆេទ ទទួលបានថ្ងៃត្រង់ព្រះអាទិត្យ ពេលថ្ងៃរះ ថ្ងៃលិច កម្ពស់ និង azimuth នៃព្រះអាទិត្យនៅម៉ោងដែលបានជ្រើស និងសមាមាត្រប្រវែងស្រមោល ជាមួយ declination ត្រីវិស័យជាជម្រើស។",
      [text("place", "Place (lat, lon)", "11.5564, 104.9282", "11.5564, 104.9282", "11.5564, 104.9282"), text("date", "Date (YYYY-MM-DD)", "2026-03-21", "2026-03-21", "2026-03-21"), text("time", "Local time (HH:MM)", "15:30", "15:30", "15:30"), num("utc_offset", "Time zone offset from UTC (hours)", 7.0, -12, 14),
       num("declination", "Magnetic declination (degrees, east is +, optional)", 0.0, -60, 60)])
def magnetic_sun_azimuth_solar_noon_helper(p, files_in, limits):
    lat, lon = parse_coord(p["place"])
    try:
        d0 = dt.date.fromisoformat(p["date"].strip())
        hh, mm = [int(x) for x in p["time"].strip().split(":")[:2]]
        local = dt.datetime(d0.year, d0.month, d0.day, hh, mm)
    except ValueError:
        raise err("INVALID_DATE", "Use a date like 2026-03-21 and a time like 15:30.") from None
    off = dt.timedelta(hours=p["utc_offset"])
    utc = (local - off).replace(tzinfo=dt.timezone.utc)
    el, az, decl, eqt = _solar_pos(lat, lon, utc)
    noon_utc_min = 720 - 4 * lon - eqt
    for _ in range(2):
        _, eqt = _sun(lat, lon, dt.datetime(d0.year, d0.month, d0.day, tzinfo=dt.timezone.utc) + dt.timedelta(minutes=noon_utc_min))
        noon_utc_min = 720 - 4 * lon - eqt
    base = dt.datetime(d0.year, d0.month, d0.day)
    fmt = lambda m: (base + dt.timedelta(minutes=m) + off).strftime("%H:%M:%S")
    la, de = math.radians(lat), math.radians(decl)
    cos_h = (math.cos(math.radians(90.833)) - math.sin(la) * math.sin(de)) / (math.cos(la) * math.cos(de)) if math.cos(la) * math.cos(de) else 2
    d = {"answer": f"Sun {el:.1f}° above the horizon at azimuth {az:.1f}° ({_compass(az)})" if el > 0 else f"The sun is {abs(el):.1f}° below the horizon", "solarNoonLocal": fmt(noon_utc_min), "sunDeclinationDeg": f"{decl:.3f}", "equationOfTimeMin": f"{eqt:.2f}",
         "sunElevationDeg": f"{el:.2f}", "sunAzimuthTrueDeg": f"{az:.2f}", "compassDirection": _compass(az)}
    if p["declination"]:
        d["sunAzimuthMagneticDeg"] = f"{(az - p['declination']) % 360:.2f}"
        d["note"] = "Magnetic azimuth = true azimuth minus the declination you entered. Look up your local declination from a recent source, as it changes slowly."
    if el > 0.5:
        d["shadowLengthRatio"] = f"{1 / math.tan(math.radians(el)):.3f}"
        d["shadowDirectionDeg"] = f"{(az + 180) % 360:.1f}"
    else:
        d["shadowLengthRatio"] = "very long or none (sun at or below the horizon)"
    if abs(cos_h) <= 1:
        h = math.degrees(math.acos(cos_h))
        d["sunriseLocal"] = fmt(noon_utc_min - 4 * h)
        d["sunsetLocal"] = fmt(noon_utc_min + 4 * h)
        d["dayLengthHours"] = f"{2 * h / 15:.2f}"
    else:
        d["sunriseLocal"] = d["sunsetLocal"] = "none: polar day" if cos_h < -1 else "none: polar night"
    noon_dt = dt.datetime(d0.year, d0.month, d0.day, tzinfo=dt.timezone.utc) + dt.timedelta(minutes=noon_utc_min)
    nel, naz, _, _ = _solar_pos(lat, lon, noon_dt)
    d["noonElevationDeg"] = f"{nel:.2f}"
    d["noonAzimuthDeg"] = f"{naz:.1f}"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 10
@tool(CAT, "great-circle-flight-path-points", "measure", "Great-Circle Flight Path Points", "ឧបករណ៍គណនាចំណុចផ្លូវហោះហើរវង់ធំ",
      "Generate evenly spaced waypoints along the shortest (great-circle) route between two places, with distance and bearing at each point.",
      "បង្កើតចំណុចចាត់ទុកស្មើគ្នាតាមផ្លូវខ្លីបំផុត (វង់ធំ) រវាងកន្លែងពីរ ជាមួយចម្ងាយ និងទិសដៅនៅចំណុចនីមួយៗ។",
      [text("origin", "Origin", "11.5564, 104.9282", "11.5564, 104.9282", "11.5564, 104.9282"), text("destination", "Destination", "51.4700, -0.4543", "51.4700, -0.4543", "51.4700, -0.4543"), num("segments", "Number of segments", 10, 1, 500), sel("format", "Result", "json", [("json", "Report on screen"), ("csv", "CSV file"), ("geojson", "GeoJSON line")])], None, "json|csv|geojson")
def great_circle_flight_path_points(p, files_in, limits):
    a, b = parse_coord(p["origin"], where="Origin: "), parse_coord(p["destination"], where="Destination: ")
    total = haversine_m(*a, *b)
    if total < 1:
        raise err("SAME_POINT", "The origin and destination are the same place.")
    d = total / R_MEAN
    p1, l1, p2, l2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    pts = []
    for i in range(p["segments"] + 1):
        f = i / p["segments"]
        if abs(math.sin(d)) < 1e-12:
            la, lo = a
        else:
            A, B = math.sin((1 - f) * d) / math.sin(d), math.sin(f * d) / math.sin(d)
            x = A * math.cos(p1) * math.cos(l1) + B * math.cos(p2) * math.cos(l2)
            y = A * math.cos(p1) * math.sin(l1) + B * math.cos(p2) * math.sin(l2)
            z = A * math.sin(p1) + B * math.sin(p2)
            la, lo = math.degrees(math.atan2(z, math.hypot(x, y))), math.degrees(math.atan2(y, x))
        pts.append((la, lo, bearing_deg(la, lo, *b) if i < p["segments"] else bearing_deg(*b, *a) + 180 if False else bearing_deg(la, lo, *a), f * total / 1000))
    rows = [{"point": i, "latitude": f"{la:.5f}", "longitude": f"{lo:.5f}", "km from origin": f"{km:.1f}", "bearing to destination": f"{br:.1f}°" if i < p["segments"] else "arrived"} for i, (la, lo, br, km) in enumerate(pts)]
    meta = {"distanceKm": round(total / 1000, 2), "points": len(pts)}
    if p["format"] == "csv":
        b_ = io.StringIO()
        w = _csv.writer(b_)
        w.writerow(["point", "latitude", "longitude", "km_from_origin"])
        for i, (la, lo, br, km) in enumerate(pts):
            w.writerow([i, f"{la:.6f}", f"{lo:.6f}", f"{km:.3f}"])
        return binary(p, b_.getvalue().encode(), "flight-path.csv", "text/csv", limits, meta)
    if p["format"] == "geojson":
        lons = [q[1] for q in pts]
        g = {"type": "Feature", "properties": {"distanceKm": meta["distanceKm"]}, "geometry": {"type": "LineString", "coordinates": [[round(q[1], 6), round(q[0], 6)] for q in pts]}}
        return binary(p, json.dumps(g).encode(), "flight-path.geojson", "application/geo+json", limits, meta)
    ib = bearing_deg(*a, *b)
    mx = max(pts, key=lambda q: abs(q[0]))
    return rep(p, {"answer": f"{total / 1000:,.0f} km, starting heading {ib:.1f}° ({_compass(ib)})", "distanceKm": f"{total / 1000:.2f}", "distanceNauticalMiles": f"{total / 1852:.1f}", "initialBearing": f"{ib:.2f}°", "highestLatitudeOnRoute": f"{mx[0]:.3f}", "waypoints": rows}, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "antipode-point-calculator", "measure", "Antipode Point Calculator", "ឧបករណ៍គណនាចំណុចផ្ទុយនៃផែនដី",
      "Find the exact opposite point on Earth for any coordinate, in several formats.",
      "រកចំណុចផ្ទុយពិតប្រាកដនៅលើផែនដីសម្រាប់កូអរដោនេណាមួយ ជាទម្រង់ជាច្រើន។",
      [text("coordinate", "Coordinate", "11.5564, 104.9282", "11.5564, 104.9282", "11.5564, 104.9282"), num("decimals", "Decimal places", 6, 0, 10)])
def antipode_point_calculator(p, files_in, limits):
    lat, lon = parse_coord(p["coordinate"])
    alat, alon = -lat, _wrap(lon + 180)
    if alon == -180.0:
        alon = 180.0
    nd = p["decimals"]
    return rep(p, {"answer": fmt_dd(alat, alon, nd), "antipode": fmt_dd(alat, alon, nd), "dms": fmt_dms(alat, alon), "plusCode": olc_encode(alat, alon, 10), "distanceBetweenKm": f"{math.pi * R_MEAN / 1000:.1f} (half of Earth's circumference, the farthest two points can be)", "mapLink": f"https://www.google.com/maps?q={alat:.6f},{alon:.6f}",
                   "note": "Most antipodes of land fall in the ocean."}, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "batch-coordinate-parser-cleaner", "convert", "Batch Coordinate Parser & Cleaner", "ឧបករណ៍អាន និងសម្អាតកូអរដោនេច្រើនបន្ទាត់",
      "Clean messy coordinate lines in mixed formats (decimal, DMS, degrees and decimal minutes, UTM, Plus Codes) into tidy decimal degrees as CSV or JSON.",
      "សម្អាតបន្ទាត់កូអរដោនេរញ៉េរញ៉ៃជាទម្រង់ចម្រុះ (ទសភាគ DMS ដឺក្រេ និងនាទីទសភាគ UTM Plus Code) ទៅជាដឺក្រេទសភាគរៀបរយ ជា CSV ឬ JSON។",
      [area("lines", "Coordinates, one per line", "11.5564, 104.9282\n11°33'23.0\"N 104°55'41.5\"E\n13 21.800 N, 103 51.384 E\n48P 492170 1278900\n7P2M9R8F+W7\n91.5, 20\nnot a coordinate", required=False),
       sel("order", "If there is no N/S/E/W, the order is", "lat-lon", [("lat-lon", "Latitude, longitude"), ("lon-lat", "Longitude, latitude")]), sel("format", "Result", "json", [("json", "Report on screen"), ("csv", "CSV file")]), num("decimals", "Decimal places", 6, 0, 10), boolean("skip_bad", "Skip bad lines instead of stopping", True)], TEXTFILE, "json|csv")
def batch_coordinate_parser_cleaner(p, files_in, limits):
    raw = _lines(p, files_in, "lines")
    ok, bad = [], []
    for i, ln in enumerate(lines_of(raw, cap=5001), 1):
        if i > 5000:
            raise err("TOO_MANY_POINTS", "The limit is 5,000 lines.")
        try:
            la, lo = parse_coord(ln, p["order"] == "lat-lon")
            ok.append((i, ln.strip(), la, lo))
        except Exception as e:
            if not p["skip_bad"]:
                raise
            bad.append({"line": i, "text": ln.strip()[:60], "problem": str(getattr(e, "message", e))[:100]})
    if not ok and not bad:
        raise err("EMPTY_INPUT", "Please paste or upload some coordinates.")
    nd = p["decimals"]
    meta = {"parsed": len(ok), "skipped": len(bad)}
    if p["format"] == "csv":
        b = io.StringIO()
        w = _csv.writer(b)
        w.writerow(["line", "original", "latitude", "longitude"])
        for i, o, la, lo in ok:
            w.writerow([i, o, f"{la:.{nd}f}", f"{lo:.{nd}f}"])
        return binary(p, b.getvalue().encode(), "coordinates-clean.csv", "text/csv", limits, meta)
    d = {"answer": f"{len(ok)} parsed, {len(bad)} skipped", "parsed": len(ok), "skipped": len(bad), "coordinates": [{"line": i, "original": o[:50], "latitude": f"{la:.{nd}f}", "longitude": f"{lo:.{nd}f}"} for i, o, la, lo in ok[:1000]]}
    if bad:
        d["badLines"] = bad[:200]
    return rep(p, d, limits)


# ================================================================== top-up: tools 13-20
_GH = "0123456789bcdefghjkmnpqrstuvwxyz"


def _gh_encode(lat, lon, n):
    la, lo, bits, bit, ch, even, out = [-90.0, 90.0], [-180.0, 180.0], [16, 8, 4, 2, 1], 0, 0, True, ""
    while len(out) < n:
        rng, v = (lo, lon) if even else (la, lat)
        mid = (rng[0] + rng[1]) / 2
        if v >= mid:
            ch |= bits[bit]
            rng[0] = mid
        else:
            rng[1] = mid
        even = not even
        bit += 1
        if bit == 5:
            out += _GH[ch]
            bit, ch = 0, 0
    return out


def _gh_decode(h):
    la, lo, even = [-90.0, 90.0], [-180.0, 180.0], True
    for c in h:
        i = _GH.find(c)
        if i < 0:
            raise err("INVALID_GEOHASH", f"'{c}' is not a geohash character. Allowed: 0-9 and b-z without a, i, l, o.")
        for b in (16, 8, 4, 2, 1):
            rng = lo if even else la
            mid = (rng[0] + rng[1]) / 2
            if i & b:
                rng[0] = mid
            else:
                rng[1] = mid
            even = not even
    return la, lo


@tool(CAT, "geohash-encoder-decoder", "convert", "Geohash Encoder & Decoder", "ឧបករណ៍អ៊ិនកូដ និងឌីកូដ Geohash",
      "Turn a latitude and longitude into a geohash of any precision, or decode a geohash into its centre, box and the 8 neighbouring cells.",
      "បំលែងរយៈទទឹង និងរយៈបណ្តោយទៅជា geohash ដែលមានភាពជាក់លាក់ណាមួយ ឬឌីកូដ geohash ទៅជាកណ្តាល ប្រអប់ និងក្រឡាជិតខាង ៨។",
      [sel("mode", "What to do", "encode", [("encode", "Coordinates to geohash"), ("decode", "Geohash to coordinates")]), text("place", "Place (lat, lon) for encoding", "57.64911, 10.40744", "57.64911, 10.40744", "57.64911, 10.40744"), num("precision", "Geohash length (1 to 12)", 9, 1, 12), text("geohash", "Geohash for decoding", "u4pruydqq", "u4pruydqq", "u4pruydqq")])
def geohash_encoder_decoder(p, files_in, limits):
    if p["mode"] == "encode":
        lat, lon = parse_coord(p["place"])
        h = _gh_encode(lat, lon, p["precision"])
    else:
        h = p["geohash"].strip().lower()
        if not h or len(h) > 12:
            raise err("INVALID_GEOHASH", "A geohash has 1 to 12 characters.")
    la, lo = _gh_decode(h)
    clat, clon = (la[0] + la[1]) / 2, (lo[0] + lo[1]) / 2
    dlat, dlon = la[1] - la[0], lo[1] - lo[0]
    nb = {}
    for name, (a, b) in {"north": (1, 0), "northEast": (1, 1), "east": (0, 1), "southEast": (-1, 1), "south": (-1, 0), "southWest": (-1, -1), "west": (0, -1), "northWest": (1, -1)}.items():
        y, x = clat + a * dlat, _wrap(clon + b * dlon)
        nb[name] = _gh_encode(y, x, len(h)) if -90 <= y <= 90 else "none (past the pole)"
    h_m = dlat * 111320
    w_m = dlon * 111320 * math.cos(math.radians(clat))
    return rep(p, {"answer": f"{h} = {clat:.6f}, {clon:.6f}", "geohash": h, "centerLat": round(clat, 8), "centerLon": round(clon, 8), "latRange": f"{la[0]:.6f} to {la[1]:.6f}", "lonRange": f"{lo[0]:.6f} to {lo[1]:.6f}", "cellSize": f"about {w_m:,.1f} m wide x {h_m:,.1f} m high", "neighbors": nb, "parent": h[:-1] or "(none)"}, limits)


_CTRY = """KH|Cambodia|Phnom Penh|+07:00|855|KHR
TH|Thailand|Bangkok|+07:00|66|THB
VN|Vietnam|Hanoi|+07:00|84|VND
LA|Laos|Vientiane|+07:00|856|LAK
MM|Myanmar|Naypyidaw|+06:30|95|MMK
MY|Malaysia|Kuala Lumpur|+08:00|60|MYR
SG|Singapore|Singapore|+08:00|65|SGD
ID|Indonesia|Jakarta|+07:00 (also +08:00, +09:00)|62|IDR
PH|Philippines|Manila|+08:00|63|PHP
BN|Brunei|Bandar Seri Begawan|+08:00|673|BND
TL|Timor-Leste|Dili|+09:00|670|USD
CN|China|Beijing|+08:00|86|CNY
JP|Japan|Tokyo|+09:00|81|JPY
KR|South Korea|Seoul|+09:00|82|KRW
KP|North Korea|Pyongyang|+09:00|850|KPW
MN|Mongolia|Ulaanbaatar|+08:00|976|MNT
IN|India|New Delhi|+05:30|91|INR
PK|Pakistan|Islamabad|+05:00|92|PKR
BD|Bangladesh|Dhaka|+06:00|880|BDT
LK|Sri Lanka|Sri Jayawardenepura Kotte|+05:30|94|LKR
NP|Nepal|Kathmandu|+05:45|977|NPR
BT|Bhutan|Thimphu|+06:00|975|BTN
MV|Maldives|Male|+05:00|960|MVR
AF|Afghanistan|Kabul|+04:30|93|AFN
IR|Iran|Tehran|+03:30|98|IRR
IQ|Iraq|Baghdad|+03:00|964|IQD
SA|Saudi Arabia|Riyadh|+03:00|966|SAR
AE|United Arab Emirates|Abu Dhabi|+04:00|971|AED
QA|Qatar|Doha|+03:00|974|QAR
IL|Israel|Jerusalem|+02:00 (+03:00 summer)|972|ILS
TR|Turkey|Ankara|+03:00|90|TRY
RU|Russia|Moscow|+03:00 (11 zones, +02:00 to +12:00)|7|RUB
KZ|Kazakhstan|Astana|+05:00|7|KZT
GB|United Kingdom|London|+00:00 (+01:00 summer)|44|GBP
IE|Ireland|Dublin|+00:00 (+01:00 summer)|353|EUR
FR|France|Paris|+01:00 (+02:00 summer)|33|EUR
DE|Germany|Berlin|+01:00 (+02:00 summer)|49|EUR
IT|Italy|Rome|+01:00 (+02:00 summer)|39|EUR
ES|Spain|Madrid|+01:00 (+02:00 summer)|34|EUR
PT|Portugal|Lisbon|+00:00 (+01:00 summer)|351|EUR
NL|Netherlands|Amsterdam|+01:00 (+02:00 summer)|31|EUR
BE|Belgium|Brussels|+01:00 (+02:00 summer)|32|EUR
CH|Switzerland|Bern|+01:00 (+02:00 summer)|41|CHF
AT|Austria|Vienna|+01:00 (+02:00 summer)|43|EUR
SE|Sweden|Stockholm|+01:00 (+02:00 summer)|46|SEK
NO|Norway|Oslo|+01:00 (+02:00 summer)|47|NOK
DK|Denmark|Copenhagen|+01:00 (+02:00 summer)|45|DKK
FI|Finland|Helsinki|+02:00 (+03:00 summer)|358|EUR
PL|Poland|Warsaw|+01:00 (+02:00 summer)|48|PLN
GR|Greece|Athens|+02:00 (+03:00 summer)|30|EUR
UA|Ukraine|Kyiv|+02:00 (+03:00 summer)|380|UAH
EG|Egypt|Cairo|+02:00|20|EGP
ZA|South Africa|Pretoria|+02:00|27|ZAR
NG|Nigeria|Abuja|+01:00|234|NGN
KE|Kenya|Nairobi|+03:00|254|KES
ET|Ethiopia|Addis Ababa|+03:00|251|ETB
MA|Morocco|Rabat|+01:00|212|MAD
GH|Ghana|Accra|+00:00|233|GHS
US|United States|Washington, D.C.|-05:00 (6 main zones, -04:00 to -10:00)|1|USD
CA|Canada|Ottawa|-05:00 (6 zones, -03:30 to -08:00)|1|CAD
MX|Mexico|Mexico City|-06:00|52|MXN
BR|Brazil|Brasilia|-03:00 (4 zones)|55|BRL
AR|Argentina|Buenos Aires|-03:00|54|ARS
CL|Chile|Santiago|-04:00 (-03:00 summer)|56|CLP
CO|Colombia|Bogota|-05:00|57|COP
PE|Peru|Lima|-05:00|51|PEN
CU|Cuba|Havana|-05:00 (-04:00 summer)|53|CUP
AU|Australia|Canberra|+10:00 (3 main zones, +08:00 to +10:30)|61|AUD
NZ|New Zealand|Wellington|+12:00 (+13:00 summer)|64|NZD
FJ|Fiji|Suva|+12:00|679|FJD"""
_CTRY_ROWS = [dict(zip(("code", "country", "capital", "utcOffset", "callingCode", "currency"), ln.split("|"))) for ln in _CTRY.splitlines()]


@tool(CAT, "country-capital-timezone-lookup", "analyze", "Country, Capital & Time Zone Lookup", "ឧបករណ៍រកប្រទេស រដ្ឋធានី និងល្វែងម៉ោង",
      "Look up a country, capital city, ISO code or calling code to get the capital, UTC offset, phone code and currency, and see the time difference to another place.",
      "ស្វែងរកប្រទេស ទីក្រុងធំ លេខកូដ ISO ឬកូដទូរស័ព្ទ ដើម្បីទទួលបានរដ្ឋធានី ម៉ោង UTC កូដទូរស័ព្ទ និងរូបិយប័ណ្ណ ព្រមទាំងមើលភាពខុសគ្នានៃម៉ោង។",
      [text("query", "Country, capital, code or +calling code", "Cambodia", "Japan, Paris, TH, +61", "Cambodia"), text("compare_to", "Compare time with (country, optional)", "Japan", "", "Japan"), num("limit", "Most results", 10, 1, 50)])
def country_capital_timezone_lookup(p, files_in, limits):
    q = p["query"].strip().lower()
    if not q:
        raise err("EMPTY_INPUT", "Please type a country, capital, code or calling code.")
    exact = [r for r in _CTRY_ROWS if q in (r["country"].lower(), r["capital"].lower(), r["code"].lower(), "+" + r["callingCode"], r["callingCode"])]
    rows = exact or [r for r in _CTRY_ROWS if q in r["country"].lower() or q in r["capital"].lower() or q in r["currency"].lower()]
    if not rows:
        raise err("NOT_FOUND", f"No country matches '{p['query'].strip()[:30]}'. The list covers {len(_CTRY_ROWS)} common countries.")
    rows = rows[:p["limit"]]
    out = {"answer": f"{rows[0]['country']}: capital {rows[0]['capital']}, UTC{rows[0]['utcOffset'].split(' ')[0]}", "matches": len(rows), "results": rows, "note": "Large countries have several zones and many places change clocks in summer. Offsets show the capital's standard time."}
    cmp_ = p["compare_to"].strip().lower()
    if cmp_:
        o = next((r for r in _CTRY_ROWS if cmp_ in (r["country"].lower(), r["code"].lower(), r["capital"].lower())), None)
        if not o:
            raise err("NOT_FOUND", f"'{p['compare_to'].strip()[:30]}' is not in the list.")

        def mins(s):
            t = s.split(" ")[0]
            return (-1 if t[0] == "-" else 1) * (int(t[1:3]) * 60 + int(t[4:6]))
        diff = mins(o["utcOffset"]) - mins(rows[0]["utcOffset"])
        out["timeDifference"] = f"{o['country']} is {abs(diff) // 60}h {abs(diff) % 60:02d}m {'ahead of' if diff > 0 else 'behind' if diff < 0 else 'the same as'} {rows[0]['country']} (standard time)" if diff else f"{o['country']} and {rows[0]['country']} share the same standard time"
        out["differenceHours"] = diff / 60
    return rep(p, out, limits)


@tool(CAT, "sunrise-sunset-golden-hour-calculator", "analyze", "Sunrise, Sunset & Golden Hour Calculator", "ឧបករណ៍គណនាថ្ងៃរះ ថ្ងៃលិច និងម៉ោងមាស",
      "Get sunrise, sunset, golden hour and blue hour times for any place and date, for photos, drones and travel planning.",
      "ទទួលបានម៉ោងថ្ងៃរះ ថ្ងៃលិច ម៉ោងមាស និងម៉ោងខៀវ សម្រាប់កន្លែង និងកាលបរិច្ឆេទណាមួយ សម្រាប់ថតរូប ដ្រូន និងផែនការដំណើរ។",
      [text("place", "Place (lat, lon)", "11.5564, 104.9282", "11.5564, 104.9282", "11.5564, 104.9282"), text("date", "Date (YYYY-MM-DD)", "2026-12-21", "2026-12-21", "2026-12-21"), num("utc_offset", "Time zone offset from UTC (hours)", 7.0, -12, 14)])
def sunrise_sunset_golden_hour_calculator(p, files_in, limits):
    lat, lon = parse_coord(p["place"])
    try:
        d0 = dt.date.fromisoformat(p["date"].strip())
    except ValueError:
        raise err("INVALID_DATE", "Use a date like 2026-12-21.") from None
    off = dt.timedelta(hours=p["utc_offset"])
    base = dt.datetime(d0.year, d0.month, d0.day, tzinfo=dt.timezone.utc)
    el = [_solar_pos(lat, lon, base + dt.timedelta(minutes=m) - off)[0] for m in range(1441)]

    def cross(th, rising):
        hits = [m for m in range(1, 1441) if ((el[m - 1] < th <= el[m]) if rising else (el[m - 1] >= th > el[m]))]
        return (hits[0] if rising else hits[-1]) if hits else None
    f = lambda m: "none" if m is None else f"{m // 60 % 24:02d}:{m % 60:02d}"
    sr, ss = cross(-0.833, True), cross(-0.833, False)
    gm_s, gm_e = cross(-4, True), cross(6, True)
    ge_s, ge_e = cross(6, False), cross(-4, False)
    bm_s, bm_e = cross(-8, True), cross(-4, True)
    be_s, be_e = cross(-4, False), cross(-8, False)
    cs, ce = cross(-6, True), cross(-6, False)
    d = {"sunrise": f(sr), "sunset": f(ss), "civilDawn": f(cs), "civilDusk": f(ce), "morningGoldenHour": f"{f(gm_s)} to {f(gm_e)}", "eveningGoldenHour": f"{f(ge_s)} to {f(ge_e)}", "morningBlueHour": f"{f(bm_s)} to {f(bm_e)}", "eveningBlueHour": f"{f(be_s)} to {f(be_e)}",
         "maxSunElevationDeg": round(max(el), 1)}
    if sr is not None and ss is not None:
        d["dayLengthHours"] = round((ss - sr) / 60, 2)
        d["answer"] = f"Sunrise {f(sr)}, sunset {f(ss)}, day length {(ss - sr) / 60:.2f} h"
    else:
        d["dayLengthHours"] = 24.0 if max(el) > -0.833 and min(el) > -0.833 else 0.0
        d["answer"] = "The sun does not rise and set on this date at this latitude (" + ("polar day" if d["dayLengthHours"] else "polar night") + ")"
    d["note"] = "Times are calculated, accurate to about a minute, and ignore terrain and weather."
    return rep(p, d, limits)


@tool(CAT, "map-scale-ground-distance-calculator", "measure", "Map Scale & Ground Distance Calculator", "ឧបករណ៍គណនាមាត្រដ្ឋានផែនទី និងចម្ងាយជាក់ស្តែង",
      "Convert a length measured on a map to real ground distance, find how long a distance looks on a map, or work out the scale from two lengths.",
      "បំលែងប្រវែងវាស់លើផែនទីទៅចម្ងាយជាក់ស្តែង រកប្រវែងលើផែនទី ឬរកមាត្រដ្ឋានពីប្រវែងពីរ។",
      [sel("mode", "Find", "ground", [("ground", "Ground distance from map length"), ("map", "Map length from ground distance"), ("scale", "The scale from both lengths")]), num("scale", "Scale 1 : N (N =)", 50000, 1, 1000000000), num("map_length", "Length on the map", 4.0, 0.0001, 1000000000),
       sel("map_unit", "Map unit", "cm", [("mm", "mm"), ("cm", "cm"), ("in", "inches")]), num("ground", "Ground distance", 2.0, 0.0001, 1000000000), sel("ground_unit", "Ground unit", "km", [("m", "metres"), ("km", "kilometres"), ("mi", "miles"), ("ft", "feet")])])
def map_scale_ground_distance_calculator(p, files_in, limits):
    mm = {"mm": 1.0, "cm": 10.0, "in": 25.4}[p["map_unit"]]
    gm = {"m": 1.0, "km": 1000.0, "mi": 1609.344, "ft": 0.3048}[p["ground_unit"]]
    if p["mode"] == "ground":
        n = p["scale"]
        g = p["map_length"] * mm / 1000 * n
    elif p["mode"] == "map":
        n = p["scale"]
        g = p["ground"] * gm
    else:
        g = p["ground"] * gm
        n = g / (p["map_length"] * mm / 1000)
    ml = g / n * 1000
    return rep(p, {"answer": f"1 : {n:,.0f}; ground distance {g / 1000:,.3f} km; map length {ml / 10:,.2f} cm" if p["mode"] != "scale" else f"The scale is 1 : {n:,.0f}", "scale": f"1 : {n:,.0f}", "groundMeters": round(g, 3), "groundKm": round(g / 1000, 4), "groundMiles": round(g / 1609.344, 4), "groundFeet": round(g / 0.3048, 1),
                   "mapMm": round(ml, 3), "mapCm": round(ml / 10, 3), "mapInches": round(ml / 25.4, 3), "oneCmOnMapIsMeters": round(n / 100, 2), "oneKmOnGroundIsCmOnMap": round(100000 / n, 3), "areaScale": f"1 : {n * n:,.0f}"}, limits)


@tool(CAT, "elevation-slope-grade-calculator", "measure", "Elevation, Slope & Grade Calculator", "ឧបករណ៍គណនាកម្ពស់ ជម្រាល និងថ្នាក់ជម្រាល",
      "Turn rise and run into slope percent, angle and ratio, or find the rise from a grade, and check it against ramp and road limits.",
      "បំលែងកម្ពស់ឡើង និងចម្ងាយផ្ដេកទៅជាភាគរយជម្រាល មុំ និងសមាមាត្រ ឬរកកម្ពស់ពីថ្នាក់ជម្រាល ហើយពិនិត្យតាមដែនកំណត់ផ្លូវទំនោរ និងផ្លូវថ្នល់។",
      [sel("mode", "Start from", "rise_run", [("rise_run", "Rise and run"), ("grade", "Grade % and run"), ("angle", "Angle and run")]), num("rise", "Rise (height gained)", 5.0, -1000000, 1000000), num("run", "Run (horizontal distance)", 100.0, 0.0001, 1000000000), num("grade", "Grade (%)", 5.0, -1000, 1000), num("angle", "Angle (degrees)", 3.0, -89, 89),
       sel("unit", "Unit for rise and run", "m", [("m", "Metres"), ("ft", "Feet")])])
def elevation_slope_grade_calculator(p, files_in, limits):
    run = p["run"]
    if p["mode"] == "rise_run":
        rise = p["rise"]
    elif p["mode"] == "grade":
        rise = run * p["grade"] / 100
    else:
        rise = run * math.tan(math.radians(p["angle"]))
    g = rise / run * 100
    ang = math.degrees(math.atan2(rise, run))
    length = math.hypot(rise, run)
    ag = abs(g)
    ratio = f"1:{run / abs(rise):.1f}" if rise else "flat"
    cls = "flat" if ag < 1 else "gentle" if ag < 5 else "moderate" if ag < 10 else "steep" if ag < 20 else "very steep" if ag < 45 else "extreme"
    return rep(p, {"answer": f"{g:.2f}% grade ({ang:.2f} degrees, {ratio})", "gradePercent": round(g, 3), "angleDegrees": round(ang, 3), "ratio": ratio, "rise": round(rise, 4), "run": run, "slopeLength": round(length, 4), "direction": "uphill" if rise > 0 else "downhill" if rise < 0 else "level", "steepness": cls,
                   "accessibleRamp": "yes (8.33% or less)" if ag <= 8.33 else "no (over 8.33%, 1:12)", "walkingComfort": "easy" if ag < 8 else "hard" if ag < 15 else "very hard", "heavyTruckRoad": "ok" if ag <= 8 else "too steep for most trucks (over 8%)", "unit": p["unit"]}, limits)


@tool(CAT, "geojson-bounding-box-centroid-extractor", "analyze", "GeoJSON Bounding Box & Centroid Extractor", "ឧបករណ៍ទាញយកប្រអប់ព័ទ្ធ និងចំណុចកណ្តាល GeoJSON",
      "Read a GeoJSON file or text and get its bounding box, centre, centroid, feature counts and vertex count, with a ready-to-paste bbox.",
      "អាន GeoJSON ហើយទទួលបានប្រអប់ព័ទ្ធ ចំណុចកណ្តាល centroid ចំនួនលក្ខណៈ និងចំនួនចំណុចកំពូល ជាមួយ bbox ដែលអាចចម្លងបាន។",
      [area("content", "Paste the GeoJSON", '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"name":"A"},"geometry":{"type":"Point","coordinates":[104.9282,11.5564]}},{"type":"Feature","properties":{"name":"Zone"},"geometry":{"type":"Polygon","coordinates":[[[104.8,11.4],[105.0,11.4],[105.0,11.6],[104.8,11.6],[104.8,11.4]]]}}]}', required=False)], TEXTFILE, "json")
def geojson_bounding_box_centroid_extractor(p, files_in, limits):
    txt = _lines(p, files_in, "content")
    if not txt.strip():
        raise err("EMPTY_INPUT", "Please upload a file or paste GeoJSON.")
    feats = _parse_geojson(txt)
    if not feats:
        raise err("NO_GEOMETRY", "The GeoJSON has no geometry.")
    _count_pts(feats)
    pts, counts = [], {}
    A = Cx = Cy = 0.0
    for f in feats:
        counts[f["type"]] = counts.get(f["type"], 0) + 1
        if f["type"] == "Point":
            pts.append(f["coords"])
        elif f["type"] == "LineString":
            pts += f["coords"]
        else:
            for k, ring in enumerate(f["coords"]):
                pts += ring
                a = c1 = c2 = 0.0
                for (x0, y0, *_), (x1, y1, *_) in zip(ring, ring[1:]):
                    cr = x0 * y1 - x1 * y0
                    a += cr
                    c1 += (x0 + x1) * cr
                    c2 += (y0 + y1) * cr
                if a:
                    sgn = 1 if k == 0 else -1
                    ar = abs(a) / 2
                    A += sgn * ar
                    Cx += sgn * ar * c1 / (3 * a)
                    Cy += sgn * ar * c2 / (3 * a)
    for q in pts:
        _chk(q[1], q[0], "A vertex: ")
    xs, ys = [q[0] for q in pts], [q[1] for q in pts]
    w, s, e, n = min(xs), min(ys), max(xs), max(ys)
    mean = (sum(xs) / len(xs), sum(ys) / len(ys))
    cen = (Cx / A, Cy / A) if A else mean
    return rep(p, {"answer": f"bbox {w:.6f}, {s:.6f}, {e:.6f}, {n:.6f}", "bbox": [round(w, 8), round(s, 8), round(e, 8), round(n, 8)], "bboxText": f"{w:.6f},{s:.6f},{e:.6f},{n:.6f}", "boxCenter": {"lat": round((s + n) / 2, 8), "lon": round((w + e) / 2, 8)},
                   "centroid": {"lat": round(cen[1], 8), "lon": round(cen[0], 8)}, "centroidMethod": "area-weighted polygon centroid" if A else "mean of all vertices", "vertexMean": {"lat": round(mean[1], 8), "lon": round(mean[0], 8)}, "features": len(feats), "geometryCounts": ", ".join(f"{k}: {v}" for k, v in sorted(counts.items())), "vertices": len(pts),
                   "boxWidthKm": round(haversine_m((s + n) / 2, w, (s + n) / 2, e) / 1000, 3), "boxHeightKm": round(haversine_m(s, w, n, w) / 1000, 3), "crossesAntimeridian": "possible" if e - w > 180 else "no"}, limits)


@tool(CAT, "nautical-knots-distance-eta-calculator", "measure", "Nautical Knots, Distance & ETA Calculator", "ឧបករណ៍គណនាថ្នាំងសមុទ្រ ចម្ងាយ និងម៉ោងមកដល់",
      "Work out travel time and arrival time for a boat or plane from distance and speed, with current or wind adjustment and fuel use.",
      "គណនារយៈពេលធ្វើដំណើរ និងម៉ោងមកដល់សម្រាប់ទូក ឬយន្តហោះ ពីចម្ងាយ និងល្បឿន ជាមួយការកែតម្រូវចរន្ត ឬខ្យល់ និងការប្រើប្រាស់ឥន្ធនៈ។",
      [num("distance", "Distance", 120.0, 0.001, 1000000), sel("distance_unit", "Distance unit", "nm", [("nm", "Nautical miles"), ("km", "Kilometres"), ("mi", "Miles")]), num("speed", "Speed through the water or air", 15.0, 0.01, 5000), sel("speed_unit", "Speed unit", "kn", [("kn", "Knots"), ("kmh", "km/h"), ("mph", "mph")]),
       num("current", "Current or wind along your route (+ helps, - hurts, in the speed unit)", 0.0, -1000, 1000), text("departure", "Departure (YYYY-MM-DD HH:MM)", "2027-01-10 08:00", "2027-01-10 08:00", "2027-01-10 08:00"), num("burn", "Fuel burn per hour (optional)", 0.0, 0, 100000)])
def nautical_knots_distance_eta_calculator(p, files_in, limits):
    try:
        t0 = dt.datetime.strptime(p["departure"].strip(), "%Y-%m-%d %H:%M")
    except ValueError:
        raise err("INVALID_DATE", "Write the departure as YYYY-MM-DD HH:MM, for example 2027-01-10 08:00.") from None
    nm = p["distance"] / {"nm": 1.0, "km": 1.852, "mi": 1.150779}[p["distance_unit"]]
    k = {"kn": 1.0, "kmh": 1 / 1.852, "mph": 1 / 1.150779}[p["speed_unit"]]
    sog = (p["speed"] + p["current"]) * k
    if sog <= 0:
        raise err("NO_PROGRESS", "The current or wind is as strong as your speed, so you make no headway.")
    hours = nm / sog
    eta = t0 + dt.timedelta(hours=hours)
    h, m = int(hours), round((hours - int(hours)) * 60)
    if m == 60:
        h, m = h + 1, 0
    d = {"answer": f"{h} h {m:02d} min; arrive {eta.strftime('%Y-%m-%d %H:%M')}", "travelHours": round(hours, 3), "duration": f"{h} h {m:02d} min", "eta": eta.strftime("%Y-%m-%d %H:%M"), "distanceNm": round(nm, 3), "distanceKm": round(nm * 1.852, 3), "distanceMiles": round(nm * 1.150779, 3),
         "speedOverGroundKnots": round(sog, 3), "speedOverGroundKmh": round(sog * 1.852, 2), "speedOverGroundMph": round(sog * 1.150779, 2), "daysCrossed": (eta.date() - t0.date()).days}
    if p["burn"]:
        d["fuelNeeded"] = round(hours * p["burn"], 1)
        d["fuelWith20PercentReserve"] = round(hours * p["burn"] * 1.2, 1)
    return rep(p, d, limits)


@tool(CAT, "dms-batch-coordinate-validator", "convert", "DMS & Coordinate Batch Validator", "ឧបករណ៍ផ្ទៀងផ្ទាត់កូអរដោនេ DMS ច្រើនបន្ទាត់",
      "Check a list of coordinates line by line and say exactly what is wrong: out of range, swapped order, bad minutes, missing hemisphere, duplicates or (0, 0).",
      "ពិនិត្យបញ្ជីកូអរដោនេម្តងមួយបន្ទាត់ ហើយប្រាប់ច្បាស់ថាអ្វីខុស៖ ក្រៅដែនកំណត់ ដាក់ច្រឡំលំដាប់ នាទីមិនត្រឹមត្រូវ ខ្វះទិស ស្ទួន ឬ (0, 0)។",
      [area("lines", "Coordinates, one per line", "11.5564, 104.9282\n11°33'23\"N 104°55'41\"E\n104.9282, 11.5564\n0, 0\n11°75'00\"N 104°00'00\"E\n11.5564, 104.9282\nhello", required=False), sel("order", "Order when there is no N/S/E/W", "lat-lon", [("lat-lon", "Latitude, longitude"), ("lon-lat", "Longitude, latitude")])], TEXTFILE, "json")
def dms_batch_coordinate_validator(p, files_in, limits):
    raw = _lines(p, files_in, "lines")
    seen, rows, counts = {}, [], {"valid": 0, "invalid": 0, "suspicious": 0}
    items = lines_of(raw, cap=5001)
    if not items:
        raise err("EMPTY_INPUT", "Please paste or upload some coordinates.")
    if len(items) > 5000:
        raise err("TOO_MANY_POINTS", "The limit is 5,000 lines.")
    for i, ln in enumerate(items, 1):
        try:
            la, lo = parse_coord(ln, p["order"] == "lat-lon")
            note, st = "", "valid"
            if la == 0 and lo == 0:
                st, note = "suspicious", "(0, 0) is 'Null Island' in the sea; often a missing value."
            key = (round(la, 6), round(lo, 6))
            if key in seen:
                st, note = "suspicious", f"Same place as line {seen[key]}."
            seen.setdefault(key, i)
            rows.append({"line": i, "text": ln.strip()[:50], "status": st, "latitude": round(la, 6), "longitude": round(lo, 6), "note": note})
        except Exception as e:
            msg = str(getattr(e, "message", e))[:120]
            m = re.fullmatch(r"\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*", ln.translate(_SYMS))
            if m and abs(float(m.group(1))) > 90 and abs(float(m.group(2))) <= 90 and abs(float(m.group(1))) <= 180:
                msg += " It looks like longitude and latitude are swapped."
            st = "invalid"
            rows.append({"line": i, "text": ln.strip()[:50], "status": st, "latitude": "", "longitude": "", "note": msg})
        counts[rows[-1]["status"]] += 1
    return rep(p, {"answer": f"{counts['valid']} valid, {counts['suspicious']} suspicious, {counts['invalid']} invalid", "total": len(items), **counts, "allGood": "yes" if counts["invalid"] == 0 and counts["suspicious"] == 0 else "no", "lines": rows[:1000]}, limits)
