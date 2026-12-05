"""Shared helpers for the 26 Random & Generator Tools (random_tokens, random_identities, random_games, random_qa).

Rules every generator follows:
* pure Python standard library (secrets, random, uuid, ipaddress, datetime, colorsys, math, re): no network, no AI, nothing is stored;
* unseeded randomness always comes from `secrets.SystemRandom()` (the operating system's cryptographic random source). Security tools (keys, passphrases, PINs, Nano IDs,
  strings, hex bytes) never accept a seed. Game and test-data tools accept an optional text `seed` for repeatable results, and say so: seeded output is for reproducible testing only;
* people, e-mail addresses, phones and addresses are synthetic (invented names, reserved example domains, fictional places) and the result says so;
* every count, length and list is capped, and bad input stops with a clear 422 error: INVALID_RANGE, INVALID_NUMBER, INVALID_OPTION, INVALID_DICE, INVALID_WEIGHT, INVALID_DATE, EMPTY_LIST."""
from __future__ import annotations

import functools
import math
import random
import re
import secrets
from decimal import Decimal, InvalidOperation

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc

SYSTEM = "Cryptographically secure (secrets.SystemRandom)"
SEEDED = "Seeded - repeatable (for testing only)"
SEED_NOTE = "Seeded mode gives the same result every time. Use it only for reproducible tests, games and demos, never for passwords, keys or anything that must be unpredictable."
SYNTHETIC = "Synthetic test data: invented, not a real person, business or address. Safe for demos and testing."
MAX_ITEMS = 1000
MAX_LINES = 500
MAX_LINE = 200
MAX_OUT_CHARS = 200_000
SYS = secrets.SystemRandom()


def err(code: str, message: str) -> ToolError:
    return ToolError(code, message, 422)


def engine(fn):
    """Wrap `fn(o: Opts, limits)` as a worker tool that takes no files."""
    @functools.wraps(fn)
    def wrapper(files, extra, options, limits):
        cc.no_files(files)
        return fn(Opts(options), limits)
    return wrapper


def _cap(label: str) -> str:
    return label[0].upper() + label[1:]


def ival(o: Opts, name: str, label: str, default: int, lo: int, hi: int) -> int:
    raw = o.raw.get(name)
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        return default
    if isinstance(raw, bool):
        raise err("INVALID_NUMBER", f"{_cap(label)} must be a whole number.")
    try:
        d = Decimal(str(raw).strip().replace(",", "").replace("_", ""))
    except InvalidOperation:
        raise err("INVALID_NUMBER", f"{_cap(label)} must be a whole number, not '{str(raw)[:20]}'.") from None
    if not d.is_finite() or d != d.to_integral_value():
        raise err("INVALID_NUMBER", f"{_cap(label)} must be a whole number.")
    v = int(d)
    if v < lo or v > hi:
        raise err("INVALID_RANGE", f"{_cap(label)} must be between {lo:,} and {hi:,}.")
    return v


def fval(o: Opts, name: str, label: str, default: float, lo: float, hi: float, code: str = "INVALID_RANGE") -> float:
    raw = o.raw.get(name)
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        return default
    if isinstance(raw, bool):
        raise err("INVALID_NUMBER", f"{_cap(label)} must be a number.")
    try:
        v = float(str(raw).strip())
    except ValueError:
        raise err("INVALID_NUMBER", f"{_cap(label)} must be a number, not '{str(raw)[:20]}'.") from None
    if not math.isfinite(v):
        raise err("INVALID_NUMBER", f"{_cap(label)} must be a finite number.")
    if v < lo or v > hi:
        raise err(code, f"{_cap(label)} must be between {lo:g} and {hi:g}.")
    return v


def choice(o: Opts, name: str, choices, default: str) -> str:
    v = o.raw.get(name)
    if v is None or (isinstance(v, str) and v.strip() == ""):
        return default
    s = str(v).strip()
    if s not in choices:
        raise err("INVALID_OPTION", f"Unknown {name.replace('_', ' ')} '{s[:30]}'. Choose one of: {', '.join(choices)}.")
    return s


def flag(o: Opts, name: str, default: bool) -> bool:
    return bool(o.bool(name, default))


def text(o: Opts, name: str, default: str = "", max_len: int = 200) -> str:
    v = o.raw.get(name)
    if v is None:
        return default
    s = str(v)
    if len(s) > max_len:
        raise err("INVALID_RANGE", f"{_cap(name.replace('_', ' '))} is too long (at most {max_len:,} characters).")
    return s.strip() if max_len <= 200 else s


def lines_in(o: Opts, name: str, label: str, *, min_n: int = 1, max_n: int = MAX_LINES, dedupe: bool = False):
    raw = str(o.raw.get(name) or "")
    if len(raw) > 100_000:
        raise err("INVALID_RANGE", f"The {label} list is too long.")
    out = []
    seen = set()
    for ln in raw.splitlines():
        s = ln.strip()
        if not s:
            continue
        if len(s) > MAX_LINE:
            raise err("INVALID_RANGE", f"Each line can have at most {MAX_LINE} characters.")
        if dedupe:
            k = s.casefold()
            if k in seen:
                continue
            seen.add(k)
        out.append(s)
    if len(out) < min_n:
        raise err("EMPTY_LIST", f"Please enter at least {min_n} {label}, one per line." if min_n > 1 else f"Please enter at least one {label}, one per line.")
    if len(out) > max_n:
        raise err("INVALID_RANGE", f"Please enter at most {max_n:,} {label}s.")
    return out


def make_rng(o: Opts, allow_seed: bool = True):
    """(rng, info). The rng is secrets.SystemRandom unless a seed is given and allowed."""
    seed = o.raw.get("seed") if allow_seed else None
    if seed is not None and str(seed).strip() != "":
        s = str(seed).strip()
        if len(s) > 100:
            raise err("INVALID_RANGE", "The seed can have at most 100 characters.")
        return random.Random(s), {"randomness": SEEDED, "seedNote": SEED_NOTE}
    return SYS, {"randomness": SYSTEM}


def secure_info() -> dict:
    return {"randomness": SYSTEM}


def rows_text(rows, key: str) -> str:
    return "\n".join(str(r[key]) for r in rows)


def report(slug: str, data: dict, limits):
    return cc.report(slug, data, limits)


def check_output(total_chars: int) -> None:
    if total_chars > MAX_OUT_CHARS:
        raise err("INVALID_RANGE", "That would make too much output. Lower the count or the length.")


def pct(n: int, d: int) -> str:
    return f"{(n / d * 100):.2f}" if d else "0.00"


def entropy_bits(n_symbols: float, length: int) -> float:
    return round(length * math.log2(n_symbols), 1) if n_symbols > 1 else 0.0


def unique_fill(make, count: int, unique: bool, label: str = "values"):
    out, seen, tries = [], set(), 0
    while len(out) < count:
        tries += 1
        if tries > count * 60 + 200:
            raise err("INVALID_RANGE", f"Cannot make {count:,} different {label} with these settings. Lower the count or widen the options.")
        v = make()
        if unique:
            if v in seen:
                continue
            seen.add(v)
        out.append(v)
    return out
