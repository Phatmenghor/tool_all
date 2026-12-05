"""Developer Tools - group 2: encoding, decoding and escaping (12 tools)."""
from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import html
import json
import re
import time
from datetime import datetime, timezone
from html.entities import codepoint2name
from urllib.parse import quote, quote_plus, unquote, unquote_plus

from ..errors import ToolError
from ..options import Opts
from .dev_common import MAX_SMALL_CHARS, R, choice, devtool, dump_json, load_json, text_in


# ----------------------------------------------------------------------------------------------------------------- Base64
@devtool
def base64_encoder(o: Opts) -> R:
    raw = text_in(o, label="some text").encode("utf-8")
    enc = base64.urlsafe_b64encode(raw) if o.bool("urlSafe", False) else base64.b64encode(raw)
    s = enc.decode("ascii")
    if not o.bool("padding", True):
        s = s.rstrip("=")
    wrap = choice(o, "lineWrap", ("none", "64", "76"), "none")
    if wrap != "none":
        n = int(wrap)
        s = "\n".join(s[i:i + n] for i in range(0, len(s), n))
    return R(s + "\n", "encoded.txt", {"inputBytes": len(raw), "outputChars": len(s)})


_B64_CHARS = re.compile(r"[A-Za-z0-9+/_\-]*={0,2}")


def decode_base64(text: str) -> bytes:
    s = text.strip()
    m = re.match(r"^data:[^,;]*(;[^,]*)?,", s, re.I)
    if m:
        s = s[m.end():]
    s = re.sub(r"\s+", "", s)
    if not s:
        raise ToolError("MISSING_OPTION", "Paste some Base64 first.")
    if not _B64_CHARS.fullmatch(s):
        bad = next((c for c in s if not re.match(r"[A-Za-z0-9+/_=\-]", c)), "?")
        raise ToolError("INVALID_BASE64", f"This is not valid Base64: unexpected character {bad!r}.")
    core = s.rstrip("=")
    if "=" in core:
        raise ToolError("INVALID_BASE64", "This is not valid Base64: '=' padding can only appear at the end.")
    if len(core) % 4 == 1:
        raise ToolError("INVALID_BASE64", "This is not valid Base64: the length is not possible for Base64 data (some characters are missing).")
    core = core.replace("-", "+").replace("_", "/") + "=" * (-len(core) % 4)
    try:
        return base64.b64decode(core, validate=True)
    except (binascii.Error, ValueError):
        raise ToolError("INVALID_BASE64", "This is not valid Base64.") from None


@devtool
def base64_decoder(o: Opts) -> R:
    raw = decode_base64(text_in(o, label="some Base64"))
    if choice(o, "output", ("text", "hex"), "text") == "hex":
        return R(raw.hex(" ") + "\n", "decoded.txt", {"bytes": len(raw)})
    try:
        txt = raw.decode(choice(o, "charset", ("utf-8", "latin-1"), "utf-8"))
    except UnicodeDecodeError:
        raise ToolError("NOT_TEXT", f"The decoded data ({len(raw)} bytes) is not valid text. Choose 'Hex' output to see the bytes.") from None
    return R(txt, "decoded.txt", {"bytes": len(raw)})


# ----------------------------------------------------------------------------------------------------------------- URL
@devtool
def url_encoder(o: Opts) -> R:
    text = text_in(o, label="some text")
    mode = choice(o, "mode", ("component", "uri", "form"), "component")
    if mode == "component":
        out = quote(text, safe="!*'()~")           # same characters JavaScript's encodeURIComponent leaves alone
    elif mode == "uri":
        out = quote(text, safe="!*'()~;/?:@&=+$,#[]")  # encodeURI: keeps the URL structure
    else:
        out = quote_plus(text, safe="~")              # application/x-www-form-urlencoded: space -> +
    return R(out + "\n", "encoded.txt")


_BAD_PCT = re.compile(r"%(?![0-9A-Fa-f]{2})")


@devtool
def url_decoder(o: Opts) -> R:
    text = text_in(o, label="some URL-encoded text").strip("\r\n")
    m = _BAD_PCT.search(text)
    if m:
        raise ToolError("INVALID_URL_ENCODING", f"Malformed percent-encoding at position {m.start() + 1}: '%' must be followed by two hex digits.")
    fn = unquote_plus if choice(o, "mode", ("component", "form"), "component") == "form" else unquote
    out = fn(text, errors="strict") if _valid_utf8_pct(text) else None
    if out is None:
        raise ToolError("INVALID_URL_ENCODING", "The percent-encoded bytes are not valid UTF-8 text.")
    return R(out + "\n", "decoded.txt")


def _valid_utf8_pct(text: str) -> bool:
    try:
        unquote(text, errors="strict")
        return True
    except UnicodeDecodeError:
        return False


# ----------------------------------------------------------------------------------------------------------------- HTML entities
@devtool
def html_entity_encoder(o: Opts) -> R:
    text = text_in(o, label="some text")
    mode = choice(o, "mode", ("special", "non-ascii", "all"), "special")
    fmt = choice(o, "format", ("named", "decimal", "hex"), "named")
    if mode == "special":
        return R(html.escape(text, quote=True), "encoded.txt")

    def numeric(cp: int) -> str:
        return f"&#x{cp:X};" if fmt == "hex" else f"&#{cp};"

    out = []
    for ch in text:
        cp = ord(ch)
        if ch in "&<>\"'":
            out.append({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[ch] if fmt == "named" else numeric(cp))
        elif cp > 127 or (mode == "all" and ch not in "\n\r\t"):
            out.append(f"&{codepoint2name[cp]};" if fmt == "named" and cp in codepoint2name else numeric(cp))
        else:
            out.append(ch)
    return R("".join(out), "encoded.txt")


@devtool
def html_entity_decoder(o: Opts) -> R:
    text = text_in(o, label="some text with HTML entities")
    return R(html.unescape(text), "decoded.txt")


# ----------------------------------------------------------------------------------------------------------------- JWT
def _b64u_decode(part: str, what: str) -> bytes:
    if not re.fullmatch(r"[A-Za-z0-9_\-]*", part):
        raise ToolError("INVALID_JWT", f"The {what} is not valid Base64URL.")
    try:
        return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))
    except (binascii.Error, ValueError):
        raise ToolError("INVALID_JWT", f"The {what} is not valid Base64URL.") from None


def _b64u(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


_HS = {"HS256": hashlib.sha256, "HS384": hashlib.sha384, "HS512": hashlib.sha512}


def _ts(v) -> dict | None:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    try:
        return {"value": v, "utc": datetime.fromtimestamp(v, timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")}
    except (OverflowError, OSError, ValueError):
        return {"value": v, "utc": None}


@devtool
def jwt_decoder(o: Opts) -> R:
    token = text_in(o, max_len=MAX_SMALL_CHARS * 5, label="a JWT").strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
    parts = token.split(".")
    if len(parts) not in (2, 3) or not parts[0] or not parts[1]:
        raise ToolError("INVALID_JWT", "A JWT has three parts separated by dots (header.payload.signature).")
    try:
        header = json.loads(_b64u_decode(parts[0], "header").decode("utf-8"))
        payload_raw = _b64u_decode(parts[1], "payload").decode("utf-8")
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise ToolError("INVALID_JWT", "The header is not valid JSON.") from None
    try:
        payload = json.loads(payload_raw)
    except json.JSONDecodeError:
        payload = {"_raw": payload_raw}
        payload_note = "The payload is not JSON; the raw text is shown."
    else:
        payload_note = None
    if not isinstance(header, dict):
        raise ToolError("INVALID_JWT", "The header must be a JSON object.")
    alg = str(header.get("alg", ""))
    secret = o.str("secret", None, max_len=10_000)
    sig = {"present": len(parts) == 3 and bool(parts[2]), "algorithm": alg or None, "verified": None}
    warnings: list[str] = []
    if payload_note:
        warnings.append(payload_note)
    if alg.lower() == "none":
        warnings.append("The token uses alg 'none': it is unsigned and must never be trusted.")
    if secret:
        if alg in _HS and sig["present"]:
            want = hmac.new(secret.encode("utf-8"), f"{parts[0]}.{parts[1]}".encode("ascii"), _HS[alg]).digest()
            got = _b64u_decode(parts[2], "signature")
            sig["verified"] = hmac.compare_digest(want, got)
            sig["note"] = f"Checked with the secret you provided using {alg}."
        else:
            sig["note"] = "A secret was given but this token cannot be verified here (only HS256, HS384 and HS512 with a signature are supported)."
    else:
        sig["note"] = "Not verified: no secret was provided. The header and payload were only decoded - anyone can read or forge them."
    notice = ("Signature VERIFIED with the secret you provided." if sig["verified"] is True else
              "Signature check FAILED: the signature does not match this secret." if sig["verified"] is False else
              "Decoded only: this tool reads the header and payload. The signature has NOT been verified.")
    claims: dict = {}
    if isinstance(payload, dict):
        for k in ("iat", "nbf", "exp"):
            t = _ts(payload.get(k))
            if t:
                claims[k] = t
        if o.bool("checkTime", True):
            now = time.time()
            if "exp" in claims:
                claims["exp"]["expired"] = now >= payload["exp"]
                if claims["exp"]["expired"]:
                    warnings.append("The token has expired (exp is in the past).")
            if "nbf" in claims:
                claims["nbf"]["active"] = now >= payload["nbf"]
                if not claims["nbf"]["active"]:
                    warnings.append("The token is not valid yet (nbf is in the future).")
    report = {"notice": notice, "header": header, "payload": payload, "signature": sig, "claims": claims, "warnings": warnings}
    return R(dump_json(report) + "\n", "jwt-decoded.json", {"verified": sig["verified"], "algorithm": alg})


@devtool
def jwt_generator(o: Opts) -> R:
    payload = load_json(text_in(o, "payload", label="a JSON payload"), "payload")
    if not isinstance(payload, dict):
        raise ToolError("INVALID_JSON", "The payload must be a JSON object, for example {\"sub\": \"123\"}.")
    secret = o.str("secret", None, required=True, max_len=10_000) or ""
    alg = choice(o, "algorithm", tuple(_HS), "HS256")
    now = int(time.time())
    if o.bool("issuedAt", True) and "iat" not in payload:
        payload["iat"] = now
    mins = o.num("expiresInMinutes", None, 1, 60 * 24 * 3650)
    if mins and "exp" not in payload:
        payload["exp"] = now + int(mins * 60)
    header = {"alg": alg, "typ": "JWT"}
    signing = _b64u(dump_json(header, None).encode()) + "." + _b64u(dump_json(payload, None).encode())
    sig = hmac.new(secret.encode("utf-8"), signing.encode("ascii"), _HS[alg]).digest()
    meta = {"algorithm": alg}
    if len(secret) < 32:
        meta["warning"] = "Secret is shorter than 32 characters - use a long random secret in real systems."
    return R(signing + "." + _b64u(sig) + "\n", "jwt.txt", meta)


# ----------------------------------------------------------------------------------------------------------------- Unicode escapes
def _escape_char(cp: int, fmt: str) -> str:
    if fmt == "es6":
        return f"\\u{{{cp:X}}}"
    if fmt == "python":
        return f"\\u{cp:04X}" if cp <= 0xFFFF else f"\\U{cp:08X}"
    if fmt == "u+":
        return f"U+{cp:04X}"
    if fmt == "html":
        return f"&#x{cp:X};"
    if cp > 0xFFFF:                                   # js / json: UTF-16 surrogate pair
        v = cp - 0x10000
        return f"\\u{0xD800 + (v >> 10):04X}\\u{0xDC00 + (v & 0x3FF):04X}"
    return f"\\u{cp:04X}"


_UNESC = re.compile(r"\\u\{([0-9A-Fa-f]{1,6})\}|\\U([0-9A-Fa-f]{8})|\\u([0-9A-Fa-f]{4})|\\x([0-9A-Fa-f]{2})|U\+([0-9A-Fa-f]{4,6})|&#[xX]([0-9A-Fa-f]{1,6});|&#(\d{1,7});")


@devtool
def unicode_escape_converter(o: Opts) -> R:
    text = text_in(o, label="some text")
    if choice(o, "direction", ("escape", "unescape"), "escape") == "escape":
        fmt = choice(o, "format", ("js", "es6", "python", "u+", "html"), "js")
        only = o.bool("onlyNonAscii", True)
        if fmt == "u+":  # code-point list: every character, space separated
            res = " ".join(f"U+{ord(c):04X}" for c in text if c not in "\r\n")
        else:
            res = "".join(ch if (only and 32 <= ord(ch) < 127) or ch in "\n\r\t" else _escape_char(ord(ch), fmt) for ch in text)
        return R(res + ("\n" if not res.endswith("\n") else ""), "escaped.txt")

    def sub(m: re.Match) -> str:
        hexv = next((g for g in m.groups()[:6] if g), None)
        if m.group(7) is not None:
            cp = int(m.group(7))
        else:
            cp = int(hexv, 16)
        if cp > 0x10FFFF:
            raise ToolError("INVALID_ESCAPE", f"Code point {cp:#X} is beyond U+10FFFF.")
        return chr(cp)

    s = _UNESC.sub(sub, text)
    try:
        s = s.encode("utf-16", "surrogatepass").decode("utf-16")  # join valid \uD83D\uDE00 pairs
    except UnicodeDecodeError:
        raise ToolError("INVALID_ESCAPE", "The text has a lone surrogate (\\uD800-\\uDFFF without its partner).") from None
    return R(s, "unescaped.txt")


# ----------------------------------------------------------------------------------------------------------------- hex / binary
_HEX_SEPS = {"space": " ", "none": "", "colon": ":", "comma": ","}


@devtool
def hex_text_converter(o: Opts) -> R:
    text = text_in(o, label="some text or hex")
    if choice(o, "direction", ("text-to-hex", "hex-to-text"), "text-to-hex") == "text-to-hex":
        raw = text.encode("utf-8")
        up = o.bool("uppercase", False)
        digits = [f"{b:02X}" if up else f"{b:02x}" for b in raw]
        sep = choice(o, "separator", ("space", "none", "colon", "comma", "0x"), "space")
        out = " ".join("0x" + d for d in digits) if sep == "0x" else _HEX_SEPS[sep].join(digits)
        return R(out + "\n", "hex.txt", {"bytes": len(raw)})
    cleaned = re.sub(r"0[xX]|\\x|[\s:,;\-]", "", text)
    if not cleaned or not re.fullmatch(r"[0-9A-Fa-f]+", cleaned):
        raise ToolError("INVALID_HEX", "This is not valid hex: use only 0-9 and A-F (spaces, colons, commas and 0x are fine).")
    if len(cleaned) % 2:
        raise ToolError("INVALID_HEX", "The hex has an odd number of digits - every byte needs two.")
    try:
        return R(bytes.fromhex(cleaned).decode("utf-8"), "text.txt", {"bytes": len(cleaned) // 2})
    except UnicodeDecodeError:
        raise ToolError("NOT_TEXT", "These bytes are not valid UTF-8 text.") from None


@devtool
def binary_text_converter(o: Opts) -> R:
    text = text_in(o, label="some text or binary")
    if choice(o, "direction", ("text-to-binary", "binary-to-text"), "text-to-binary") == "text-to-binary":
        raw = text.encode("utf-8")
        sep = " " if choice(o, "separator", ("space", "none"), "space") == "space" else ""
        return R(sep.join(f"{b:08b}" for b in raw) + "\n", "binary.txt", {"bytes": len(raw)})
    cleaned = re.sub(r"\s+", "", text)
    if not cleaned or not re.fullmatch(r"[01]+", cleaned):
        raise ToolError("INVALID_BINARY", "This is not valid binary: use only 0 and 1 (spaces between bytes are fine).")
    if len(cleaned) % 8:
        raise ToolError("INVALID_BINARY", f"The binary has {len(cleaned)} digits - it must be a multiple of 8 (one byte = 8 bits).")
    raw = bytes(int(cleaned[i:i + 8], 2) for i in range(0, len(cleaned), 8))
    try:
        return R(raw.decode("utf-8"), "text.txt", {"bytes": len(raw)})
    except UnicodeDecodeError:
        raise ToolError("NOT_TEXT", "These bytes are not valid UTF-8 text.") from None


# ----------------------------------------------------------------------------------------------------------------- JSON string escaping
@devtool
def json_escape_unescape(o: Opts) -> R:
    text = text_in(o, label="some text")
    if choice(o, "direction", ("escape", "unescape"), "escape") == "escape":
        s = json.dumps(text, ensure_ascii=o.bool("asciiOnly", False))
        if not o.bool("wrapQuotes", False):
            s = s[1:-1]
        return R(s + "\n", "escaped.txt")
    s = text.strip("\r\n")
    s = s.replace("\r\n", "\\n").replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t")
    if not (len(s) >= 2 and s[0] == '"' and s[-1] == '"'):
        s = '"' + s + '"'
    try:
        v = json.loads(s)
    except json.JSONDecodeError as e:
        raise ToolError("INVALID_ESCAPE", f"Could not unescape: {e.msg} (position {e.pos}). Quotes inside the text must be written as \\\".") from None
    return R(v, "unescaped.txt")
