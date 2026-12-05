"""Developer Tools - group 4: regex, diff, code and text utilities (12 tools)."""
from __future__ import annotations

import csv
import difflib
import io
import random
import re
import shlex
import unicodedata
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any

import regex as rx

from ..errors import ToolError
from ..options import Opts
from .dev_common import (MAX_INPUT_CHARS, MAX_SMALL_CHARS, R, choice, devtool, dump_json, lines_of, load_json, redos_suspicious, text_in)

# ----------------------------------------------------------------------------------------------------------------- regex tester
MAX_PATTERN = 1000
MAX_SUBJECT = 200_000
REGEX_TIMEOUT_S = 2.0


@devtool
def regex_tester(o: Opts) -> R:
    pattern = o.str("pattern", None, required=True, max_len=MAX_PATTERN + 1) or ""
    if len(pattern) > MAX_PATTERN:
        raise ToolError("PATTERN_TOO_LONG", f"The pattern is longer than {MAX_PATTERN} characters.")
    subject = o.str("input", "", max_len=MAX_SUBJECT) or ""
    flags = 0
    flags |= rx.IGNORECASE if o.bool("ignoreCase", False) else 0
    flags |= rx.MULTILINE if o.bool("multiline", True) else 0
    flags |= rx.DOTALL if o.bool("dotAll", False) else 0
    max_matches = o.int("maxMatches", 500, 1, 5000) or 500
    warnings: list[str] = []
    if redos_suspicious(pattern):
        warnings.append("This pattern has a quantified group that contains its own quantifier, which can be extremely slow on some inputs (catastrophic backtracking). It was run with a strict time limit.")
    try:
        comp = rx.compile(pattern, flags | rx.VERSION0)
    except rx.error as e:
        pos = getattr(e, "pos", None)
        raise ToolError("INVALID_REGEX", f"Invalid regular expression: {getattr(e, 'msg', str(e))}" + (f" (at position {pos})" if pos is not None else "") + ".") from None
    except (RecursionError, OverflowError, ValueError):
        raise ToolError("INVALID_REGEX", "This regular expression is too complex to compile.") from None
    if comp.groups > 50:
        raise ToolError("PATTERN_TOO_COMPLEX", "The pattern has more than 50 capture groups.")
    matches, total = [], 0
    try:
        for m in comp.finditer(subject, timeout=REGEX_TIMEOUT_S):
            total += 1
            if len(matches) < max_matches:
                matches.append({"index": m.start(), "end": m.end(), "match": m.group(0), "groups": list(m.groups()) if comp.groups else [],
                                "named": m.groupdict() if comp.groupindex else {}})
            if total >= 50_000:
                warnings.append("Stopped counting after 50,000 matches.")
                break
        replaced = None
        repl = o.str("replacement", None, max_len=5000)
        if repl is not None:
            try:
                replaced = comp.sub(repl, subject, timeout=REGEX_TIMEOUT_S)[:MAX_SUBJECT * 2]
            except (rx.error, IndexError):
                raise ToolError("INVALID_REPLACEMENT", "The replacement text refers to a group that does not exist (use \\1, \\g<name>).") from None
    except TimeoutError:
        raise ToolError("REGEX_TIMEOUT", "The pattern took too long on this text (more than 2 seconds) and was stopped. It may cause catastrophic backtracking - simplify it.", 422) from None
    report: dict[str, Any] = {"valid": True, "pattern": pattern, "flags": [n for n, f in (("i", rx.IGNORECASE), ("m", rx.MULTILINE), ("s", rx.DOTALL)) if flags & f],
                              "matchCount": total, "matches": matches}
    if total > len(matches):
        report["note"] = f"Showing the first {len(matches)} of {total} matches."
    if replaced is not None:
        report["replaced"] = replaced
    if warnings:
        report["warnings"] = warnings
    return R(dump_json(report) + "\n", "regex-result.json", {"matches": total})


# ----------------------------------------------------------------------------------------------------------------- diffs
MAX_DIFF_LINES = 10_000


def _key(line: str, ws: bool, case: bool) -> str:
    if ws:
        line = " ".join(line.split())
    return line.lower() if case else line


@devtool
def text_diff_checker(o: Opts) -> R:
    a = text_in(o, "original", required=False, label="the original text")
    b = text_in(o, "modified", required=False, label="the changed text")
    if not a.strip() and not b.strip():
        raise ToolError("MISSING_OPTION", "Paste the original and the changed text.")
    la, lb = lines_of(a), lines_of(b)
    if len(la) > MAX_DIFF_LINES or len(lb) > MAX_DIFF_LINES:
        raise ToolError("INPUT_TOO_LARGE", f"Each text can have at most {MAX_DIFF_LINES:,} lines.", 413)
    ws, case = o.bool("ignoreWhitespace", False), o.bool("ignoreCase", False)
    ctx = o.int("contextLines", 3, 0, 50) or 0
    sm = difflib.SequenceMatcher(None, [_key(x, ws, case) for x in la], [_key(x, ws, case) for x in lb], autojunk=len(la) + len(lb) > 4000)
    out = ["--- original", "+++ modified"]
    added = removed = 0
    for group in sm.get_grouped_opcodes(ctx):
        i1, i2, j1, j2 = group[0][1], group[-1][2], group[0][3], group[-1][4]
        out.append(f"@@ -{i1 + 1},{i2 - i1} +{j1 + 1},{j2 - j1} @@")
        for tag, a1, a2, b1, b2 in group:
            if tag == "equal":
                out.extend(" " + x for x in la[a1:a2])
                continue
            if tag in ("replace", "delete"):
                out.extend("-" + x for x in la[a1:a2])
                removed += a2 - a1
            if tag in ("replace", "insert"):
                out.extend("+" + x for x in lb[b1:b2])
                added += b2 - b1
    if added == 0 and removed == 0:
        return R("No differences found.\n", "diff.diff", {"identical": True, "added": 0, "removed": 0})
    return R("\n".join(out) + "\n", "diff.diff", {"identical": False, "added": added, "removed": removed})


def _kind(v: Any) -> str:
    return "bool" if isinstance(v, bool) else "number" if isinstance(v, (int, float)) else "string" if isinstance(v, str) else "array" if isinstance(v, list) else "object" if isinstance(v, dict) else "null"


def _path(base: str, key: Any) -> str:
    if isinstance(key, int):
        return f"{base}[{key}]"
    return f"{base}.{key}" if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key) else f"{base}[{dump_json(key, None)}]"


def _diff(a: Any, b: Any, path: str, out: list, unordered: bool, depth: int = 0) -> None:
    if len(out) >= 2000:
        return
    if depth > 100:
        raise ToolError("INPUT_TOO_LARGE", "The JSON is nested too deeply.", 413)
    ka, kb = _kind(a), _kind(b)
    if ka != kb:
        out.append({"path": path, "type": "changed", "before": a, "after": b})
    elif ka == "object":
        for k in a:
            if k not in b:
                out.append({"path": _path(path, k), "type": "removed", "before": a[k]})
            else:
                _diff(a[k], b[k], _path(path, k), out, unordered, depth + 1)
        for k in b:
            if k not in a:
                out.append({"path": _path(path, k), "type": "added", "after": b[k]})
    elif ka == "array":
        if unordered:
            canon = lambda x: dump_json(x, None, True)  # noqa: E731
            ca, cb = Counter(canon(x) for x in a), Counter(canon(x) for x in b)
            rem, add = ca - cb, cb - ca
            for x in a:
                k = canon(x)
                if rem[k] > 0:
                    rem[k] -= 1
                    out.append({"path": path, "type": "removed", "before": x})
            for x in b:
                k = canon(x)
                if add[k] > 0:
                    add[k] -= 1
                    out.append({"path": path, "type": "added", "after": x})
            return
        for i in range(max(len(a), len(b))):
            if i >= len(b):
                out.append({"path": _path(path, i), "type": "removed", "before": a[i]})
            elif i >= len(a):
                out.append({"path": _path(path, i), "type": "added", "after": b[i]})
            else:
                _diff(a[i], b[i], _path(path, i), out, unordered, depth + 1)
    elif a != b:
        out.append({"path": path, "type": "changed", "before": a, "after": b})


@devtool
def json_diff_checker(o: Opts) -> R:
    a = load_json(text_in(o, "original", label="the original JSON"), "original JSON")
    b = load_json(text_in(o, "modified", label="the changed JSON"), "changed JSON")
    changes: list[dict] = []
    _diff(a, b, "$", changes, o.bool("ignoreArrayOrder", False))
    summary = {t: sum(1 for c in changes if c["type"] == t) for t in ("added", "removed", "changed")}
    report = {"identical": not changes, "summary": summary, "changes": changes}
    if len(changes) >= 2000:
        report["note"] = "Only the first 2000 differences are listed."
    return R(dump_json(report) + "\n", "json-diff.json", {"identical": not changes, **summary})


# ----------------------------------------------------------------------------------------------------------------- case / slug
_WORD = rx.compile(r"[\p{L}\p{N}\p{M}]+")


def split_words(s: str) -> list[str]:
    s = rx.sub(r"(?<=[\p{Ll}\p{N}])(?=\p{Lu})", " ", s)
    s = rx.sub(r"(?<=\p{Lu})(?=\p{Lu}\p{Ll})", " ", s)
    return _WORD.findall(s)


def _convert_case(s: str, style: str) -> str:
    if style == "upper":
        return s.upper()
    if style == "lower":
        return s.lower()
    w = [x for x in split_words(s)]
    if not w:
        return ""
    lw = [x.lower() for x in w]
    cap = lambda x: x[:1].upper() + x[1:]  # noqa: E731
    return {
        "camel": lambda: lw[0] + "".join(cap(x) for x in lw[1:]),
        "pascal": lambda: "".join(cap(x) for x in lw),
        "snake": lambda: "_".join(lw),
        "kebab": lambda: "-".join(lw),
        "constant": lambda: "_".join(x.upper() for x in lw),
        "dot": lambda: ".".join(lw),
        "path": lambda: "/".join(lw),
        "title": lambda: " ".join(cap(x) for x in lw),
        "train": lambda: "-".join(cap(x) for x in lw),
        "sentence": lambda: cap(" ".join(lw)),
    }[style]()


@devtool
def case_converter(o: Opts) -> R:
    text = text_in(o, label="some text")
    style = choice(o, "case", ("camel", "pascal", "snake", "kebab", "constant", "dot", "path", "title", "sentence", "train", "upper", "lower"), "camel")
    if o.bool("perLine", True):
        out = "\n".join(_convert_case(line, style) for line in lines_of(text))
    else:
        out = _convert_case(text, style)
    return R(out + "\n", "converted.txt")


_TRANSLIT = {"ß": "ss", "æ": "ae", "Æ": "AE", "ø": "o", "Ø": "O", "đ": "d", "Đ": "D", "ł": "l", "Ł": "L", "œ": "oe", "Œ": "OE", "þ": "th", "ð": "d"}


@devtool
def slug_generator(o: Opts) -> R:
    text = text_in(o, label="some text")
    sep = choice(o, "separator", ("-", "_"), "-")
    keep_unicode = o.bool("keepUnicode", False)
    low = o.bool("lowercase", True)
    max_len = o.int("maxLength", 0, 0, 500) or 0

    def one(s: str) -> str:
        if o.bool("transliterate", True):
            s = "".join(_TRANSLIT.get(c, c) for c in s)
            s = unicodedata.normalize("NFKD", s)
            if not keep_unicode:
                s = "".join(c for c in s if not unicodedata.combining(c))
            else:
                s = unicodedata.normalize("NFC", s)
        s = s.lower() if low else s
        s = rx.sub(r"[^\p{L}\p{N}\p{M}]+" if keep_unicode else r"[^A-Za-z0-9]+", " ", s)
        slug = sep.join(s.split())
        if max_len and len(slug) > max_len:
            slug = slug[:max_len].rstrip(sep)
            if " " not in s[:max_len + 1] and len(slug) == max_len:
                pass
        return slug
    lines = lines_of(text) if o.bool("perLine", True) else [text]
    out = [one(x) for x in lines]
    if not any(out):
        raise ToolError("EMPTY_RESULT", "No usable characters were left. Turn on 'Keep letters from other scripts' to keep non-Latin text such as Khmer.")
    return R("\n".join(out) + "\n", "slug.txt")


# ----------------------------------------------------------------------------------------------------------------- lorem ipsum
_LOREM = ("lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud "
          "exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur "
          "sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nunc pulvinar sapien "
          "ligula vestibulum ante primis faucibus orci luctus ultrices posuere cubilia curae donec velit neque auctor integer feugiat scelerisque varius morbi").split()
_START = "Lorem ipsum dolor sit amet, consectetur adipiscing elit"


def _sentence(r: random.Random, first: bool, start: bool) -> str:
    if first and start:
        words = _START.lower().replace(",", "").split()
        extra = r.randint(0, 6)
        words += [r.choice(_LOREM) for _ in range(extra)]
        s = _START + (" " + " ".join(words[len(_START.split()):]) if extra else "")
        return s + "."
    n = r.randint(6, 16)
    words = [r.choice(_LOREM) for _ in range(n)]
    if n > 9:
        words[n // 2] += ","
    return words[0].capitalize() + (" " + " ".join(words[1:])) + "."


@devtool
def lorem_ipsum_generator(o: Opts) -> R:
    unit = choice(o, "unit", ("paragraphs", "sentences", "words"), "paragraphs")
    caps = {"paragraphs": 100, "sentences": 500, "words": 5000}
    count = o.int("count", 3, 1, caps[unit]) or 3
    start = o.bool("startWithLorem", True)
    r = random.Random(o.int("seed", 1, 0, 2**31 - 1))
    if unit == "words":
        words = _START.lower().replace(",", "").split() if start else []
        while len(words) < count:
            words.append(r.choice(_LOREM))
        text = " ".join(words[:count])
        text = text[:1].upper() + text[1:] + "."
    elif unit == "sentences":
        text = " ".join(_sentence(r, i == 0, start) for i in range(count))
    else:
        text = "\n\n".join(" ".join(_sentence(r, i == 0 and p == 0, start) for i in range(r.randint(4, 7))) for p in range(count))
    return R(text + "\n", "lorem-ipsum.txt", {"unit": unit, "count": count})


# ----------------------------------------------------------------------------------------------------------------- lines
def _natural(s: str):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", s)]


@devtool
def line_sorter_deduplicator(o: Opts) -> R:
    text = text_in(o, label="some lines of text")
    lines = lines_of(text)
    if lines and lines[-1] == "":
        lines.pop()
    before = len(lines)
    if o.bool("trim", False):
        lines = [x.strip() for x in lines]
    if o.bool("removeEmpty", False):
        lines = [x for x in lines if x.strip()]
    cs = o.bool("caseSensitive", True)
    if o.bool("dedupe", True):
        seen, kept = set(), []
        for x in lines:
            k = x if cs else x.lower()
            if k not in seen:
                seen.add(k)
                kept.append(x)
        lines = kept
    mode = choice(o, "sort", ("none", "asc", "desc", "natural", "length", "reverse"), "asc")
    kf = (lambda x: x) if cs else (lambda x: x.lower())
    if mode == "asc":
        lines.sort(key=kf)
    elif mode == "desc":
        lines.sort(key=kf, reverse=True)
    elif mode == "natural":
        lines.sort(key=_natural)
    elif mode == "length":
        lines.sort(key=lambda x: (len(x), kf(x)))
    elif mode == "reverse":
        lines.reverse()
    return R("\n".join(lines) + "\n", "lines.txt", {"linesBefore": before, "linesAfter": len(lines), "removed": before - len(lines)})


# ----------------------------------------------------------------------------------------------------------------- counter
@devtool
def word_char_byte_counter(o: Opts) -> R:
    text = text_in(o, required=False, label="some text")
    words = [w for w in text.split() if w]
    graphemes = len(rx.findall(r"\X", text))
    sentences = len(re.findall(r"[^.!?។៕\n]+[.!?។៕]+(?=\s|$)|[^.!?។៕\n]+$", text.strip(), re.M)) if text.strip() else 0
    paragraphs = len([p for p in re.split(r"\n\s*\n", text) if p.strip()])
    freq = Counter(w.strip(".,;:!?\"'()[]{}").lower() for w in words)
    freq.pop("", None)
    report = {
        "characters": len(text), "charactersNoSpaces": len(re.sub(r"\s", "", text)), "userPerceivedCharacters": graphemes, "words": len(words),
        "lines": len(lines_of(text)) if text else 0, "sentences": sentences, "paragraphs": paragraphs,
        "bytesUtf8": len(text.encode("utf-8")), "bytesUtf16": len(text.encode("utf-16-le")), "bytesUtf32": len(text) * 4,
        "readingTimeMinutes": round(len(words) / 200, 1), "speakingTimeMinutes": round(len(words) / 130, 1),
        "topWords": [{"word": w, "count": c} for w, c in freq.most_common(10)],
        "note": "Words are counted between spaces; languages written without spaces (Khmer, Thai, Chinese) count each space-separated phrase as one word."}
    return R(dump_json(report) + "\n", "counts.json", {"words": len(words), "characters": len(text)})


# ----------------------------------------------------------------------------------------------------------------- curl -> fetch
_CURL_FLAGS_NOARG = {"-s", "-S", "-k", "-L", "-v", "-i", "-f", "-g", "-#", "--compressed", "--silent", "--show-error", "--insecure", "--location", "--verbose", "--include",
                     "--fail", "--globoff", "--http1.1", "--http2", "-N", "--no-buffer", "-O", "-J", "--tlsv1.2"}
_DATA_FLAGS = {"-d", "--data", "--data-raw", "--data-binary", "--data-ascii", "--data-urlencode"}


@devtool
def curl_to_fetch_converter(o: Opts) -> R:
    cmd = text_in(o, max_len=100_000, label="a curl command")
    cmd = re.sub(r"\\\r?\n", " ", cmd).replace("\r", " ").replace("\n", " ").strip()
    try:
        toks = shlex.split(cmd, posix=True)
    except ValueError:
        raise ToolError("INVALID_CURL", "The command has an unclosed quote.") from None
    if len(toks) > 1000:
        raise ToolError("INPUT_TOO_LARGE", "The command is too long.", 413)
    if toks and toks[0] == "$":
        toks = toks[1:]
    if toks and toks[0] == "curl":
        toks = toks[1:]
    elif toks and not toks[0].startswith(("-", "http")):
        raise ToolError("INVALID_CURL", "The command should start with 'curl'.")
    url = None
    method = None
    headers: list[tuple[str, str]] = []
    data: list[str] = []
    forms: list[str] = []
    notes: list[str] = []
    get_mode = head = False
    i = 0

    def need(flag: str) -> str:
        nonlocal i
        i += 1
        if i >= len(toks):
            raise ToolError("INVALID_CURL", f"The option {flag} needs a value.")
        return toks[i]

    while i < len(toks):
        t = toks[i]
        if t in ("-X", "--request"):
            method = need(t).upper()
        elif t in ("-H", "--header"):
            h = need(t)
            if ":" not in h:
                raise ToolError("INVALID_CURL", f"The header '{h[:40]}' needs a colon (Name: value).")
            k, v = h.split(":", 1)
            headers.append((k.strip(), v.strip()))
        elif t in _DATA_FLAGS:
            data.append(need(t))
        elif t == "--json":
            data.append(need(t))
            headers += [("Content-Type", "application/json"), ("Accept", "application/json")]
        elif t in ("-F", "--form", "--form-string"):
            forms.append(need(t))
        elif t in ("-u", "--user"):
            import base64
            headers.append(("Authorization", "Basic " + base64.b64encode(need(t).encode()).decode()))
        elif t in ("-b", "--cookie"):
            headers.append(("Cookie", need(t)))
            notes.append("Browsers ignore a Cookie header set from JavaScript; use credentials: 'include' instead.")
        elif t in ("-A", "--user-agent"):
            headers.append(("User-Agent", need(t)))
            notes.append("Browsers do not allow overriding User-Agent from fetch().")
        elif t in ("-e", "--referer"):
            headers.append(("Referer", need(t)))
        elif t in ("-I", "--head"):
            head = True
        elif t in ("-G", "--get"):
            get_mode = True
        elif t == "--url":
            url = need(t)
        elif t in _CURL_FLAGS_NOARG:
            pass
        elif t.startswith("-") and not t.startswith("--") and len(t) > 2 and all(("-" + c) in _CURL_FLAGS_NOARG for c in t[1:]):
            pass
        elif t.startswith("-"):
            notes.append(f"Option {t} is not supported and was skipped.")
            if t.startswith("--") and i + 1 < len(toks) and not toks[i + 1].startswith("-") and not re.match(r"https?://", toks[i + 1]):
                i += 1
        else:
            url = url or t
        i += 1
    if not url:
        raise ToolError("INVALID_CURL", "No URL was found in the command.")
    if not re.match(r"^https?://", url, re.I):
        url = "https://" + url if "://" not in url else url
    if not re.match(r"^https?://", url, re.I):
        raise ToolError("INVALID_CURL", "Only http and https URLs are supported.")
    body: str | None = None
    if data:
        joined = "&".join(data)
        if joined.startswith("@"):
            notes.append("Data read from a file (@file) cannot be converted - replace the body by hand.")
            joined = "/* contents of " + joined[1:] + " */"
        if get_mode:
            url += ("&" if "?" in url else "?") + joined
        else:
            body = joined
    if head:
        method = "HEAD"
    method = method or ("POST" if (body is not None or forms) else "GET")
    hdr_names = {k.lower(): v for k, v in headers}
    opts: list[str] = []
    out_lines: list[str] = []
    if forms:
        out_lines.append("const formData = new FormData();")
        for f in forms:
            k, _, v = f.partition("=")
            if v.startswith("@"):
                out_lines.append(f"// formData.append({dump_json(k, None)}, fileInput.files[0]); // file: {v[1:]}")
            else:
                out_lines.append(f"formData.append({dump_json(k, None)}, {dump_json(v, None)});")
        out_lines.append("")
    if method != "GET":
        opts.append(f"  method: {dump_json(method, None)}")
    if headers:
        opts.append("  headers: {\n" + ",\n".join(f"    {dump_json(k, None)}: {dump_json(v, None)}" for k, v in headers) + "\n  }")
    if forms:
        opts.append("  body: formData")
    elif body is not None:
        as_json = None
        if "json" in hdr_names.get("content-type", "").lower() or body.lstrip()[:1] in ("{", "["):
            try:
                as_json = load_json(body)
            except ToolError:
                as_json = None
        if as_json is not None and isinstance(as_json, (dict, list)):
            opts.append("  body: JSON.stringify(" + dump_json(as_json, 2).replace("\n", "\n  ") + ")")
        else:
            opts.append(f"  body: {dump_json(body, None)}")
    options = "{\n" + ",\n".join(opts) + "\n}" if opts else ""
    call = f"fetch({dump_json(url, None)}" + (f", {options}" if options else "") + ")"
    style = choice(o, "style", ("promise", "async"), "async")
    if style == "async":
        out_lines.append("async function run() {")
        out_lines.append("  const response = await " + call.replace("\n", "\n  ") + ";")
        out_lines.append("  if (!response.ok) throw new Error(`HTTP ${response.status}`);")
        out_lines.append("  const data = await response.text();")
        out_lines.append("  console.log(data);")
        out_lines.append("}")
        out_lines.append("run().catch(console.error);")
    else:
        out_lines.append(call)
        out_lines.append("  .then((response) => response.text())")
        out_lines.append("  .then((data) => console.log(data))")
        out_lines.append("  .catch((error) => console.error(error));")
    text = "\n".join(out_lines) + "\n"
    if notes:
        text += "\n" + "\n".join("// Note: " + n for n in dict.fromkeys(notes)) + "\n"
    return R(text, "fetch.js", {"method": method, "url": url})


# ----------------------------------------------------------------------------------------------------------------- cron
_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
_DOWS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
_MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
_DOW_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
_MACROS = {"@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *"}
_FIELD_SPEC = [("minute", 0, 59, None), ("hour", 0, 23, None), ("day of month", 1, 31, None), ("month", 1, 12, _MONTHS), ("day of week", 0, 7, _DOWS)]


def _num(tok: str, lo: int, hi: int, names, field: str) -> int:
    t = tok.lower()
    if names and t in names:
        return names.index(t) + (1 if field == "month" else 0)
    if not re.fullmatch(r"\d{1,3}", t):
        raise ToolError("INVALID_CRON", f"Field '{field}': '{tok}' is not a valid value.")
    n = int(t)
    if n < lo or n > hi:
        raise ToolError("INVALID_CRON", f"Field '{field}': {n} is out of range ({lo}-{hi}).")
    return n


def _parse_field(s: str, spec) -> tuple[set[int], bool]:
    field, lo, hi, names = spec
    if s == "?":
        s = "*"
    values: set[int] = set()
    for part in s.split(","):
        if not part:
            raise ToolError("INVALID_CRON", f"Field '{field}': empty list item.")
        rng, slash, step_s = part.partition("/")
        if slash and not re.fullmatch(r"[1-9]\d{0,2}", step_s):
            raise ToolError("INVALID_CRON", f"Field '{field}': the step '/{step_s}' must be a positive number.")
        step = int(step_s) if slash else 1
        if rng in ("*", "?"):
            a, b = lo, hi
            if field == "day of week":
                b = 6
        elif "-" in rng:
            x, _, y = rng.partition("-")
            a, b = _num(x, lo, hi, names, field), _num(y, lo, hi, names, field)
            if a > b:
                raise ToolError("INVALID_CRON", f"Field '{field}': the range {rng} runs backwards.")
        else:
            a = _num(rng, lo, hi, names, field)
            b = hi if slash else a
        values.update(range(a, b + 1, step))
    if field == "day of week":
        values = {0 if v == 7 else v for v in values}
    return values, s in ("*",) or s.startswith("*/") and False


def _plural(n: int, w: str) -> str:
    return f"{n} {w}{'' if n == 1 else 's'}"


def _describe(expr: list[str], sets: list[set[int]], withsec: bool) -> str:
    mi, ho, dom, mon, dow = expr
    mset, hset = sets[0], sets[1]
    simple = lambda x: all(ch.isdigit() or ch == "," for ch in x)  # noqa: E731  (single value or plain list)
    parts: list[str] = []
    if mi == "*":
        mpart = "Every minute"
    elif re.fullmatch(r"\*/\d+", mi):
        mpart = f"Every {_plural(int(mi[2:]), 'minute')}"
    elif simple(mi):
        mpart = "At minute " + ", ".join(map(str, sorted(mset)))
    else:
        mpart = f"At minute {mi}"
    if ho == "*":
        parts.append(mpart + (" past every hour" if mpart.startswith("At minute") else ""))
    elif simple(mi) and simple(ho) and len(mset) * len(hset) <= 6:
        parts.append("At " + ", ".join(f"{h:02d}:{m:02d}" for h in sorted(hset) for m in sorted(mset)))
    elif re.fullmatch(r"\d+-\d+", ho):
        a, b = ho.split("-")
        parts.append(f"{mpart}, between {int(a):02d}:00 and {int(b):02d}:59")
    elif re.fullmatch(r"\*/\d+", ho):
        parts.append(f"{mpart}, every {_plural(int(ho[2:]), 'hour')}")
    elif simple(ho):
        parts.append(f"{mpart}, during hour {', '.join(map(str, sorted(hset)))}")
    else:
        parts.append(f"{mpart}, during hours {ho}")
    if dom not in ("*", "?"):
        parts.append(f"on day {dom} of the month")
    if mon != "*":
        parts.append("in " + ", ".join(_MONTH_FULL[m - 1] for m in sorted(sets[3])))
    if dow not in ("*", "?"):
        d = sorted(sets[4])
        if d == [1, 2, 3, 4, 5]:
            parts.append("on weekdays (Monday to Friday)")
        elif d == [0, 6]:
            parts.append("on weekends")
        else:
            parts.append("on " + ", ".join(_DOW_FULL[x] for x in d))
    text = " ".join(parts)
    if dom not in ("*", "?") and dow not in ("*", "?"):
        text += " (when both a day of the month and a weekday are set, the job runs when EITHER matches)"
    return text


@devtool
def cron_expression_parser(o: Opts) -> R:
    raw = text_in(o, max_len=500, label="a cron expression").strip()
    withsec = o.bool("withSeconds", False)
    expr = _MACROS.get(raw.lower(), raw)
    fields = expr.split()
    if withsec:
        if len(fields) != 6:
            raise ToolError("INVALID_CRON", f"Expected 6 fields (second minute hour day-of-month month day-of-week) but found {len(fields)}.")
        sec_field, fields = fields[0], fields[1:]
        secs, _ = _parse_field(sec_field, ("second", 0, 59, None))
    else:
        if len(fields) != 5:
            raise ToolError("INVALID_CRON", f"Expected 5 fields (minute hour day-of-month month day-of-week) but found {len(fields)}. Tick 'Includes a seconds field' for 6-field cron.")
        secs = {0}
    sets, stars = [], []
    for f, spec in zip(fields, _FIELD_SPEC):
        s, _ = _parse_field(f, spec)
        sets.append(s)
        stars.append(f in ("*", "?") or bool(re.fullmatch(r"\*/1", f)))
    count = o.int("count", 5, 1, 50) or 5
    start_s = o.str("startFrom", None, max_len=40)
    if start_s:
        try:
            start = datetime.fromisoformat(start_s.strip().replace("Z", "+00:00").replace(" ", "T"))
        except ValueError:
            raise ToolError("INVALID_OPTION", "'Start from' must be a date such as 2026-01-31 or 2026-01-31 08:30 (UTC).") from None
        start = start.astimezone(timezone.utc) if start.tzinfo else start.replace(tzinfo=timezone.utc)
    else:
        start = datetime.now(timezone.utc)
    runs: list[str] = []
    day = start.replace(hour=0, minute=0, second=0, microsecond=0)
    limit = day + timedelta(days=366 * 8)
    sm, sh, sdom, smon, sdow = sets
    dom_star, dow_star = stars[2], stars[4]
    while day <= limit and len(runs) < count:
        d_ok = day.day in sdom
        w_ok = ((day.weekday() + 1) % 7) in sdow
        match_day = (d_ok or w_ok) if (not dom_star and not dow_star) else (d_ok and w_ok)
        if day.month in smon and match_day:
            for h in sorted(sh):
                for m in sorted(sm):
                    for s in sorted(secs):
                        t = day.replace(hour=h, minute=m, second=s)
                        if t > start:
                            runs.append(t.strftime("%Y-%m-%d %H:%M:%S UTC (%a)"))
                            if len(runs) >= count:
                                break
                    if len(runs) >= count:
                        break
                if len(runs) >= count:
                    break
        day += timedelta(days=1)
    report = {"valid": True, "expression": raw, "normalized": expr if raw.lower() in _MACROS else None,
              "fields": {n: f for (n, *_), f in zip(_FIELD_SPEC, fields)}, "description": _describe(fields, sets, withsec) + ("" if not withsec else f" (seconds: {sec_field})"),
              "timezone": "UTC", "startedFrom": start.strftime("%Y-%m-%d %H:%M:%S UTC"), "nextRuns": runs}
    if not runs:
        report["note"] = "No run time was found in the next 8 years (for example, February 30th never happens)."
    return R(dump_json(report) + "\n", "cron.json", {"nextRuns": len(runs)})


# ----------------------------------------------------------------------------------------------------------------- semver
_PRE_ID = r"(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)"
_SEMVER = re.compile(rf"^[v=]?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-({_PRE_ID}(?:\.{_PRE_ID})*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$")


def _parse_semver(s: str, label: str):
    s = s.strip()
    m = _SEMVER.match(s) if len(s) <= 256 else None
    if not m:
        raise ToolError("INVALID_SEMVER", f"{label} '{s[:40]}' is not a valid semantic version (expected MAJOR.MINOR.PATCH, e.g. 1.4.2 or 2.0.0-beta.1).")
    pre = m.group(4).split(".") if m.group(4) else []
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)), tuple(pre), m.group(5).split(".") if m.group(5) else [])


def _cmp_pre(a: tuple, b: tuple) -> int:
    if not a and not b:
        return 0
    if not a:
        return 1
    if not b:
        return -1
    for x, y in zip(a, b):
        if x == y:
            continue
        xn, yn = x.isdigit(), y.isdigit()
        if xn and yn:
            return -1 if int(x) < int(y) else 1
        if xn:
            return -1
        if yn:
            return 1
        return -1 if x < y else 1
    return (len(a) > len(b)) - (len(a) < len(b))


def _cmp(a, b) -> int:
    for x, y in zip(a[:3], b[:3]):
        if x != y:
            return -1 if x < y else 1
    return _cmp_pre(a[3], b[3])


def _fmt(v, build: bool = False) -> str:
    s = f"{v[0]}.{v[1]}.{v[2]}" + ("-" + ".".join(v[3]) if v[3] else "")
    return s + ("+" + ".".join(v[4]) if build and v[4] else "")


_PARTIAL = re.compile(r"^[v=]?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$")


def _partial(tok: str):
    m = _PARTIAL.match(tok)
    if not m:
        raise ToolError("INVALID_SEMVER", f"'{tok[:40]}' is not a valid version range part.")
    nums = []
    for g in m.groups()[:3]:
        nums.append(None if g is None or g in "xX*" else int(g))
    pre = tuple(m.group(4).split(".")) if m.group(4) else ()
    return nums, pre


def _comparators(tok: str) -> list[tuple[str, tuple]]:
    m = re.match(r"^(\^|~>?|>=|<=|>|<|=)?\s*(.*)$", tok)
    op, rest = m.group(1) or "", m.group(2)
    if rest in ("", "*", "x", "X"):
        return [(">=", (0, 0, 0, ()))]
    (M, mi, pa), pre = _partial(rest)
    lo = (M or 0, mi or 0, pa or 0, pre)
    if op in ("^",):
        if M is None:
            return [(">=", (0, 0, 0, ()))]
        if M > 0 or mi is None:
            hi = (M + 1, 0, 0, ())
        elif mi > 0 or pa is None:
            hi = (0, mi + 1, 0, ())
        else:
            hi = (0, 0, pa + 1, ())
        return [(">=", lo), ("<", hi)]
    if op in ("~", "~>"):
        if M is None:
            return [(">=", (0, 0, 0, ()))]
        hi = (M + 1, 0, 0, ()) if mi is None else (M, mi + 1, 0, ())
        return [(">=", lo), ("<", hi)]
    if op in ("", "="):
        if M is None:
            return [(">=", (0, 0, 0, ()))]
        if mi is None:
            return [(">=", lo), ("<", (M + 1, 0, 0, ()))]
        if pa is None:
            return [(">=", lo), ("<", (M, mi + 1, 0, ()))]
        return [("=", lo)]
    if op == ">":
        if M is None:
            return [("<", (0, 0, 0, ()))]
        if mi is None:
            return [(">=", (M + 1, 0, 0, ()))]
        if pa is None:
            return [(">=", (M, mi + 1, 0, ()))]
        return [(">", lo)]
    if op == ">=":
        return [(">=", lo)]
    if op == "<":
        return [("<", lo)]
    if op == "<=":
        if M is None:
            return [(">=", (0, 0, 0, ()))]
        if mi is None:
            return [("<", (M + 1, 0, 0, ()))]
        if pa is None:
            return [("<", (M, mi + 1, 0, ()))]
        return [("<=", lo)]
    raise ToolError("INVALID_SEMVER", f"Unsupported range operator in '{tok[:40]}'.")


def _satisfies(v, rng: str) -> bool:
    for alt in rng.split("||"):
        alt = alt.strip()
        alt = re.sub(r"\s+-\s+", " - ", alt)
        comps: list[tuple[str, tuple]] = []
        if " - " in alt:
            a, _, b = alt.partition(" - ")
            comps += _comparators(">=" + a.strip())
            comps += _comparators("<=" + b.strip())
        else:
            toks = re.sub(r"(\^|~>?|>=|<=|>|<|=)\s+", r"\1", alt).split()
            for t in toks:
                comps += _comparators(t)
        if not comps:
            comps = [(">=", (0, 0, 0, ()))]
        ok = True
        for op, c in comps:
            r = _cmp(v, (c[0], c[1], c[2], c[3], []))
            ok = ok and {"=": r == 0, ">=": r >= 0, ">": r > 0, "<": r < 0, "<=": r <= 0}[op]
        if ok and v[3]:
            ok = any(c[3] and c[:3] == v[:3] for _, c in comps)  # npm rule: prereleases only match a same-version prerelease comparator
        if ok:
            return True
    return False


def _bump(v, kind: str, preid: str):
    M, mi, pa, pre = v[0], v[1], v[2], list(v[3])
    if kind == "major":
        return (M if (mi == 0 and pa == 0 and pre) else M + 1, 0, 0, (), [])
    if kind == "minor":
        return (M, mi if (pa == 0 and pre) else mi + 1, 0, (), [])
    if kind == "patch":
        return (M, mi, pa if pre else pa + 1, (), [])
    if not pre:
        return (M, mi, pa + 1, (preid, "0") if preid else ("0",), [])
    if pre[-1].isdigit():
        pre[-1] = str(int(pre[-1]) + 1)
    else:
        pre.append("0")
    return (M, mi, pa, tuple(pre), [])


def _sv_dict(v) -> dict:
    return {"version": _fmt(v), "major": v[0], "minor": v[1], "patch": v[2], "prerelease": list(v[3]), "build": v[4]}


@devtool
def semver_comparator(o: Opts) -> R:
    a = _parse_semver(o.str("versionA", None, required=True, max_len=300) or "", "Version A")
    b_raw = o.str("versionB", None, max_len=300)
    b = _parse_semver(b_raw, "Version B") if b_raw else None
    report: dict[str, Any] = {"versionA": _sv_dict(a)}
    if b:
        r = _cmp(a, b)
        diff = "none (build metadata is ignored when comparing)" if r == 0 else ("major" if a[0] != b[0] else "minor" if a[1] != b[1] else "patch" if a[2] != b[2] else "prerelease")
        report["versionB"] = _sv_dict(b)
        report["comparison"] = {"result": r, "summary": "A and B have the same precedence" if r == 0 else "A is lower than B" if r < 0 else "A is higher than B", "differsBy": diff,
                                "sorted": [_fmt(a), _fmt(b)] if r <= 0 else [_fmt(b), _fmt(a)]}
    rng = o.str("range", None, max_len=300)
    if rng:
        sat = {"A": _satisfies(a, rng)}
        if b:
            sat["B"] = _satisfies(b, rng)
        report["range"] = {"expression": rng.strip(), "satisfies": sat}
    bump = choice(o, "bump", ("none", "major", "minor", "patch", "prerelease"), "none")
    if bump != "none":
        pid = (o.str("prereleaseId", "", max_len=40) or "").strip()
        if pid and not re.fullmatch(r"[0-9A-Za-z-]+", pid):
            raise ToolError("INVALID_OPTION", "The pre-release label can only use letters, numbers and hyphens.")
        report["bump"] = {"type": bump, "from": _fmt(a), "to": _fmt(_bump(a, bump, pid))}
    return R(dump_json(report) + "\n", "semver.json", {"comparison": report.get("comparison", {}).get("result")})


# ----------------------------------------------------------------------------------------------------------------- ASCII table
_CTRL = ["NUL Null", "SOH Start of Heading", "STX Start of Text", "ETX End of Text", "EOT End of Transmission", "ENQ Enquiry", "ACK Acknowledge", "BEL Bell",
         "BS Backspace", "HT Horizontal Tab", "LF Line Feed", "VT Vertical Tab", "FF Form Feed", "CR Carriage Return", "SO Shift Out", "SI Shift In",
         "DLE Data Link Escape", "DC1 Device Control 1 (XON)", "DC2 Device Control 2", "DC3 Device Control 3 (XOFF)", "DC4 Device Control 4", "NAK Negative Acknowledge",
         "SYN Synchronous Idle", "ETB End of Transmission Block", "CAN Cancel", "EM End of Medium", "SUB Substitute", "ESC Escape", "FS File Separator",
         "GS Group Separator", "RS Record Separator", "US Unit Separator"]


def _ascii_row(n: int) -> list[str]:
    if n < 32:
        abbr, desc = _CTRL[n].split(" ", 1)
        ch, name = abbr, desc
    elif n == 32:
        ch, name = "SP", "Space"
    elif n == 127:
        ch, name = "DEL", "Delete"
    elif 128 <= n < 160:
        ch, name = "", "C1 control character"
    elif n == 160:
        ch, name = "NBSP", "No-break space"
    elif n == 173:
        ch, name = "SHY", "Soft hyphen"
    else:
        ch = chr(n)
        name = unicodedata.name(ch, "").title() if n > 127 else ""
    return [str(n), f"{n:02X}", f"{n:03o}", f"{n:08b}", ch, name]


@devtool
def ascii_table_generator(o: Opts) -> R:
    start, end = o.int("start", 0, 0, 255) or 0, o.int("end", 127, 0, 255)
    end = 127 if end is None else end
    if start > end:
        raise ToolError("INVALID_OPTION", "'From' must not be greater than 'To'.")
    head = ["Dec", "Hex", "Oct", "Binary", "Char", "Description"]
    rows = [_ascii_row(n) for n in range(start, end + 1)]
    fmt = choice(o, "format", ("table", "markdown", "csv", "json"), "table")
    if fmt == "json":
        text, name = dump_json([dict(zip(["dec", "hex", "oct", "binary", "char", "description"], r)) for r in rows]) + "\n", "ascii-table.json"
    elif fmt == "csv":
        buf = io.StringIO()
        w = csv.writer(buf, lineterminator="\n")
        w.writerow(head)
        w.writerows(rows)
        text, name = buf.getvalue(), "ascii-table.csv"
    elif fmt == "markdown":
        esc = lambda c: c.replace("|", "\\|")  # noqa: E731
        text = "| " + " | ".join(head) + " |\n|" + "---|" * len(head) + "\n" + "\n".join("| " + " | ".join(esc(c) for c in r) + " |" for r in rows) + "\n"
        name = "ascii-table.md"
    else:
        widths = [max(len(head[i]), *(len(r[i]) for r in rows)) for i in range(6)]
        line = lambda r: "  ".join(c.ljust(widths[i]) for i, c in enumerate(r)).rstrip()  # noqa: E731
        text = "\n".join([line(head), "  ".join("-" * w for w in widths)] + [line(r) for r in rows]) + "\n"
        name = "ascii-table.txt"
    return R(text, name, {"rows": len(rows)})
