"""Colours, network, strings and QA seeds (7 tools). Security-sensitive ones (random-string-generator, random-hex-bytes-generator) are always secure and never seeded;
colour, IP, date and word tools accept an optional `seed` for repeatable test data."""
from __future__ import annotations

import base64
import colorsys
import datetime as dt
import ipaddress
import math
import re

from . import random_common as rc
from .random_common import SYS, engine, err, ival, fval, choice, flag, text, lines_in, report, make_rng
from . import random_data as D


def _nearest(rgb):
    return min(D.NAMED_COLORS, key=lambda k: sum((a - b) ** 2 for a, b in zip(D.NAMED_COLORS[k], rgb)))


@engine
def random_color_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 10, 1, 200)
    scheme = choice(o, "scheme", ("any", "pastel", "vivid", "dark", "light", "grayscale"), "any")
    rows = []
    for i in range(n):
        h = rng.random()
        s, l = {"any": (rng.uniform(0.2, 1), rng.uniform(0.15, 0.85)), "pastel": (rng.uniform(0.4, 0.9), rng.uniform(0.78, 0.9)), "vivid": (rng.uniform(0.85, 1), rng.uniform(0.45, 0.6)),
                "dark": (rng.uniform(0.3, 0.9), rng.uniform(0.1, 0.28)), "light": (rng.uniform(0.3, 0.9), rng.uniform(0.85, 0.95)), "grayscale": (0.0, rng.uniform(0.05, 0.95))}[scheme]
        r, g, b = (round(x * 255) for x in colorsys.hls_to_rgb(h, l, s))
        lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
        rows.append({"no": i + 1, "hex": f"#{r:02X}{g:02X}{b:02X}", "rgb": f"rgb({r}, {g}, {b})", "hsl": f"hsl({round(h * 360)}, {round(s * 100)}%, {round(l * 100)}%)",
                     "nearestName": _nearest((r, g, b)), "textColor": "black" if lum > 0.55 else "white"})
    return report("random-color-generator", {"answer": rows[0]["hex"], "count": n, "scheme": scheme, **info, "allValues": "\n".join(r["hex"] for r in rows), "colors": rows}, limits)


_V4_DOC = ("192.0.2.", "198.51.100.", "203.0.113.")
_V4_PRIV = (("10.", 3), ("172.", 2), ("192.168.", 2))


def _ip4(rng, kind):
    if kind == "documentation":
        return rng.choice(_V4_DOC) + str(rng.randrange(1, 255))
    if kind == "private":
        which = rng.randrange(3)
        if which == 0:
            return f"10.{rng.randrange(256)}.{rng.randrange(256)}.{rng.randrange(1, 255)}"
        if which == 1:
            return f"172.{rng.randrange(16, 32)}.{rng.randrange(256)}.{rng.randrange(1, 255)}"
        return f"192.168.{rng.randrange(256)}.{rng.randrange(1, 255)}"
    for _ in range(1000):
        a = ipaddress.IPv4Address(rng.getrandbits(32))
        if a.is_global and not a.is_multicast and not str(a).endswith((".0", ".255")):
            return str(a)
    raise err("INVALID_RANGE", "Could not make a public address.")


def _ip6(rng, kind, compressed):
    if kind == "documentation":
        a = ipaddress.IPv6Address((0x20010DB8 << 96) | rng.getrandbits(96))
    elif kind == "private":
        a = ipaddress.IPv6Address((0xFD << 120) | rng.getrandbits(120))
    else:
        for _ in range(1000):
            a = ipaddress.IPv6Address((0b001 << 125) | rng.getrandbits(125))
            if a.is_global:
                break
        else:
            raise err("INVALID_RANGE", "Could not make a public address.")
    return a.compressed if compressed else a.exploded


@engine
def random_ip_address_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 10, 1, rc.MAX_ITEMS)
    ver = choice(o, "version", ("4", "6"), "4")
    kind = choice(o, "range", ("documentation", "private", "public"), "documentation")
    comp = flag(o, "compressed", True)
    ips = rc.unique_fill(lambda: _ip4(rng, kind) if ver == "4" else _ip6(rng, kind, comp), n, True, "IP addresses")
    rows = [{"no": i + 1, "ip": s, "scope": kind} for i, s in enumerate(ips)]
    notes = {"documentation": "Reserved example ranges (RFC 5737 / RFC 3849). They are never routed, so they are safe in docs and tests.",
             "private": "Private ranges are not reachable from the internet.",
             "public": "Random public-range addresses may belong to real servers. Do not scan, connect to or block them."}
    return report("random-ip-address-generator", {"answer": ips[0], "count": n, "version": f"IPv{ver}", "range": kind, **info, "note": notes[kind], "allValues": "\n".join(ips), "addresses": rows}, limits)


def _date_opt(o, name, default):
    raw = str(o.raw.get(name) or default).strip()
    try:
        return dt.date.fromisoformat(raw)
    except ValueError:
        raise err("INVALID_DATE", f"'{raw[:20]}' is not a date. Use the format YYYY-MM-DD, for example 2026-12-31.") from None


@engine
def random_date_time_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 10, 1, rc.MAX_ITEMS)
    start = _date_opt(o, "start_date", "2020-01-01")
    end = _date_opt(o, "end_date", "2030-12-31")
    if end < start:
        raise err("INVALID_RANGE", "The end date must be on or after the start date.")
    span = (end - start).days + 1
    if span > 73_050:
        raise err("INVALID_RANGE", "The date range can be at most 200 years.")
    fmt = choice(o, "format", ("iso", "us", "eu", "long", "unix"), "iso")
    with_time = flag(o, "include_time", True)
    weekdays = flag(o, "weekdays_only", False)
    if weekdays and span < 3 and all((start + dt.timedelta(days=i)).weekday() >= 5 for i in range(span)):
        raise err("INVALID_RANGE", "That range has only weekend days. Turn off 'weekdays only' or widen the range.")
    epoch = dt.datetime(1970, 1, 1)

    def one():
        for _ in range(1000):
            d = start + dt.timedelta(days=rng.randrange(span))
            if not weekdays or d.weekday() < 5:
                break
        else:
            raise err("INVALID_RANGE", "Could not find a weekday in that range.")
        t = dt.time(rng.randrange(24), rng.randrange(60), rng.randrange(60)) if with_time else dt.time(0, 0, 0)
        return dt.datetime.combine(d, t)
    vals = [one() for _ in range(n)]

    def show(v):
        if fmt == "unix":
            return str(int((v - epoch).total_seconds()))
        tpart = " " + v.strftime("%H:%M:%S") if with_time else ""
        base = {"iso": v.strftime("%Y-%m-%d"), "us": v.strftime("%m/%d/%Y"), "eu": v.strftime("%d/%m/%Y"), "long": v.strftime("%d %b %Y")}[fmt]
        return (base.replace(" ", "T") + tpart if False else base + tpart)
    rows = [{"no": i + 1, "value": show(v), "weekday": v.strftime("%A")} for i, v in enumerate(vals)]
    return report("random-date-time-generator", {"answer": rows[0]["value"], "count": n, "from": start.isoformat(), "to": end.isoformat(), "daysInRange": span, "timeZone": "No time zone (treat as UTC)", **info,
                  "allValues": "\n".join(r["value"] for r in rows), "dates": rows}, limits)


_AMBIG = set("O0oIl1|")
_SYMS = "!@#$%^&*()-_=+[]{};:,.?/~"


@engine
def random_string_generator(o, limits):
    length = ival(o, "length", "length", 16, 1, 4096)
    n = ival(o, "count", "count", 5, 1, rc.MAX_LINES)
    sets = []
    if flag(o, "lowercase", True):
        sets.append("abcdefghijklmnopqrstuvwxyz")
    if flag(o, "uppercase", True):
        sets.append("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
    if flag(o, "digits", True):
        sets.append("0123456789")
    if flag(o, "symbols", False):
        sets.append(_SYMS)
    extra = "".join(dict.fromkeys(c for c in text(o, "extra_characters", "", 100) if c.isprintable() and not c.isspace()))
    if extra:
        sets.append(extra)
    if flag(o, "exclude_ambiguous", False):
        sets = ["".join(c for c in s if c not in _AMBIG) for s in sets]
    sets = [s for s in sets if s]
    if not sets:
        raise err("INVALID_OPTION", "Choose at least one set of characters.")
    pool = "".join(dict.fromkeys("".join(sets)))
    rc.check_output(length * n)
    ensure = flag(o, "ensure_each_set", True) and length >= len(sets)

    def one():
        chars = [SYS.choice(pool) for _ in range(length)]
        if ensure:
            slots = SYS.sample(range(length), len(sets))
            for slot, s in zip(slots, sets):
                chars[slot] = SYS.choice(s)
        return "".join(chars)
    out = [one() for _ in range(n)]
    rows = [{"no": i + 1, "string": s} for i, s in enumerate(out)]
    return report("random-string-generator", {"answer": out[0] if length <= 200 else out[0][:200] + "...", "count": n, "length": length, "poolSize": len(pool), "bits": rc.entropy_bits(len(pool), length),
                  **rc.secure_info(), "allValues": "\n".join(out), "strings": rows}, limits)


@engine
def random_word_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 10, 1, 200)
    kind = choice(o, "type", ("any", "adjective", "noun", "verb"), "any")
    starts = text(o, "starts_with", "", 5).lower()
    if starts and not starts.isalpha():
        raise err("INVALID_OPTION", "'Starts with' can only use letters (up to 5).")
    minlen = ival(o, "min_length", "minimum length", 3, 1, 20)
    cap = flag(o, "capitalize", False)
    unique = flag(o, "unique", True)
    pool = {"any": D.ADJ + D.NOUN + D.VERB, "adjective": D.ADJ, "noun": D.NOUN, "verb": D.VERB}[kind]
    pool = sorted({w.lower() for w in pool if len(w) >= minlen and w.lower().startswith(starts)})
    if not pool:
        raise err("INVALID_OPTION", "No words match those settings. Try a shorter prefix or a lower minimum length.")
    if unique and n > len(pool):
        raise err("INVALID_RANGE", f"Only {len(pool)} different words match. Lower the count or turn off 'unique'.")
    words = rng.sample(pool, n) if unique else [rng.choice(pool) for _ in range(n)]
    if cap:
        words = [w.capitalize() for w in words]
    rows = [{"no": i + 1, "word": w, "length": len(w)} for i, w in enumerate(words)]
    return report("random-word-generator", {"answer": words[0], "count": n, "matchingWords": len(pool), "type": kind, **info, "allValues": "\n".join(words), "words": rows}, limits)


@engine
def random_hex_bytes_generator(o, limits):
    nb = ival(o, "bytes", "number of bytes", 16, 1, 4096)
    n = ival(o, "count", "count", 3, 1, 100)
    fmt = choice(o, "format", ("hex", "HEX", "spaced", "c_array", "base64"), "hex")

    def one():
        b = SYS.getrandbits(nb * 8).to_bytes(nb, "big")
        return {"hex": b.hex(), "HEX": b.hex().upper(), "spaced": " ".join(f"{x:02X}" for x in b),
                "c_array": ", ".join(f"0x{x:02X}" for x in b), "base64": base64.b64encode(b).decode()}[fmt]
    out = [one() for _ in range(n)]
    rc.check_output(sum(len(x) for x in out))
    rows = [{"no": i + 1, "value": s} for i, s in enumerate(out)]
    return report("random-hex-bytes-generator", {"answer": out[0] if len(out[0]) <= 200 else out[0][:200] + "...", "count": n, "bytes": nb, "bits": nb * 8, "format": fmt, **rc.secure_info(),
                  "allValues": "\n".join(out), "values": rows}, limits)


def _parse_weighted(lines):
    items = []
    for ln in lines:
        m = re.match(r"^(.*?)\s*[,;:\t]\s*([^,;:\t]*)$", ln)
        if m and m.group(1).strip():
            name, w_raw = m.group(1).strip(), m.group(2).strip()
            try:
                w = float(w_raw)
            except ValueError:
                raise err("INVALID_WEIGHT", f"The weight '{w_raw[:20]}' on the line '{ln[:40]}' is not a number. Write each line as name, weight.") from None
        else:
            name, w = ln.strip(), 1.0
        if not math.isfinite(w) or w <= 0:
            raise err("INVALID_WEIGHT", f"The weight for '{name[:40]}' must be a number greater than 0.")
        if w > 1e12:
            raise err("INVALID_WEIGHT", "Weights can be at most 1,000,000,000,000.")
        items.append((name, w))
    return items


@engine
def weighted_random_selector(o, limits):
    rng, info = make_rng(o)
    items = _parse_weighted(lines_in(o, "items", "item", min_n=1, max_n=rc.MAX_LINES))
    draws = ival(o, "draws", "number of draws", 1, 1, 10_000)
    repl = flag(o, "with_replacement", True)
    if not repl and draws > len(items):
        raise err("INVALID_RANGE", f"Without replacement you can draw at most {len(items)} items.")
    names = [i[0] for i in items]
    weights = [i[1] for i in items]
    if repl:
        picks = rng.choices(range(len(items)), weights=weights, k=draws)
    else:
        left, picks = list(range(len(items))), []
        for _ in range(draws):
            idx = rng.choices(left, weights=[weights[j] for j in left], k=1)[0]
            picks.append(idx)
            left.remove(idx)
    total_w = sum(weights)
    counts = [0] * len(items)
    for p in picks:
        counts[p] += 1
    rows = [{"item": names[i], "weight": weights[i], "expectedPercent": round(weights[i] / total_w * 100, 2), "drawn": counts[i], "observedPercent": round(counts[i] / draws * 100, 2)} for i in range(len(items))]
    shown = [names[p] for p in picks[:50]]
    return report("weighted-random-selector", {"answer": names[picks[0]], "items": len(items), "draws": draws, "withReplacement": repl, **info,
                  "picks": ", ".join(shown) + (" ..." if draws > 50 else ""), "distribution": rows}, limits)
