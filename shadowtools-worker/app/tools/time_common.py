"""Shared helpers for the 20 Date & Time Tools (time_zones, time_schedules, time_calendars).

Only the standard library is used (datetime, zoneinfo, calendar, math, decimal, re): no network, no AI, no files.
* Time zones must be real IANA names (checked against zoneinfo.available_timezones()), a friendly alias such as "Phnom Penh", or a fixed offset such as UTC+7.
* Dates are real calendar dates (years 1 to 9999); times are real times of day. A local time that does not exist (the clocks jumped forward) is refused.
* Every list is capped (500 generated dates, 200 holidays, 24 zones) so one request can never hang the worker.
* Problems are 422 errors with a code: INVALID_DATE, INVALID_TIME, INVALID_TIMEZONE, INVALID_COORDINATES, INVALID_RANGE, INVALID_ROMAN."""
from __future__ import annotations

import datetime as dt
import re
import zoneinfo
from functools import lru_cache

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc

UTC = dt.timezone.utc
MAX_DATES = 500
MAX_HOLIDAYS = 200
MAX_ZONES = 24
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

ALIASES = {
    "utc": "UTC", "z": "UTC", "zulu": "UTC", "gmt": "GMT", "cambodia": "Asia/Phnom_Penh", "phnom penh": "Asia/Phnom_Penh", "phnompenh": "Asia/Phnom_Penh", "ict": "Asia/Phnom_Penh",
    "bangkok": "Asia/Bangkok", "hanoi": "Asia/Ho_Chi_Minh", "ho chi minh": "Asia/Ho_Chi_Minh", "singapore": "Asia/Singapore", "sgt": "Asia/Singapore", "hong kong": "Asia/Hong_Kong",
    "tokyo": "Asia/Tokyo", "jst": "Asia/Tokyo", "seoul": "Asia/Seoul", "beijing": "Asia/Shanghai", "shanghai": "Asia/Shanghai", "delhi": "Asia/Kolkata", "mumbai": "Asia/Kolkata",
    "kolkata": "Asia/Kolkata", "ist": "Asia/Kolkata", "dubai": "Asia/Dubai", "london": "Europe/London", "bst": "Europe/London", "paris": "Europe/Paris", "berlin": "Europe/Berlin",
    "cet": "Europe/Paris", "cest": "Europe/Paris", "moscow": "Europe/Moscow", "new york": "America/New_York", "est": "America/New_York", "edt": "America/New_York",
    "chicago": "America/Chicago", "denver": "America/Denver", "los angeles": "America/Los_Angeles", "pst": "America/Los_Angeles", "pdt": "America/Los_Angeles",
    "sydney": "Australia/Sydney", "melbourne": "Australia/Melbourne", "auckland": "Pacific/Auckland", "sao paulo": "America/Sao_Paulo", "cairo": "Africa/Cairo",
}
_OFFSET = re.compile(r"^(?:UTC|GMT)?\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?$", re.I)
_NAME_OK = re.compile(r"^[A-Za-z0-9_+\-/: ]{1,64}$")


@lru_cache(maxsize=1)
def _zones() -> dict[str, str]:
    return {z.lower(): z for z in zoneinfo.available_timezones()}


def tz_in(raw: str, label: str = "time zone") -> tuple[str, dt.tzinfo]:
    """(name, tzinfo) for an IANA name, a friendly alias or a fixed offset like UTC+7 / +05:30."""
    s = (raw or "").strip()
    if not s:
        raise ToolError("INVALID_TIMEZONE", f"Please enter the {label}, for example Asia/Phnom_Penh or UTC+7.", 422)
    if not _NAME_OK.match(s):
        raise ToolError("INVALID_TIMEZONE", f"'{s[:40]}' is not a time zone. Use a name such as Asia/Phnom_Penh, America/New_York or Europe/London.", 422)
    m = _OFFSET.match(s)
    if m:
        h, mi = int(m.group(2)), int(m.group(3) or 0)
        if h > 14 or mi > 59 or (h == 14 and mi > 0):
            raise ToolError("INVALID_TIMEZONE", f"The offset '{s}' is outside UTC-14:00 to UTC+14:00.", 422)
        sign = -1 if m.group(1) == "-" else 1
        td = dt.timedelta(hours=h, minutes=mi) * sign
        return f"UTC{m.group(1)}{h:02d}:{mi:02d}", dt.timezone(td)
    key = ALIASES.get(s.lower()) or _zones().get(s.lower().replace(" ", "_"))
    if not key or key.lower() not in _zones():
        raise ToolError("INVALID_TIMEZONE", f"'{s[:40]}' is not a known time zone. Use a name such as Asia/Phnom_Penh, America/New_York or Europe/London.", 422)
    try:
        return key, zoneinfo.ZoneInfo(key)
    except (zoneinfo.ZoneInfoNotFoundError, ValueError, OSError):
        raise ToolError("INVALID_TIMEZONE", f"The time zone data for '{s[:40]}' is not available on this server.", 422) from None


def zones_in(raw: str, label: str, lo: int = 1, hi: int = MAX_ZONES) -> list[tuple[str, dt.tzinfo]]:
    parts = [p.strip() for p in re.split(r"[\n;,]+", raw or "") if p.strip()]
    if len(parts) < lo:
        raise ToolError("MISSING_OPTION", f"Please enter at least {lo} {label}.", 422)
    if len(parts) > hi:
        raise ToolError("INVALID_RANGE", f"Please enter at most {hi} {label}.", 422)
    return [tz_in(p) for p in parts]


_DATE = re.compile(r"^(\d{4})-(\d{1,2})-(\d{1,2})$")
_TIME = re.compile(r"^(\d{1,2}):(\d{2})(?::(\d{2}))?$")


def parse_date(s: str, label: str = "the date") -> dt.date:
    m = _DATE.match((s or "").strip())
    if not m:
        raise ToolError("INVALID_DATE", f"Please enter {label} as YYYY-MM-DD, for example 2026-12-31 (it must be a real date).", 422)
    y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if not 1 <= y <= 9999:
        raise ToolError("INVALID_DATE", f"The year in {label} must be between 1 and 9999.", 422)
    try:
        return dt.date(y, mo, d)
    except ValueError:
        raise ToolError("INVALID_DATE", f"{label[:1].upper() + label[1:]} '{s.strip()}' is not a real calendar date.", 422) from None


def parse_time(s: str, label: str = "the time") -> dt.time:
    m = _TIME.match((s or "").strip())
    if not m:
        raise ToolError("INVALID_TIME", f"Please enter {label} as HH:MM or HH:MM:SS on a 24-hour clock, for example 17:45.", 422)
    h, mi, se = int(m.group(1)), int(m.group(2)), int(m.group(3) or 0)
    if h > 23 or mi > 59 or se > 59:
        raise ToolError("INVALID_TIME", f"{label[:1].upper() + label[1:]} '{s.strip()}' is not a real time of day.", 422)
    return dt.time(h, mi, se)


def parse_dt(s: str, label: str = "the date and time", default_time: dt.time | None = dt.time(0, 0)) -> dt.datetime:
    """'YYYY-MM-DD', 'YYYY-MM-DD HH:MM[:SS]' or with a T. A date alone uses `default_time`."""
    t = re.sub(r"\s+", " ", (s or "").strip().replace("T", " "))
    if not t:
        raise ToolError("MISSING_OPTION", f"Please enter {label}, for example 2026-12-31 09:30.", 422)
    if len(t) > 40:
        raise ToolError("INVALID_DATE", f"{label[:1].upper() + label[1:]} is too long.", 422)
    parts = t.split(" ")
    if len(parts) > 2:
        raise ToolError("INVALID_DATE", f"Please enter {label} as YYYY-MM-DD HH:MM.", 422)
    d = parse_date(parts[0], label)
    if len(parts) == 1:
        if default_time is None:
            raise ToolError("INVALID_TIME", f"Please add a time to {label}, for example 2026-12-31 09:30.", 422)
        return dt.datetime.combine(d, default_time)
    return dt.datetime.combine(d, parse_time(parts[1], label))


def localize(naive: dt.datetime, tz: dt.tzinfo, ambiguous: str = "earlier") -> tuple[dt.datetime, bool]:
    """Attach a zone. Refuses a time that does not exist (clocks jumped forward); reports a time that happens twice (clocks went back)."""
    try:
        a = naive.replace(tzinfo=tz, fold=0 if ambiguous == "earlier" else 1)
        back = a.astimezone(UTC).astimezone(tz).replace(tzinfo=None)
        twice = naive.replace(tzinfo=tz, fold=0).utcoffset() != naive.replace(tzinfo=tz, fold=1).utcoffset()
    except OverflowError:
        raise ToolError("INVALID_DATE", "That date is outside the supported years (1 to 9999) once the time zone is applied.", 422) from None
    if back != naive:
        raise ToolError("INVALID_TIME", f"{naive:%H:%M} on {naive.date().isoformat()} does not exist in this time zone because the clocks jump forward at that moment.", 422)
    return a, twice


def to_zone(a: dt.datetime, tz: dt.tzinfo) -> dt.datetime:
    try:
        return a.astimezone(tz)
    except (OverflowError, ValueError):
        raise ToolError("INVALID_DATE", "That date is outside the supported years (1 to 9999) once the time zone is applied.", 422) from None


def off_str(td: dt.timedelta | None) -> str:
    td = td or dt.timedelta(0)
    mins = int(td.total_seconds() // 60)
    sign = "+" if mins >= 0 else "-"
    mins = abs(mins)
    return f"{sign}{mins // 60:02d}:{mins % 60:02d}"


def stamp(a: dt.datetime, seconds: bool = False) -> str:
    return a.replace(tzinfo=None).isoformat(sep=" ", timespec="seconds" if seconds else "minutes")


def hm(a: dt.datetime) -> str:
    return f"{a.hour:02d}:{a.minute:02d}"


def int_opt(o: Opts, name: str, label: str, default: int | None, lo: int, hi: int, required: bool = False) -> int | None:
    d = cc.dec(o, name, label=label, default=default, required=required, integer=True, lo=lo, hi=hi)
    return None if d is None else int(d)


def year_in(o: Opts, name: str = "year", label: str = "the year", default: int | None = None) -> int:
    y = int_opt(o, name, label, default, 1, 9999, required=True)
    return int(y)  # type: ignore[arg-type]


def add_months(d: dt.date, n: int) -> dt.date:
    import calendar
    t = d.year * 12 + d.month - 1 + n
    y, m = divmod(t, 12)
    if not 1 <= y <= 9999:
        raise ToolError("INVALID_DATE", "That date is outside the supported years (1 to 9999).", 422)
    m += 1
    return dt.date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


def last_day(y: int, m: int) -> int:
    import calendar
    return calendar.monthrange(y, m)[1]


def date_lines(raw: str, label: str = "holiday", hi: int = MAX_HOLIDAYS) -> list[dt.date]:
    out: list[dt.date] = []
    lines = [ln.strip() for ln in (raw or "").splitlines() if ln.strip()]
    if len(lines) > hi:
        raise ToolError("INVALID_RANGE", f"Please enter at most {hi} {label} dates.", 422)
    for i, ln in enumerate(lines, 1):
        tok = re.split(r"[\s,;]+", ln, maxsplit=1)[0]
        try:
            out.append(parse_date(tok, f"{label} on line {i}"))
        except ToolError as e:
            raise ToolError(e.code, f"Line {i}: {e.message}", 422) from None
    return sorted(set(out))


def iso_week_label(d: dt.date) -> str:
    y, w, _ = d.isocalendar()
    return f"{y}-W{w:02d}"
