"""Text Tools - group 4: transform, fun and generators (7 tools)."""
from __future__ import annotations

import random
import re
import unicodedata

from ..errors import ToolError
from ..options import Opts
from .text_common import MAX_SMALL_CHARS, R, choice, devtool, graphemes, norm_nl, split_lines, text_in

MAX_REPEAT_COUNT = 10_000
MAX_REPEAT_OUTPUT = 1_000_000          # characters


# ----------------------------------------------------------------------------------------------------------------- text repeater
@devtool
def text_repeater(o: Opts) -> R:
    s = text_in(o, max_len=MAX_SMALL_CHARS)
    count = o.int("count", 3, 1, MAX_REPEAT_COUNT)
    count = 3 if count is None else count
    kind = choice(o, "separator", ("newline", "space", "comma", "none", "custom"), "newline")
    sep = {"newline": "\n", "space": " ", "comma": ", ", "none": ""}.get(kind)
    if sep is None:
        sep = (o.str("custom", None, required=True, max_len=100) or "").replace("\\n", "\n").replace("\\t", "\t")
    size = len(s) * count + len(sep) * (count - 1)
    if size > MAX_REPEAT_OUTPUT:           # checked BEFORE building, so a huge request can never use the memory
        raise ToolError("OUTPUT_TOO_LARGE", f"The result would have {size:,} characters. The limit is {MAX_REPEAT_OUTPUT:,}. Use a shorter text or a smaller number.", 413)
    return R(sep.join([s] * count), "result.txt", {"repeats": count, "characters": size})


# ----------------------------------------------------------------------------------------------------------------- fancy unicode text
def _range_map(upper: int, lower: int, digit: int | None, exc: dict[str, int] | None = None) -> dict[str, str]:
    m = {}
    for i in range(26):
        m[chr(65 + i)] = chr(upper + i)
        m[chr(97 + i)] = chr(lower + i)
    if digit is not None:
        for i in range(10):
            m[str(i)] = chr(digit + i)
    for k, v in (exc or {}).items():
        m[k] = chr(v)
    return m


_STYLES: dict[str, tuple[str, dict[str, str]]] = {
    "bold": ("Bold", _range_map(0x1D400, 0x1D41A, 0x1D7CE)),
    "italic": ("Italic", _range_map(0x1D434, 0x1D44E, None, {"h": 0x210E})),
    "bold-italic": ("Bold italic", _range_map(0x1D468, 0x1D482, None)),
    "script": ("Script", _range_map(0x1D49C, 0x1D4B6, None, {"B": 0x212C, "E": 0x2130, "F": 0x2131, "H": 0x210B, "I": 0x2110, "L": 0x2112, "M": 0x2133, "R": 0x211B,
                                                          "e": 0x212F, "g": 0x210A, "o": 0x2134})),
    "bold-script": ("Bold script", _range_map(0x1D4D0, 0x1D4EA, None)),
    "fraktur": ("Fraktur", _range_map(0x1D504, 0x1D51E, None, {"C": 0x212D, "H": 0x210C, "I": 0x2111, "R": 0x211C, "Z": 0x2128})),
    "bold-fraktur": ("Bold fraktur", _range_map(0x1D56C, 0x1D586, None)),
    "double-struck": ("Double-struck", _range_map(0x1D538, 0x1D552, 0x1D7D8, {"C": 0x2102, "H": 0x210D, "N": 0x2115, "P": 0x2119, "Q": 0x211A, "R": 0x211D, "Z": 0x2124})),
    "monospace": ("Monospace", _range_map(0x1D670, 0x1D68A, 0x1D7F6)),
    "sans": ("Sans-serif", _range_map(0x1D5A0, 0x1D5BA, 0x1D7E2)),
    "sans-bold": ("Sans-serif bold", _range_map(0x1D5D4, 0x1D5EE, 0x1D7EC)),
    "sans-italic": ("Sans-serif italic", _range_map(0x1D608, 0x1D622, None)),
    "sans-bold-italic": ("Sans-serif bold italic", _range_map(0x1D63C, 0x1D656, None)),
    "circled": ("Circled", {**_range_map(0x24B6, 0x24D0, None), **{str(i): chr(0x2460 + i - 1) for i in range(1, 10)}, "0": "⓪"}),
    "negative-circled": ("Black circled", {**{chr(65 + i): chr(0x1F150 + i) for i in range(26)}, **{chr(97 + i): chr(0x1F150 + i) for i in range(26)}}),
    "squared": ("Squared", {**{chr(65 + i): chr(0x1F130 + i) for i in range(26)}, **{chr(97 + i): chr(0x1F130 + i) for i in range(26)}}),
    "negative-squared": ("Black squared", {**{chr(65 + i): chr(0x1F170 + i) for i in range(26)}, **{chr(97 + i): chr(0x1F170 + i) for i in range(26)}}),
    "fullwidth": ("Fullwidth", {**{chr(c): chr(c + 0xFEE0) for c in range(0x21, 0x7F)}, " ": "　"}),
    "small-caps": ("Small caps", {c: v for c, v in zip("abcdefghijklmnopqrstuvwxyz", "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ")}),
}
_COMBINING = {"strikethrough": ("Strikethrough", "̶"), "underline": ("Underline", "̲")}
STYLE_NAMES = tuple(_STYLES) + tuple(_COMBINING)


def fancy(text: str, style: str) -> str:
    if style in _COMBINING:
        mark = _COMBINING[style][1]
        return "".join(g if g.isspace() else g + mark for g in graphemes(text))
    table = _STYLES[style][1]
    return "".join(table.get(c, c) for c in text)


def style_label(style: str) -> str:
    return (_STYLES.get(style) or _COMBINING[style])[0]


@devtool
def fancy_unicode_text(o: Opts) -> R:
    s = text_in(o, max_len=MAX_SMALL_CHARS)
    style = choice(o, "style", ("all",) + STYLE_NAMES, "all")
    if style == "all":
        out = [f"{style_label(n)}: {fancy(s, n)}" for n in STYLE_NAMES]
        return R("\n".join(out), "result.txt", {"styles": len(out)})
    return R(fancy(s, style), "result.txt", {"style": style})


# ----------------------------------------------------------------------------------------------------------------- upside down text
_FLIP_PAIRS = [
    ("a", "ɐ"), ("b", "q"), ("c", "ɔ"), ("d", "p"), ("e", "ǝ"), ("f", "ɟ"), ("g", "ƃ"), ("h", "ɥ"), ("i", "ᴉ"), ("j", "ɾ"), ("k", "ʞ"), ("m", "ɯ"),
    ("n", "u"), ("r", "ɹ"), ("t", "ʇ"), ("v", "ʌ"), ("w", "ʍ"), ("y", "ʎ"),
    ("A", "∀"), ("B", "ᗺ"), ("C", "Ɔ"), ("D", "ᗡ"), ("E", "Ǝ"), ("F", "Ⅎ"), ("G", "⅁"), ("J", "ſ"), ("K", "⋊"), ("L", "⅂"), ("M", "W"), ("P", "Ԁ"),
    ("Q", "Ό"), ("R", "ᴚ"), ("T", "⊥"), ("U", "∩"), ("V", "Λ"), ("Y", "⅄"),
    ("1", "Ɩ"), ("2", "ᄅ"), ("3", "Ɛ"), ("4", "ㄣ"), ("5", "ϛ"), ("6", "9"), ("7", "ㄥ"),
    (".", "˙"), (",", "'"), ("?", "¿"), ("!", "¡"), ("(", ")"), ("[", "]"), ("{", "}"), ("<", ">"), ("_", "‾"), ("&", "⅋"), (";", "؛"), ('"', "„"),
]
_FLIP: dict[str, str] = {}
for _a, _b in _FLIP_PAIRS:
    assert _a not in _FLIP and _b not in _FLIP, (_a, _b)       # every character flips to exactly one other character (and back)
    _FLIP[_a], _FLIP[_b] = _b, _a


@devtool
def upside_down_text(o: Opts) -> R:
    s = norm_nl(text_in(o, max_len=MAX_SMALL_CHARS * 5))
    flipped = [_FLIP.get(c, c) for c in s]
    if o.bool("reverse", True):
        # reverse each line separately so the lines keep their order; keep accents attached
        lines = "".join(flipped).split("\n")
        result = "\n".join("".join(reversed(graphemes(ln))) for ln in lines)
    else:
        result = "".join(flipped)
    return R(result, "result.txt", {"characters": len(s)})


# ----------------------------------------------------------------------------------------------------------------- morse code
_MORSE = {
    "A": ".-", "B": "-...", "C": "-.-.", "D": "-..", "E": ".", "F": "..-.", "G": "--.", "H": "....", "I": "..", "J": ".---", "K": "-.-", "L": ".-..", "M": "--",
    "N": "-.", "O": "---", "P": ".--.", "Q": "--.-", "R": ".-.", "S": "...", "T": "-", "U": "..-", "V": "...-", "W": ".--", "X": "-..-", "Y": "-.--", "Z": "--..",
    "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
    ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--", "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...", ":": "---...",
    ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", "_": "..--.-", '"': ".-..-.", "$": "...-..-", "@": ".--.-.",
}
_MORSE_REV = {v: k for k, v in _MORSE.items()}
_MORSE_CHARS = set(".-_/|•·−–— \t\n\r")
_MORSE_FIX = str.maketrans({"•": ".", "·": ".", "−": "-", "–": "-", "—": "-", "_": "-"})
_SMART = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"'})


@devtool
def morse_code_converter(o: Opts) -> R:
    s = norm_nl(text_in(o, max_len=MAX_SMALL_CHARS * 5))
    direction = choice(o, "direction", ("auto", "encode", "decode"), "auto")
    strict = choice(o, "unknown", ("skip", "error"), "skip") == "error"
    if direction == "auto":
        direction = "decode" if all(c in _MORSE_CHARS for c in s) and re.search(r"[.\-_•·−–—]", s) else "encode"
    skipped: list[str] = []
    out_lines = []
    if direction == "encode":
        s = unicodedata.normalize("NFKD", s.translate(_SMART)).upper()
        s = "".join(c for c in s if not unicodedata.combining(c))
        for line in s.split("\n"):
            words = []
            for word in line.split():
                codes = []
                for ch in word:
                    code = _MORSE.get(ch)
                    if code is None:
                        skipped.append(ch)
                    else:
                        codes.append(code)
                if codes:
                    words.append(" ".join(codes))
            out_lines.append(" / ".join(words))
    else:
        for line in s.split("\n"):
            words = []
            for chunk in re.split(r"\s*[/|]\s*|[ \t]{3,}", line.translate(_MORSE_FIX)):
                letters = []
                for code in chunk.split():
                    ch = _MORSE_REV.get(code)
                    if ch is None:
                        skipped.append(code)
                    else:
                        letters.append(ch)
                if letters:
                    words.append("".join(letters))
            out_lines.append(" ".join(words))
    if skipped and strict:
        raise ToolError("UNSUPPORTED_INPUT", "These cannot be converted: " + " ".join(dict.fromkeys(skipped))[:200])
    return R("\n".join(out_lines), "result.txt", {"direction": direction, "skipped": "".join(dict.fromkeys(skipped))[:100] if direction == "encode" else " ".join(dict.fromkeys(skipped))[:100]})


# ----------------------------------------------------------------------------------------------------------------- ROT13 / Caesar
_UP, _LO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz"


def _shift_table(k: int) -> dict[int, str]:
    k %= 26
    return str.maketrans(_UP + _LO, _UP[k:] + _UP[:k] + _LO[k:] + _LO[:k])


def _rot5() -> dict[int, str]:
    return str.maketrans("0123456789", "5678901234")


def _rot47() -> dict[int, str]:
    chars = "".join(chr(c) for c in range(33, 127))
    return str.maketrans(chars, chars[47:] + chars[:47])


@devtool
def rot13_caesar_cipher(o: Opts) -> R:
    s = text_in(o)
    cipher = choice(o, "cipher", ("rot13", "caesar", "rot5", "rot18", "rot47"), "rot13")
    if cipher == "rot13":
        return R(s.translate(_shift_table(13)), "result.txt", {"cipher": cipher})
    if cipher == "rot5":
        return R(s.translate(_rot5()), "result.txt", {"cipher": cipher})
    if cipher == "rot18":
        return R(s.translate(_shift_table(13)).translate(_rot5()), "result.txt", {"cipher": cipher})
    if cipher == "rot47":
        return R(s.translate(_rot47()), "result.txt", {"cipher": cipher})
    if o.bool("bruteForce", False):
        if len(s) > MAX_SMALL_CHARS:
            raise ToolError("INVALID_OPTION", f"Try all shifts accepts up to {MAX_SMALL_CHARS:,} characters.", 413)
        # "Shift 3" shows what the text says if it was written with a shift of 3, i.e. the text moved back by 3
        return R("\n".join(f"Shift {k:>2}: {s.translate(_shift_table(-k))}" for k in range(1, 26)), "result.txt", {"cipher": "caesar-all"})
    shift = o.int("shift", 3, 1, 25) or 3
    if choice(o, "direction", ("encode", "decode"), "encode") == "decode":
        shift = -shift
    return R(s.translate(_shift_table(shift)), "result.txt", {"cipher": cipher, "shift": shift})


# ----------------------------------------------------------------------------------------------------------------- NATO phonetic alphabet
_NATO_COMMON = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel", "India", "Juliet", "Kilo", "Lima", "Mike", "November", "Oscar", "Papa",
                "Quebec", "Romeo", "Sierra", "Tango", "Uniform", "Victor", "Whiskey", "X-ray", "Yankee", "Zulu"]
_NATO_ICAO = list(_NATO_COMMON)
_NATO_ICAO[0], _NATO_ICAO[9] = "Alfa", "Juliett"
_DIGITS_PLAIN = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"]
_DIGITS_ICAO = ["Zero", "Wun", "Too", "Tree", "Fower", "Fife", "Six", "Seven", "Ait", "Niner"]


def _nato_reverse() -> dict[str, str]:
    rev: dict[str, str] = {}
    for table in (_NATO_COMMON, _NATO_ICAO):
        for i, w in enumerate(table):
            rev[w.lower().replace("-", "").replace(" ", "")] = chr(65 + i)
    for table in (_DIGITS_PLAIN, _DIGITS_ICAO):
        for i, w in enumerate(table):
            rev[w.lower()] = str(i)
    rev.update({"nine": "9", "xray": "X"})
    return rev


_NATO_REV = _nato_reverse()


@devtool
def nato_phonetic_converter(o: Opts) -> R:
    s = norm_nl(text_in(o, max_len=MAX_SMALL_CHARS * 5))
    direction = choice(o, "direction", ("encode", "decode"), "encode")
    strict = choice(o, "unknown", ("skip", "error"), "skip") == "error"
    skipped: list[str] = []
    out_lines = []
    if direction == "encode":
        icao = choice(o, "spelling", ("common", "icao"), "common") == "icao"
        letters = _NATO_ICAO if icao else _NATO_COMMON
        digits = _DIGITS_ICAO if icao else _DIGITS_PLAIN
        case = choice(o, "case", ("capitalized", "upper", "lower"), "capitalized")
        conv = {"capitalized": lambda w: w, "upper": str.upper, "lower": str.lower}[case]
        s = "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))
        for line in s.split("\n"):
            words = []
            for word in line.split():
                parts = []
                for ch in word:
                    u = ch.upper()
                    if "A" <= u <= "Z":
                        parts.append(conv(letters[ord(u) - 65]))
                    elif ch in "0123456789":
                        parts.append(conv(digits[int(ch)]))
                    else:
                        skipped.append(ch)
                if parts:
                    words.append(" ".join(parts))
            out_lines.append(" / ".join(words))
    else:
        for line in s.split("\n"):
            words = []
            for chunk in re.split(r"\s*[/|,]\s*", line):
                letters_out = []
                for tok in chunk.split():
                    ch = _NATO_REV.get(tok.lower().replace("-", ""))
                    if ch is None:
                        skipped.append(tok)
                    else:
                        letters_out.append(ch)
                if letters_out:
                    words.append("".join(letters_out))
            out_lines.append(" ".join(words))
    if skipped and strict:
        raise ToolError("UNSUPPORTED_INPUT", "These cannot be converted: " + " ".join(dict.fromkeys(skipped))[:200])
    return R("\n".join(out_lines), "result.txt", {"direction": direction, "skipped": len(skipped)})


# ----------------------------------------------------------------------------------------------------------------- random text picker
@devtool
def random_text_picker(o: Opts) -> R:
    items = [ln.strip() for ln in split_lines(text_in(o, label="a list (one item per line)")) if ln.strip()]
    if not items:
        raise ToolError("MISSING_OPTION", "Paste a list with one item on each line.")
    count = o.int("count", 1, 1, 1000) or 1
    unique = o.bool("unique", True)
    if unique and count > len(items):
        raise ToolError("INVALID_OPTION", f"You asked for {count} different items, but the list has only {len(items)}. Lower the number or switch off 'No repeats'.")
    seed = o.str("seed", None, max_len=200)
    rng = random.Random(seed) if seed else random.SystemRandom()
    picked = rng.sample(items, count) if unique else [rng.choice(items) for _ in range(count)]
    return R("\n".join(picked), "result.txt", {"picked": count, "from": len(items), "seeded": bool(seed)})
