"""Shared helpers for the 28 Unit Conversion Tools (unit_physical, unit_engineering, unit_digital, unit_everyday).

Rules every converter follows:
* pure Python standard library (decimal, math, re): no network, no AI, user text is never run as code;
* all maths uses decimal.Decimal with 50 digits, and every factor is an exact definition (1 in = 0.0254 m, 1 lb = 0.45359237 kg ...), so 1 in -> cm is exactly 2.54;
* numbers are read by `num()`: NaN, Infinity, words, booleans and absurd sizes are refused with a clear 422 code;
* unit names are looked up by `find_unit()`: an unknown unit is INVALID_UNIT, never a guess;
* the answer is a small JSON report: a headline `answer`, a few flat values, the factor/formula used and an "all units" table (a list of flat rows).
Error codes: INVALID_NUMBER, INVALID_UNIT, INVALID_RANGE, BELOW_ABSOLUTE_ZERO (plus MISSING_OPTION when a required value is empty)."""
from __future__ import annotations

import functools
import re
from decimal import ROUND_HALF_EVEN, Context, Decimal, InvalidOperation, localcontext
from functools import lru_cache

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc
from . import unit_data as D

PREC = 50
MAX_ABS = Decimal("1e60")
MAX_TOKEN = 80
DEFAULT_DIGITS = 12
PI = Decimal("3.14159265358979323846264338327950288419716939937510582097494")
_NUM_RE = re.compile(r"^[+-]?(?:\d[\d,_ ]*(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?$")
_TOKEN_RE = re.compile(r"\*|/|pi|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?")
ABS_ZERO_C = Decimal("-273.15")


def err(code: str, message: str) -> ToolError:
    return ToolError(code, message, 422)


def engine(fn):
    """Wrap `fn(o: Opts, limits)` as a worker tool: no files, 50-digit Decimal context, Opts parsing."""
    @functools.wraps(fn)
    def wrapper(files, extra, options, limits):
        cc.no_files(files)
        with localcontext() as c:
            c.prec = PREC
            return fn(Opts(options), limits)
    return wrapper


# ------------------------------------------------------------------------------------------------------------ numbers
def num(o: Opts, name: str = "value", label: str = "the value", *, default=None, lo=None, hi=None, integer: bool = False) -> Decimal:
    raw = o.raw.get(name)
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        if default is not None:
            return Decimal(str(default))
        raise ToolError("MISSING_OPTION", f"Please enter {label}.", 422)
    return parse_num(raw, label, lo=lo, hi=hi, integer=integer)


def parse_num(raw, label: str = "the value", *, lo=None, hi=None, integer: bool = False) -> Decimal:
    if isinstance(raw, bool):
        raise err("INVALID_NUMBER", f"{label[0].upper() + label[1:]} must be a number, not true/false.")
    if isinstance(raw, (int, float)):
        try:
            d = Decimal(repr(raw))
        except InvalidOperation:
            raise err("INVALID_NUMBER", f"{label[0].upper() + label[1:]} must be a finite number.") from None
    else:
        s = str(raw).strip()
        if len(s) > MAX_TOKEN or not _NUM_RE.match(s):
            raise err("INVALID_NUMBER", f"{label[0].upper() + label[1:]} must be a plain number such as 12.5 or 1e6 (no words, NaN or Infinity).")
        try:
            d = Decimal(re.sub(r"[,_ ]", "", s))
        except InvalidOperation:
            raise err("INVALID_NUMBER", f"{label[0].upper() + label[1:]} must be a number.") from None
    if not d.is_finite():
        raise err("INVALID_NUMBER", f"{label[0].upper() + label[1:]} must be a finite number (not NaN or Infinity).")
    if abs(d) > MAX_ABS:
        raise err("INVALID_RANGE", f"{label[0].upper() + label[1:]} is too large (the limit is 1e60).")
    if integer and d != d.to_integral_value():
        raise err("INVALID_RANGE", f"{label[0].upper() + label[1:]} must be a whole number.")
    if lo is not None and d < Decimal(str(lo)):
        raise err("INVALID_RANGE", f"{label[0].upper() + label[1:]} must be at least {lo}.")
    if hi is not None and d > Decimal(str(hi)):
        raise err("INVALID_RANGE", f"{label[0].upper() + label[1:]} must be at most {hi}.")
    return d


def positive(o: Opts, name: str, label: str, default=None, hi=None) -> Decimal:
    d = num(o, name, label, default=default)
    if d <= 0:
        raise err("INVALID_RANGE", f"{label[0].upper() + label[1:]} must be greater than zero.")
    if hi is not None and d > Decimal(str(hi)):
        raise err("INVALID_RANGE", f"{label[0].upper() + label[1:]} must be at most {hi}.")
    return d


def digits(o: Opts) -> int:
    return int(num(o, "digits", "the number of significant digits", default=DEFAULT_DIGITS, lo=3, hi=30, integer=True))


def fmt(d: Decimal, sig: int = DEFAULT_DIGITS) -> str:
    """Significant-digit text without float noise: 0.1+0.2 style tails vanish, tiny and huge values use scientific notation."""
    if d == 0:
        return "0"
    r = Context(prec=sig, rounding=ROUND_HALF_EVEN).plus(d)
    exp = r.adjusted()
    if -7 <= exp < 21:
        s = format(r, "f")
        if "." in s:
            s = s.rstrip("0").rstrip(".")
        return s or "0"
    return format(r.normalize(), "e").replace("e+", "e+")


def sci(d: Decimal, sig: int = DEFAULT_DIGITS) -> str:
    """Scientific notation text such as 2.5e+3 (always), for the SI prefix tool."""
    if d == 0:
        return "0"
    r = Context(prec=sig, rounding=ROUND_HALF_EVEN).plus(d).normalize()
    return format(r, "e")


@lru_cache(maxsize=None)
def ev(expr: str) -> Decimal:
    """Exact value of a factor text like '0.45359237*9.80665/0.00064516', '180/pi' or '1e-9' (numbers, pi, * and / only)."""
    toks = _TOKEN_RE.findall(expr.replace(" ", ""))
    if "".join(toks) != expr.replace(" ", ""):
        raise ValueError(f"bad factor {expr!r}")
    with localcontext() as c:
        c.prec = PREC
        val = None
        op = "*"
        for t in toks:
            if t in "*/" and t in ("*", "/"):
                op = t
                continue
            x = PI if t == "pi" else Decimal(t)
            val = x if val is None else (val * x if op == "*" else val / x)
        return +val


# ------------------------------------------------------------------------------------------------------------ units
class Unit:
    __slots__ = ("qty", "key", "symbol", "label", "factor", "inv")

    def __init__(self, qty, key, symbol, label, factor, inv=False):
        self.qty, self.key, self.symbol, self.label, self.factor, self.inv = qty, key, symbol, label, factor, inv

    @property
    def name(self) -> str:
        return f"{self.label} ({self.symbol})" if self.symbol else self.label


@lru_cache(maxsize=None)
def units(slug: str) -> tuple[Unit, ...]:
    out = []
    for qty, q in D.U[slug]["quantities"].items():
        for row in q["units"]:
            out.append(Unit(qty, row[0], row[1], row[2], row[3], len(row) > 4 and row[4] == "inv"))
    return tuple(out)


def find_unit(slug: str, text, which: str, pool=None) -> Unit:
    us = pool if pool is not None else units(slug)
    s = "" if text is None else str(text).strip().replace("μ", "µ")
    if not s or len(s) > 40:
        raise err("INVALID_UNIT", f"Unknown {which} unit. Pick one from the list.")
    for test in (lambda u: u.key == s, lambda u: u.symbol == s and u.symbol):
        hit = [u for u in us if test(u)]
        if len(hit) == 1:
            return hit[0]
    low = s.lower()
    for test in (lambda u: u.key.lower() == low, lambda u: u.symbol.lower() == low and u.symbol):
        hit = [u for u in us if test(u)]
        if len(hit) == 1:
            return hit[0]
        if len(hit) > 1:
            raise err("INVALID_UNIT", f"The {which} unit '{s}' is ambiguous ({', '.join(h.symbol or h.key for h in hit)}). Use the exact unit name from the list.")
    raise err("INVALID_UNIT", f"Unknown {which} unit '{s[:20]}'. Pick one from the list.")


def unit_opts(o: Opts, slug: str, pool=None) -> tuple[Unit, Unit]:
    d = D.U[slug]["default"]
    f = find_unit(slug, o.str("from_unit", d[0]), "from", pool)
    t = find_unit(slug, o.str("to_unit", d[1] if len(d) > 1 else d[0]), "to", pool)
    return f, t


def to_base(v: Decimal, u: Unit) -> Decimal:
    f = ev(u.factor)
    return f / v if u.inv else v * f


def from_base(b: Decimal, u: Unit) -> Decimal:
    f = ev(u.factor)
    return f / b if u.inv else b / f


def check_sign(slug: str, v: Decimal) -> None:
    sp = D.U[slug]
    if sp.get("positive") and v <= 0:
        raise err("INVALID_RANGE", "The value must be greater than zero (a fuel economy of zero or less cannot be converted).")
    if sp.get("nonneg") and v < 0:
        raise err("INVALID_RANGE", "The value cannot be negative for this kind of measurement.")


def table(slug_or_units, base: Decimal, qty: str, sig: int, skip_key: str | None = None) -> list[dict]:
    us = units(slug_or_units) if isinstance(slug_or_units, str) else slug_or_units
    return [{"unit": u.label, "symbol": u.symbol or "-", "value": fmt(from_base(base, u), sig)} for u in us if u.qty == qty]


def linear(slug: str, o: Opts, limits, *, extra=None, notes: dict | None = None):
    """Generic exact converter for every table-driven tool."""
    sig = digits(o)
    f, t = unit_opts(o, slug)
    if f.qty != t.qty:
        raise err("INVALID_UNIT", f"Cannot convert {f.qty.lower()} ({f.symbol}) to {t.qty.lower()} ({t.symbol}): they measure different things. "
                                  + ((notes or {}).get("mismatch", "")) )
    v = num(o, "value", "the value")
    check_sign(slug, v)
    base = to_base(v, f)
    out = from_base(base, t)
    ratio = from_base(to_base(Decimal(1), f), t)
    spec = D.U[slug]["quantities"][f.qty]
    inv = f.inv or t.inv
    data = {
        "answer": f"{fmt(out, sig)} {t.symbol}".strip(),
        "summary": f"{fmt(v, sig)} {f.symbol} = {fmt(out, sig)} {t.symbol}".strip(),
        "quantity": f.qty,
        "value": fmt(v, sig),
        "from": f.name,
        "to": t.name,
        "converted": fmt(out, sig),
        "factor": (f"1 {f.symbol} = {fmt(ratio, 15)} {t.symbol}" if not inv else f"Reciprocal units: {f.symbol} and {t.symbol} are converted through {spec['base']}"),
        "formula": (f"{fmt(v, sig)} {f.symbol} × {fmt(ratio, 15)} = {fmt(out, sig)} {t.symbol}" if not inv else
                    f"{t.symbol} = {fmt(ev(t.factor), 15)} ÷ ({f.symbol} converted to {spec['base']})" if t.inv else f"{t.symbol} = {fmt(ev(f.factor), 15)} ÷ {f.symbol}"),
        "baseUnit": spec["base"],
        "inBaseUnit": f"{fmt(base, sig)} {spec['base']}",
    }
    if (notes or {}).get(f.qty):
        data["note"] = notes[f.qty]
    if extra:
        data.update(extra(v, f, t, base, out, sig))
    if o.bool("all_units", True):
        data["allUnits"] = table(slug, base, f.qty, sig)
    return cc.report(slug, data, limits)
