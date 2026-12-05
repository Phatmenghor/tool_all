"""Date & Time Tools, part 2 - converters (5): time-zone-difference-calculator, business-hours-checker, epoch-batch-converter, date-format-converter, chronological-date-sorter.
Standard library only. Batch inputs are capped at 1,000 lines; time zones are strict IANA names (see time_common)."""
from __future__ import annotations

import datetime as dt
import re

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc
from . import time_common as tc

MAX_LINES = 1000
EPOCH = dt.datetime(1970, 1, 1, tzinfo=tc.UTC)


def _lines(raw: str, label: str) -> list[str]:
    ls = [ln.strip() for ln in (raw or "").splitlines() if ln.strip()]
    if not ls:
        raise ToolError("MISSING_OPTION", f"Please enter at least one {label}, one per line.", 422)
    if len(ls) > MAX_LINES:
        raise ToolError("INVALID_RANGE", f"Please enter at most {MAX_LINES} lines at a time.", 422)
    return ls


def _hours_text(minutes: int) -> str:
    m = abs(minutes)
    h, mm = divmod(m, 60)
    parts = []
    if h:
        parts.append(f"{h} hour{'s' if h != 1 else ''}")
    if mm:
        parts.append(f"{mm} minute{'s' if mm != 1 else ''}")
    return " and ".join(parts) or "0 hours"


# ----------------------------------------------------------------------------------------------------------------- 1. time zone difference
def time_zone_difference_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    an, atz = tc.tz_in(o.str("fromZone", "") or "", "first time zone")
    bn, btz = tc.tz_in(o.str("toZone", "") or "", "second time zone")
    raw = (o.str("dateTime", "") or "").strip()
    if raw:
        a, _ = tc.localize(tc.parse_dt(raw, "the date and time", dt.time(12, 0)), atz)
    else:
        a = dt.datetime.now(tc.UTC).astimezone(atz).replace(second=0, microsecond=0)
    b = tc.to_zone(a, btz)
    ao, bo = a.utcoffset() or dt.timedelta(0), b.utcoffset() or dt.timedelta(0)
    diff = int((bo - ao).total_seconds() // 60)
    if diff == 0:
        text = f"{bn} and {an} have the same time"
    else:
        text = f"{bn} is {_hours_text(diff)} {'ahead of' if diff > 0 else 'behind'} {an}"
    out = {"answer": text, "fromZone": an, "toZone": bn, "date": tc.stamp(a), "fromOffset": "UTC" + tc.off_str(ao), "toOffset": "UTC" + tc.off_str(bo), "differenceMinutes": diff,
           "differenceHours": round(diff / 60, 2), "differenceText": _hours_text(diff), "toIsAhead": diff > 0, "sameTimeInSecondZone": tc.stamp(b),
           "sameTimeDayShift": (b.date() - a.date()).days, "fromAbbreviation": a.tzname() or "", "toAbbreviation": b.tzname() or "",
           "fromDaylightSaving": bool(a.dst()), "toDaylightSaving": bool(b.dst())}
    return cc.report("time-zone-difference-calculator", out, limits)


# ----------------------------------------------------------------------------------------------------------------- 2. business hours
_DAYSETS = {"mon-fri": (0, 1, 2, 3, 4), "mon-sat": (0, 1, 2, 3, 4, 5), "sun-thu": (6, 0, 1, 2, 3), "every-day": (0, 1, 2, 3, 4, 5, 6)}


def _at(day: dt.date, t: dt.time, tz: dt.tzinfo) -> dt.datetime:
    naive = dt.datetime.combine(day, t)
    try:
        return tc.localize(naive, tz)[0]
    except ToolError:                                  # the clocks jump over this moment: use the first valid minute after it
        return tc.localize(naive + dt.timedelta(hours=1), tz)[0]


def business_hours_checker(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    fn, ftz = tc.tz_in(o.str("fromZone", "") or "", "time zone of the timestamp")
    bn, btz = tc.tz_in(o.str("businessZone", "") or "", "business time zone")
    open_t = tc.parse_time(o.str("openTime", "09:00") or "09:00", "the opening time")
    close_t = tc.parse_time(o.str("closeTime", "17:00") or "17:00", "the closing time")
    if (open_t.hour, open_t.minute) >= (close_t.hour, close_t.minute):
        raise ToolError("INVALID_RANGE", "The closing time must be after the opening time on the same day.", 422)
    days = _DAYSETS[o.str("openDays", "mon-fri", choices=tuple(_DAYSETS)) or "mon-fri"]
    raw = (o.str("dateTime", "") or "").strip()
    if raw:
        a, _ = tc.localize(tc.parse_dt(raw, "the date and time", dt.time(12, 0)), ftz)
    else:
        a = dt.datetime.now(tc.UTC).astimezone(ftz).replace(second=0, microsecond=0)
    b = tc.to_zone(a, btz)
    day = b.date()
    start, end = _at(day, open_t, btz), _at(day, close_t, btz)
    is_open = day.weekday() in days and start <= b < end
    nxt = None
    if not is_open:
        probe = day
        for i in range(0, 15):
            cand = probe + dt.timedelta(days=i)
            if cand.weekday() not in days:
                continue
            s = _at(cand, open_t, btz)
            if s > b:
                nxt = s
                break
    closes = end if is_open else None
    out = {"answer": ("Open now" if is_open else "Closed") + f": it is {tc.hm(b)} {tc.WEEKDAYS[b.weekday()]} in {bn}", "isOpen": is_open, "timestamp": tc.stamp(a), "timestampZone": fn,
           "businessZone": bn, "timeInBusinessZone": tc.stamp(b), "weekday": tc.WEEKDAYS[b.weekday()], "businessHours": f"{open_t:%H:%M}-{close_t:%H:%M}",
           "openOnThisWeekday": day.weekday() in days}
    if closes:
        out.update({"closesAt": tc.stamp(closes), "closesAtInYourZone": tc.stamp(tc.to_zone(closes, ftz)), "minutesUntilClose": int((closes - b).total_seconds() // 60)})
    if nxt:
        out.update({"nextOpens": tc.stamp(nxt), "nextOpensInYourZone": tc.stamp(tc.to_zone(nxt, ftz)), "nextOpensWeekday": tc.WEEKDAYS[nxt.weekday()],
                    "minutesUntilOpen": int((nxt - b).total_seconds() // 60)})
    return cc.report("business-hours-checker", out, limits)


# ----------------------------------------------------------------------------------------------------------------- 3. epoch batch
_NUM = re.compile(r"^-?\d{1,20}(?:\.\d{1,9})?$")


def _epoch_from_number(s: str, unit: str) -> tuple[dt.datetime, str]:
    num = float(s)
    if unit == "auto":
        m = abs(num)
        unit = "s" if m < 1e11 else "ms" if m < 1e14 else "us"
    div = {"s": 1, "ms": 1e3, "us": 1e6}[unit]
    try:
        return EPOCH + dt.timedelta(seconds=num / div), unit
    except (OverflowError, ValueError):
        raise ToolError("INVALID_DATE", "outside years 1 to 9999", 422) from None


def _row_for(a: dt.datetime, ztz: dt.tzinfo) -> dict:
    u = a.astimezone(tc.UTC)
    delta = u - EPOCH
    micro = delta.days * 86400 * 10 ** 6 + delta.seconds * 10 ** 6 + delta.microseconds
    return {"utc": u.strftime("%Y-%m-%dT%H:%M:%SZ") if not u.microsecond else u.strftime("%Y-%m-%dT%H:%M:%S.%fZ"), "local": tc.to_zone(u, ztz).isoformat(timespec="seconds"),
            "human": f"{tc.WEEKDAYS[u.weekday()]} {u.day} {tc.MONTHS[u.month - 1]} {u.year} {u:%H:%M:%S} UTC", "seconds": micro // 10 ** 6, "milliseconds": micro // 1000, "microseconds": micro}


def epoch_batch_converter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    from .time_zones import _ISO
    zname, ztz = tc.tz_in(o.str("zone", "UTC") or "UTC", "time zone to show")
    unit = o.str("unit", "auto", choices=("auto", "s", "ms", "us")) or "auto"
    ls = _lines(o.str("values", "") or "", "timestamp or date")
    rows, bad = [], 0
    for i, ln in enumerate(ls, 1):
        try:
            if _NUM.match(ln):
                a, used = _epoch_from_number(ln, unit)
                kind = f"Unix {used}"
            else:
                m = _ISO.match(ln.replace("T", " ", 1) if "T" in ln[:12] else ln)
                if not m:
                    raise ToolError("INVALID_DATE", "not a Unix timestamp or ISO 8601 date", 422)
                y, mo, d, h, mi, se, frac, off = m.groups()
                naive = dt.datetime.combine(tc.parse_date(f"{y}-{mo}-{d}"), tc.parse_time(f"{h or 0}:{mi or '00'}:{se or '00'}"))
                naive = naive.replace(microsecond=int((frac or "0").ljust(6, "0")))
                if off and off.upper() != "Z":
                    dg = off[1:].replace(":", "")
                    hh, mm = int(dg[:2]), int(dg[2:4] or 0)
                    if hh > 14 or mm > 59:
                        raise ToolError("INVALID_TIMEZONE", "bad offset", 422)
                    a = naive.replace(tzinfo=dt.timezone((-1 if off[0] == "-" else 1) * dt.timedelta(hours=hh, minutes=mm)))
                elif off:
                    a = naive.replace(tzinfo=tc.UTC)
                else:
                    a = tc.localize(naive, ztz)[0]
                kind = "ISO 8601"
            r = _row_for(a, ztz)
            rows.append({"no": i, "input": ln[:40], "kind": kind, **r, "status": "ok"})
        except ToolError as e:
            bad += 1
            rows.append({"no": i, "input": ln[:40], "kind": "", "utc": "", "local": "", "human": "", "seconds": "", "milliseconds": "", "microseconds": "", "status": f"error: {e.message}"[:80]})
        except (OverflowError, ValueError):
            bad += 1
            rows.append({"no": i, "input": ln[:40], "kind": "", "utc": "", "local": "", "human": "", "seconds": "", "milliseconds": "", "microseconds": "", "status": "error: outside years 1 to 9999"})
    if bad == len(rows):
        raise ToolError("INVALID_DATE", "None of the lines is a Unix timestamp or an ISO 8601 date-time.", 422)
    out = {"answer": f"{len(rows) - bad} of {len(rows)} lines converted", "zone": zname, "converted": len(rows) - bad, "failed": bad, "unitUsed": unit, "rows": rows}
    return cc.report("epoch-batch-converter", out, limits)


# ----------------------------------------------------------------------------------------------------------------- date parsing shared by 4 and 8
_MON = {m[:3].lower(): i for i, m in enumerate(tc.MONTHS, 1)}
_TIMEPART = r"(?:[T ]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?"
_OFFSET = r"\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2})?"
_P_ISO = re.compile(r"^(\d{4})-(\d{1,2})-(\d{1,2})" + _TIMEPART + _OFFSET + r"$", re.I)
_P_NUM = re.compile(r"^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})" + _TIMEPART + _OFFSET + r"$", re.I)
_P_YMD_SLASH = re.compile(r"^(\d{4})[/.](\d{1,2})[/.](\d{1,2})" + _TIMEPART + _OFFSET + r"$", re.I)
_P_RFC = re.compile(r"^(?:[A-Za-z]{3,9},?\s+)?(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})" + _TIMEPART + _OFFSET + r"$", re.I)
_P_LONG = re.compile(r"^(?:[A-Za-z]{3,9},?\s+)?([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})" + _TIMEPART + _OFFSET + r"$", re.I)
_ALLOWED = set("YmdHMSyBbAaIpj%")


def _offset(tok: str | None) -> dt.timedelta | None:
    if not tok:
        return None
    if tok.upper() in ("Z", "UTC", "GMT"):
        return dt.timedelta(0)
    d = tok[1:].replace(":", "")
    hh, mm = int(d[:2]), int(d[2:4])
    if hh > 14 or mm > 59:
        raise ToolError("INVALID_TIMEZONE", f"The offset '{tok}' is not valid.", 422)
    return (-1 if tok[0] == "-" else 1) * dt.timedelta(hours=hh, minutes=mm)


def _build(y, mo, d, h, mi, se, off, had_time) -> tuple[dt.datetime, dt.timedelta | None, bool]:
    day = tc.parse_date(f"{int(y):04d}-{int(mo)}-{int(d)}")
    t = tc.parse_time(f"{h or 0}:{mi or '00'}:{se or '00'}") if had_time else dt.time(0, 0)
    return dt.datetime.combine(day, t), _offset(off), bool(had_time)


def check_pattern(p: str, label: str) -> str:
    p = p or ""
    if not p or len(p) > 40:
        raise ToolError("INVALID_RANGE", f"Please enter {label} (up to 40 characters), for example %d %B %Y.", 422)
    i = 0
    while i < len(p):
        if p[i] == "%":
            if i + 1 >= len(p) or p[i + 1] not in _ALLOWED or p[i + 1] in "-":
                raise ToolError("INVALID_RANGE", f"{label[:1].upper() + label[1:]} uses a code that is not allowed. Use %Y %y %m %d %H %M %S %B %b %A %a %I %p %j.", 422)
            i += 2
        else:
            i += 1
    return p


def parse_any(s: str, order: str = "mdy", custom: str | None = None) -> tuple[dt.datetime, dt.timedelta | None, bool]:
    """(naive datetime, utc offset or None, had a time) from ISO, 12/31/2026, 31.12.2026, RFC 2822, 'December 4, 2026' or a custom pattern. Raises INVALID_DATE / INVALID_TIME."""
    t = re.sub(r"\s+", " ", (s or "").strip())
    if not t or len(t) > 60:
        raise ToolError("INVALID_DATE", "Empty or too long to be a date.", 422)
    if custom:
        try:
            d = dt.datetime.strptime(t, custom)
        except ValueError:
            raise ToolError("INVALID_DATE", f"'{t[:30]}' does not match the pattern {custom}.", 422) from None
        if not 1 <= d.year <= 9999:
            raise ToolError("INVALID_DATE", "The year must be between 1 and 9999.", 422)
        return d, None, any(c in custom for c in "HIMS")
    m = _P_ISO.match(t)
    if m:
        y, mo, d, h, mi, se, off = m.groups()
        return _build(y, mo, d, h, mi, se, off, h is not None)
    m = _P_YMD_SLASH.match(t)
    if m:
        y, mo, d, h, mi, se, off = m.groups()
        return _build(y, mo, d, h, mi, se, off, h is not None)
    m = _P_NUM.match(t)
    if m:
        a, b, y, h, mi, se, off = m.groups()
        a_, b_ = int(a), int(b)
        o = order
        if a_ > 12 and b_ <= 12:
            o = "dmy"
        elif b_ > 12 and a_ <= 12:
            o = "mdy"
        mo, d = (a, b) if o == "mdy" else (b, a)
        return _build(y, mo, d, h, mi, se, off, h is not None)
    m = _P_RFC.match(t)
    if m:
        d, mon, y, h, mi, se, off = m.groups()
        mo = _MON.get(mon[:3].lower())
        if not mo:
            raise ToolError("INVALID_DATE", f"'{mon}' is not a month name.", 422)
        return _build(y, mo, d, h, mi, se, off, h is not None)
    m = _P_LONG.match(t)
    if m:
        mon, d, y, h, mi, se, off = m.groups()
        mo = _MON.get(mon[:3].lower())
        if not mo:
            raise ToolError("INVALID_DATE", f"'{mon}' is not a month name.", 422)
        return _build(y, mo, d, h, mi, se, off, h is not None)
    raise ToolError("INVALID_DATE", f"'{t[:30]}' is not a date this tool understands.", 422)


def _fmt_off(off: dt.timedelta | None) -> str:
    return tc.off_str(off or dt.timedelta(0)).replace(":", "")


def _custom_fmt(d: dt.datetime, p: str) -> str:
    out = []
    i = 0
    while i < len(p):
        if p[i] == "%":
            c = p[i + 1]
            out.append({"Y": f"{d.year:04d}", "y": f"{d.year % 100:02d}", "m": f"{d.month:02d}", "d": f"{d.day:02d}", "H": f"{d.hour:02d}", "M": f"{d.minute:02d}", "S": f"{d.second:02d}",
                        "B": tc.MONTHS[d.month - 1], "b": tc.MONTHS[d.month - 1][:3], "A": tc.WEEKDAYS[d.weekday()], "a": tc.WEEKDAYS[d.weekday()][:3], "I": f"{d.hour % 12 or 12:02d}",
                        "p": "AM" if d.hour < 12 else "PM", "j": f"{d.timetuple().tm_yday:03d}", "%": "%"}.get(c, ""))
            i += 2
        else:
            out.append(p[i])
            i += 1
    return "".join(out)


def _all_formats(d: dt.datetime, off: dt.timedelta | None, has_time: bool, out_pat: str | None) -> dict:
    wd = tc.WEEKDAYS[d.weekday()]
    tm = f" {d:%H:%M:%S}" if has_time else ""
    row = {"iso8601": d.strftime("%Y-%m-%d") + (f"T{d:%H:%M:%S}" + ("Z" if off is not None and off == dt.timedelta(0) else tc.off_str(off) if off is not None else "") if has_time else ""),
           "usMDY": f"{d.month:02d}/{d.day:02d}/{d.year:04d}" + tm, "euDMY": f"{d.day:02d}/{d.month:02d}/{d.year:04d}" + tm,
           "rfc2822": f"{wd[:3]}, {d.day:02d} {tc.MONTHS[d.month - 1][:3]} {d.year:04d} {d:%H:%M:%S} {_fmt_off(off)}", "sql": f"{d.year:04d}-{d.month:02d}-{d.day:02d} {d:%H:%M:%S}" if has_time else f"{d.year:04d}-{d.month:02d}-{d.day:02d}",
           "long": f"{wd}, {d.day} {tc.MONTHS[d.month - 1]} {d.year}" + (f" {d:%H:%M}" if has_time else "")}
    if out_pat:
        row["custom"] = _custom_fmt(d, out_pat)
    return row


def date_format_converter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    order = o.str("order", "mdy", choices=("mdy", "dmy")) or "mdy"
    in_pat = (o.str("inputPattern", "") or "").strip()
    out_pat = (o.str("outputPattern", "") or "").strip()
    custom_in = check_pattern(in_pat, "the input pattern") if in_pat else None
    custom_out = check_pattern(out_pat, "the output pattern") if out_pat else None
    ls = _lines(o.str("dates", "") or "", "date")
    rows, bad = [], 0
    for i, ln in enumerate(ls, 1):
        try:
            d, off, ht = parse_any(ln, order, custom_in)
            rows.append({"no": i, "input": ln[:40], **_all_formats(d, off, ht, custom_out), "status": "ok"})
        except ToolError as e:
            bad += 1
            rows.append({"no": i, "input": ln[:40], "status": f"error: {e.message}"[:90]})
    if bad == len(rows):
        raise ToolError("INVALID_DATE", rows[0]["status"].replace("error: ", ""), 422)
    first = next(r for r in rows if r["status"] == "ok")
    out = {"answer": first["iso8601"] if len(rows) == 1 else f"{len(rows) - bad} of {len(rows)} dates converted", "converted": len(rows) - bad, "failed": bad, "numericOrderUsed": "day first (DD/MM/YYYY)" if order == "dmy" else "month first (MM/DD/YYYY)"}
    if len(rows) == 1:
        out.update({k: v for k, v in first.items() if k not in ("no", "input", "status")})
    else:
        out["dates"] = rows
    return cc.report("date-format-converter", out, limits)


# ----------------------------------------------------------------------------------------------------------------- 8. chronological sorter
def chronological_date_sorter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    order = o.str("order", "mdy", choices=("mdy", "dmy")) or "mdy"
    desc = (o.str("direction", "asc", choices=("asc", "desc")) or "asc") == "desc"
    dedupe = o.bool("removeDuplicates", True)
    ls = _lines(o.str("dates", "") or "", "date")
    good: list[tuple[dt.datetime, bool, str]] = []
    bad = []
    for i, ln in enumerate(ls, 1):
        try:
            d, off, ht = parse_any(ln, order)
            if off:
                d = d - off
            good.append((d, ht, ln))
        except ToolError as e:
            bad.append({"line": i, "input": ln[:40], "problem": e.message[:90]})
    if not good:
        raise ToolError("INVALID_DATE", bad[0]["problem"] if bad else "No dates found.", 422)
    good.sort(key=lambda g: g[0], reverse=desc)
    seen, rows, dup = set(), [], 0
    any_time = any(g[1] for g in good)
    for d, ht, ln in good:
        key = d
        if dedupe and key in seen:
            dup += 1
            continue
        seen.add(key)
        rows.append({"position": len(rows) + 1, "date": f"{d:%Y-%m-%d %H:%M}" if any_time else f"{d:%Y-%m-%d}", "weekday": tc.WEEKDAYS[d.weekday()], "original": ln[:40]})
    lo, hi = min(g[0] for g in good), max(g[0] for g in good)
    out = {"answer": f"{len(rows)} dates sorted {'newest first' if desc else 'oldest first'}", "sortedCount": len(rows), "duplicatesRemoved": dup, "invalidLines": len(bad),
           "earliest": rows[-1]["date"] if desc else rows[0]["date"], "latest": rows[0]["date"] if desc else rows[-1]["date"], "spanDays": (hi - lo).days, "sorted": rows}
    if bad:
        out["problems"] = bad[:50]
    return cc.report("chronological-date-sorter", out, limits)
