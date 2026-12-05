"""Calculator Tools - dates, time and school (4): age-calculator, date-difference-calculator, time-duration-calculator, gpa-grade-calculator.
Only the standard `datetime` module is used; every date must be a real calendar date (YYYY-MM-DD)."""
from __future__ import annotations

import datetime as dt
import re
from decimal import Decimal

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc

D = Decimal
_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MIN_YEAR, MAX_YEAR = 1, 9999


def ymd_between(a: dt.date, b: dt.date) -> tuple[int, int, int]:
    """Whole years, months and days from a to b (a <= b)."""
    y = b.year - a.year
    m = b.month - a.month
    d = b.day - a.day
    if d < 0:
        m -= 1
        pm = b.month - 1 or 12
        py = b.year if b.month > 1 else b.year - 1
        d += (dt.date(py + (pm == 12), pm % 12 + 1, 1) - dt.date(py, pm, 1)).days
    if m < 0:
        y -= 1
        m += 12
    return y, m, d


def _next_birthday(born: dt.date, today: dt.date) -> dt.date:
    def at(year):
        try:
            return born.replace(year=year)
        except ValueError:
            return dt.date(year, 3, 1)  # 29 February in a non-leap year
    nb = at(today.year)
    return nb if nb >= today else at(today.year + 1)


def age_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    born = cc.date_in(o, "birthDate", "the birth date")
    today = cc.date_in(o, "onDate", "the date to calculate on", required=False) or dt.date.today()
    if born > today:
        raise ToolError("INVALID_RANGE", "The birth date must be on or before the date you calculate on.", 422)
    y, m, d = ymd_between(born, today)
    days = (today - born).days
    nb = _next_birthday(born, today)
    out = {"birthDate": born.isoformat(), "onDate": today.isoformat(), "age": f"{y} years, {m} months, {d} days", "years": y, "months": y * 12 + m, "weeks": days // 7, "days": days,
           "hours": days * 24, "minutes": days * 1440, "bornOnA": _DAYS[born.weekday()], "nextBirthday": nb.isoformat(), "daysUntilNextBirthday": (nb - today).days,
           "nextBirthdayWeekday": _DAYS[nb.weekday()]}
    return cc.report("age-calculator", out, limits)


def _add_months(d: dt.date, n: int) -> dt.date:
    t = d.year * 12 + d.month - 1 + n
    y, m = divmod(t, 12)
    if not MIN_YEAR <= y <= MAX_YEAR:
        raise ToolError("INVALID_DATE", "That date is outside the supported years (1 to 9999).", 422)
    m += 1
    last = (dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1)).day
    return dt.date(y, m, min(d.day, last))


def _business_days(a: dt.date, b: dt.date) -> int:
    """Monday-Friday days from a (inclusive) up to b (exclusive), by formula (no loop)."""
    if b <= a:
        return 0
    total = (b - a).days
    full, rest = divmod(total, 7)
    n = full * 5
    wd = a.weekday()
    for k in range(rest):
        if (wd + k) % 7 < 5:
            n += 1
    return n


def date_difference_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    mode = cc.choice(o, "mode", ("difference", "add", "subtract"), "difference")
    start = cc.date_in(o, "startDate", "the start date")
    if mode == "difference":
        end = cc.date_in(o, "endDate", "the end date")
        a, b = (start, end) if start <= end else (end, start)
        y, m, d = ymd_between(a, b)
        days = (b - a).days
        out = {"from": start.isoformat(), "to": end.isoformat(), "direction": "end is after start" if end >= start else "end is before start (shown as a positive gap)",
               "difference": f"{y} years, {m} months, {d} days", "totalDays": days, "totalWeeks": days // 7, "weeksAndDays": f"{days // 7} weeks, {days % 7} days",
               "totalMonths": y * 12 + m, "businessDays": _business_days(a, b), "weekendDays": days - _business_days(a, b)}
        return cc.report("date-difference-calculator", out, limits)
    yrs = int(cc.dec(o, "years", label="years", default=0, integer=True, lo=0, hi=9999) or 0)
    mos = int(cc.dec(o, "months", label="months", default=0, integer=True, lo=0, hi=99999) or 0)
    wks = int(cc.dec(o, "weeks", label="weeks", default=0, integer=True, lo=0, hi=999999) or 0)
    dys = int(cc.dec(o, "days", label="days", default=0, integer=True, lo=0, hi=9999999) or 0)
    if not (yrs or mos or wks or dys):
        raise ToolError("MISSING_OPTION", "Please enter some years, months, weeks or days to add or subtract.", 422)
    sign = 1 if mode == "add" else -1
    try:
        res = _add_months(start, sign * (yrs * 12 + mos)) + dt.timedelta(days=sign * (wks * 7 + dys))
    except OverflowError:
        raise ToolError("INVALID_DATE", "That date is outside the supported years (1 to 9999).", 422) from None
    return cc.report("date-difference-calculator", {"startDate": start.isoformat(), "operation": f"{mode} {yrs}y {mos}m {wks}w {dys}d", "resultDate": res.isoformat(), "weekday": _DAYS[res.weekday()],
                                                    "daysFromStart": (res - start).days, "dayOfYear": res.timetuple().tm_yday}, limits)


# ------------------------------------------------------------------------------------------------------------------------------ durations
_T = re.compile(r"^\s*(?:(\d{1,4}):)?(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*$")


def _parse_clock(s: str, label: str) -> int:
    """'HH:MM' or 'HH:MM:SS' as seconds since midnight (hours 0-23)."""
    m = re.match(r"^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm|AM|PM)?\s*$", s or "")
    if not m:
        raise ToolError("INVALID_DATE", f"{label} must be a time such as 09:30 or 17:45 (24-hour) or 5:45 PM.", 422)
    h, mi, se, ap = int(m.group(1)), int(m.group(2)), int(m.group(3) or 0), (m.group(4) or "").lower()
    if ap:
        if not 1 <= h <= 12:
            raise ToolError("INVALID_DATE", f"{label} has an hour that is not between 1 and 12.", 422)
        h = h % 12 + (12 if ap == "pm" else 0)
    if h > 23 or mi > 59 or se > 59:
        raise ToolError("INVALID_DATE", f"{label} is not a real time of day.", 422)
    return h * 3600 + mi * 60 + se


def _parse_span(s: str) -> int:
    """'1:30', '2:15:30', '1h 30m', '90m', '45s' as seconds."""
    s = s.strip()
    m = re.match(r"^(\d{1,6}):(\d{1,2})(?::(\d{1,2}))?$", s)
    if m:
        hh, mm, ss = int(m.group(1)), int(m.group(2)), int(m.group(3) or 0)
        if mm > 59 or ss > 59:
            raise ToolError("INVALID_RANGE", f"'{s}' has minutes or seconds above 59.", 422)
        return hh * 3600 + mm * 60 + ss
    parts = re.findall(r"(\d+(?:\.\d+)?)\s*([dhms])", s.lower())
    if parts and re.sub(r"(\d+(?:\.\d+)?)\s*([dhms])|\s", "", s.lower()) == "":
        mult = {"d": 86400, "h": 3600, "m": 60, "s": 1}
        return int(sum(D(v) * mult[u] for v, u in parts))
    raise ToolError("INVALID_OPTION", f"'{s[:30]}' is not a time span. Use 1:30, 2:15:30, 1h 30m, 90m or 45s.", 422)


def _hms(sec: int) -> str:
    h, r = divmod(abs(sec), 3600)
    m, s = divmod(r, 60)
    return f"{h}:{m:02d}:{s:02d}"


def time_duration_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    mode = cc.choice(o, "mode", ("between", "sum"), "between")
    if mode == "between":
        a = _parse_clock(o.str("startTime", "", max_len=20) or "", "The start time")
        b = _parse_clock(o.str("endTime", "", max_len=20) or "", "The end time")
        brk = int(cc.dec(o, "breakMinutes", label="the break minutes", default=0, integer=True, lo=0, hi=1440) or 0)
        overnight = b < a
        sec = (b - a) + (86400 if overnight else 0) - brk * 60
        if sec < 0:
            raise ToolError("INVALID_RANGE", "The break is longer than the time between start and end.", 422)
        out = {"duration": _hms(sec), "hours": cc.num(D(sec) / 3600, 4), "minutes": sec // 60, "seconds": sec, "crossesMidnight": overnight, "breakMinutes": brk}
        return cc.report("time-duration-calculator", out, limits)
    lines = [ln for ln in re.split(r"[\n;,]+", o.str("durations", "", max_len=20_000) or "") if ln.strip()]
    if len(lines) < 1:
        raise ToolError("MISSING_OPTION", "Please enter durations, one per line, such as 1:30 or 2h 15m.", 422)
    if len(lines) > 500:
        raise ToolError("INVALID_RANGE", "Please enter at most 500 durations.", 422)
    secs = [_parse_span(ln) for ln in lines]
    total = sum(secs)
    out = {"entries": len(secs), "total": _hms(total), "totalHours": cc.num(D(total) / 3600, 4), "totalMinutes": total // 60, "totalSeconds": total, "totalDays": cc.num(D(total) / 86400, 4),
           "average": _hms(total // len(secs)), "items": [{"line": i + 1, "text": t.strip(), "duration": _hms(s)} for i, (t, s) in enumerate(zip(lines[:50], secs[:50]))]}
    return cc.report("time-duration-calculator", out, limits)


# ---------------------------------------------------------------------------------------------------------------------------------- GPA
SCALE_4 = {"A+": 4.0, "A": 4.0, "A-": 3.7, "B+": 3.3, "B": 3.0, "B-": 2.7, "C+": 2.3, "C": 2.0, "C-": 1.7, "D+": 1.3, "D": 1.0, "D-": 0.7, "F": 0.0}
SCALE_4_PLAIN = {"A+": 4.0, "A": 4.0, "A-": 4.0, "B+": 3.0, "B": 3.0, "B-": 3.0, "C+": 2.0, "C": 2.0, "C-": 2.0, "D+": 1.0, "D": 1.0, "D-": 1.0, "F": 0.0}
SCALE_5 = {"A": 5.0, "B": 4.0, "C": 3.0, "D": 2.0, "E": 1.0, "F": 0.0}


def _percent_to_letter(p: D) -> str:
    for cut, g in ((97, "A+"), (93, "A"), (90, "A-"), (87, "B+"), (83, "B"), (80, "B-"), (77, "C+"), (73, "C"), (70, "C-"), (67, "D+"), (63, "D"), (60, "D-")):
        if p >= cut:
            return g
    return "F"


def gpa_grade_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    scale = cc.choice(o, "scale", ("4.0plusminus", "4.0plain", "5.0", "percent"), "4.0plusminus")
    raw = o.str("courses", "", max_len=40_000) or ""
    lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    if not lines:
        raise ToolError("MISSING_OPTION", "Please enter your courses, one per line, like: Math, A, 3", 422)
    if len(lines) > 200:
        raise ToolError("INVALID_RANGE", "Please enter at most 200 courses.", 422)
    table = SCALE_4 if scale == "4.0plusminus" else SCALE_4_PLAIN if scale == "4.0plain" else SCALE_5
    rows, pts, creds = [], D(0), D(0)
    for i, ln in enumerate(lines, 1):
        parts = [p.strip() for p in re.split(r"[,\t;|]", ln)]
        if len(parts) < 3 or not parts[1]:
            raise ToolError("INVALID_OPTION", f"Line {i} ('{ln[:40]}') should look like: Course name, Grade, Credits", 422)
        name, grade = parts[0][:60], parts[1]
        c = cc.dec(Opts({"x": parts[2]}), "x", label=f"the credits on line {i}", required=True, lo=0, hi=100)
        if scale == "percent":
            try:
                pc = D(grade.rstrip("%"))
            except Exception:
                raise ToolError("INVALID_OPTION", f"Line {i}: '{grade}' is not a percentage.", 422) from None
            if not D(0) <= pc <= D(100):
                raise ToolError("INVALID_RANGE", f"Line {i}: a percentage must be between 0 and 100.", 422)
            letter = _percent_to_letter(pc)
            gp = D(str(SCALE_4[letter]))
        else:
            letter = grade.upper()
            if letter not in table:
                raise ToolError("INVALID_OPTION", f"Line {i}: grade '{grade}' is not on this scale. Use one of: {', '.join(table)}.", 422)
            gp = D(str(table[letter]))
        pts += gp * c
        creds += c
        rows.append({"course": name, "grade": grade, "credits": cc.num(c, 4), "gradePoints": cc.num(gp, 2), "qualityPoints": cc.num(gp * c, 4)})
    if creds == 0:
        raise ToolError("DIVISION_BY_ZERO", "The credits add up to 0, so a GPA cannot be calculated.", 422)
    semester = pts / creds
    out = {"scale": scale, "semesterGpa": cc.num(semester, 3), "totalCredits": cc.num(creds, 4), "totalQualityPoints": cc.num(pts, 4)}
    pg = cc.dec(o, "previousGpa", label="the previous GPA", lo=0, hi=5)
    pc_ = cc.dec(o, "previousCredits", label="the previous credits", nonneg=True, hi=10000)
    if pg is not None and pc_ is not None and pc_ > 0:
        cum_c = creds + pc_
        out["cumulativeGpa"] = cc.num((pts + pg * pc_) / cum_c, 3)
        out["cumulativeCredits"] = cc.num(cum_c, 4)
    out["courses"] = rows
    return cc.report("gpa-grade-calculator", out, limits)
