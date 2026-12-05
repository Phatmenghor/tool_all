"""Developer Tools - group 6: time, networking, numbers and HTTP reference data (8 tools). Reference tables are embedded: no lookups, no network."""
from __future__ import annotations

import ipaddress
import re
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from typing import Any
from urllib.parse import parse_qsl, quote, unquote_plus, urlsplit

from ..errors import ToolError
from ..options import Opts
from .dev_common import MAX_SMALL_CHARS, R, choice, devtool, dump_json, indent_option, lines_of, load_json, text_in

_EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)


# ----------------------------------------------------------------------------------------------------------------- timestamps
def _parse_offset(s: str) -> timezone:
    s = (s or "UTC").strip()
    if s.upper() in ("UTC", "Z", "GMT", ""):
        return timezone.utc
    m = re.fullmatch(r"(?:UTC|GMT)?\s*([+-])(\d{1,2})(?::?(\d{2}))?", s, re.I)
    if not m:
        raise ToolError("INVALID_OPTION", "The time zone must be UTC or an offset such as +07:00 or -05:30.")
    h, mi = int(m.group(2)), int(m.group(3) or 0)
    if h > 14 or mi > 59:
        raise ToolError("INVALID_OPTION", "The UTC offset must be between -14:00 and +14:00.")
    delta = timedelta(hours=h, minutes=mi)
    return timezone(delta if m.group(1) == "+" else -delta)


def _fmt_offset(tz: timezone) -> str:
    d = tz.utcoffset(None)
    secs = int(d.total_seconds())
    sign = "+" if secs >= 0 else "-"
    secs = abs(secs)
    return f"{sign}{secs // 3600:02d}:{secs % 3600 // 60:02d}"


@devtool
def unix_timestamp_converter(o: Opts) -> R:
    raw = text_in(o, max_len=200, label="a Unix timestamp or a date").strip()
    tz = _parse_offset(o.str("timezone", "UTC", max_len=20) or "UTC")
    unit = choice(o, "unit", ("auto", "s", "ms", "us", "ns"), "auto")
    kind = ""
    try:
        if raw.lower() == "now":
            dt, kind = datetime.now(timezone.utc), "current time"
        elif re.fullmatch(r"-?\d+(\.\d+)?", raw):
            num = float(raw) if "." in raw else int(raw)
            if unit == "auto":
                a = abs(num)
                unit = "s" if a < 1e11 else "ms" if a < 1e14 else "us" if a < 1e17 else "ns"
            micro = {"s": 1_000_000, "ms": 1_000, "us": 1, "ns": 0.001}[unit]
            dt = _EPOCH + timedelta(microseconds=round(num * micro))
            kind = f"Unix timestamp in {'seconds' if unit == 's' else 'milliseconds' if unit == 'ms' else 'microseconds' if unit == 'us' else 'nanoseconds'}"
        else:
            s = raw.strip().replace("Z", "+00:00").replace("z", "+00:00")
            s = re.sub(r"^(\d{4}-\d{2}-\d{2}) ", r"\1T", s)
            dt = datetime.fromisoformat(s)
            kind = "date and time"
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=tz)
                kind += f" (read as {'UTC' if tz == timezone.utc else 'UTC' + _fmt_offset(tz)} because no offset was given)"
            dt = dt.astimezone(timezone.utc)
    except (ValueError, OverflowError):
        raise ToolError("INVALID_TIMESTAMP", "Enter a Unix timestamp (like 1700000000 or 1700000000000), an ISO date (2026-01-31T08:30:00Z), 'YYYY-MM-DD HH:MM:SS' or 'now'.") from None
    if not (1 <= dt.year <= 9999):
        raise ToolError("INVALID_TIMESTAMP", "That date is outside the supported range (years 1-9999).")
    delta = dt - _EPOCH
    micros = delta.days * 86_400_000_000 + delta.seconds * 1_000_000 + delta.microseconds
    local = dt.astimezone(tz)
    out: dict[str, Any] = {
        "interpretedAs": kind, "unixSeconds": micros // 1_000_000 if micros >= 0 else -((-micros) // 1_000_000), "unixMilliseconds": micros // 1000,
        "unixMicroseconds": micros, "iso8601Utc": dt.strftime("%Y-%m-%dT%H:%M:%S") + (f".{dt.microsecond:06d}".rstrip("0") if dt.microsecond else "") + "Z",
        "rfc2822Utc": format_datetime(dt, usegmt=True), "dayOfWeek": dt.strftime("%A"), "dayOfYear": dt.timetuple().tm_yday, "isoWeek": dt.isocalendar()[1]}
    if tz != timezone.utc:
        out["timezone"] = "UTC" + _fmt_offset(tz)
        out["iso8601Local"] = local.isoformat(timespec="seconds")
        out["localDateTime"] = local.strftime("%Y-%m-%d %H:%M:%S")
    return R(dump_json(out) + "\n", "timestamp.json", {"unixSeconds": out["unixSeconds"]})


# ----------------------------------------------------------------------------------------------------------------- URL parser
_DEFAULT_PORTS = {"http": 80, "https": 443, "ftp": 21, "ssh": 22, "ws": 80, "wss": 443, "smtp": 25, "imap": 143, "ldap": 389, "postgres": 5432, "postgresql": 5432,
                  "mysql": 3306, "redis": 6379, "mongodb": 27017}


def _collect(pairs: list[tuple[str, str]]) -> dict:
    out: dict[str, Any] = {}
    for k, v in pairs:
        if k in out:
            out[k] = out[k] + [v] if isinstance(out[k], list) else [out[k], v]
        else:
            out[k] = v
    return out


@devtool
def url_parser(o: Opts) -> R:
    raw = text_in(o, max_len=8000, label="a URL").strip()
    if re.search(r"[\x00-\x1f\x7f]", raw):
        raise ToolError("INVALID_URL", "The URL contains control characters.")
    notes: list[str] = []
    url = raw
    if not re.match(r"^[A-Za-z][A-Za-z0-9+.\-]*:", raw) or re.match(r"^[A-Za-z0-9.\-]+:\d+(/|$)", raw):
        if raw.startswith("//"):
            url = "https:" + raw
        else:
            url = "https://" + raw
        notes.append("No scheme was found, so https:// was assumed.")
    try:
        sp = urlsplit(url)
        port = sp.port
        host = sp.hostname
    except ValueError as e:
        raise ToolError("INVALID_URL", f"This is not a valid URL: {str(e)[:100]}.") from None
    if not host and sp.scheme not in ("mailto", "tel", "data", "file", "javascript", "urn"):
        raise ToolError("INVALID_URL", "No host name was found in this URL.")
    pairs = parse_qsl(sp.query, keep_blank_values=True, max_num_fields=1000)
    ascii_host = unicode_host = None
    if host:
        try:
            ascii_host = host.encode("idna").decode("ascii") if not host.isascii() else host
            unicode_host = ascii_host.encode("ascii").decode("idna") if ascii_host.startswith("xn--") or ".xn--" in ascii_host else host
        except UnicodeError:
            ascii_host = unicode_host = host
    if sp.password:
        notes.append("This URL contains a password. Never share links that include credentials.")
    if sp.scheme in ("javascript", "data", "vbscript"):
        notes.append(f"The '{sp.scheme}:' scheme can run or embed code - treat this link as untrusted.")
    out = {
        "href": url, "scheme": sp.scheme, "username": sp.username, "password": "***" if sp.password else None, "host": sp.netloc.rsplit("@", 1)[-1], "hostname": host,
        "hostnameAscii": ascii_host if ascii_host != host else None, "hostnameUnicode": unicode_host if unicode_host != host else None, "port": port,
        "effectivePort": port or _DEFAULT_PORTS.get(sp.scheme), "origin": f"{sp.scheme}://{sp.netloc.rsplit('@', 1)[-1]}" if host else None, "path": sp.path,
        "pathSegments": [unquote_plus(x) for x in sp.path.split("/") if x], "query": sp.query, "queryParams": [{"key": k, "value": v} for k, v in pairs],
        "queryObject": _collect(pairs), "fragment": sp.fragment}
    if notes:
        out["notes"] = notes
    return R(dump_json({k: v for k, v in out.items() if v not in (None, "", [], {})} | {"scheme": sp.scheme, "path": sp.path}) + "\n", "url.json", {"host": host or ""})


# ----------------------------------------------------------------------------------------------------------------- query string <-> JSON
def _typed(v: str) -> Any:
    if v in ("true", "false"):
        return v == "true"
    if v == "null":
        return None
    if re.fullmatch(r"-?(0|[1-9]\d{0,14})", v):
        return int(v)
    if re.fullmatch(r"-?(0|[1-9]\d{0,14})\.\d{1,14}", v):
        return float(v)
    return v


def _set_nested(root: dict, key: str, value: Any, dup: str) -> None:
    m = re.fullmatch(r"([^\[\]]+)((?:\[[^\[\]]*\])*)", key)
    if not m or not m.group(2):
        _put(root, key, value, dup)
        return
    path = [m.group(1)] + re.findall(r"\[([^\[\]]*)\]", m.group(2))
    if len(path) > 10:
        raise ToolError("INPUT_TOO_LARGE", "A key is nested more than 10 levels deep.")
    cur: Any = root
    for i, p in enumerate(path):
        last = i == len(path) - 1
        nxt = None if last else path[i + 1]
        if isinstance(cur, list):
            if p == "":
                if last:
                    cur.append(value)
                else:
                    node: Any = [] if nxt == "" else {}
                    cur.append(node)
                    cur = node
                continue
            raise ToolError("INVALID_QUERY", "Mixed array and object keys cannot be combined.")
        if last:
            if p == "":
                raise ToolError("INVALID_QUERY", "A key cannot end with an empty [] outside an array.")
            _put(cur, p, value, dup)
        else:
            if p not in cur or not isinstance(cur[p], (dict, list)):
                cur[p] = [] if nxt == "" else {}
            cur = cur[p]
            if isinstance(cur, list) and nxt != "":
                raise ToolError("INVALID_QUERY", "Mixed array and object keys cannot be combined.")


def _put(d: dict, k: str, v: Any, dup: str) -> None:
    if k not in d:
        d[k] = v
    elif dup == "array":
        d[k] = d[k] + [v] if isinstance(d[k], list) else [d[k], v]
    elif dup == "last":
        d[k] = v


def _to_qs(obj: Any, prefix: str, out: list[str], style: str, depth: int = 0) -> None:
    if depth > 10:
        raise ToolError("INPUT_TOO_LARGE", "The JSON is nested too deeply.")
    enc = lambda s: quote(str(s), safe="")  # noqa: E731
    if isinstance(obj, dict):
        for k, v in obj.items():
            _to_qs(v, f"{prefix}[{k}]" if prefix and style == "brackets" else (f"{prefix}.{k}" if prefix else str(k)), out, style, depth + 1)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            _to_qs(v, f"{prefix}[]" if style == "brackets" else prefix, out, style, depth + 1)
    else:
        val = "" if obj is None else ("true" if obj is True else "false" if obj is False else str(obj))
        out.append(f"{enc(prefix) if '[' not in prefix else quote(prefix, safe='[]')}={enc(val)}")


@devtool
def query_string_to_json(o: Opts) -> R:
    text = text_in(o, max_len=200_000, label="a query string or URL").strip()
    if choice(o, "direction", ("qs-to-json", "json-to-qs"), "qs-to-json") == "json-to-qs":
        obj = load_json(text)
        if not isinstance(obj, dict):
            raise ToolError("INVALID_JSON", "A query string needs a JSON object ({ \"a\": 1 }).")
        out: list[str] = []
        _to_qs(obj, "", out, choice(o, "arrayStyle", ("repeat", "brackets"), "repeat"))
        return R("?" + "&".join(out) + "\n", "query.txt", {"parameters": len(out)})
    if "?" in text:
        text = text.split("?", 1)[1]
    text = text.split("#", 1)[0]
    text = text.lstrip("?&")
    try:
        pairs = parse_qsl(text, keep_blank_values=True, max_num_fields=1000)
    except ValueError:
        raise ToolError("INPUT_TOO_LARGE", "The query string has more than 1000 parameters.", 413) from None
    if not pairs:
        raise ToolError("INVALID_QUERY", "No key=value pairs were found.")
    dup = choice(o, "duplicates", ("array", "last", "first"), "array")
    typed = o.bool("parseValues", False)
    nested = o.bool("nested", False)
    result: dict[str, Any] = {}
    for k, v in pairs:
        val = _typed(v) if typed else v
        if nested:
            _set_nested(result, k, val, dup)
        else:
            _put(result, k, val, dup)
    return R(dump_json(result, indent_option(o)) + "\n", "query.json", {"parameters": len(pairs)})


# ----------------------------------------------------------------------------------------------------------------- subnet / CIDR
@devtool
def subnet_cidr_calculator(o: Opts) -> R:
    s = text_in(o, max_len=200, label="a CIDR block such as 192.168.1.0/24").strip()
    s = re.sub(r"\s*/\s*", "/", s)
    m = re.fullmatch(r"(\S+)\s+(\d{1,3}(?:\.\d{1,3}){3})", s)
    if m:
        try:
            mask = ipaddress.IPv4Address(m.group(2))
            host = ipaddress.IPv4Address(m.group(1))
            bits = bin(int(mask))[2:].zfill(32)
            if "01" in bits:
                raise ValueError
            s = f"{host}/{bits.count('1')}"
        except ValueError:
            raise ToolError("INVALID_CIDR", "The subnet mask is not valid (for example 255.255.255.0).") from None
    try:
        iface = ipaddress.ip_interface(s)
        net = iface.network
    except ValueError as e:
        raise ToolError("INVALID_CIDR", f"'{s[:60]}' is not a valid IP address with a prefix (for example 10.0.0.0/8 or 2001:db8::/32): {str(e)[:80]}.") from None
    v4 = net.version == 4
    total = net.num_addresses
    out: dict[str, Any] = {"version": net.version, "inputAddress": str(iface.ip), "network": str(net.network_address), "cidr": str(net), "prefixLength": net.prefixlen,
                           "netmask": str(net.netmask)}
    if v4:
        out["wildcardMask"] = str(net.hostmask)
        out["binaryNetmask"] = ".".join(bin(int(x))[2:].zfill(8) for x in str(net.netmask).split("."))
        out["broadcast"] = str(net.broadcast_address) if net.prefixlen < 31 else None
        if net.prefixlen <= 30:
            out["firstHost"], out["lastHost"], out["usableHosts"] = str(net.network_address + 1), str(net.broadcast_address - 1), total - 2
        elif net.prefixlen == 31:
            out["firstHost"], out["lastHost"], out["usableHosts"] = str(net.network_address), str(net.broadcast_address), 2
            out["note"] = "A /31 is a point-to-point link (RFC 3021): both addresses are usable."
        else:
            out["firstHost"] = out["lastHost"] = str(net.network_address)
            out["usableHosts"] = 1
            out["note"] = "A /32 is a single host."
        first = int(str(iface.ip).split(".")[0])
        out["ipClass"] = "A" if first < 128 else "B" if first < 192 else "C" if first < 224 else "D (multicast)" if first < 240 else "E (reserved)"
    else:
        out["compressed"] = net.compressed
        out["exploded"] = net.exploded
        out["firstAddress"], out["lastAddress"] = str(net.network_address), str(net.broadcast_address)
        out["usableHosts"] = str(total)
    out["totalAddresses"] = str(total) if total > 2**53 else total
    ip = iface.ip
    out["flags"] = {"private": ip.is_private, "loopback": ip.is_loopback, "linkLocal": ip.is_link_local, "multicast": ip.is_multicast, "global": ip.is_global}
    split = o.int("splitPrefix", None, 0, 128)
    if split:
        if split <= net.prefixlen or split > (32 if v4 else 128):
            raise ToolError("INVALID_OPTION", f"The split prefix must be larger than /{net.prefixlen} and at most /{32 if v4 else 128}.")
        if split - net.prefixlen > 10:
            raise ToolError("INVALID_OPTION", "That would create more than 1,024 subnets. Use a split prefix at most 10 bits larger.")
        subs = []
        for sub in net.subnets(new_prefix=split):
            e: dict[str, Any] = {"network": str(sub), "first": str(sub.network_address + (1 if v4 and split <= 30 else 0)), "last": str(sub.broadcast_address - (1 if v4 and split <= 30 else 0))}
            if v4 and split <= 30:
                e["broadcast"] = str(sub.broadcast_address)
            subs.append(e)
        out["subnets"] = {"count": len(subs), "list": subs}
    return R(dump_json(out) + "\n", "subnet.json", {"cidr": str(net)})


# ----------------------------------------------------------------------------------------------------------------- number base
_DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"


def _to_base(n: int, base: int) -> str:
    if n == 0:
        return "0"
    sign, n, out = ("-" if n < 0 else ""), abs(n), []
    while n:
        n, r = divmod(n, base)
        out.append(_DIGITS[r])
    return sign + "".join(reversed(out))


@devtool
def number_base_converter(o: Opts) -> R:
    raw = text_in(o, max_len=4000, label="a number").strip().replace("_", "").replace(" ", "")
    base_s = choice(o, "fromBase", ("auto", "2", "8", "10", "16", "32", "36"), "auto")
    neg = raw.startswith("-")
    body = raw.lstrip("+-")
    base = 10
    if base_s == "auto":
        pm = {"0x": 16, "0b": 2, "0o": 8}
        if body[:2].lower() in pm:
            base, body = pm[body[:2].lower()], body[2:]
        elif re.fullmatch(r"[0-9]+", body):
            base = 10
        elif re.fullmatch(r"[0-9a-fA-F]+", body):
            raise ToolError("INVALID_NUMBER", "Letters were found. Add a 0x prefix, or choose 'Hexadecimal' as the input base.")
    else:
        base = int(base_s)
        pm = {16: "0x", 2: "0b", 8: "0o"}
        if base in pm and body[:2].lower() == pm[base]:
            body = body[2:]
    if not body:
        raise ToolError("INVALID_NUMBER", "Enter a whole number.")
    if "." in body:
        raise ToolError("INVALID_NUMBER", "Only whole numbers (integers) are supported.")
    if len(body) > 2000:
        raise ToolError("INPUT_TOO_LARGE", "The number has more than 2,000 digits.", 413)
    if any(c.lower() not in _DIGITS[:base] for c in body):
        bad = next(c for c in body if c.lower() not in _DIGITS[:base])
        raise ToolError("INVALID_NUMBER", f"'{bad}' is not a valid digit in base {base}.")
    n = int(body, base) * (-1 if neg else 1)
    if abs(n).bit_length() > 6000:
        raise ToolError("INPUT_TOO_LARGE", "The number is too large (more than 6,000 bits).", 413)
    out: dict[str, Any] = {"inputBase": base, "decimal": str(n), "binary": _to_base(n, 2), "octal": _to_base(n, 8), "hexadecimal": _to_base(n, 16).upper(), "base32": _to_base(n, 32),
                           "base36": _to_base(n, 36)}
    b = _to_base(abs(n), 2)
    out["binaryGrouped"] = ("-" if n < 0 else "") + " ".join(b.zfill((len(b) + 3) // 4 * 4)[i:i + 4] for i in range(0, (len(b) + 3) // 4 * 4, 4))
    out["bitLength"] = abs(n).bit_length()
    custom = o.int("customBase", None, 2, 36)
    if custom:
        out[f"base{custom}"] = _to_base(n, custom)
    twos = {}
    for width in (8, 16, 32, 64):
        if -(1 << (width - 1)) <= n < (1 << width):
            twos[f"{width}-bit"] = format(n & ((1 << width) - 1), f"0{width}b") if n < 0 else None
    out["twosComplement"] = {k: v for k, v in twos.items() if v} or None
    if not out["twosComplement"]:
        del out["twosComplement"]
    return R(dump_json(out) + "\n", "number-bases.json", {"decimal": str(n)[:60]})


# ----------------------------------------------------------------------------------------------------------------- HTTP status codes
_STATUS = """100|Continue|The server received the request headers; the client should send the body.|RFC 9110
101|Switching Protocols|The server is switching to the protocol the client asked for (for example WebSocket).|RFC 9110
102|Processing|The server is still working on the request (WebDAV).|RFC 2518
103|Early Hints|Lets the browser start preloading resources while the final response is prepared.|RFC 8297
200|OK|The request succeeded.|RFC 9110
201|Created|The request succeeded and a new resource was created.|RFC 9110
202|Accepted|The request was accepted but is not finished yet.|RFC 9110
203|Non-Authoritative Information|The response was modified by a proxy.|RFC 9110
204|No Content|The request succeeded and there is nothing to send back.|RFC 9110
205|Reset Content|The client should reset the document view (for example clear a form).|RFC 9110
206|Partial Content|Only part of the resource is returned, as asked by a Range header.|RFC 9110
207|Multi-Status|Several separate results are reported in one response (WebDAV).|RFC 4918
208|Already Reported|Members were already listed in an earlier part of the response (WebDAV).|RFC 5842
226|IM Used|The server applied one or more instance manipulations to the resource.|RFC 3229
300|Multiple Choices|There are several possible responses for this request.|RFC 9110
301|Moved Permanently|The resource has a new permanent URL; update your links.|RFC 9110
302|Found|The resource is temporarily at another URL.|RFC 9110
303|See Other|Fetch the result from another URL using GET.|RFC 9110
304|Not Modified|The cached copy is still valid; no body is sent.|RFC 9110
305|Use Proxy|The resource must be accessed through a proxy (deprecated).|RFC 9110
307|Temporary Redirect|Repeat the same request, same method, at another URL.|RFC 9110
308|Permanent Redirect|The resource moved permanently; keep using the same method.|RFC 9110
400|Bad Request|The server could not understand the request because of malformed syntax or invalid data.|RFC 9110
401|Unauthorized|Authentication is required or has failed (really 'unauthenticated').|RFC 9110
402|Payment Required|Reserved for future use; some APIs use it for billing limits.|RFC 9110
403|Forbidden|You are known, but you are not allowed to do this.|RFC 9110
404|Not Found|The server can not find the requested resource.|RFC 9110
405|Method Not Allowed|The HTTP method is not supported for this URL.|RFC 9110
406|Not Acceptable|The server can not produce a response matching the Accept headers.|RFC 9110
407|Proxy Authentication Required|You must authenticate with the proxy first.|RFC 9110
408|Request Timeout|The server gave up waiting for the request.|RFC 9110
409|Conflict|The request conflicts with the current state of the resource (for example an edit conflict).|RFC 9110
410|Gone|The resource used to exist and was removed on purpose.|RFC 9110
411|Length Required|The request needs a Content-Length header.|RFC 9110
412|Precondition Failed|A condition in the request headers (such as If-Match) was not met.|RFC 9110
413|Content Too Large|The request body is larger than the server accepts.|RFC 9110
414|URI Too Long|The URL is longer than the server accepts.|RFC 9110
415|Unsupported Media Type|The request body format is not supported.|RFC 9110
416|Range Not Satisfiable|The requested byte range can not be served.|RFC 9110
417|Expectation Failed|The Expect request header could not be met.|RFC 9110
418|I'm a teapot|An April Fools' joke code: the server refuses to brew coffee because it is a teapot.|RFC 2324
421|Misdirected Request|The request was sent to a server that can not answer it.|RFC 9110
422|Unprocessable Content|The request is well-formed but its content is semantically invalid (common for validation errors).|RFC 9110
423|Locked|The resource is locked (WebDAV).|RFC 4918
424|Failed Dependency|The request failed because an earlier request failed (WebDAV).|RFC 4918
425|Too Early|The server is unwilling to risk processing a request that might be replayed.|RFC 8470
426|Upgrade Required|The client must switch to another protocol.|RFC 9110
428|Precondition Required|The server requires the request to be conditional.|RFC 6585
429|Too Many Requests|Rate limit exceeded; slow down and retry later (see Retry-After).|RFC 6585
431|Request Header Fields Too Large|The headers are too large.|RFC 6585
451|Unavailable For Legal Reasons|The resource is blocked for legal reasons.|RFC 7725
500|Internal Server Error|The server hit an unexpected problem.|RFC 9110
501|Not Implemented|The server does not support the requested functionality.|RFC 9110
502|Bad Gateway|A gateway or proxy got an invalid response from the upstream server.|RFC 9110
503|Service Unavailable|The server is overloaded or down for maintenance; try again later.|RFC 9110
504|Gateway Timeout|A gateway or proxy did not get a response from the upstream server in time.|RFC 9110
505|HTTP Version Not Supported|The HTTP version used in the request is not supported.|RFC 9110
506|Variant Also Negotiates|Content negotiation resulted in a circular reference.|RFC 2295
507|Insufficient Storage|The server can not store what is needed to finish the request (WebDAV).|RFC 4918
508|Loop Detected|The server found an infinite loop while processing (WebDAV).|RFC 5842
510|Not Extended|Further extensions to the request are required.|RFC 2774
511|Network Authentication Required|The client must authenticate to gain network access (captive portals).|RFC 6585"""
_CLASSES = {"1": "Informational", "2": "Success", "3": "Redirection", "4": "Client error", "5": "Server error"}


@devtool
def http_status_code_lookup(o: Opts) -> R:
    q = (o.str("input", "", max_len=200) or "").strip().lower()
    rows = [dict(zip(("code", "name", "description", "spec"), line.split("|"))) for line in _STATUS.split("\n")]
    for r in rows:
        r["code"] = int(r["code"])
        r["class"] = _CLASSES[str(r["code"])[0]]
    if q:
        m = re.fullmatch(r"([1-5])xx", q)
        if re.fullmatch(r"\d{3}", q):
            hit = [r for r in rows if r["code"] == int(q)]
        elif m:
            hit = [r for r in rows if str(r["code"]).startswith(m.group(1))]
        else:
            hit = [r for r in rows if q in r["name"].lower() or q in r["description"].lower() or q in r["class"].lower()]
        if not hit:
            raise ToolError("NOT_FOUND", f"No HTTP status code matches '{q[:40]}'. Try a code like 404, a class like 4xx, or a word like redirect.")
        rows = hit
    if choice(o, "format", ("json", "table"), "json") == "table":
        text = "| Code | Name | Class | Description |\n|---|---|---|---|\n" + "\n".join(f"| {r['code']} | {r['name']} | {r['class']} | {r['description']} |" for r in rows) + "\n"
        return R(text, "http-status-codes.md", {"matches": len(rows)})
    return R(dump_json(rows) + "\n", "http-status-codes.json", {"matches": len(rows)})


# ----------------------------------------------------------------------------------------------------------------- MIME types
_MIME = """text/plain|txt,text,log,conf|Plain text
text/html|html,htm|HTML document
text/css|css|Cascading Style Sheet
text/csv|csv|Comma-separated values
text/markdown|md,markdown|Markdown document
text/javascript|js,mjs|JavaScript source
text/calendar|ics|iCalendar event
text/xml|xml|XML (text)
text/yaml|yaml,yml|YAML document
application/json|json|JSON data
application/ld+json|jsonld|JSON-LD data
application/xml|xml|XML data
application/pdf|pdf|Portable Document Format
application/zip|zip|ZIP archive
application/gzip|gz|GZip archive
application/x-tar|tar|Tar archive
application/x-7z-compressed|7z|7-Zip archive
application/vnd.rar|rar|RAR archive
application/x-bzip2|bz2|BZip2 archive
application/octet-stream|bin,exe,dll|Arbitrary binary data
application/javascript|js|JavaScript (legacy type)
application/wasm|wasm|WebAssembly module
application/rtf|rtf|Rich Text Format
application/sql|sql|SQL script
application/graphql|graphql|GraphQL query
application/toml|toml|TOML configuration
application/x-sh|sh|Shell script
application/x-www-form-urlencoded||HTML form data (not a file type)
application/msword|doc|Microsoft Word (old)
application/vnd.openxmlformats-officedocument.wordprocessingml.document|docx|Microsoft Word
application/vnd.ms-excel|xls|Microsoft Excel (old)
application/vnd.openxmlformats-officedocument.spreadsheetml.sheet|xlsx|Microsoft Excel
application/vnd.ms-powerpoint|ppt|Microsoft PowerPoint (old)
application/vnd.openxmlformats-officedocument.presentationml.presentation|pptx|Microsoft PowerPoint
application/vnd.oasis.opendocument.text|odt|OpenDocument text
application/vnd.oasis.opendocument.spreadsheet|ods|OpenDocument spreadsheet
application/vnd.oasis.opendocument.presentation|odp|OpenDocument presentation
application/epub+zip|epub|EPUB e-book
application/vnd.android.package-archive|apk|Android package
application/java-archive|jar|Java archive
application/x-pem-file|pem|PEM certificate or key
application/pkcs12|p12,pfx|PKCS#12 bundle
application/x-x509-ca-cert|crt,cer|X.509 certificate
application/manifest+json|webmanifest|Web app manifest
application/x-ndjson|ndjson|Newline-delimited JSON
application/vnd.api+json||JSON:API document
application/problem+json||HTTP problem details (RFC 9457)
image/png|png|PNG image
image/jpeg|jpg,jpeg,jpe|JPEG image
image/gif|gif|GIF image
image/webp|webp|WebP image
image/avif|avif|AVIF image
image/heic|heic|HEIC image
image/svg+xml|svg|SVG vector image
image/bmp|bmp|Bitmap image
image/tiff|tif,tiff|TIFF image
image/x-icon|ico|Icon
image/vnd.microsoft.icon|ico|Icon (IANA)
audio/mpeg|mp3|MP3 audio
audio/wav|wav|WAV audio
audio/ogg|ogg,oga|Ogg audio
audio/flac|flac|FLAC audio
audio/aac|aac|AAC audio
audio/mp4|m4a|MPEG-4 audio
audio/webm|weba|WebM audio
video/mp4|mp4,m4v|MP4 video
video/webm|webm|WebM video
video/ogg|ogv|Ogg video
video/quicktime|mov|QuickTime video
video/x-msvideo|avi|AVI video
video/x-matroska|mkv|Matroska video
video/mpeg|mpeg,mpg|MPEG video
font/woff|woff|Web Open Font Format
font/woff2|woff2|Web Open Font Format 2
font/ttf|ttf|TrueType font
font/otf|otf|OpenType font
multipart/form-data||Multipart form upload (not a file type)
multipart/byteranges||Multiple byte ranges (not a file type)
message/rfc822|eml|E-mail message"""


@devtool
def mime_type_lookup(o: Opts) -> R:
    q = (o.str("input", "", max_len=200) or "").strip().lower()
    rows = []
    for line in _MIME.split("\n"):
        mime, exts, desc = line.split("|")
        rows.append({"mimeType": mime, "extensions": [f".{e}" for e in exts.split(",") if e], "category": mime.split("/")[0], "description": desc})
    if q:
        qe = q.lstrip(".")
        hit = [r for r in rows if q == r["mimeType"] or qe in (e[1:] for e in r["extensions"])]
        if not hit:
            hit = [r for r in rows if q in r["mimeType"] or q in r["description"].lower() or qe in {e[1:] for e in r["extensions"]}]
        if not hit:
            raise ToolError("NOT_FOUND", f"Nothing matches '{q[:40]}'. Try an extension like .png, a type like image/png, or a word like video.")
        rows = hit
    if choice(o, "format", ("json", "table"), "json") == "table":
        text = "| MIME type | Extensions | Description |\n|---|---|---|\n" + "\n".join(f"| {r['mimeType']} | {', '.join(r['extensions'])} | {r['description']} |" for r in rows) + "\n"
        return R(text, "mime-types.md", {"matches": len(rows)})
    return R(dump_json(rows) + "\n", "mime-types.json", {"matches": len(rows)})


# ----------------------------------------------------------------------------------------------------------------- user agent
_BOTS = [("Googlebot", r"Googlebot(?:-[A-Za-z]+)?/([\d.]+)"), ("Bingbot", r"bingbot/([\d.]+)"), ("DuckDuckBot", r"DuckDuckBot/([\d.]+)"), ("Baiduspider", r"Baiduspider/([\d.]+)"),
         ("YandexBot", r"YandexBot/([\d.]+)"), ("Applebot", r"Applebot/([\d.]+)"), ("Slurp", r"Slurp"), ("FacebookBot", r"facebookexternalhit/([\d.]+)"),
         ("Twitterbot", r"Twitterbot/([\d.]+)"), ("LinkedInBot", r"LinkedInBot/([\d.]+)"), ("AhrefsBot", r"AhrefsBot/([\d.]+)"), ("SemrushBot", r"SemrushBot/([\d.]+)"),
         ("GPTBot", r"GPTBot/([\d.]+)"), ("ClaudeBot", r"ClaudeBot/([\d.]+)"), ("curl", r"^curl/([\d.]+)"), ("Wget", r"^Wget/([\d.]+)"),
         ("python-requests", r"python-requests/([\d.]+)"), ("Go-http-client", r"Go-http-client/([\d.]+)"), ("PostmanRuntime", r"PostmanRuntime/([\d.]+)"),
         ("HTTPie", r"HTTPie/([\d.]+)"), ("Java", r"^Java/([\d._]+)"), ("axios", r"^axios/([\d.]+)"), ("node-fetch", r"^node-fetch/([\d.]+)"), ("okhttp", r"^okhttp/([\d.]+)")]
_BROWSERS = [("Edge", r"(?:Edg|EdgA|EdgiOS)/([\d.]+)"), ("Edge (legacy)", r"Edge/([\d.]+)"), ("Opera", r"(?:OPR|OPiOS)/([\d.]+)"), ("Opera", r"Opera/([\d.]+)"),
             ("Samsung Internet", r"SamsungBrowser/([\d.]+)"), ("UC Browser", r"UCBrowser/([\d.]+)"), ("Vivaldi", r"Vivaldi/([\d.]+)"), ("Firefox", r"(?:Firefox|FxiOS)/([\d.]+)"),
             ("Chrome", r"(?:Chrome|CriOS)/([\d.]+)"), ("Internet Explorer", r"MSIE ([\d.]+)"), ("Internet Explorer", r"Trident/.*?rv:([\d.]+)"), ("Safari", r"Version/([\d.]+).*Safari/")]
_WIN = {"10.0": "Windows 10 / 11", "6.3": "Windows 8.1", "6.2": "Windows 8", "6.1": "Windows 7", "6.0": "Windows Vista", "5.1": "Windows XP", "5.2": "Windows XP x64"}


def _ver(v: str | None) -> str | None:
    return v.replace("_", ".") if v else None


@devtool
def user_agent_parser(o: Opts) -> R:
    ua = text_in(o, max_len=2000, label="a User-Agent string").strip().strip('"')
    bot = next(({"name": n, "version": m.group(1) if m.groups() else None} for n, p in _BOTS if (m := re.search(p, ua))), None)
    browser = None
    for n, p in _BROWSERS:
        m = re.search(p, ua)
        if m:
            browser = {"name": n, "version": m.group(1), "major": m.group(1).split(".")[0]}
            break
    if bot and not browser:
        browser = {"name": bot["name"], "version": bot["version"], "major": (bot["version"] or "").split(".")[0] or None}
    if re.search(r"Edge/", ua):
        engine = {"name": "EdgeHTML"}
    elif "Trident/" in ua or "MSIE" in ua:
        engine = {"name": "Trident"}
    elif re.search(r"Gecko/\d", ua) and "like Gecko" not in ua.split("Gecko/")[0][-6:]:
        engine = {"name": "Gecko"}
    elif re.search(r"Chrome/|CriOS/|EdgA?/|OPR/|SamsungBrowser/", ua):
        engine = {"name": "Blink" if not re.search(r"CriOS|FxiOS|EdgiOS", ua) else "WebKit"}
    elif "AppleWebKit/" in ua:
        engine = {"name": "WebKit"}
    else:
        engine = None
    if engine:
        m = re.search({"Gecko": r"rv:([\d.]+)", "Trident": r"Trident/([\d.]+)", "EdgeHTML": r"Edge/([\d.]+)"}.get(engine["name"], r"(?:Chrome|AppleWebKit)/([\d.]+)"), ua)
        engine["version"] = m.group(1) if m else None
    osn = osv = None
    if m := re.search(r"Windows NT ([\d.]+)", ua):
        osn, osv = "Windows", _WIN.get(m.group(1), m.group(1))
    elif m := re.search(r"Windows Phone (?:OS )?([\d.]+)", ua):
        osn, osv = "Windows Phone", m.group(1)
    elif m := re.search(r"(?:iPhone|CPU) OS ([\d_]+)", ua):
        osn, osv = "iOS", _ver(m.group(1))
    elif "iPad" in ua:
        osn, osv = "iPadOS", None
    elif m := re.search(r"Android ([\d.]+)", ua):
        osn, osv = "Android", m.group(1)
    elif "Android" in ua:
        osn = "Android"
    elif m := re.search(r"Mac OS X ([\d_.]+)", ua):
        osn, osv = "macOS", _ver(m.group(1))
    elif "CrOS" in ua:
        osn = "Chrome OS"
    elif re.search(r"Ubuntu|Fedora|Debian|SUSE|Arch", ua):
        osn = "Linux (" + re.search(r"Ubuntu|Fedora|Debian|SUSE|Arch", ua).group(0) + ")"
    elif "Linux" in ua or "X11" in ua:
        osn = "Linux"
    model = None
    if m := re.search(r"Android [\d.]+; ([^;)]+?)(?: Build/[^;)]*)?[;)]", ua):
        model = m.group(1).strip()
        if model.lower() in ("mobile", "k", "linux", "u"):
            model = None
    elif "iPhone" in ua:
        model = "iPhone"
    elif "iPad" in ua:
        model = "iPad"
    if bot:
        dtype = "bot"
    elif "iPad" in ua or "Tablet" in ua or ("Android" in ua and "Mobile" not in ua):
        dtype = "tablet"
    elif re.search(r"Mobile|iPhone|iPod|Windows Phone|Opera Mini", ua):
        dtype = "mobile"
    elif re.search(r"SmartTV|Smart-TV|Tizen|HbbTV|AppleTV|Roku|BRAVIA", ua):
        dtype = "tv"
    elif osn or browser:
        dtype = "desktop"
    else:
        dtype = "unknown"
    arch = "arm64" if re.search(r"arm64|aarch64|ARM64", ua) else "x64" if re.search(r"x86_64|x64|Win64|WOW64|amd64|AMD64", ua) else "x86" if re.search(r"i[3-6]86|x86", ua) else None
    notes = []
    if osn == "macOS" and osv and osv.startswith("10.15"):
        notes.append("Browsers freeze the macOS version at 10.15.7 in the User-Agent, so newer macOS versions look like 10.15.")
    if browser and browser["name"] == "Chrome" and re.search(r"Chrome/\d+\.0\.0\.0", ua):
        notes.append("Chrome reduces its version to MAJOR.0.0.0 in the User-Agent (UA reduction).")
    out = {"userAgent": ua, "isBot": bool(bot), "browser": browser, "engine": engine, "os": {"name": osn, "version": osv} if osn else None,
           "device": {"type": dtype, "model": model}, "architecture": arch, "notes": notes or None}
    if not browser and not osn and not bot:
        out["warning"] = "This User-Agent was not recognised."
    return R(dump_json({k: v for k, v in out.items() if v is not None}) + "\n", "user-agent.json", {"browser": (browser or {}).get("name"), "device": dtype})
