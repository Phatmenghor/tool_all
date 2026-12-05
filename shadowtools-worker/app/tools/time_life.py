"""Date & Time Tools, part 2 - everyday time and astronomy (5): period-progress-calculator, sleep-cycle-bedtime-calculator, work-schedule-block-builder,
zodiac-birthstone-finder, solstice-equinox-finder. Standard library only."""
from __future__ import annotations

import calendar
import datetime as dt
import math

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc
from . import time_common as tc

MAX_BLOCKS = 100


# ----------------------------------------------------------------------------------------------------------------- 5. period progress
def _period(name: str, start: dt.date, days: int, at: dt.datetime) -> dict:
    total = days * 86400
    done = (at - dt.datetime.combine(start, dt.time(0, 0))).total_seconds()
    pct = max(0.0, min(100.0, done / total * 100))
    day_no = (at.date() - start).days + 1
    try:
        end = start + dt.timedelta(days=days - 1)
    except OverflowError:
        end = dt.date.max
    return {"period": name, "starts": start.isoformat(), "ends": end.isoformat(), "dayNumber": day_no, "totalDays": days, "percentElapsed": round(pct, 2),
            "percentRemaining": round(100 - pct, 2), "daysRemaining": days - day_no}


def period_progress_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    at = tc.parse_dt(o.str("date", "") or "", "the date", dt.time(0, 0)) if (o.str("date", "") or "").strip() else dt.datetime.now(tc.UTC).replace(tzinfo=None, microsecond=0)
    sunday = (o.str("weekStart", "monday", choices=("monday", "sunday")) or "monday") == "sunday"
    d = at.date()
    try:
        wk0 = d - dt.timedelta(days=(d.weekday() + 1) % 7 if sunday else d.weekday())
        q0m = (d.month - 1) // 3 * 3 + 1
        q0 = dt.date(d.year, q0m, 1)
        qdays = sum(calendar.monthrange(d.year, m)[1] for m in range(q0m, q0m + 3))
        rows = [_period("Week", wk0, 7, at), _period("Month", d.replace(day=1), calendar.monthrange(d.year, d.month)[1], at), _period("Quarter", q0, qdays, at),
                _period("Year", dt.date(d.year, 1, 1), 366 if calendar.isleap(d.year) else 365, at)]
    except (OverflowError, ValueError):
        raise ToolError("INVALID_DATE", "That date is too close to the start of year 1 for a week to be worked out.", 422) from None
    y = rows[3]
    out = {"answer": f"{y['percentElapsed']}% of {d.year} has passed, {y['daysRemaining']} days left", "date": f"{at:%Y-%m-%d %H:%M}", "weekday": tc.WEEKDAYS[d.weekday()],
           "weekPercent": rows[0]["percentElapsed"], "monthPercent": rows[1]["percentElapsed"], "quarterPercent": rows[2]["percentElapsed"], "yearPercent": y["percentElapsed"],
           "daysLeftInYear": y["daysRemaining"], "periods": rows}
    return cc.report("period-progress-calculator", out, limits)


# ----------------------------------------------------------------------------------------------------------------- 6. sleep cycles
def sleep_cycle_bedtime_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    mode = o.str("mode", "bedtime", choices=("bedtime", "wakeup")) or "bedtime"
    t = tc.parse_time(o.str("time", "") or "", "the time")
    fall = tc.int_opt(o, "fallAsleepMinutes", "minutes to fall asleep", 15, 0, 120) or 0
    cyc = tc.int_opt(o, "cycleMinutes", "sleep cycle length", 90, 60, 120) or 90
    base = dt.datetime(2000, 1, 2, t.hour, t.minute)
    rows = []
    for n in (7, 6, 5, 4, 3):
        sleep = n * cyc
        if mode == "bedtime":                   # given the wake-up time, when to go to bed
            bed = base - dt.timedelta(minutes=sleep + fall)
            at, label = bed, "Go to bed at"
        else:                                   # given the bedtime, when to wake up
            wake = base + dt.timedelta(minutes=fall + sleep)
            at, label = wake, "Wake up at"
        day = (at.date() - base.date()).days
        rows.append({"cycles": n, "sleepHours": round(sleep / 60, 2), "time": f"{at:%H:%M}", "day": "same day" if day == 0 else "the day before" if day < 0 else "the next day",
                     "quality": "best (7 to 9 hours)" if 420 <= sleep <= 540 else "ok" if sleep >= 360 else "short"})
    best = next(r for r in rows if r["cycles"] == 5)
    out = {"answer": (f"For a {t:%H:%M} wake-up, go to bed at {rows[1]['time']} (6 cycles) or {best['time']} (5 cycles)" if mode == "bedtime"
                      else f"If you go to bed at {t:%H:%M}, wake up at {rows[1]['time']} (6 cycles) or {best['time']} (5 cycles)"),
           "mode": "bedtimes for a wake-up time" if mode == "bedtime" else "wake-up times for a bedtime", "inputTime": f"{t:%H:%M}", "minutesToFallAsleep": fall, "cycleMinutes": cyc,
           "options": rows, "note": "A general guide for adults, not medical advice. Sleep needs differ from person to person."}
    return cc.report("sleep-cycle-bedtime-calculator", out, limits)


# ----------------------------------------------------------------------------------------------------------------- 7. work schedule blocks
def work_schedule_block_builder(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    t = tc.parse_time(o.str("startTime", "") or "", "the start time")
    sess = tc.int_opt(o, "sessionMinutes", "the session length", 50, 5, 480) or 50
    brk = tc.int_opt(o, "breakMinutes", "the break length", 10, 0, 240) or 0
    n = tc.int_opt(o, "blocks", "the number of blocks", 4, 1, MAX_BLOCKS) or 1
    every = tc.int_opt(o, "longBreakEvery", "long break after every N blocks", 0, 0, MAX_BLOCKS) or 0
    longb = tc.int_opt(o, "longBreakMinutes", "the long break length", 30, 0, 480) or 0
    cur = dt.datetime(2000, 1, 1, t.hour, t.minute)
    start0 = cur
    rows, work = [], 0

    def stamp(x: dt.datetime) -> str:
        k = (x.date() - start0.date()).days
        return f"{x:%H:%M}" + (f" (+{k}d)" if k else "")
    for i in range(1, n + 1):
        end = cur + dt.timedelta(minutes=sess)
        rows.append({"no": len(rows) + 1, "type": f"Work {i}", "start": stamp(cur), "end": stamp(end), "minutes": sess})
        work += sess
        cur = end
        if i < n:
            m = longb if every and i % every == 0 else brk
            if m:
                end = cur + dt.timedelta(minutes=m)
                rows.append({"no": len(rows) + 1, "type": "Long break" if every and i % every == 0 and longb else "Break", "start": stamp(cur), "end": stamp(end), "minutes": m})
                cur = end
    total = int((cur - start0).total_seconds() // 60)
    out = {"answer": f"{n} work blocks from {t:%H:%M} to {stamp(cur)} ({work} minutes of work)", "startTime": f"{t:%H:%M}", "endTime": stamp(cur), "workBlocks": n, "workMinutes": work,
           "breakMinutes": total - work, "totalMinutes": total, "totalHours": round(total / 60, 2), "schedule": rows}
    return cc.report("work-schedule-block-builder", out, limits)


# ----------------------------------------------------------------------------------------------------------------- astronomy helpers
def _deltat(y: float) -> float:
    """Approximate TT-UT in seconds (Espenak and Meeus polynomials)."""
    if y < 1900 or y > 2150:
        u = (y - 1820) / 100
        return -20 + 32 * u * u
    if y < 1920:
        t = y - 1900
        return -2.79 + 1.494119 * t - 0.0598939 * t ** 2 + 0.0061966 * t ** 3 - 0.000197 * t ** 4
    if y < 1941:
        t = y - 1920
        return 21.20 + 0.84493 * t - 0.076100 * t ** 2 + 0.0020936 * t ** 3
    if y < 1961:
        t = y - 1950
        return 29.07 + 0.407 * t - t ** 2 / 233 + t ** 3 / 2547
    if y < 1986:
        t = y - 1975
        return 45.45 + 1.067 * t - t ** 2 / 260 - t ** 3 / 718
    if y < 2005:
        t = y - 2000
        return 63.86 + 0.3345 * t - 0.060374 * t ** 2 + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5
    t = y - 2000
    return 62.92 + 0.32217 * t + 0.005589 * t * t


_A = [485, 203, 199, 182, 156, 136, 77, 74, 70, 58, 52, 50, 45, 44, 29, 18, 17, 16, 14, 12, 12, 12, 9, 8]
_B = [324.96, 337.23, 342.08, 27.85, 73.14, 171.52, 222.54, 296.72, 243.58, 119.81, 297.17, 21.02, 247.54, 325.15, 60.93, 155.12, 288.79, 198.04, 199.76, 95.39, 287.11, 320.81, 227.73, 15.45]
_C = [1934.136, 32964.467, 20.186, 445267.112, 45036.886, 22518.443, 65928.934, 3034.906, 9037.513, 33718.147, 150.678, 2281.226, 29929.562, 31555.956, 4443.417, 67555.328, 4562.452, 62894.029,
      31436.921, 14577.848, 31931.756, 34777.259, 1222.114, 16859.074]
_NEW = [(2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057), (2451716.56767, 365241.62603, 0.00325, 0.00888, -0.00030),
        (2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078), (2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032)]
_OLD = [(1721139.29189, 365242.13740, 0.06134, 0.00111, -0.00071), (1721233.25401, 365241.72562, -0.05323, 0.00907, 0.00025),
        (1721325.70455, 365242.49558, -0.11677, -0.00297, 0.00074), (1721414.39987, 365242.88257, -0.00769, -0.00933, -0.00006)]


def season_jd(year: int, k: int) -> float:
    """Julian Day (UT) of the March (0), June (1), September (2) or December (3) equinox / solstice (Meeus, Astronomical Algorithms ch. 27)."""
    new = year >= 1000
    y = (year - 2000) / 1000 if new else year / 1000
    a, b, c, d, e = (_NEW if new else _OLD)[k]
    jde0 = a + b * y + c * y ** 2 + d * y ** 3 + e * y ** 4
    t = (jde0 - 2451545.0) / 36525
    w = math.radians(35999.373 * t - 2.47)
    dl = 1 + 0.0334 * math.cos(w) + 0.0007 * math.cos(2 * w)
    s = sum(A * math.cos(math.radians(B + C * t)) for A, B, C in zip(_A, _B, _C))
    jde = jde0 + 0.00001 * s / dl
    return jde - _deltat(year + (k * 3 + 2.5) / 12) / 86400


def jd_to_dt(jd: float) -> dt.datetime:
    try:
        return dt.datetime(1970, 1, 1, tzinfo=tc.UTC) + dt.timedelta(days=jd - 2440587.5)
    except OverflowError:
        raise ToolError("INVALID_DATE", "That year is outside the supported range (1 to 9999).", 422) from None


def solstice_equinox_finder(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    year = tc.year_in(o, "year", "the year")
    zname, ztz = tc.tz_in(o.str("zone", "UTC") or "UTC")
    names = [("March equinox", "Spring starts", "Autumn starts"), ("June solstice", "Summer starts", "Winter starts"),
             ("September equinox", "Autumn starts", "Spring starts"), ("December solstice", "Winter starts", "Summer starts")]
    rows = []
    for k, (n, north, south) in enumerate(names):
        u = jd_to_dt(season_jd(year, k))
        u = (u + dt.timedelta(seconds=30)).replace(second=0, microsecond=0)
        loc = tc.to_zone(u, ztz)
        rows.append({"event": n, "utc": tc.stamp(u), "local": tc.stamp(loc), "weekday": tc.WEEKDAYS[loc.weekday()], "northernHemisphere": north, "southernHemisphere": south})
    spring, summer = jd_to_dt(season_jd(year, 0)), jd_to_dt(season_jd(year, 1))
    out = {"answer": f"{year}: equinoxes on {rows[0]['utc'][:10]} and {rows[2]['utc'][:10]}, solstices on {rows[1]['utc'][:10]} and {rows[3]['utc'][:10]}", "year": year, "zone": zname,
           "marchEquinoxUtc": rows[0]["utc"], "juneSolsticeUtc": rows[1]["utc"], "septemberEquinoxUtc": rows[2]["utc"], "decemberSolsticeUtc": rows[3]["utc"],
           "springLengthDays": round((jd_to_dt(season_jd(year, 1)) - spring).total_seconds() / 86400, 2), "summerLengthDays": round((jd_to_dt(season_jd(year, 2)) - summer).total_seconds() / 86400, 2),
           "events": rows,
           "accuracy": "Within about a minute for years 1000 to 3000 and less exact outside them. Dates use the Gregorian calendar extended to all years."}
    return cc.report("solstice-equinox-finder", out, limits)


# ----------------------------------------------------------------------------------------------------------------- 9. zodiac, birthstone, flower
_WEST = [((1, 20), "Aquarius", "Water Bearer", "Air"), ((2, 19), "Pisces", "Fish", "Water"), ((3, 21), "Aries", "Ram", "Fire"), ((4, 20), "Taurus", "Bull", "Earth"),
         ((5, 21), "Gemini", "Twins", "Air"), ((6, 21), "Cancer", "Crab", "Water"), ((7, 23), "Leo", "Lion", "Fire"), ((8, 23), "Virgo", "Maiden", "Earth"),
         ((9, 23), "Libra", "Scales", "Air"), ((10, 23), "Scorpio", "Scorpion", "Water"), ((11, 22), "Sagittarius", "Archer", "Fire"), ((12, 22), "Capricorn", "Sea-Goat", "Earth")]
_ANIMALS = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"]
_ELEMENTS = ["Wood", "Wood", "Fire", "Fire", "Earth", "Earth", "Metal", "Metal", "Water", "Water"]
_STONE = ["Garnet", "Amethyst", "Aquamarine", "Diamond", "Emerald", "Pearl (or Alexandrite)", "Ruby", "Peridot", "Sapphire", "Opal (or Tourmaline)", "Topaz (or Citrine)", "Turquoise (or Tanzanite)"]
_FLOWER = ["Carnation", "Violet", "Daffodil", "Daisy", "Lily of the valley", "Rose", "Larkspur", "Gladiolus", "Aster", "Marigold", "Chrysanthemum", "Narcissus"]


def _west(m: int, d: int) -> tuple:
    cur = _WEST[-1]
    for entry in _WEST:
        if (m, d) >= entry[0]:
            cur = entry
    return cur


def _new_moon_jde(k: float) -> float:
    t = k / 1236.85
    jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * t * t
    e = 1 - 0.002516 * t - 0.0000074 * t * t
    r = math.radians
    m = r((2.5534 + 29.10535670 * k - 0.0000014 * t * t) % 360)
    mp = r((201.5643 + 385.81693528 * k + 0.0107582 * t * t) % 360)
    f = r((160.7108 + 390.67050284 * k - 0.0016118 * t * t) % 360)
    corr = (-0.40720 * math.sin(mp) + 0.17241 * e * math.sin(m) + 0.01608 * math.sin(2 * mp) + 0.01039 * math.sin(2 * f) + 0.00739 * e * math.sin(mp - m)
            - 0.00514 * e * math.sin(mp + m) + 0.00208 * e * e * math.sin(2 * m) - 0.00111 * math.sin(mp - 2 * f) - 0.00057 * math.sin(mp + 2 * f)
            + 0.00056 * e * math.sin(2 * mp + m) - 0.00042 * math.sin(3 * mp) + 0.00042 * e * math.sin(m + 2 * f) + 0.00038 * e * math.sin(m - 2 * f) - 0.00024 * e * math.sin(2 * mp - m))
    return jde + corr


def lunar_new_year(year: int) -> dt.date:
    """Date (UTC+8) of the Chinese / lunar new year: the second new moon after the new moon that starts the month containing the previous December solstice."""
    def day(jd: float) -> int:                       # the calendar day in China (UTC+8) of a moment
        return math.floor(jd + 0.5 + 8 / 24)
    sol = day(season_jd(year - 1, 3))
    k = math.floor((season_jd(year - 1, 3) - 2451550.09766) / 29.530588861)
    while day(_new_moon_jde(k)) > sol:
        k -= 1
    while day(_new_moon_jde(k + 1)) <= sol:
        k += 1
    jde = _new_moon_jde(k + 2) - _deltat(year) / 86400            # month 11 = k, month 12 = k+1, month 1 = k+2
    return (jd_to_dt(jde) + dt.timedelta(hours=8)).date()


def zodiac_birthstone_finder(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    b = tc.parse_date(o.str("birthDate", "") or "", "the birth date")
    sign = _west(b.month, b.day)
    cny = lunar_new_year(b.year) if b.year >= 2 else dt.date(b.year, 2, 1)
    cy = b.year if b >= cny else b.year - 1
    near = abs((b - cny).days) <= 1
    out = {"answer": f"{sign[1]} ({sign[2]}), Year of the {_ANIMALS[(cy - 4) % 12]}, {_STONE[b.month - 1]}, {_FLOWER[b.month - 1]}", "birthDate": b.isoformat(), "weekday": tc.WEEKDAYS[b.weekday()],
           "westernSign": sign[1], "westernSymbol": sign[2], "westernElement": sign[3], "chineseAnimal": _ANIMALS[(cy - 4) % 12], "chineseElement": _ELEMENTS[(cy - 4) % 10],
           "chineseYear": cy, "lunarNewYear": cny.isoformat(), "birthstone": _STONE[b.month - 1], "birthFlower": _FLOWER[b.month - 1], "birthMonth": tc.MONTHS[b.month - 1]}
    out["note"] = ("This birthday is within a day of the lunar new year, so the Chinese animal may differ by one year. Check a lunar calendar." if near
                   else "Western signs use the usual tropical dates. The lunar new year is worked out from the moon's cycle and can be a day off in rare years. Birthstones and flowers follow the modern list for the month.")
    return cc.report("zodiac-birthstone-finder", out, limits)
