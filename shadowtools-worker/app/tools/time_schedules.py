"""Date & Time Tools - date math, working days and schedules (7): add-subtract-time-calculator, working-days-calculator, countdown-target-calculator,
recurring-dates-generator, pay-period-schedule-generator, week-number-calculator, quarter-fiscal-year-calculator."""
from __future__ import annotations

import calendar
import datetime as dt

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc
from . import time_common as tc

MAX_SPAN_DAYS = 36600  # 100 years of day-by-day counting
WEEKENDS = {"sat-sun": (5, 6), "fri-sat": (4, 5), "sun-only": (6,), "none": ()}


def _wd(d: dt.date) -> str:
    return tc.WEEKDAYS[d.weekday()]


def add_subtract_time_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    zname, ztz = tc.tz_in(o.str("zone", "UTC") or "UTC")
    start = tc.parse_dt(o.str("start", "") or "", "the start date", dt.time(0, 0))
    sign = -1 if (o.str("operation", "add") or "add") == "subtract" else 1
    v = {k: tc.int_opt(o, k, k, 0, 0, 1_000_000) or 0 for k in ("years", "months", "weeks", "days", "hours", "minutes", "seconds")}
    if not any(v.values()):
        raise ToolError("MISSING_OPTION", "Please enter an amount to add or subtract (years, months, weeks, days, hours, minutes or seconds).", 422)
    d = tc.add_months(start.date(), sign * (v["years"] * 12 + v["months"]))
    try:
        wall = dt.datetime.combine(d, start.time()) + dt.timedelta(days=sign * (v["weeks"] * 7 + v["days"]))
        a = tc.localize(wall, ztz)[0]
        r = (a.astimezone(tc.UTC) + dt.timedelta(hours=sign * v["hours"], minutes=sign * v["minutes"], seconds=sign * v["seconds"])).astimezone(ztz)
    except OverflowError:
        raise ToolError("INVALID_DATE", "The result is outside the supported years (1 to 9999).", 422) from None
    if not 1 <= r.year <= 9999:
        raise ToolError("INVALID_DATE", "The result is outside the supported years (1 to 9999).", 422)
    parts = [f"{v[k]} {k}" for k in ("years", "months", "weeks", "days", "hours", "minutes", "seconds") if v[k]]
    out = {"answer": tc.stamp(r, True if (start.second or v["seconds"]) else False), "start": tc.stamp(start), "operation": "subtract" if sign < 0 else "add", "amount": ", ".join(parts),
           "zone": zname, "weekday": _wd(r.date()), "dayOfYear": r.timetuple().tm_yday, "isoWeek": tc.iso_week_label(r.date()), "offset": "UTC" + tc.off_str(r.utcoffset())}
    return cc.report("add-subtract-time-calculator", out, limits)


def _is_off(d: dt.date, wk: tuple[int, ...], hol: set[dt.date]) -> bool:
    return d.weekday() in wk or d in hol


def working_days_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    wk = WEEKENDS[o.str("weekend", "sat-sun", choices=tuple(WEEKENDS)) or "sat-sun"]
    hol = set(tc.date_lines(o.str("holidays", "") or ""))
    start = tc.parse_date(o.str("startDate", "") or "", "the start date")
    add = tc.int_opt(o, "addWorkingDays", "working days to add", 0, -50_000, 50_000) or 0
    if add:
        step = 1 if add > 0 else -1
        cur, left, walked = start, abs(add), 0
        while left:
            cur += dt.timedelta(days=step)
            walked += 1
            if walked > MAX_SPAN_DAYS * 2 or not 1 <= cur.year <= 9999:
                raise ToolError("INVALID_RANGE", "That many working days goes too far; please use a smaller number.", 422)
            if not _is_off(cur, wk, hol):
                left -= 1
        out = {"answer": f"{cur.isoformat()} ({_wd(cur)})", "startDate": start.isoformat(), "workingDaysAdded": add, "resultDate": cur.isoformat(), "resultWeekday": _wd(cur),
               "calendarDaysBetween": abs((cur - start).days), "holidaysUsed": len(hol)}
        return cc.report("working-days-calculator", out, limits)
    end = tc.parse_date(o.str("endDate", "") or "", "the end date")
    if end < start:
        raise ToolError("INVALID_RANGE", "The end date must be on or after the start date.", 422)
    span = (end - start).days + 1
    if span > MAX_SPAN_DAYS:
        raise ToolError("INVALID_RANGE", "Please use a range of 100 years or less.", 422)
    inclusive = o.bool("includeEnd", True)
    days = [start + dt.timedelta(days=i) for i in range(span if inclusive else span - 1)]
    weekend_n = sum(1 for d in days if d.weekday() in wk)
    hol_n = sum(1 for d in days if d in hol and d.weekday() not in wk)
    work = sum(1 for d in days if not _is_off(d, wk, hol))
    out = {"answer": f"{work} working days", "startDate": start.isoformat(), "endDate": end.isoformat(), "workingDays": work, "calendarDays": len(days), "weekendDays": weekend_n,
           "holidaysOnWorkdays": hol_n, "holidaysEntered": len(hol), "weeks": round(work / (7 - len(wk)), 1) if len(wk) < 7 else 0}
    return cc.report("working-days-calculator", out, limits)


def countdown_target_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    zname, ztz = tc.tz_in(o.str("zone", "UTC") or "UTC")
    target, _ = tc.localize(tc.parse_dt(o.str("target", "") or "", "the target date and time", dt.time(0, 0)), ztz)
    nowraw = (o.str("now", "") or "").strip()
    now = tc.localize(tc.parse_dt(nowraw, "the current date and time"), ztz)[0] if nowraw else dt.datetime.now(tc.UTC).astimezone(ztz)
    secs = int((target - now).total_seconds())
    past = secs < 0
    s = abs(secs)
    days, rem = divmod(s, 86400)
    hours, rem = divmod(rem, 3600)
    minutes, seconds = divmod(rem, 60)
    out = {"answer": (f"{days} days, {hours} hours, {minutes} minutes " + ("since the target" if past else "to go")), "target": tc.stamp(target), "zone": zname, "now": tc.stamp(now), "alreadyPassed": past,
           "days": days, "hours": hours, "minutes": minutes, "seconds": seconds, "totalHours": s // 3600, "totalMinutes": s // 60, "totalSeconds": s, "weeks": round(s / 604800, 2),
           "targetWeekday": _wd(target.date())}
    return cc.report("countdown-target-calculator", out, limits)


def _anchor_series(start: dt.date, freq: str, n: int) -> list[dt.date]:
    out = []
    for i in range(n):
        if freq == "daily":
            d = start + dt.timedelta(days=i)
        elif freq == "weekly":
            d = start + dt.timedelta(weeks=i)
        elif freq == "biweekly":
            d = start + dt.timedelta(weeks=2 * i)
        elif freq == "monthly":
            d = tc.add_months(start, i)
        elif freq == "quarterly":
            d = tc.add_months(start, 3 * i)
        else:
            d = tc.add_months(start, 12 * i)
        out.append(d)
    return out


def _shift(d: dt.date, rule: str) -> dt.date:
    if d.weekday() < 5 or rule == "keep":
        return d
    if rule == "previous":
        return d - dt.timedelta(days=d.weekday() - 4)
    return d + dt.timedelta(days=7 - d.weekday())


def recurring_dates_generator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    start = tc.parse_date(o.str("startDate", "") or "", "the start date")
    freq = o.str("frequency", "weekly", choices=("daily", "weekly", "biweekly", "monthly", "quarterly", "yearly")) or "weekly"
    count = tc.int_opt(o, "count", "how many dates", 12, 1, tc.MAX_DATES)
    endraw = (o.str("endDate", "") or "").strip()
    end = tc.parse_date(endraw, "the end date") if endraw else None
    if end and end < start:
        raise ToolError("INVALID_RANGE", "The end date must be on or after the start date.", 422)
    rule = o.str("weekendRule", "keep", choices=("keep", "previous", "next")) or "keep"
    rows = []
    try:
        series = _anchor_series(start, freq, count)
    except OverflowError:
        raise ToolError("INVALID_DATE", "The dates run past year 9999.", 422) from None
    for i, d in enumerate(series, 1):
        if end and d > end:
            break
        e = _shift(d, rule)
        rows.append({"no": i, "date": e.isoformat(), "weekday": _wd(e), "week": tc.iso_week_label(e), **({"movedFrom": d.isoformat()} if e != d else {})})
    if not rows:
        raise ToolError("INVALID_RANGE", "No dates fall before the end date.", 422)
    out = {"answer": f"{len(rows)} dates, from {rows[0]['date']} to {rows[-1]['date']}", "frequency": freq, "total": len(rows), "firstDate": rows[0]["date"], "lastDate": rows[-1]["date"], "dates": rows}
    return cc.report("recurring-dates-generator", out, limits)


def _semi(first: dt.date, n: int) -> list[dt.date]:
    out = []
    y, m = first.year, first.month
    for _ in range(n + 4):
        for d in (dt.date(y, m, 15), dt.date(y, m, calendar.monthrange(y, m)[1])):
            out.append(d)
        m += 1
        if m == 13:
            y, m = y + 1, 1
        if y > 9999:
            break
    return out


def pay_period_schedule_generator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    first = tc.parse_date(o.str("firstPayDate", "") or "", "the first pay date")
    freq = o.str("frequency", "biweekly", choices=("weekly", "biweekly", "semi-monthly", "monthly")) or "biweekly"
    n = tc.int_opt(o, "periods", "how many pay dates", 26, 1, tc.MAX_DATES)
    rule = o.str("weekendRule", "previous", choices=("keep", "previous", "next")) or "previous"
    lag = tc.int_opt(o, "payLagDays", "days between period end and pay day", 0, 0, 60) or 0
    try:
        if freq == "semi-monthly":
            allp = [d for d in _semi(first - dt.timedelta(days=45), n + 8)]
            idx = next(i for i, d in enumerate(allp) if d >= first)
            base = allp[idx - 1: idx + n]
        else:
            step = {"weekly": 1, "biweekly": 2, "monthly": 0}[freq]
            if freq == "monthly":
                base = [tc.add_months(first, i) for i in range(-1, n)]
            else:
                base = [first + dt.timedelta(weeks=step * i) for i in range(-1, n)]
    except (OverflowError, StopIteration):
        raise ToolError("INVALID_DATE", "The schedule runs outside the supported years (1 to 9999).", 422) from None
    rows = []
    for i in range(1, len(base)):
        pay = _shift(base[i], rule)
        end = base[i] - dt.timedelta(days=lag)
        begin = base[i - 1] - dt.timedelta(days=lag) + dt.timedelta(days=1)
        rows.append({"period": i, "periodStart": begin.isoformat(), "periodEnd": end.isoformat(), "payDate": pay.isoformat(), "weekday": _wd(pay), **({"movedFrom": base[i].isoformat()} if pay != base[i] else {})})
    per_year = {"weekly": 52, "biweekly": 26, "semi-monthly": 24, "monthly": 12}[freq]
    out = {"answer": f"{len(rows)} pay dates, {rows[0]['payDate']} to {rows[-1]['payDate']}", "frequency": freq, "payDatesPerYear": per_year, "total": len(rows), "firstPayDate": rows[0]["payDate"],
           "lastPayDate": rows[-1]["payDate"], "schedule": rows}
    return cc.report("pay-period-schedule-generator", out, limits)


def week_number_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    raw = (o.str("date", "") or "").strip()
    wnraw = o.raw.get("weekNumber")
    if not raw and wnraw not in (None, ""):
        year = tc.year_in(o, "year", "the year")
        wn = tc.int_opt(o, "weekNumber", "the week number", None, 1, 53, required=True)
        try:
            mon = dt.date.fromisocalendar(year, int(wn), 1)
        except ValueError:
            raise ToolError("INVALID_RANGE", f"Year {year} does not have an ISO week {wn}.", 422) from None
        out = {"answer": f"Week {wn} of {year} runs {mon.isoformat()} to {(mon + dt.timedelta(days=6)).isoformat()}", "isoYear": year, "isoWeek": int(wn), "weekStarts": mon.isoformat(),
               "weekEnds": (mon + dt.timedelta(days=6)).isoformat(), "startsOn": "Monday"}
        return cc.report("week-number-calculator", out, limits)
    d = tc.parse_date(raw, "the date")
    iy, iw, idow = d.isocalendar()
    mon = d - dt.timedelta(days=d.weekday())
    jan1 = dt.date(d.year, 1, 1)
    us = (d.timetuple().tm_yday + (jan1.weekday() + 1) % 7 - 1) // 7 + 1
    total = 366 if calendar.isleap(d.year) else 365
    out = {"answer": f"Week {iw} of {iy} (ISO)", "date": d.isoformat(), "weekday": _wd(d), "isoWeek": iw, "isoYear": iy, "isoLabel": f"{iy}-W{iw:02d}-{idow}", "usWeek": us,
           "weeksInIsoYear": dt.date(iy, 12, 28).isocalendar()[1], "dayOfYear": d.timetuple().tm_yday, "daysLeftInYear": total - d.timetuple().tm_yday,
           "weekStarts": mon.isoformat(), "weekEnds": (mon + dt.timedelta(days=6)).isoformat(), "quarter": (d.month - 1) // 3 + 1}
    return cc.report("week-number-calculator", out, limits)


def quarter_fiscal_year_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    d = tc.parse_date(o.str("date", "") or "", "the date")
    fm = tc.int_opt(o, "fiscalStartMonth", "the fiscal year start month", 1, 1, 12) or 1
    naming = o.str("naming", "end", choices=("end", "start")) or "end"
    shifted = (d.month - fm) % 12
    fq = shifted // 3 + 1
    start_year = d.year if d.month >= fm else d.year - 1
    fy = start_year if (naming == "start" or fm == 1) else start_year + 1
    if fm == 1:
        fy = d.year
    rows = []
    cur = None
    for q in range(4):
        sm = tc.add_months(dt.date(start_year, fm, 1), 3 * q) if start_year >= 1 else None
        try:
            em = tc.add_months(sm, 3) - dt.timedelta(days=1)
        except (TypeError, ToolError):
            em = dt.date(9999, 12, 31)
        r = {"fiscalQuarter": f"Q{q + 1}", "starts": sm.isoformat(), "ends": em.isoformat(), "months": f"{tc.MONTHS[sm.month - 1][:3]}-{tc.MONTHS[em.month - 1][:3]}"}
        rows.append(r)
        if sm <= d <= em:
            cur = (sm, em)
    csm, cem = cur if cur else (d, d)
    cq = (d.month - 1) // 3 + 1
    out = {"answer": f"FY{fy} Q{fq}", "date": d.isoformat(), "fiscalYear": fy, "fiscalQuarter": fq, "fiscalYearStarts": rows[0]["starts"], "fiscalYearEnds": rows[3]["ends"], "calendarQuarter": cq,
           "calendarYear": d.year, "quarterStarts": csm.isoformat(), "quarterEnds": cem.isoformat(), "daysIntoQuarter": (d - csm).days + 1, "daysLeftInQuarter": (cem - d).days,
           "quarters": rows}
    return cc.report("quarter-fiscal-year-calculator", out, limits)
