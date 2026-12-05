"""Date & Time Tools - calendars, leap years and astronomy (8): leap-year-checker, monthly-calendar-generator, yearly-calendar-generator, day-of-week-finder,
moon-phase-calculator, sunrise-sunset-calculator, roman-numeral-date-converter, time-unit-converter."""
from __future__ import annotations

import calendar
import datetime as dt
import math
import re
from decimal import Decimal

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc
from . import time_common as tc

D = Decimal


def leap_year_checker(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    y = tc.year_in(o, "year", "the year")
    endraw = o.raw.get("toYear")
    leap = calendar.isleap(y)
    why = ("divisible by 400" if y % 400 == 0 else "divisible by 4 but not by 100" if y % 4 == 0 and y % 100 else "divisible by 100 but not by 400, so it is NOT a leap year" if y % 100 == 0
           else "not divisible by 4")
    prev = next((k for k in range(y - 1, 0, -1) if calendar.isleap(k)), None)
    nxt = next((k for k in range(y + 1, 10000) if calendar.isleap(k)), None)
    out = {"answer": f"{y} is {'a leap year' if leap else 'not a leap year'}", "year": y, "isLeapYear": leap, "reason": why, "daysInYear": 366 if leap else 365, "februaryDays": 29 if leap else 28,
           "previousLeapYear": prev, "nextLeapYear": nxt}
    if endraw not in (None, ""):
        e = tc.int_opt(o, "toYear", "the last year", None, 1, 9999, required=True)
        if e < y:
            raise ToolError("INVALID_RANGE", "The last year must be the same as or after the first year.", 422)
        if e - y + 1 > 2000:
            raise ToolError("INVALID_RANGE", "Please check at most 2000 years at a time.", 422)
        ls = [k for k in range(y, e + 1) if calendar.isleap(k)]
        out["leapYearsInRange"] = len(ls)
        out["leapYears"] = [{"year": k, "feb29Weekday": tc.WEEKDAYS[dt.date(k, 2, 29).weekday()]} for k in ls[: tc.MAX_DATES]]
    return cc.report("leap-year-checker", out, limits)


def monthly_calendar_generator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    y = tc.year_in(o, "year", "the year")
    m = tc.int_opt(o, "month", "the month", None, 1, 12, required=True)
    sun = (o.str("weekStart", "monday", choices=("monday", "sunday")) or "monday") == "sunday"
    cal = calendar.Calendar(firstweekday=6 if sun else 0)
    heads = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] if sun else ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    rows = []
    for w in cal.monthdayscalendar(y, m):
        r = {"week": next((tc.iso_week_label(dt.date(y, m, d)) for d in w if d), "")}
        for h, d in zip(heads, w):
            r[h] = d if d else ""
        rows.append(r)
    first = dt.date(y, m, 1)
    n = calendar.monthrange(y, m)[1]
    wd = sum(1 for d in range(1, n + 1) if dt.date(y, m, d).weekday() < 5)
    out = {"answer": f"{tc.MONTHS[m - 1]} {y}", "year": y, "month": tc.MONTHS[m - 1], "daysInMonth": n, "firstDayIs": tc.WEEKDAYS[first.weekday()], "lastDayIs": tc.WEEKDAYS[dt.date(y, m, n).weekday()],
           "weekdays": wd, "weekendDays": n - wd, "weeksShown": len(rows), "calendar": rows}
    return cc.report("monthly-calendar-generator", out, limits)


def yearly_calendar_generator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    y = tc.year_in(o, "year", "the year")
    rows = []
    wd_total = 0
    for m in range(1, 13):
        n = calendar.monthrange(y, m)[1]
        wd = sum(1 for d in range(1, n + 1) if dt.date(y, m, d).weekday() < 5)
        wd_total += wd
        a, b = dt.date(y, m, 1), dt.date(y, m, n)
        rows.append({"month": tc.MONTHS[m - 1], "days": n, "firstDay": tc.WEEKDAYS[a.weekday()], "lastDay": tc.WEEKDAYS[b.weekday()], "weekdays": wd, "weekendDays": n - wd,
                     "isoWeeks": f"{tc.iso_week_label(a)} to {tc.iso_week_label(b)}", "quarter": f"Q{(m - 1) // 3 + 1}"})
    leap = calendar.isleap(y)
    out = {"answer": f"{y}: {366 if leap else 365} days, {wd_total} weekdays", "year": y, "isLeapYear": leap, "daysInYear": 366 if leap else 365, "firstDayOfYear": tc.WEEKDAYS[dt.date(y, 1, 1).weekday()],
           "lastDayOfYear": tc.WEEKDAYS[dt.date(y, 12, 31).weekday()], "weekdays": wd_total, "weekendDays": (366 if leap else 365) - wd_total, "isoWeeksInYear": dt.date(y, 12, 28).isocalendar()[1],
           "months": rows}
    return cc.report("yearly-calendar-generator", out, limits)


def day_of_week_finder(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    raw = (o.str("date", "") or "").strip()
    if raw:
        d = tc.parse_date(raw, "the date")
    else:
        y = tc.year_in(o, "year", "the year")
        m = tc.int_opt(o, "month", "the month", None, 1, 12, required=True)
        wk = o.str("weekday", "friday", choices=tuple(w.lower() for w in tc.WEEKDAYS)) or "friday"
        nth = o.str("nth", "1", choices=("1", "2", "3", "4", "5", "last")) or "1"
        idx = [w.lower() for w in tc.WEEKDAYS].index(wk)
        days = [dt.date(y, m, k) for k in range(1, calendar.monthrange(y, m)[1] + 1) if dt.date(y, m, k).weekday() == idx]
        if nth == "last":
            d = days[-1]
        elif int(nth) > len(days):
            raise ToolError("INVALID_RANGE", f"{tc.MONTHS[m - 1]} {y} has only {len(days)} {tc.WEEKDAYS[idx]}s.", 422)
        else:
            d = days[int(nth) - 1]
    today = dt.date.today()
    delta = (d - today).days
    out = {"answer": f"{tc.WEEKDAYS[d.weekday()]}, {d.day} {tc.MONTHS[d.month - 1]} {d.year}", "date": d.isoformat(), "weekday": tc.WEEKDAYS[d.weekday()], "isWeekend": d.weekday() >= 5,
           "dayOfYear": d.timetuple().tm_yday, "isoWeek": tc.iso_week_label(d), "quarter": (d.month - 1) // 3 + 1, "isLeapYear": calendar.isleap(d.year),
           "daysFromToday": delta, "relativeToToday": "today" if delta == 0 else (f"{delta} days from now" if delta > 0 else f"{-delta} days ago")}
    return cc.report("day-of-week-finder", out, limits)


# --------------------------------------------------------------------------------------------------------------- moon phase
SYNODIC = 29.530588853
_NEW_MOON_2000 = dt.datetime(2000, 1, 6, 18, 14, tzinfo=tc.UTC)
_PHASES = [(1.845, "New Moon"), (7.38, "Waxing Crescent"), (9.23, "First Quarter"), (12.91, "Waxing Gibbous"), (16.61, "Full Moon"), (20.30, "Waning Gibbous"), (22.15, "Last Quarter"),
           (27.68, "Waning Crescent"), (29.54, "New Moon")]


def _age(a: dt.datetime) -> float:
    return ((a - _NEW_MOON_2000).total_seconds() / 86400) % SYNODIC


def moon_phase_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    raw = (o.str("date", "") or "").strip()
    a = tc.parse_dt(raw, "the date", dt.time(12, 0)).replace(tzinfo=tc.UTC) if raw else dt.datetime.now(tc.UTC)
    age = _age(a)
    illum = (1 - math.cos(2 * math.pi * age / SYNODIC)) / 2
    name = next(n for lim, n in _PHASES if age < lim)
    try:
        nf = a + dt.timedelta(days=(SYNODIC / 2 - age) % SYNODIC)
        nn = a + dt.timedelta(days=(SYNODIC - age) % SYNODIC)
    except OverflowError:
        raise ToolError("INVALID_DATE", "That date is too close to the supported limit (year 9999).", 422) from None
    out = {"answer": f"{name}, about {round(illum * 100)}% lit", "date": tc.stamp(a) + " UTC", "phase": name, "illuminationPercent": round(illum * 100, 1), "moonAgeDays": round(age, 1),
           "waxing": age < SYNODIC / 2, "nextFullMoon": nf.date().isoformat(), "nextNewMoon": nn.date().isoformat(), "daysToFullMoon": round((nf - a).total_seconds() / 86400, 1),
           "daysToNewMoon": round((nn - a).total_seconds() / 86400, 1), "accuracy": "Average-orbit estimate, usually within a day of the real phase."}
    return cc.report("moon-phase-calculator", out, limits)


# --------------------------------------------------------------------------------------------------------------- sunrise / sunset (NOAA method)
def _sun_events(day: dt.date, lat: float, lon: float):
    """UTC datetimes (sunrise, solar noon, sunset) for the sun's day starting at 00:00 UTC of `day`; sunrise/sunset None for polar day/night. Returns (rise, noon, set, state)."""
    jd = day.toordinal() + 1721424.5
    t = (jd + 0.5 - 2451545.0) / 36525.0
    l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360
    m = 357.52911 + t * (35999.05029 - 0.0001537 * t)
    e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
    mr = math.radians(m)
    c = math.sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t)) + math.sin(2 * mr) * (0.019993 - 0.000101 * t) + math.sin(3 * mr) * 0.000289
    true_long = l0 + c
    omega = 125.04 - 1934.136 * t
    lam = true_long - 0.00569 - 0.00478 * math.sin(math.radians(omega))
    eps0 = 23 + (26 + ((21.448 - t * (46.815 + t * (0.00059 - t * 0.001813)))) / 60) / 60
    eps = eps0 + 0.00256 * math.cos(math.radians(omega))
    decl = math.degrees(math.asin(math.sin(math.radians(eps)) * math.sin(math.radians(lam))))
    y = math.tan(math.radians(eps / 2)) ** 2
    eqt = 4 * math.degrees(y * math.sin(2 * math.radians(l0)) - 2 * e * math.sin(mr) + 4 * e * y * math.sin(mr) * math.cos(2 * math.radians(l0)) - 0.5 * y * y * math.sin(4 * math.radians(l0))
                           - 1.25 * e * e * math.sin(2 * mr))
    noon_min = 720 - 4 * lon - eqt
    base = dt.datetime(day.year, day.month, day.day, tzinfo=tc.UTC)
    noon = base + dt.timedelta(minutes=noon_min)
    cosha = math.cos(math.radians(90.833)) / (math.cos(math.radians(lat)) * math.cos(math.radians(decl))) - math.tan(math.radians(lat)) * math.tan(math.radians(decl))
    if cosha > 1:
        return None, noon, None, "polar-night"
    if cosha < -1:
        return None, noon, None, "midnight-sun"
    ha = math.degrees(math.acos(cosha))
    return base + dt.timedelta(minutes=noon_min - 4 * ha), noon, base + dt.timedelta(minutes=noon_min + 4 * ha), "normal"


def sunrise_sunset_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    day = tc.parse_date(o.str("date", "") or "", "the date")
    lat = cc.dec(o, "latitude", label="the latitude", required=True)
    lon = cc.dec(o, "longitude", label="the longitude", required=True)
    if lat is None or lon is None or not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
        raise ToolError("INVALID_COORDINATES", "Latitude must be between -90 and 90, and longitude between -180 and 180 (east is positive).", 422)
    zname, ztz = tc.tz_in(o.str("zone", "UTC") or "UTC")
    flat, flon = float(lat), float(lon)
    rise = noon = sset = None
    state = "normal"
    best = None
    for shift in (-1, 0, 1):
        try:
            r, n, s, st = _sun_events(day + dt.timedelta(days=shift), flat, flon)
        except (ValueError, OverflowError):
            continue
        nl = tc.to_zone(n, ztz)
        if nl.date() == day:
            best = (r, n, s, st)
            break
    if best is None:
        r, n, s, st = _sun_events(day, flat, flon)
        best = (r, n, s, st)
    r, n, s, st = best
    state = st
    noon_l = tc.to_zone(n, ztz)
    out = {"date": day.isoformat(), "zone": zname, "latitude": float(lat), "longitude": float(lon), "solarNoon": tc.hm(noon_l)}
    if state == "normal":
        rl, sl = tc.to_zone(r, ztz), tc.to_zone(s, ztz)
        length = int((s - r).total_seconds())
        out.update({"answer": f"Sunrise {tc.hm(rl)}, sunset {tc.hm(sl)} ({zname})", "sunrise": tc.hm(rl), "sunset": tc.hm(sl), "dayLength": f"{length // 3600}h {length % 3600 // 60}m", "dayLengthMinutes": length // 60,
                    "sunState": "The sun rises and sets"})
    else:
        out.update({"answer": "The sun stays up all day (midnight sun)" if state == "midnight-sun" else "The sun does not rise today (polar night)", "sunrise": "none", "sunset": "none",
                    "dayLength": "24h 0m" if state == "midnight-sun" else "0h 0m", "dayLengthMinutes": 1440 if state == "midnight-sun" else 0,
                    "sunState": "Midnight sun" if state == "midnight-sun" else "Polar night"})
    return cc.report("sunrise-sunset-calculator", out, limits)


# --------------------------------------------------------------------------------------------------------------- roman numerals
_ROMAN_PAIRS = [(1000, "M"), (900, "CM"), (500, "D"), (400, "CD"), (100, "C"), (90, "XC"), (50, "L"), (40, "XL"), (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")]
_ROMAN_RE = re.compile(r"^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$")


def to_roman(n: int) -> str:
    out = ""
    for v, s in _ROMAN_PAIRS:
        while n >= v:
            out += s
            n -= v
    return out


def from_roman(s: str) -> int:
    if not s or not _ROMAN_RE.match(s):
        raise ToolError("INVALID_ROMAN", f"'{s[:30]}' is not a valid Roman numeral (use I V X L C D M, for example MMXXVI).", 422)
    n = 0
    for v, sym in _ROMAN_PAIRS:
        while s.startswith(sym):
            n += v
            s = s[len(sym):]
    return n


def roman_numeral_date_converter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    raw = (o.str("value", "") or "").strip()
    if not raw:
        raise ToolError("MISSING_OPTION", "Please enter a date (2026-12-04), a number (2026) or a Roman numeral (MMXXVI).", 422)
    if len(raw) > 30:
        raise ToolError("INVALID_ROMAN", "That value is too long.", 422)
    up = raw.upper().replace(" ", "")
    if re.fullmatch(r"\d{1,4}-\d{1,2}-\d{1,2}", raw):
        d = tc.parse_date(raw, "the date")
        if d.year > 3999:
            raise ToolError("INVALID_RANGE", "Roman numerals only go up to 3999 (MMMCMXCIX).", 422)
        mo, dd, yy = to_roman(d.month), to_roman(d.day), to_roman(d.year)
        out = {"answer": f"{dd}.{mo}.{yy}", "date": d.isoformat(), "romanDate": f"{dd}.{mo}.{yy}", "romanDateDashed": f"{dd}-{mo}-{yy}", "romanDay": dd, "romanMonth": mo, "romanYear": yy,
               "weekday": tc.WEEKDAYS[d.weekday()]}
    elif re.fullmatch(r"\d{1,5}", raw):
        n = int(raw)
        if not 1 <= n <= 3999:
            raise ToolError("INVALID_RANGE", "Roman numerals cover 1 to 3999.", 422)
        out = {"answer": to_roman(n), "number": n, "roman": to_roman(n), "lowercase": to_roman(n).lower()}
    elif re.fullmatch(r"[IVXLCDM]+", up):
        n = from_roman(up)
        out = {"answer": str(n), "roman": up, "number": n}
    elif re.fullmatch(r"[IVXLCDM]+[.\-/][IVXLCDM]+[.\-/][IVXLCDM]+", up):
        a, b, c = re.split(r"[.\-/]", up)
        dd, mo, yy = from_roman(a), from_roman(b), from_roman(c)
        d = tc.parse_date(f"{yy:04d}-{mo}-{dd}", "the date")
        out = {"answer": d.isoformat(), "romanDate": up, "date": d.isoformat(), "weekday": tc.WEEKDAYS[d.weekday()]}
    else:
        raise ToolError("INVALID_ROMAN", f"'{raw[:30]}' is not a date, a number or a Roman numeral.", 422)
    return cc.report("roman-numeral-date-converter", out, limits)


# --------------------------------------------------------------------------------------------------------------- time units
_UNITS = {"millisecond": D("0.001"), "second": D(1), "minute": D(60), "hour": D(3600), "day": D(86400), "week": D(604800), "fortnight": D(1209600), "month": D(2629746),
          "year": D(31556952), "decade": D(315569520), "century": D(3155695200)}


def time_unit_converter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    v = cc.dec(o, "value", label="the amount of time", required=True, nonneg=True, cap=D("1e15"))
    src = o.str("from", "hour", choices=tuple(_UNITS)) or "hour"
    dst = o.str("to", "minute", choices=tuple(_UNITS)) or "minute"
    secs = v * _UNITS[src]
    rows = [{"unit": u + "s", "value": cc.plain(secs / f, 8)} for u, f in _UNITS.items()]
    out = {"answer": f"{cc.plain(v, 8)} {src}{'' if v == 1 else 's'} = {cc.plain(secs / _UNITS[dst], 8)} {dst}{'' if secs / _UNITS[dst] == 1 else 's'}", "from": src, "to": dst,
           "converted": cc.plain(secs / _UNITS[dst], 8), "note": "A month is 30.44 days and a year is 365.2425 days (the Gregorian average).", "allUnits": rows}
    return cc.report("time-unit-converter", out, limits)
