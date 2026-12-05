"""Date & Time Tools - time zones and formats (5): timezone-converter, world-clock-meeting-planner, utc-iso8601-converter, dst-transition-checker, military-time-converter."""
from __future__ import annotations

import datetime as dt
import re

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc
from . import time_common as tc


def _now_default(o: Opts, name: str = "dateTime") -> dt.datetime:
    raw = (o.str(name, "") or "").strip()
    if not raw:
        return dt.datetime.now(tc.UTC).replace(tzinfo=None, second=0, microsecond=0)
    return tc.parse_dt(raw, "the date and time", default_time=dt.time(12, 0))


def timezone_converter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    zname, ztz = tc.tz_in(o.str("fromZone", "") or "", "time zone you are converting from")
    targets = tc.zones_in(o.str("toZones", "") or "", "time zones to convert to")
    naive = _now_default(o)
    a, twice = tc.localize(naive, ztz, o.str("ambiguous", "earlier") or "earlier")
    rows = []
    for name, tz in targets:
        b = tc.to_zone(a, tz)
        shift = (b.date() - naive.date()).days
        rows.append({"zone": name, "localTime": tc.stamp(b), "offset": "UTC" + tc.off_str(b.utcoffset()), "abbreviation": b.tzname() or "",
                     "dayShift": "same day" if shift == 0 else ("next day" if shift == 1 else "previous day" if shift == -1 else f"{shift:+d} days")})
    out = {"answer": f"{tc.stamp(a)} in {zname} is {rows[0]['localTime']} in {rows[0]['zone']}", "from": zname, "fromTime": tc.stamp(a), "fromOffset": "UTC" + tc.off_str(a.utcoffset()),
           "utc": tc.stamp(a.astimezone(tc.UTC)), "happensTwice": twice, "conversions": rows}
    if twice:
        out["note"] = "This clock time happens twice because the clocks go back; the earlier one was used (set 'Repeated hour' to later to use the second)."
    return cc.report("timezone-converter", out, limits)


def world_clock_meeting_planner(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    zs = tc.zones_in(o.str("zones", "") or "", "time zones", lo=2)
    day = tc.parse_date(o.str("date", "") or "", "the meeting date")
    ws = tc.parse_time(o.str("workStart", "09:00") or "09:00", "the work start")
    we = tc.parse_time(o.str("workEnd", "17:00") or "17:00", "the work end")
    length = tc.int_opt(o, "durationMinutes", "the meeting length", 60, 15, 480)
    if (ws.hour, ws.minute) >= (we.hour, we.minute):
        raise ToolError("INVALID_RANGE", "The work day must end after it starts (use the same-day 24-hour clock).", 422)
    first_name, first_tz = zs[0]
    slots = []
    best = 0
    for step in range(48):
        naive = dt.datetime.combine(day, dt.time(0, 0)) + dt.timedelta(minutes=30 * step)
        try:
            a, _ = tc.localize(naive, first_tz)
        except ToolError:
            continue
        end = a + dt.timedelta(minutes=length)
        ok = True
        parts = []
        for name, tz in zs:
            s, e = tc.to_zone(a, tz), tc.to_zone(end, tz)
            fits = s.date() == e.date() and (ws.hour, ws.minute) <= (s.hour, s.minute) and (e.hour, e.minute) <= (we.hour, we.minute)
            ok = ok and fits
            parts.append(f"{name} {tc.hm(s)}")
        if ok:
            best += 1
            slots.append({"startIn" + "FirstZone": tc.hm(a), "atEachZone": "; ".join(parts)})
    out = {"answer": (f"{best} meeting start time(s) work for everyone" if best else "No time works for everyone on that day"), "date": day.isoformat(), "firstZone": first_name,
           "zones": len(zs), "meetingMinutes": length, "workDay": f"{tc.hm(dt.datetime.combine(day, ws))}-{tc.hm(dt.datetime.combine(day, we))}", "goodStartTimes": best}
    if slots:
        out["slots"] = slots
    else:
        out["tip"] = "Try a shorter meeting, wider work hours, or a different date."
    return cc.report("world-clock-meeting-planner", out, limits)


_ISO = re.compile(r"^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$", re.I)


def utc_iso8601_converter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    raw = (o.str("value", "") or "").strip()
    if not raw:
        raise ToolError("MISSING_OPTION", "Please enter an ISO 8601 date-time (2026-12-04T09:30:00+07:00) or a Unix timestamp.", 422)
    if len(raw) > 40:
        raise ToolError("INVALID_DATE", "That value is too long to be a date-time.", 422)
    zname, ztz = tc.tz_in(o.str("zone", "UTC") or "UTC", "time zone to show")
    if re.fullmatch(r"-?\d{1,15}(\.\d{1,6})?", raw):
        num = float(raw)
        secs = num / 1000 if abs(num) >= 1e11 else num
        unit = "milliseconds" if abs(num) >= 1e11 else "seconds"
        try:
            a = dt.datetime(1970, 1, 1, tzinfo=tc.UTC) + dt.timedelta(seconds=secs)
        except OverflowError:
            raise ToolError("INVALID_DATE", "That Unix timestamp is outside the supported years (1 to 9999).", 422) from None
        how = f"Unix timestamp in {unit}"
    else:
        m = _ISO.match(raw)
        if not m:
            raise ToolError("INVALID_DATE", "Please enter an ISO 8601 value such as 2026-12-04T09:30:00Z or 2026-12-04 09:30+07:00, or a Unix timestamp.", 422)
        y, mo, d, h, mi, se, frac, off = m.groups()
        day = tc.parse_date(f"{y}-{mo}-{d}")
        t = tc.parse_time(f"{h or 0}:{mi or '00'}:{se or '00'}")
        naive = dt.datetime.combine(day, t).replace(microsecond=int((frac or "0").ljust(6, "0")))
        if off:
            if off.upper() == "Z":
                tzi = tc.UTC
            else:
                digits = off[1:].replace(":", "")
                hh, mm = int(digits[:2]), int(digits[2:4] or 0)
                if hh > 14 or mm > 59:
                    raise ToolError("INVALID_TIMEZONE", f"The offset '{off}' is not valid.", 422)
                tzi = dt.timezone((-1 if off[0] == "-" else 1) * dt.timedelta(hours=hh, minutes=mm))
            a = naive.replace(tzinfo=tzi)
            how = "ISO 8601 with its own offset"
        else:
            a, _ = tc.localize(naive, ztz)
            how = f"ISO 8601 without an offset, read as {zname} time"
    try:
        u = a.astimezone(tc.UTC)
        loc = tc.to_zone(a, ztz)
        unix = (u - dt.datetime(1970, 1, 1, tzinfo=tc.UTC)).total_seconds()
    except OverflowError:
        raise ToolError("INVALID_DATE", "That date is outside the supported years (1 to 9999).", 422) from None
    out = {"answer": u.strftime("%Y-%m-%dT%H:%M:%SZ"), "readAs": how, "utcIso": u.strftime("%Y-%m-%dT%H:%M:%SZ"), "unixSeconds": int(unix), "unixMilliseconds": int(unix * 1000),
           "zone": zname, "localIso": loc.isoformat(timespec="seconds"), "localOffset": "UTC" + tc.off_str(loc.utcoffset()), "weekday": tc.WEEKDAYS[u.weekday()],
           "readable": f"{tc.WEEKDAYS[u.weekday()]} {u.day} {tc.MONTHS[u.month - 1]} {u.year}, {u:%H:%M:%S} UTC"}
    return cc.report("utc-iso8601-converter", out, limits)


def dst_transition_checker(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    zname, ztz = tc.tz_in(o.str("zone", "") or "", "time zone")
    year = tc.year_in(o, "year", "the year", None)
    if year < 1900 or year > 2100:
        raise ToolError("INVALID_RANGE", "Daylight-saving rules are reliable for years 1900 to 2100.", 422)

    def off(u: dt.datetime) -> dt.timedelta:
        return u.replace(tzinfo=tc.UTC).astimezone(ztz).utcoffset() or dt.timedelta(0)
    start = dt.datetime(year, 1, 1)
    rows = []
    prev = off(start)
    day = start
    for _ in range(366):
        nxt = day + dt.timedelta(days=1)
        if nxt.year != year:
            break
        cur = off(nxt)
        if cur != prev:
            lo, hi = day, nxt
            while (hi - lo) > dt.timedelta(minutes=1):
                mid = lo + (hi - lo) / 2
                mid = mid.replace(second=0, microsecond=0)
                if mid <= lo:
                    break
                if off(mid) == prev:
                    lo = mid
                else:
                    hi = mid
            before = (hi.replace(tzinfo=tc.UTC) + prev).replace(tzinfo=ztz)
            after = hi.replace(tzinfo=tc.UTC).astimezone(ztz)
            delta = int((cur - prev).total_seconds() // 60)
            rows.append({"date": after.date().isoformat(), "clockGoes": f"{tc.hm(before)} to {tc.hm(after)}", "change": ("clocks forward " if delta > 0 else "clocks back ") + f"{abs(delta)} min",
                         "offsetBefore": "UTC" + tc.off_str(prev), "offsetAfter": "UTC" + tc.off_str(cur), "utcMoment": tc.stamp(hi)})
            prev = cur
        day = nxt
    on = o.str("checkDate", "") or ""
    out = {"answer": (f"{zname} changes its clocks {len(rows)} time(s) in {year}" if rows else f"{zname} does not change its clocks in {year}"), "zone": zname, "year": year,
           "usesDaylightSaving": bool(rows), "transitionCount": len(rows)}
    if on.strip():
        d = tc.parse_dt(on, "the check date", dt.time(12, 0))
        a, twice = tc.localize(d, ztz)
        dstv = a.dst()
        out.update({"checkedDate": tc.stamp(a), "checkedOffset": "UTC" + tc.off_str(a.utcoffset()), "daylightSavingActive": bool(dstv), "checkedAbbreviation": a.tzname() or ""})
    if rows:
        out["transitions"] = rows
    return cc.report("dst-transition-checker", out, limits)


_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
_TENS = {20: "twenty", 30: "thirty", 40: "forty", 50: "fifty"}


def _say(n: int) -> str:
    if n < 20:
        return _WORDS[n]
    return _TENS[n // 10 * 10] + ("" if n % 10 == 0 else "-" + _WORDS[n % 10])


def military_time_converter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    raw = (o.str("time", "") or "").strip()
    if not raw:
        raise ToolError("MISSING_OPTION", "Please enter a time, for example 6:30 PM, 18:30 or 1830.", 422)
    if len(raw) > 20:
        raise ToolError("INVALID_TIME", "That is too long to be a time.", 422)
    s = raw.lower().replace(".", "").replace("hours", "").replace("hrs", "").replace("hr", "").strip()
    m = re.fullmatch(r"(\d{1,2})(?::?(\d{2}))?(?::(\d{2}))?\s*(am|pm|a m|p m)?", s)
    if not m:
        raise ToolError("INVALID_TIME", f"'{raw}' is not a time. Try 6:30 PM, 18:30 or 1830.", 422)
    h, mi, se, ap = int(m.group(1)), int(m.group(2) or 0), int(m.group(3) or 0), (m.group(4) or "").replace(" ", "")
    if mi > 59 or se > 59:
        raise ToolError("INVALID_TIME", f"'{raw}' is not a real time of day.", 422)
    if ap:
        if not 1 <= h <= 12:
            raise ToolError("INVALID_TIME", "With AM or PM the hour must be from 1 to 12.", 422)
        h = h % 12 + (12 if ap == "pm" else 0)
    elif h > 24 or (h == 24 and (mi or se)):
        raise ToolError("INVALID_TIME", f"'{raw}' is not a real time of day.", 422)
    if h == 24:
        h = 0
    suffix = "AM" if h < 12 else "PM"
    h12 = h % 12 or 12
    if mi == 0 and se == 0:
        spoken = "midnight" if h == 0 else "twelve hundred hours" if h == 12 else f"{_say(h)} hundred hours" if h >= 10 else f"zero {_say(h)} hundred hours"
    else:
        hh = _say(h) if h >= 10 else f"zero {_say(h)}" if h else "zero zero"
        mm = _say(mi) if mi >= 10 else f"oh {_say(mi)}" if mi else "hundred"
        spoken = f"{hh} {mm}"
    out = {"answer": f"{h:02d}:{mi:02d}" + (f":{se:02d}" if se else "") + f" ({h12}:{mi:02d}" + (f":{se:02d}" if se else "") + f" {suffix})", "time24": f"{h:02d}:{mi:02d}" + (f":{se:02d}" if se else ""),
           "time12": f"{h12}:{mi:02d}" + (f":{se:02d}" if se else "") + f" {suffix}", "militaryFormat": f"{h:02d}{mi:02d} hours", "saidAloud": spoken,
           "partOfDay": "night" if h < 5 else "morning" if h < 12 else "afternoon" if h < 17 else "evening" if h < 21 else "night"}
    return cc.report("military-time-converter", out, limits)
