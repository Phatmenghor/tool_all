"""Text Tools - group 3: extract and analyze (7 tools)."""
from __future__ import annotations

import json
import math
import re
import unicodedata
from collections import Counter
from decimal import Decimal, localcontext

import regex as rx

from ..errors import ToolError
from ..options import Opts
from .text_common import MAX_LIST_ITEMS, R, choice, devtool, dump_json, list_result, norm_nl, raise_too_slow, text_in

LIST_FORMATS = ("lines", "comma", "json")
SORTS = ("none", "az", "za")


def _list_opts(o: Opts, unique_default: bool = True) -> tuple[bool, str, str]:
    return o.bool("unique", unique_default), choice(o, "sort", SORTS, "none"), choice(o, "listFormat", LIST_FORMATS, "lines")


# ----------------------------------------------------------------------------------------------------------------- emails
_EMAIL = re.compile(r"(?<![\w.+\-])[\w.+\-]{1,64}@(?:[\w\-]{1,63}\.){1,10}[A-Za-z]{2,24}(?![\w\-])")


@devtool
def extract_emails(o: Opts) -> R:
    s = text_in(o)
    unique, sort, fmt = _list_opts(o)
    lower = o.bool("lowercase", False)
    items = []
    for m in _EMAIL.finditer(s):
        v = m.group()
        items.append(v.lower() if lower else v)
        if len(items) >= MAX_LIST_ITEMS:
            break
    return list_result(items, unique=unique, sort=sort, fmt=fmt, empty_message="No email addresses found.")


# ----------------------------------------------------------------------------------------------------------------- URLs
_URL = re.compile(r"(?i)(?<![\w@./-])(?:(?:https?|ftps?|sftp|wss?)://|www\.)[^\s<>\"'`​។៕]{2,2000}")
_PAIRS = {")": "(", "]": "[", "}": "{"}


def _trim_url(u: str) -> str:
    while u:
        last = u[-1]
        if last in ".,;:!?*_~'\"’”":
            u = u[:-1]
        elif last in _PAIRS and u.count(last) > u.count(_PAIRS[last]):
            u = u[:-1]
        else:
            break
    return u


@devtool
def extract_urls(o: Opts) -> R:
    s = text_in(o)
    unique, sort, fmt = _list_opts(o)
    www = o.bool("includeWww", True)
    items = []
    for m in _URL.finditer(s):
        u = _trim_url(m.group())
        if not www and u.lower().startswith("www."):
            continue
        if re.fullmatch(r"(?i)(?:[a-z]+://|www\.)", u) or len(u) < 5:
            continue
        items.append(u)
        if len(items) >= MAX_LIST_ITEMS:
            break
    return list_result(items, unique=unique, sort=sort, fmt=fmt, empty_message="No web addresses (URLs) found.")


# ----------------------------------------------------------------------------------------------------------------- phone numbers
_D = "0-9០-៩"       # ASCII and Khmer digits
_PHONE = re.compile(rf"(?<![{_D}A-Za-z_+])(?:\+|00)?\(?[{_D}][{_D} \t ().\-]{{4,22}}[{_D}](?![{_D}A-Za-z_])")
_NOT_PHONE = (re.compile(r"\d{4}-\d{1,2}-\d{1,2}"), re.compile(r"\d{1,2}[./-]\d{1,2}[./-]\d{2,4}"), re.compile(r"\d+\.\d+"))


def _digits(v: str) -> str:
    return "".join(str(unicodedata.digit(c)) for c in v if c.isdigit())


@devtool
def extract_phone_numbers(o: Opts) -> R:
    s = text_in(o)
    unique, sort, fmt = _list_opts(o)
    min_digits = o.int("minDigits", 7, 6, 15) or 7
    only_intl = o.bool("onlyInternational", False)
    digits_only = choice(o, "normalize", ("original", "digits"), "original") == "digits"
    items = []
    for m in _PHONE.finditer(s):
        raw = m.group().strip()
        raw = raw.rstrip(" .-")
        d = _digits(raw)
        ascii_raw = "".join(str(unicodedata.digit(c)) if c.isdigit() else c for c in raw)
        if not (min_digits <= len(d) <= 15) or any(p.fullmatch(ascii_raw) for p in _NOT_PHONE):
            continue
        if only_intl and not (raw.startswith("+") or raw.startswith("00")):
            continue
        if digits_only:
            raw = ("+" if raw.startswith("+") else "") + d
        items.append(re.sub(r"\s+", " ", raw))
        if len(items) >= MAX_LIST_ITEMS:
            break
    return list_result(items, unique=unique, sort=sort, fmt=fmt, empty_message="No phone numbers found.")


# ----------------------------------------------------------------------------------------------------------------- numbers
_NUM_COMMA = re.compile(r"(?<![\w.])[-+]?(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]+)?(?![\w])")
_NUM_PLAIN = re.compile(r"(?<![\w.])[-+]?[0-9]+(?:\.[0-9]+)?(?![\w])")


@devtool
def extract_numbers(o: Opts) -> R:
    s = text_in(o)
    unique, sort, fmt = _list_opts(o, unique_default=False)
    kind = choice(o, "kind", ("all", "integers", "decimals"), "all")
    thousands = o.bool("thousands", True)
    strip = o.bool("stripCommas", True)
    stats = o.bool("stats", False)
    items: list[str] = []
    for m in (_NUM_COMMA if thousands else _NUM_PLAIN).finditer(s):
        v = m.group()
        is_dec = "." in v
        if (kind == "integers" and is_dec) or (kind == "decimals" and not is_dec):
            continue
        if strip:
            v = v.replace(",", "")
        if v.startswith("+"):
            v = v[1:]
        items.append(v)
        if len(items) >= MAX_LIST_ITEMS:
            break
    res = list_result(items, unique=unique, sort=sort, fmt=fmt, empty_message="No numbers found.")
    if stats and items:
        vals = [Decimal(i.replace(",", "")) for i in items]
        with localcontext() as ctx:
            ctx.prec = 40
            total = sum(vals, Decimal(0))
            summary = {"count": len(vals), "sum": _fmt_dec(total), "average": _fmt_dec(total / len(vals)), "smallest": _fmt_dec(min(vals)), "largest": _fmt_dec(max(vals))}
        if fmt == "json":
            listed = _clean_for_json(items, unique, sort)
            res = R(dump_json({"numbers": listed, "summary": summary}, 2), "result.json", res.meta)
        else:
            extra = ["", "Count: %s" % summary["count"], "Sum: %s" % summary["sum"], "Average: %s" % summary["average"], "Smallest: %s" % summary["smallest"], "Largest: %s" % summary["largest"]]
            res = R(str(res.text) + "\n" + "\n".join(extra), "result.txt", res.meta)
    return res


def _clean_for_json(items: list[str], unique: bool, sort: str) -> list[str]:
    from .text_common import _clean_items
    return _clean_items(items, unique, sort)


def _fmt_dec(d: Decimal) -> str:
    t = format(d, "f")
    return t.rstrip("0").rstrip(".") if "." in t else t


# ----------------------------------------------------------------------------------------------------------------- hashtags & mentions
_TAG = rx.compile(r"(?<![\p{L}\p{M}\p{N}_&#@/])([#@])([\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*(?:\.[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*)*)", rx.VERSION0)


@devtool
def extract_hashtags_mentions(o: Opts) -> R:
    s = text_in(o)
    unique, sort, fmt = _list_opts(o)
    kind = choice(o, "kind", ("both", "hashtags", "mentions"), "both")
    symbol = o.bool("keepSymbol", True)
    lower = o.bool("lowercase", False)
    items = []
    try:
        for m in _TAG.finditer(s, timeout=2.0):
            sym, body = m.group(1), m.group(2)
            if sym == "#":
                body = body.split(".")[0]                      # a hashtag stops at a dot
                if not any(c.isalpha() for c in body):
                    continue                                    # #123 is not a hashtag
            if (sym == "#" and kind == "mentions") or (sym == "@" and kind == "hashtags"):
                continue
            v = (sym if symbol else "") + body
            items.append(v.lower() if lower else v)
            if len(items) >= MAX_LIST_ITEMS:
                break
    except TimeoutError:
        raise_too_slow()
    return list_result(items, unique=unique, sort=sort, fmt=fmt, empty_message="No hashtags or mentions found.")


# ----------------------------------------------------------------------------------------------------------------- word frequency
_WORD = rx.compile(r"[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*", rx.VERSION0)
_STOP = frozenset("""a about above after again all am an and any are as at be because been before being below between both but by can could did do does doing
down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most
my myself no nor not of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves
then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours
yourself yourselves""".split())


def tokenize(s: str) -> list[str]:
    try:
        return _WORD.findall(s, timeout=3.0)
    except TimeoutError:
        raise_too_slow()
        return []


@devtool
def word_frequency_counter(o: Opts) -> R:
    s = text_in(o)
    top = o.int("top", 50, 1, 1000) or 50
    min_len = o.int("minLength", 1, 1, 50) or 1
    min_count = o.int("minCount", 1, 1, 1000) or 1
    cs = o.bool("caseSensitive", False)
    skip_common = o.bool("ignoreCommon", False)
    fmt = choice(o, "format", ("table", "csv", "json"), "table")
    words = tokenize(s)
    total = len(words)
    if not cs:
        words = [w.casefold() for w in words]
    counted = Counter(w for w in words if len(w) >= min_len and not (skip_common and w.casefold() in _STOP))
    unique = len(counted)
    rows = sorted(((w, c) for w, c in counted.items() if c >= min_count), key=lambda t: (-t[1], t[0]))[:top]
    used = sum(counted.values()) or 1
    meta = {"totalWords": total, "uniqueWords": unique}
    if not rows:
        return R("No words found.", "result.txt", meta)
    pct = lambda c: f"{c * 100 / used:.2f}%"
    if fmt == "json":
        data = {"totalWords": total, "uniqueWords": unique, "words": [{"rank": i, "word": w, "count": c, "percent": round(c * 100 / used, 2)} for i, (w, c) in enumerate(rows, 1)]}
        return R(dump_json(data, 2), "result.json", meta)
    if fmt == "csv":
        lines = ["rank,word,count,percent"]
        for i, (w, c) in enumerate(rows, 1):
            lines.append(f'{i},"{w.replace(chr(34), chr(34) * 2)}",{c},{pct(c)}')
        return R("\n".join(lines), "result.csv", meta)
    ww = max(4, *(len(w) for w, _ in rows))
    lines = [f"Total words: {total}", f"Different words: {unique}", "", f"{'#':>4}  {'Word':<{ww}}  {'Count':>6}  {'Share':>7}"]
    for i, (w, c) in enumerate(rows, 1):
        lines.append(f"{i:>4}  {w:<{ww}}  {c:>6}  {pct(c):>7}")
    return R("\n".join(lines), "result.txt", meta)


# ----------------------------------------------------------------------------------------------------------------- readability
def _syllables(word: str) -> int:
    w = re.sub(r"[^a-z]", "", word.lower())
    if not w:
        return 0
    if len(w) <= 3:
        return 1
    w = re.sub(r"(?:[^laeiouy]es|ed|[^laeiouy]e)$", "", w)
    w = re.sub(r"^y", "", w)
    return max(1, len(re.findall(r"[aeiouy]{1,2}", w)))


def _flesch_label(score: float) -> str:
    for limit, label in ((90, "Very easy (about 5th grade)"), (80, "Easy (6th grade)"), (70, "Fairly easy (7th grade)"), (60, "Plain English (8th-9th grade)"),
                         (50, "Fairly difficult (10th-12th grade)"), (30, "Difficult (college)"), (0, "Very difficult (college graduate)")):
        if score >= limit:
            return label
    return "Extremely difficult"


@devtool
def text_readability_analyzer(o: Opts) -> R:
    s = norm_nl(text_in(o))
    wpm = o.int("readingSpeed", 200, 50, 600) or 200
    fmt = choice(o, "format", ("text", "json"), "text")
    words = tokenize(s)
    if not words:
        raise ToolError("MISSING_OPTION", "The text has no words to analyze.")
    sentences = [x for x in re.split(r"(?<=[.!?…។៕])(?:[\"'”’)\]]*)\s+|\n{2,}|(?<=[។៕])", s) if re.search(r"[\w]", x)]
    n_words, n_sent = len(words), max(1, len(sentences))
    letters = sum(1 for c in s if c.isalpha())
    paragraphs = len([p for p in re.split(r"\n\s*\n", s) if p.strip()])
    latin = [w for w in words if re.search(r"[A-Za-z]", w)]
    result: dict = {
        "words": n_words, "sentences": n_sent, "paragraphs": paragraphs, "characters": len(s), "charactersNoSpaces": len(re.sub(r"\s", "", s)), "letters": letters,
        "averageWordsPerSentence": round(n_words / n_sent, 2), "averageLettersPerWord": round(letters / n_words, 2),
        "readingTimeMinutes": round(n_words / wpm, 2), "speakingTimeMinutes": round(n_words / 130, 2),
    }
    note = None
    if len(latin) >= max(1, n_words // 2):
        syl = [_syllables(w) for w in latin]
        lw, total_syl = len(latin), sum(syl)
        complex_words = sum(1 for x in syl if x >= 3)
        wps, spw = lw / n_sent, total_syl / lw
        flesch = 206.835 - 1.015 * wps - 84.6 * spw
        result.update({
            "syllables": total_syl, "complexWords": complex_words,
            "fleschReadingEase": round(flesch, 1), "fleschLevel": _flesch_label(flesch),
            "fleschKincaidGrade": round(0.39 * wps + 11.8 * spw - 15.59, 1),
            "gunningFog": round(0.4 * (wps + 100 * complex_words / lw), 1),
            "smogIndex": round(1.043 * math.sqrt(complex_words * 30 / n_sent) + 3.1291, 1),
            "colemanLiau": round(0.0588 * (letters * 100 / n_words) - 0.296 * (n_sent * 100 / n_words) - 15.8, 1),
            "automatedReadabilityIndex": round(4.71 * (letters / n_words) + 0.5 * wps - 21.43, 1),
        })
        if n_sent < 30:
            note = "SMOG is most reliable with 30 sentences or more."
    else:
        note = "Reading scores are designed for English text, so only the counts are shown for this text."
    if note:
        result["note"] = note
    meta = {"words": n_words, "sentences": n_sent}
    if fmt == "json":
        return R(dump_json(result, 2), "result.json", meta)
    lines = ["COUNTS", f"  Words: {n_words}", f"  Sentences: {n_sent}", f"  Paragraphs: {paragraphs}", f"  Characters: {result['characters']} ({result['charactersNoSpaces']} without spaces)",
             f"  Average words per sentence: {result['averageWordsPerSentence']}", f"  Average letters per word: {result['averageLettersPerWord']}",
             f"  Reading time: {_mins(result['readingTimeMinutes'])} at {wpm} words per minute", f"  Speaking time: {_mins(result['speakingTimeMinutes'])} at 130 words per minute"]
    if "fleschReadingEase" in result:
        lines += ["", "READABILITY (English)", f"  Flesch Reading Ease: {result['fleschReadingEase']} - {result['fleschLevel']}", f"  Flesch-Kincaid Grade: {result['fleschKincaidGrade']}",
                  f"  Gunning Fog: {result['gunningFog']}", f"  SMOG Index: {result['smogIndex']}", f"  Coleman-Liau Index: {result['colemanLiau']}",
                  f"  Automated Readability Index: {result['automatedReadabilityIndex']}", f"  Syllables: {result['syllables']}   Complex words (3+ syllables): {result['complexWords']}"]
    if note:
        lines += ["", "Note: " + note]
    return R("\n".join(lines), "result.txt", meta)


def _mins(m: float) -> str:
    sec = int(round(m * 60))
    return f"{sec // 60} min {sec % 60} sec" if sec >= 60 else f"{sec} sec"
