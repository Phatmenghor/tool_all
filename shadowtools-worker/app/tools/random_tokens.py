"""IDs, tokens, keys and passphrases (6 tools). Always cryptographically secure: these tools never take a seed."""
from __future__ import annotations

import base64
import math
import re
import time
import uuid

from . import random_common as rc
from .random_common import SYS, engine, err, ival, choice, flag, text, report
from . import random_data as D

ALPHABETS = {
    "url": "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-",
    "alphanumeric": "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
    "lowercase": "abcdefghijklmnopqrstuvwxyz",
    "uppercase": "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    "numbers": "0123456789",
    "hex": "0123456789abcdef",
    "nolookalike": "23456789ABCDEFGHJKLMNPQRSTUVWXYZ",
}
WORDS = sorted({w.lower() for w in (D.ADJ + D.NOUN + D.VERB + D.PASS_EXTRA) if 4 <= len(w) <= 9})


def _v7() -> uuid.UUID:
    ms = int(time.time() * 1000) & ((1 << 48) - 1)
    ra, rb = SYS.getrandbits(12), SYS.getrandbits(62)
    return uuid.UUID(int=(ms << 80) | (0x7 << 76) | (ra << 64) | (0b10 << 62) | rb)


@engine
def guid_generator(o, limits):
    n = ival(o, "count", "count", 5, 1, rc.MAX_ITEMS)
    ver = choice(o, "version", ("v4", "v7", "nil"), "v4")
    fmt = choice(o, "format", ("standard", "uppercase", "no-hyphens", "braces", "urn"), "standard")
    out = []
    for _ in range(n):
        u = uuid.UUID(int=0) if ver == "nil" else _v7() if ver == "v7" else uuid.UUID(int=SYS.getrandbits(128), version=4)
        s = str(u)
        s = {"standard": s, "uppercase": s.upper(), "no-hyphens": s.replace("-", ""), "braces": "{" + s + "}", "urn": "urn:uuid:" + s}[fmt]
        out.append(s)
    rows = [{"no": i + 1, "guid": g} for i, g in enumerate(out)]
    return report("guid-generator", {"answer": out[0], "count": n, "version": ver, "format": fmt, **rc.secure_info(),
                  "bits": 0 if ver == "nil" else 122 if ver == "v4" else 74, "allValues": "\n".join(out), "guids": rows}, limits)


@engine
def nanoid_generator(o, limits):
    size = ival(o, "size", "size", 21, 2, 256)
    n = ival(o, "count", "count", 5, 1, rc.MAX_ITEMS)
    kind = choice(o, "alphabet", (*ALPHABETS, "custom"), "url")
    if kind == "custom":
        raw = text(o, "custom_alphabet", "", 300)
        alpha = "".join(dict.fromkeys(raw))
        if len(alpha) < 2 or len(alpha) > 256 or any(ord(c) < 33 for c in alpha):
            raise err("INVALID_OPTION", "A custom alphabet needs 2 to 256 different visible characters (no spaces).")
    else:
        alpha = ALPHABETS[kind]
    rc.check_output(size * n)
    ids = [rc.unique_fill(lambda: "".join(SYS.choice(alpha) for _ in range(size)), n, True, "IDs")][0]
    rows = [{"no": i + 1, "id": g} for i, g in enumerate(ids)]
    return report("nanoid-generator", {"answer": ids[0], "count": n, "size": size, "alphabetSize": len(alpha), "bits": rc.entropy_bits(len(alpha), size),
                  **rc.secure_info(), "allValues": "\n".join(ids), "ids": rows}, limits)


@engine
def api_key_secret_generator(o, limits):
    nbytes = ival(o, "bytes", "key size in bytes", 32, 8, 128)
    n = ival(o, "count", "count", 3, 1, 50)
    fmt = choice(o, "format", ("hex", "base64url", "base62"), "hex")
    prefix = text(o, "prefix", "", 40)
    if prefix and not re.fullmatch(r"[A-Za-z0-9_.\-]{1,40}", prefix):
        raise err("INVALID_OPTION", "The prefix can only use letters, numbers, underscore, dash and dot.")

    def one():
        if fmt == "hex":
            body = SYS.getrandbits(nbytes * 8).to_bytes(nbytes, "big").hex()
        elif fmt == "base64url":
            body = base64.urlsafe_b64encode(SYS.getrandbits(nbytes * 8).to_bytes(nbytes, "big")).decode().rstrip("=")
        else:
            a = ALPHABETS["alphanumeric"]
            body = "".join(SYS.choice(a) for _ in range(math.ceil(nbytes * 8 / math.log2(62))))
        return prefix + body
    keys = [one() for _ in range(n)]
    rows = [{"no": i + 1, "key": k} for i, k in enumerate(keys)]
    return report("api-key-secret-generator", {"answer": keys[0], "count": n, "format": fmt, "bits": nbytes * 8, "length": len(keys[0]), **rc.secure_info(),
                  "advice": "Store keys in a secret manager. Show a key only once and keep only a hash on the server.", "allValues": "\n".join(keys), "keys": rows}, limits)


@engine
def passphrase_generator(o, limits):
    words = ival(o, "words", "number of words", 7, 3, 12)
    n = ival(o, "count", "count", 5, 1, 50)
    sep = {"dash": "-", "space": " ", "dot": ".", "underscore": "_", "none": ""}[choice(o, "separator", ("dash", "space", "dot", "underscore", "none"), "dash")]
    cap = flag(o, "capitalize", False)
    num = flag(o, "add_number", False)
    out = []
    for _ in range(n):
        ws = [SYS.choice(WORDS) for _ in range(words)]
        if cap:
            ws = [w.capitalize() for w in ws]
        p = sep.join(ws)
        if num:
            p += (sep or "") + str(SYS.randrange(10, 100))
        out.append(p)
    bits = words * math.log2(len(WORDS)) + (math.log2(90) if num else 0)
    strength = "Very strong" if bits >= 80 else "Strong" if bits >= 60 else "Fair" if bits >= 40 else "Weak"
    rows = [{"no": i + 1, "passphrase": p} for i, p in enumerate(out)]
    return report("passphrase-generator", {"answer": out[0], "count": n, "words": words, "wordListSize": len(WORDS), "bits": round(bits, 1), "strength": strength,
                  **rc.secure_info(), "allValues": "\n".join(out), "passphrases": rows}, limits)


def _weak_pin(p: str) -> bool:
    d = [int(c) for c in p]
    return any(d[i + 1] - d[i] == d[i + 2] - d[i + 1] and d[i + 1] - d[i] in (-1, 0, 1) for i in range(len(d) - 2))


@engine
def pin_code_generator(o, limits):
    length = ival(o, "length", "PIN length", 6, 3, 12)
    n = ival(o, "count", "count", 5, 1, 100)
    avoid = flag(o, "avoid_patterns", True)

    def one():
        for _ in range(1000):
            p = "".join(SYS.choice("0123456789") for _ in range(length))
            if not (avoid and _weak_pin(p)):
                return p
        raise err("INVALID_RANGE", "Could not make a PIN with these settings.")
    pins = rc.unique_fill(one, n, True, "PINs")
    rows = [{"no": i + 1, "pin": p} for i, p in enumerate(pins)]
    return report("pin-code-generator", {"answer": pins[0], "count": n, "length": length, "avoidPatterns": avoid, "bits": rc.entropy_bits(10, length),
                  **rc.secure_info(), "advice": "A PIN is weak by nature. Always combine it with an attempt limit.", "allValues": "\n".join(pins), "pins": rows}, limits)


@engine
def mac_address_generator(o, limits):
    n = ival(o, "count", "count", 5, 1, rc.MAX_ITEMS)
    fmt = choice(o, "format", ("colon", "hyphen", "cisco", "plain"), "colon")
    upper = flag(o, "uppercase", True)
    admin = choice(o, "administration", ("local", "universal"), "local")
    cast = choice(o, "cast", ("unicast", "multicast"), "unicast")

    def one():
        b = bytearray(SYS.getrandbits(48).to_bytes(6, "big"))
        b[0] = (b[0] | 0x02) if admin == "local" else (b[0] & ~0x02)
        b[0] = (b[0] | 0x01) if cast == "multicast" else (b[0] & ~0x01)
        h = b.hex()
        s = {"colon": ":".join(h[i:i + 2] for i in range(0, 12, 2)), "hyphen": "-".join(h[i:i + 2] for i in range(0, 12, 2)),
             "cisco": ".".join(h[i:i + 4] for i in range(0, 12, 4)), "plain": h}[fmt]
        return s.upper() if upper else s
    macs = rc.unique_fill(one, n, True, "MAC addresses")
    rows = [{"no": i + 1, "mac": m} for i, m in enumerate(macs)]
    return report("mac-address-generator", {"answer": macs[0], "count": n, "administration": admin, "cast": cast, "format": fmt, **rc.secure_info(),
                  "note": "Locally administered unicast addresses never clash with real manufacturer addresses. Universal ones may clash with real devices." if admin == "universal" else "Locally administered unicast addresses are safe for labs and virtual machines.",
                  "allValues": "\n".join(macs), "addresses": rows}, limits)
