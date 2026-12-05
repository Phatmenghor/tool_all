"""Shared helpers for the 28 Calculator Tools (calc_math, calc_finance, calc_date_edu, calc_health_everyday).

Rules every calculator follows:
* pure Python standard library (decimal, fractions, math, statistics, datetime, secrets, ast): no network, no AI, user text is never run as code;
* every number is read by `dec()`: NaN, Infinity and absurdly large values are refused, ranges are checked, and the message says which field is wrong;
* money is calculated with Decimal and rounded half-up to 2 places, and shown as a fixed-decimal string ("1234.50");
* loops are bounded (at most 1,200 schedule rows, bounded factorisation), so one request can never hang the worker;
* the answer is a small JSON report: a few flat summary values first, then optional breakdown tables (lists of flat rows)."""
from __future__ import annotations

import math
import re
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation, localcontext

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc

MAX_ABS = Decimal("1e15")        # largest number a calculator accepts
MAX_SCHEDULE = 1_200             # 100 years of monthly rows
_CENT = Decimal("0.01")
_NUM_RE = re.compile(r"^[+-]?(?:\d[\d,_ ]*(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?$")
MAX_TOKEN = 80                   # longest number text we even look at (keeps parsing linear)


def no_files(files) -> None:
    if files:
        raise ToolError("WRONG_FILE_COUNT", "This tool does not take files.")


def dec(o: Opts, name: str, *, label: str | None = None, default=None, lo=None, hi=None, required: bool = False, positive: bool = False,
        nonneg: bool = False, integer: bool = False, cap=None) -> Decimal | None:
    """Read one number as a Decimal. `lo`/`hi` are inclusive limits; `positive` means > 0, `nonneg` means >= 0."""
    label = label or name
    raw = o.raw.get(name)
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        if required and default is None:
            raise ToolError("MISSING_OPTION", f"Please enter {label}.")
        return None if default is None else Decimal(str(default))
    if isinstance(raw, bool):
        raise ToolError("INVALID_OPTION", f"{label[:1].upper() + label[1:]} must be a number.")
    s = str(raw).strip()
    if len(s) > MAX_TOKEN:
        raise ToolError("NUMBER_TOO_LARGE", f"{label[:1].upper() + label[1:]} is too long to be a number the calculator accepts.", 422)
    if not _NUM_RE.match(s):
        raise ToolError("INVALID_OPTION", f"{label[:1].upper() + label[1:]} must be a number such as 1250.50 (letters, NaN and Infinity are not allowed).")
    try:
        d = Decimal(s.replace(",", "").replace("_", "").replace(" ", ""))
    except InvalidOperation:
        raise ToolError("INVALID_OPTION", f"{label[:1].upper() + label[1:]} must be a number.") from None
    if not d.is_finite():
        raise ToolError("INVALID_OPTION", f"{label[:1].upper() + label[1:]} must be a finite number.")
    limit = Decimal(cap) if cap is not None else MAX_ABS
    if abs(d) > limit:
        raise ToolError("NUMBER_TOO_LARGE", f"{label[:1].upper() + label[1:]} is too large. The limit is {int(limit):,}.", 422)
    if integer and d != d.to_integral_value():
        raise ToolError("INVALID_RANGE", f"{label[:1].upper() + label[1:]} must be a whole number.")
    if positive and d <= 0:
        raise ToolError("INVALID_RANGE", f"{label[:1].upper() + label[1:]} must be greater than 0.")
    if nonneg and d < 0:
        raise ToolError("INVALID_RANGE", f"{label[:1].upper() + label[1:]} cannot be negative.")
    if (lo is not None and d < Decimal(str(lo))) or (hi is not None and d > Decimal(str(hi))):
        cap_ = label[:1].upper() + label[1:]
        if lo is None:
            raise ToolError("INVALID_RANGE", f"{cap_} must be {hi} or less.")
        if hi is None:
            raise ToolError("INVALID_RANGE", f"{cap_} must be {lo} or more.")
        raise ToolError("INVALID_RANGE", f"{cap_} must be between {lo} and {hi}.")
    return d


def need(d: Decimal | None, label: str) -> Decimal:
    if d is None:
        raise ToolError("MISSING_OPTION", f"Please enter {label}.")
    return d


def choice(o: Opts, name: str, choices: tuple[str, ...], default: str) -> str:
    return o.str(name, default, choices=choices) or default


# ------------------------------------------------------------------------------------------------------------------------------ formatting
def q2(d: Decimal) -> Decimal:
    return d.quantize(_CENT, rounding=ROUND_HALF_UP)


def money(d: Decimal | int | float) -> str:
    """Fixed two-decimal string, rounded half-up ("1234.50")."""
    return format(q2(Decimal(d)), "f")


def num(d: Decimal | int | float | None, places: int = 6) -> float | int | None:
    """A clean JSON number: whole numbers stay integers, others are rounded to `places` decimals, trailing zeros dropped."""
    if d is None:
        return None
    x = Decimal(d) if not isinstance(d, Decimal) else d
    if x == x.to_integral_value() and abs(x) < Decimal("1e15"):
        return int(x)
    r = x.quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)
    return float(r)


def pct(d: Decimal, places: int = 2) -> float | int:
    return num(d, places)  # type: ignore[return-value]


def plain(d: Decimal, places: int = 10) -> str:
    """Decimal as plain text without exponent or trailing zeros."""
    x = d.quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)
    s = format(x, "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def div(a: Decimal, b: Decimal, what: str = "the value") -> Decimal:
    if b == 0:
        raise ToolError("DIVISION_BY_ZERO", f"This would divide by zero: {what} cannot be 0.", 422)
    with localcontext() as ctx:
        ctx.prec = 40
        return a / b


def report(slug: str, data: dict, limits, meta: dict | None = None) -> fc.Result:
    """The calculator's answer as a JSON report (flat summary values first, then breakdown tables)."""
    if any(isinstance(v, float) and not math.isfinite(v) for v in data.values()):
        raise ToolError("NUMBER_TOO_LARGE", "The answer is too large to show.", 422)
    return fc.json_result(data, f"{slug}.json", limits, meta or {})


def date_in(o: Opts, name: str, label: str, *, required: bool = True):
    import datetime as dt
    raw = (o.str(name, "") or "").strip()
    if not raw:
        if required:
            raise ToolError("MISSING_OPTION", f"Please enter {label}.")
        return None
    try:
        return dt.date.fromisoformat(raw)
    except ValueError:
        raise ToolError("INVALID_DATE", f"Please enter {label} as YYYY-MM-DD, for example 2026-12-31 (it must be a real date).", 422) from None


def hp(fn):
    """Run a calculator with 40 digits of Decimal precision (so money maths never drifts)."""
    import functools

    @functools.wraps(fn)
    def wrapper(*a, **k):
        with localcontext() as ctx:
            ctx.prec = 40
            return fn(*a, **k)
    return wrapper


def amount(o: Opts, name: str, label: str, *, required: bool = True, default=None, positive: bool = False) -> Decimal | None:
    d = dec(o, name, label=label, default=default, required=required, nonneg=True, positive=positive)
    return d


def rate(o: Opts, name: str, label: str, *, default=None, required: bool = True, hi=1000) -> Decimal | None:
    return dec(o, name, label=label, default=default, required=required, lo=0, hi=hi)


def to_422(fn):
    """Every calculator problem is a clear 422 (the input is understood but cannot be calculated)."""
    import functools

    @functools.wraps(fn)
    def wrapper(*a, **k):
        try:
            return fn(*a, **k)
        except ToolError as e:
            e.status = 422
            raise
        except (ArithmeticError, RecursionError, MemoryError):
            raise ToolError("NUMBER_TOO_LARGE", "The numbers are too large or too complicated to calculate safely.", 422) from None
    return wrapper
