"""Real-input tests for the 30 Text Tools engines: valid, edge and malformed input for every tool, plus the security rules
(input caps, null bytes, ReDoS bounds, repeater / replace size limits, deterministic seeds) and catalog consistency."""
from __future__ import annotations

import json
import re
import time
import unicodedata
from pathlib import Path

import pytest

from app.errors import ToolError
from app.tools import DEV_TOOLS, NO_FILE_TOOLS, REGISTRY, TEXT_TOOLS
from app.tools.text_transform import _STYLES, STYLE_NAMES, fancy
from app.validation import Limits

LIM = Limits(max_file_bytes=50 * 1024 * 1024, max_pages=500)

TEXT_SLUGS = [
    # 1. clean, format and whitespace
    "remove-extra-spaces", "remove-line-breaks", "add-line-breaks", "remove-empty-lines", "strip-punctuation-symbols", "normalize-unicode-text",
    "find-and-replace-text", "indent-unindent-text",
    # 2. line operations, lists and tables
    "reverse-text", "shuffle-lines", "add-line-numbers", "add-prefix-suffix-lines", "filter-lines", "extract-column-from-text", "join-split-text", "compare-lists",
    # 3. extract and analyze
    "extract-emails", "extract-urls", "extract-phone-numbers", "extract-numbers", "extract-hashtags-mentions", "word-frequency-counter", "text-readability-analyzer",
    # 4. transform, fun and generators
    "text-repeater", "fancy-unicode-text", "upside-down-text", "morse-code-converter", "rot13-caesar-cipher", "nato-phonetic-converter", "random-text-picker",
]

#: options a tool needs besides `input` for the generic checks (empty text / null byte / too long)
EXTRA = {
    "find-and-replace-text": {"find": "a"}, "filter-lines": {"pattern": "a"}, "extract-column-from-text": {"columns": "1"}, "compare-lists": {"listB": "b"},
    "add-prefix-suffix-lines": {"prefix": "> "},
}


def run(slug: str, **opts):
    return REGISTRY[slug].fn([], None, opts, LIM)


def txt(slug: str, **opts) -> str:
    return run(slug, **opts).data.decode("utf-8")


def err(slug: str, **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, **opts)
    return e.value


# ----------------------------------------------------------------------------------------------------------------- registry
def test_exactly_30_text_tools_registered_and_nothing_else_changed():
    assert len(TEXT_SLUGS) == 30 and len(set(TEXT_SLUGS)) == 30
    assert set(TEXT_SLUGS) == set(TEXT_TOOLS)
    assert TEXT_TOOLS <= NO_FILE_TOOLS and not (TEXT_TOOLS & DEV_TOOLS)
    assert len(REGISTRY) == 956 and len(DEV_TOOLS) == 68      # 61 PDF + 60 Image + 68 Developer + 30 Text + 28 File & Archive + 34 Office + 24 Data & CSV + 22 QR & Barcode + 28 Calculators + 30 Date & Time + 28 Unit Conversion + 26 Random & Generator
    assert all(REGISTRY[s].needs is None for s in TEXT_SLUGS)


@pytest.mark.parametrize("slug", TEXT_SLUGS)
def test_every_text_tool_rejects_empty_nulls_and_oversized_text(slug):
    extra = EXTRA.get(slug, {})
    assert err(slug, input="", **extra).code == "MISSING_OPTION"
    assert err(slug, input="   \n  ", **extra).code == "MISSING_OPTION"
    assert err(slug, input="a\x00b", **extra).code == "INVALID_OPTION"
    assert err(slug, input="a" * 1_000_001, **extra).code == "INVALID_OPTION"


# ----------------------------------------------------------------------------------------------------------------- 1. clean
def test_remove_extra_spaces():
    r = run("remove-extra-spaces", input="  Hello    world   again  \n\t second   line ")
    assert r.data.decode() == "Hello world again\nsecond line" and r.meta["charsRemoved"] > 0
    assert txt("remove-extra-spaces", input="    a   b  c", keepIndent=True) == "    a b c"
    assert txt("remove-extra-spaces", input=" a  b ", trimLines=False) == " a b "
    assert txt("remove-extra-spaces", input="a\r\n\r\nb") == "a\n\nb"


def test_remove_line_breaks():
    assert txt("remove-line-breaks", input="line one\nline two\r\nline three\n") == "line one line two line three"
    assert txt("remove-line-breaks", input="a\nb\nc", replaceWith="comma") == "a, b, c"
    assert txt("remove-line-breaks", input="a\nb", replaceWith="nothing") == "ab"
    assert txt("remove-line-breaks", input="a\nb", replaceWith="custom", custom=" | ") == "a | b"
    assert txt("remove-line-breaks", input="a\nb\n\nc\nd", keepParagraphs=True) == "a b\n\nc d"
    assert txt("remove-line-breaks", input="a\n\n\nb") == "a b"


def test_add_line_breaks():
    out = txt("add-line-breaks", input="The quick brown fox jumps over the lazy dog", mode="width", width=20)
    assert out.count("\n") >= 2 and all(len(x) <= 20 for x in out.split("\n")) and out.replace("\n", " ") == "The quick brown fox jumps over the lazy dog"
    assert txt("add-line-breaks", input="Hello world. How are you? Fine!", mode="sentence") == "Hello world.\nHow are you?\nFine!"
    assert txt("add-line-breaks", input="a b c d e", mode="words", words=3) == "a b c\nd e"
    assert txt("add-line-breaks", input="a;b;c", mode="delimiter", delimiter=";") == "a;\nb;\nc"
    assert txt("add-line-breaks", input="a;b;c", mode="delimiter", delimiter=";", keepDelimiter=False) == "a\nb\nc"
    assert err("add-line-breaks", input="abc", mode="delimiter").code == "MISSING_OPTION"
    km = txt("add-line-breaks", input="ខ្ញុំស្រឡាញ់។ អ្នកមកពីណា។", mode="sentence")
    assert km.count("\n") == 1 and km.split("\n")[0].endswith("។")
    assert err("add-line-breaks", input="abc", mode="width", width=5).code == "INVALID_OPTION"      # below the 10 minimum


def test_remove_empty_lines():
    assert txt("remove-empty-lines", input="a\n\n  \nb\n") == "a\nb"
    assert txt("remove-empty-lines", input="\na\n\n\n\nb\n\n", mode="collapse") == "a\n\nb"
    assert txt("remove-empty-lines", input="a\n  \nb", whitespaceOnly=False) == "a\n  \nb"
    r = run("remove-empty-lines", input="a\n\n\nb")
    assert r.meta["linesRemoved"] == 2


def test_strip_punctuation_symbols():
    assert txt("strip-punctuation-symbols", input="Hello, World! It's $5 + 3 = 8.", keep="'") == "Hello World It's 5  3  8"
    assert txt("strip-punctuation-symbols", input="a, b! c+d", remove="punctuation") == "a b c+d"
    assert txt("strip-punctuation-symbols", input="a, b! c+d", remove="symbols") == "a, b! cd"
    assert txt("strip-punctuation-symbols", input="well-known (really)", replaceWith="space") == "well known really"
    assert txt("strip-punctuation-symbols", input="សួស្តី។") == "សួស្តី"      # Khmer sign and subscript are kept


def test_normalize_unicode_text():
    assert txt("normalize-unicode-text", input="é") == "é" and txt("normalize-unicode-text", input="é", form="NFD") == "é"
    assert txt("normalize-unicode-text", input="Ａｂｃ ﬁ", form="NFKC") == "Abc fi"
    assert txt("normalize-unicode-text", input="a﻿b​c") == "ab​c"
    assert txt("normalize-unicode-text", input="a﻿b​c", invisible="all") == "abc"
    assert txt("normalize-unicode-text", input="a﻿b​c", invisible="none") == "a﻿b​c"
    assert txt("normalize-unicode-text", input="a b c") == "a b c"
    assert txt("normalize-unicode-text", input="“Hi” — it’s…", simplifyPunctuation=True) == '"Hi" - it\'s...'
    assert txt("normalize-unicode-text", input="Café Crème", stripAccents=True) == "Cafe Creme"
    km = "ក្រុង"
    assert txt("normalize-unicode-text", input=km, stripAccents=True) == km             # Khmer is never touched


def test_find_and_replace_text():
    r = run("find-and-replace-text", input="Cat cat CAT", find="cat", replace="dog", caseSensitive=False)
    assert r.data.decode() == "dog dog dog" and r.meta["replacements"] == 3
    assert txt("find-and-replace-text", input="Cat cat CAT", find="cat", replace="dog", caseSensitive=True) == "Cat dog CAT"
    assert txt("find-and-replace-text", input="cat concatenate cat", find="cat", replace="dog", mode="word") == "dog concatenate dog"
    assert txt("find-and-replace-text", input="a.b.c", find=".", replace="-") == "a-b-c"                      # plain text: the dot is not a wildcard
    assert txt("find-and-replace-text", input="a a a", find="a", replace="b", maxReplacements=2) == "b b a"
    assert txt("find-and-replace-text", input="remove me", find=" me", replace="") == "remove"
    assert txt("find-and-replace-text", input="10-20", find=r"(\d+)-(\d+)", replace=r"\2-\1", mode="regex") == "20-10"
    assert txt("find-and-replace-text", input="abc", find="x*", replace="-", mode="regex") == "abc"            # empty matches never replace
    assert txt("find-and-replace-text", input="Hello", find="L+", replace="_", mode="regex", caseSensitive=False) == "He_o"
    assert err("find-and-replace-text", input="abc", find="(", mode="regex").code == "INVALID_REGEX"
    assert err("find-and-replace-text", input="abc", find="b", replace=r"\5", mode="regex").code == "INVALID_REPLACEMENT"
    assert err("find-and-replace-text", input="abc").code == "MISSING_OPTION"


def test_find_and_replace_is_bounded():
    assert err("find-and-replace-text", input="a" * 200_001, find="a", mode="regex").code == "REGEX_INPUT_TOO_LONG"
    assert txt("find-and-replace-text", input="a" * 200_001, find="a", replace="b").startswith("bbb")           # plain text mode has no such limit
    assert err("find-and-replace-text", input="abc", find="a" * 1001, mode="regex").code == "PATTERN_TOO_LONG"
    assert err("find-and-replace-text", input="a" * 200_000, find="a", replace="b" * 5000).code == "RESULT_TOO_LARGE"
    t0 = time.time()
    try:
        run("find-and-replace-text", input="a" * 60 + "b", find="(a|aa)+$", replace="x", mode="regex")
    except ToolError as e:
        assert e.code == "REGEX_TOO_SLOW"
    assert time.time() - t0 < 10


def test_indent_unindent_text():
    assert txt("indent-unindent-text", input="a\n\nb", size=2) == "  a\n\n  b"
    assert txt("indent-unindent-text", input="a\n\nb", size=2, skipEmpty=False) == "  a\n  \n  b"
    assert txt("indent-unindent-text", input="a", style="tabs", size=1) == "\ta"
    assert txt("indent-unindent-text", input="    a\n  b\n\tc\nd", action="unindent", size=4) == "a\nb\nc\nd"
    assert txt("indent-unindent-text", input="      a", action="unindent", size=4) == "  a"
    assert err("indent-unindent-text", input="a", size=99).code == "INVALID_OPTION"


# ----------------------------------------------------------------------------------------------------------------- 2. lines
def test_reverse_text():
    assert txt("reverse-text", input="Hello") == "olleH" and txt("reverse-text", input="ab\ncd") == "dc\nba"
    assert txt("reverse-text", input="one two three", mode="words") == "three two one"
    assert txt("reverse-text", input="a\nb\nc", mode="lines") == "c\nb\na"
    assert txt("reverse-text", input="abc def", mode="letters-in-words") == "cba fed"
    assert txt("reverse-text", input="éa") == "aé"                                               # the accent stays on its letter
    khmer = "ក្រ"                                                                            # KA + COENG + RO = one Khmer syllable
    assert txt("reverse-text", input=khmer) == khmer
    assert txt("reverse-text", input="ក្រគ") == "គក្រ"
    fam = "\U0001F468‍\U0001F469‍\U0001F467"
    assert txt("reverse-text", input="a" + fam) == fam + "a"


def test_shuffle_lines():
    src = "\n".join(f"line{i}" for i in range(30))
    a = txt("shuffle-lines", input=src, seed="abc")
    assert a == txt("shuffle-lines", input=src, seed="abc") and a != txt("shuffle-lines", input=src, seed="abd")
    assert sorted(a.split("\n")) == sorted(src.split("\n")) and a != src
    r = run("shuffle-lines", input=src)
    assert sorted(r.data.decode().split("\n")) == sorted(src.split("\n")) and r.meta["seeded"] is False
    assert txt("shuffle-lines", input="HEADER\n" + src, keepFirst=True).startswith("HEADER\n")
    assert txt("shuffle-lines", input="a\n\nb\n\n", removeEmpty=True, seed="x") in ("a\nb", "b\na")
    assert txt("shuffle-lines", input="only") == "only"


def test_add_line_numbers():
    assert txt("add-line-numbers", input="a\nb\nc") == "1. a\n2. b\n3. c"
    assert txt("add-line-numbers", input="a\nb\nc", start=5, step=5, style="paren", pad="zeros") == "05) a\n10) b\n15) c"
    assert txt("add-line-numbers", input="a\nb", start=9, style="colon", pad="spaces") == " 9: a\n10: b"
    assert txt("add-line-numbers", input="a\n\nb", skipEmpty=True) == "1. a\n\n2. b"
    assert txt("add-line-numbers", input="a", style="tab") == "1\ta"
    assert txt("add-line-numbers", input="a", style="custom", custom=" # ") == "1 # a"
    assert err("add-line-numbers", input="a", start=-1).code == "INVALID_OPTION"


def test_add_prefix_suffix_lines():
    assert txt("add-prefix-suffix-lines", input="a\nb", prefix="- ") == "- a\n- b"
    assert txt("add-prefix-suffix-lines", input="a\nb", prefix="'", suffix="',") == "'a',\n'b',"
    assert txt("add-prefix-suffix-lines", input="a\n\nb", prefix="> ") == "> a\n\n> b"
    assert txt("add-prefix-suffix-lines", input="a\n\nb", prefix="> ", skipEmpty=False) == "> a\n> \n> b"
    assert txt("add-prefix-suffix-lines", input="  a  ", suffix=";", trim=True) == "a;"
    assert err("add-prefix-suffix-lines", input="a").code == "MISSING_OPTION"


def test_filter_lines():
    src = "apple\nBanana\ncherry\napricot"
    assert txt("filter-lines", input=src, pattern="AP") == "apple\napricot"
    assert txt("filter-lines", input=src, pattern="AP", caseSensitive=True) == ""
    assert txt("filter-lines", input=src, pattern="ap", action="remove") == "Banana\ncherry"
    assert txt("filter-lines", input=src, pattern="ap", mode="starts") == "apple\napricot"
    assert txt("filter-lines", input=src, pattern="y", mode="ends") == "cherry"
    assert txt("filter-lines", input=src, pattern="BANANA", mode="equals") == "Banana"
    assert txt("filter-lines", input=src, pattern=r"^a.*t$", mode="regex") == "apricot"
    r = run("filter-lines", input=src, pattern="an")
    assert r.meta == {"matched": 1, "kept": 1, "total": 4}
    assert err("filter-lines", input=src, pattern="(", mode="regex").code == "INVALID_REGEX"
    assert err("filter-lines", input=src).code == "MISSING_OPTION"
    assert err("filter-lines", input="a" * 200_001, pattern="a", mode="regex").code == "REGEX_INPUT_TOO_LONG"
    t0 = time.time()
    try:
        run("filter-lines", input=("a" * 60 + "b\n") * 20, pattern="(a|aa)+$", mode="regex")
    except ToolError as e:
        assert e.code == "REGEX_TOO_SLOW"
    assert time.time() - t0 < 12


def test_extract_column_from_text():
    csv_text = "name,age\nSok,30\nDara,25"
    assert txt("extract-column-from-text", input=csv_text, columns="2") == "age\n30\n25"
    assert txt("extract-column-from-text", input=csv_text, columns="1", skipHeader=True) == "Sok\nDara"
    assert txt("extract-column-from-text", input=csv_text, columns="1,2", outputSeparator="tab") == "name\tage\nSok\t30\nDara\t25"
    assert txt("extract-column-from-text", input='a,"b,c",d', columns="2") == "b,c"
    assert txt("extract-column-from-text", input="a  b   c", columns="3", delimiter="whitespace") == "c"
    assert txt("extract-column-from-text", input="a b c\nd e", columns="last", delimiter="space") == "c\ne"
    assert txt("extract-column-from-text", input="a::b::c", columns="2-3", delimiter="custom", custom="::", outputSeparator="pipe") == "b|c"
    assert txt("extract-column-from-text", input="a,b", columns="5") == ""                          # a missing column is an empty value
    assert err("extract-column-from-text", input="a,b", columns="x").code == "INVALID_OPTION"
    assert err("extract-column-from-text", input="a,b", columns="0").code == "INVALID_OPTION"
    assert err("extract-column-from-text", input="a,b").code == "MISSING_OPTION"
    assert err("extract-column-from-text", input="a,b", columns="1", delimiter="custom").code == "MISSING_OPTION"


def test_join_split_text():
    assert txt("join-split-text", input="a\nb\nc") == "a,b,c"
    assert txt("join-split-text", input="a\nb\nc", addSpace=True) == "a, b, c"
    assert txt("join-split-text", input="a\n\nb", quote="single") == "'a','b'"
    assert txt("join-split-text", input="a\nb", delimiter="custom", custom=" | ") == "a | b"
    assert txt("join-split-text", input="a, b,,c", action="split") == "a\nb\nc"
    assert txt("join-split-text", input="a, b,,c", action="split", skipEmpty=False) == "a\nb\n\nc"
    assert txt("join-split-text", input="a;b", action="split", delimiter="semicolon") == "a\nb"
    assert err("join-split-text", input="a", delimiter="custom").code == "MISSING_OPTION"


def test_compare_lists():
    a, b = "apple\nbanana\ncherry\n", "Banana\ncherry\ndate\n"
    s = txt("compare-lists", input=a, listB=b)
    assert "Only in list A (1):\napple" in s and "Only in list B (1):\ndate" in s and "In both lists (2):\nbanana\ncherry" in s
    assert txt("compare-lists", input=a, listB=b, mode="only-a") == "apple"
    assert txt("compare-lists", input=a, listB=b, mode="only-b") == "date"
    assert txt("compare-lists", input=a, listB=b, mode="common") == "banana\ncherry"
    assert txt("compare-lists", input=a, listB=b, mode="union") == "apple\nbanana\ncherry\ndate"
    assert txt("compare-lists", input=a, listB=b, mode="different") == "apple\ndate"
    assert txt("compare-lists", input=a, listB=b, mode="common", caseSensitive=True) == "cherry"
    assert txt("compare-lists", input="x\nx\ny", listB="z", mode="union") == "x\ny\nz"                 # repeated items count once
    assert run("compare-lists", input=a, listB=b).meta["common"] == 2
    assert err("compare-lists", input=a).code == "MISSING_OPTION"


# ----------------------------------------------------------------------------------------------------------------- 3. extract
def test_extract_emails():
    src = "Contact: john.doe@example.com, Jane <jane+x@sub.example.co.uk>. Not: foo@bar, @user, a@b.c. Again JOHN.DOE@example.com john.doe@example.com"
    assert txt("extract-emails", input=src).split("\n") == ["john.doe@example.com", "jane+x@sub.example.co.uk", "JOHN.DOE@example.com"]
    assert txt("extract-emails", input=src, lowercase=True).split("\n") == ["john.doe@example.com", "jane+x@sub.example.co.uk"]
    assert len(txt("extract-emails", input=src, unique=False).split("\n")) == 4
    assert txt("extract-emails", input="b@x.com\na@x.com", sort="az") == "a@x.com\nb@x.com"
    assert txt("extract-emails", input="b@x.com a@x.com", listFormat="comma") == "b@x.com, a@x.com"
    assert json.loads(txt("extract-emails", input="b@x.com a@x.com", listFormat="json")) == ["b@x.com", "a@x.com"]
    assert txt("extract-emails", input="nothing here") == "No email addresses found."
    t0 = time.time()
    run("extract-emails", input=("a" * 70 + " ") * 10000 + "x@" * 100000)
    assert time.time() - t0 < 10


def test_extract_urls():
    src = "Visit https://example.com/path?q=1, or (see http://foo.org/a_(b)) and www.test.dev. Also ftp://files.example.com/x.zip! Mail me@example.com"
    assert txt("extract-urls", input=src).split("\n") == ["https://example.com/path?q=1", "http://foo.org/a_(b)", "www.test.dev", "ftp://files.example.com/x.zip"]
    assert "www.test.dev" not in txt("extract-urls", input=src, includeWww=False)
    assert txt("extract-urls", input="ចូល https://example.com។") == "https://example.com"
    assert txt("extract-urls", input="no links, only http:// and words") == "No web addresses (URLs) found."
    assert txt("extract-urls", input="https://a.com https://a.com", unique=False).count("\n") == 1


def test_extract_phone_numbers():
    src = "Call +855 12 345 678 or 012-345-678, (023) 123 456. Date 2024-01-15 and price 3.14159265. Order 12345."
    assert txt("extract-phone-numbers", input=src).split("\n") == ["+855 12 345 678", "012-345-678", "(023) 123 456"]
    assert txt("extract-phone-numbers", input=src, normalize="digits").split("\n") == ["+85512345678", "012345678", "023123456"]
    assert txt("extract-phone-numbers", input=src, onlyInternational=True) == "+855 12 345 678"
    assert txt("extract-phone-numbers", input=src, minDigits=10) == "+855 12 345 678"
    assert txt("extract-phone-numbers", input="កូដ ០១២ ៣៤៥ ៦៧៨", normalize="digits") == "012345678"
    assert txt("extract-phone-numbers", input="no digits here, only 12") == "No phone numbers found."


def test_extract_numbers():
    src = "Total: 1,234.50 and -7, also 3.5% and 42 items; v1.2"
    assert txt("extract-numbers", input=src).split("\n") == ["1234.50", "-7", "3.5", "42"]
    assert txt("extract-numbers", input=src, kind="integers").split("\n") == ["-7", "42"]
    assert txt("extract-numbers", input=src, kind="decimals").split("\n") == ["1234.50", "3.5"]
    assert txt("extract-numbers", input=src, stripCommas=False).split("\n")[0] == "1,234.50"
    assert txt("extract-numbers", input="1,234", thousands=False).split("\n") == ["1", "234"]
    s = txt("extract-numbers", input=src, stats=True)
    assert "Count: 4" in s and "Sum: 1273" in s and "Average: 318.25" in s and "Smallest: -7" in s and "Largest: 1234.5" in s
    j = json.loads(txt("extract-numbers", input=src, stats=True, listFormat="json"))
    assert j["summary"]["count"] == 4 and j["numbers"][0] == "1234.50"
    assert txt("extract-numbers", input="2 1 2", unique=True, sort="az") == "1\n2"
    assert txt("extract-numbers", input="no numbers") == "No numbers found."
    assert "9" * 5000 in txt("extract-numbers", input="9" * 5000)


def test_extract_hashtags_mentions():
    src = "Love #Python and #机器学习 #123 @john.doe, email a@b.com #ក្រុង page#frag @user_1. #Python"
    got = txt("extract-hashtags-mentions", input=src).split("\n")
    assert got == ["#Python", "#机器学习", "@john.doe", "#ក្រុង", "@user_1"]
    assert txt("extract-hashtags-mentions", input=src, kind="hashtags").count("@") == 0
    assert txt("extract-hashtags-mentions", input=src, kind="mentions").split("\n") == ["@john.doe", "@user_1"]
    assert txt("extract-hashtags-mentions", input="#Hello @Bob", keepSymbol=False, lowercase=True).split("\n") == ["hello", "bob"]
    assert txt("extract-hashtags-mentions", input="plain text") == "No hashtags or mentions found."


def test_word_frequency_counter():
    r = run("word-frequency-counter", input="The cat and the hat. The CAT sat!")
    out = r.data.decode()
    assert r.meta == {"totalWords": 8, "uniqueWords": 5} and "Total words: 8" in out
    rows = [ln.split() for ln in out.split("\n")[4:]]
    assert rows[0][:3] == ["1", "the", "3"] and rows[1][:3] == ["2", "cat", "2"]
    j = json.loads(txt("word-frequency-counter", input="b a a", format="json"))
    assert j["words"][0] == {"rank": 1, "word": "a", "count": 2, "percent": 66.67} and j["uniqueWords"] == 2
    assert txt("word-frequency-counter", input="b a a", format="csv").split("\n")[:2] == ["rank,word,count,percent", '1,"a",2,66.67%']
    assert "the" not in txt("word-frequency-counter", input="the cat the hat", ignoreCommon=True).split()
    assert "Cat" in txt("word-frequency-counter", input="Cat cat", caseSensitive=True)
    assert txt("word-frequency-counter", input="a bb ccc", minLength=2).count("\n") == 5 and "\n   1  bb" in txt("word-frequency-counter", input="a bb", minLength=2)
    assert len(txt("word-frequency-counter", input="a b c d e", top=2).strip().split("\n")) == 6
    assert txt("word-frequency-counter", input="!!! ???") == "No words found."
    assert "don't" in txt("word-frequency-counter", input="don't don't stop")
    khmer = txt("word-frequency-counter", input="ក្រុង ក្រុង សួស្តី")
    assert "ក្រុង" in khmer and "Different words: 2" in khmer                  # Khmer vowel signs never split a word
    big = " ".join(f"w{i % 5000}" for i in range(150_000))
    t0 = time.time()
    assert run("word-frequency-counter", input=big).meta["totalWords"] == 150_000 and time.time() - t0 < 10


def test_text_readability_analyzer():
    easy = "The cat sat on the mat. The dog barked at the cat. It was a sunny day."
    j = json.loads(txt("text-readability-analyzer", input=easy, format="json"))
    assert j["words"] == 17 and j["sentences"] == 3 and j["fleschReadingEase"] > 90 and j["fleschKincaidGrade"] < 3
    hard = "Notwithstanding the aforementioned considerations, the organization's administrative responsibilities necessitate comprehensive reconsideration."
    assert json.loads(txt("text-readability-analyzer", input=hard, format="json"))["fleschReadingEase"] < 20
    s = txt("text-readability-analyzer", input=easy)
    assert "Flesch Reading Ease" in s and "Words: 17" in s and "Reading time" in s
    km = json.loads(txt("text-readability-analyzer", input="ក្រុង សួស្តី។ ខ្ញុំស្រឡាញ់។", format="json"))
    assert "fleschReadingEase" not in km and "English" in km["note"] and km["sentences"] == 2
    assert json.loads(txt("text-readability-analyzer", input=easy, format="json", readingSpeed=100))["readingTimeMinutes"] == 0.17
    assert err("text-readability-analyzer", input="!!! ???").code == "MISSING_OPTION"


# ----------------------------------------------------------------------------------------------------------------- 4. transform
def test_text_repeater_and_its_size_limits():
    assert txt("text-repeater", input="ab", count=3, separator="none") == "ababab"
    assert txt("text-repeater", input="ab", count=3) == "ab\nab\nab"
    assert txt("text-repeater", input="ab", count=3, separator="space") == "ab ab ab"
    assert txt("text-repeater", input="ab", count=2, separator="comma") == "ab, ab"
    assert txt("text-repeater", input="ab", count=2, separator="custom", custom=" - ") == "ab - ab"
    assert txt("text-repeater", input="ab", count=2, separator="custom", custom="\\n") == "ab\nab"
    assert txt("text-repeater", input="x", count=1) == "x"
    assert err("text-repeater", input="ab", count=0).code == "INVALID_OPTION"
    assert err("text-repeater", input="ab", count=10_001).code == "INVALID_OPTION"
    assert err("text-repeater", input="ab", separator="custom").code == "MISSING_OPTION"
    assert err("text-repeater", input="a" * 20_001).code == "INVALID_OPTION"
    # checked before anything is built: 20,000 chars x 10,000 = 200,000,000 would be refused instantly
    t0 = time.time()
    e = err("text-repeater", input="a" * 20_000, count=10_000)
    assert e.code == "OUTPUT_TOO_LARGE" and e.status == 413 and time.time() - t0 < 1
    assert len(txt("text-repeater", input="a" * 100, count=10_000, separator="none")) == 1_000_000      # exactly at the limit
    assert err("text-repeater", input="a" * 100, count=10_000, separator="custom", custom="x").code == "OUTPUT_TOO_LARGE"


def test_fancy_unicode_text():
    assert txt("fancy-unicode-text", input="Hello 123", style="bold") == "\U0001d407\U0001d41e\U0001d425\U0001d425\U0001d428 \U0001d7cf\U0001d7d0\U0001d7d1"
    assert txt("fancy-unicode-text", input="h", style="italic") == "ℎ" and txt("fancy-unicode-text", input="BEF", style="script") == "ℬℰℱ"
    assert txt("fancy-unicode-text", input="CHRZ", style="fraktur") == "ℭℌℜℨ" and txt("fancy-unicode-text", input="CHNPQRZ", style="double-struck") == "ℂℍℕℙℚℝℤ"
    assert txt("fancy-unicode-text", input="ab", style="strikethrough") == "a̶b̶" and txt("fancy-unicode-text", input="a b", style="underline") == "a̲ b̲"
    assert txt("fancy-unicode-text", input="Hi!", style="fullwidth") == "Ｈｉ！" and txt("fancy-unicode-text", input="Hi there", style="small-caps") == "Hɪ ᴛʜᴇʀᴇ"
    assert txt("fancy-unicode-text", input="1 a", style="circled") == "① ⓐ"
    out = txt("fancy-unicode-text", input="Hello World 123").split("\n")
    assert len(out) == len(STYLE_NAMES) == 21 and out[0].startswith("Bold: ")
    # NFKC folds every Mathematical / circled / fullwidth / squared letter back to plain ASCII, which proves each code point is the right letter
    for name in STYLE_NAMES:
        if name in ("small-caps", "negative-circled", "negative-squared", "strikethrough", "underline"):
            continue
        styled = fancy("Hello World 1234567890", name)
        assert unicodedata.normalize("NFKC", styled).lower() == "hello world 1234567890", name
    assert txt("fancy-unicode-text", input="ក្រ", style="bold") == "ក្រ"       # Khmer passes through unchanged
    assert err("fancy-unicode-text", input="a", style="nope").code == "INVALID_OPTION"


def test_upside_down_text():
    assert txt("upside-down-text", input="Hello") == "ollǝH" and txt("upside-down-text", input="Hello", reverse=False) == "Hǝllo"
    assert txt("upside-down-text", input="ab\ncd") == "qɐ\npɔ" and txt("upside-down-text", input="ab", reverse=False) == "ɐq"
    sample = "Hello World 123 (ok)? a.b,c! [x] {y} <z>"
    assert txt("upside-down-text", input=txt("upside-down-text", input=sample)) == sample                 # flipping twice restores the text
    assert txt("upside-down-text", input="ក្រ") == "ក្រ"


def test_morse_code_converter():
    assert txt("morse-code-converter", input="SOS") == "... --- ..."
    enc = txt("morse-code-converter", input="Hello World", direction="encode")
    assert enc == ".... . .-.. .-.. --- / .-- --- .-. .-.. -.." and txt("morse-code-converter", input=enc) == "HELLO WORLD"
    assert txt("morse-code-converter", input="••• −−− •••") == "SOS"
    assert txt("morse-code-converter", input="... ___ ...") == "SOS"
    assert txt("morse-code-converter", input="A#B") == ".- -..." and txt("morse-code-converter", input="café") == "-.-. .- ..-. ."
    assert txt("morse-code-converter", input="12 34", direction="encode") == ".---- ..--- / ...-- ....-"
    assert txt("morse-code-converter", input=".- ......... -...", direction="decode") == "AB"            # an unknown code is skipped
    assert txt("morse-code-converter", input=".-\n-...") == "A\nB"
    assert txt("morse-code-converter", input="... --- ...   ...", direction="decode") == "SOS S"
    every = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,?'!/()&:;=+-_\"$@"
    assert txt("morse-code-converter", input=txt("morse-code-converter", input=every, direction="encode"), direction="decode") == every
    assert err("morse-code-converter", input="A#B", unknown="error").code == "UNSUPPORTED_INPUT"
    assert run("morse-code-converter", input="A#B").meta["skipped"] == "#"
    assert txt("morse-code-converter", input="###") == ""


def test_rot13_caesar_cipher():
    assert txt("rot13-caesar-cipher", input="Hello, World!") == "Uryyb, Jbeyq!"
    assert txt("rot13-caesar-cipher", input=txt("rot13-caesar-cipher", input="Hello, World!")) == "Hello, World!"
    assert txt("rot13-caesar-cipher", input="abc xyz", cipher="caesar", shift=3) == "def abc"
    assert txt("rot13-caesar-cipher", input="def abc", cipher="caesar", shift=3, direction="decode") == "abc xyz"
    assert txt("rot13-caesar-cipher", input="Zz", cipher="caesar", shift=1) == "Aa"
    brute = txt("rot13-caesar-cipher", input="Khoor", cipher="caesar", bruteForce=True).split("\n")
    assert len(brute) == 25 and brute[2] == "Shift  3: Hello"
    assert txt("rot13-caesar-cipher", input="2024 ab", cipher="rot5") == "7579 ab"
    assert txt("rot13-caesar-cipher", input="Hello 123", cipher="rot18") == "Uryyb 678"
    assert txt("rot13-caesar-cipher", input="Hello", cipher="rot47") == "w6==@"
    assert txt("rot13-caesar-cipher", input=txt("rot13-caesar-cipher", input="Hi~ 9!", cipher="rot47"), cipher="rot47") == "Hi~ 9!"
    assert txt("rot13-caesar-cipher", input="Ñandú") == "Ñna" + "qú"
    assert err("rot13-caesar-cipher", input="a", cipher="caesar", shift=26).code == "INVALID_OPTION"
    assert err("rot13-caesar-cipher", input="a" * 20_001, cipher="caesar", bruteForce=True).code == "INVALID_OPTION"


def test_nato_phonetic_converter():
    assert txt("nato-phonetic-converter", input="Hi 5") == "Hotel India / Five"
    assert txt("nato-phonetic-converter", input="Hi Al") == "Hotel India / Alpha Lima"
    assert txt("nato-phonetic-converter", input="AJ9", spelling="icao") == "Alfa Juliett Niner"
    assert txt("nato-phonetic-converter", input="a1", case="upper") == "ALPHA ONE" and txt("nato-phonetic-converter", input="a1", case="lower") == "alpha one"
    assert txt("nato-phonetic-converter", input="x", spelling="common") == "X-ray"
    assert txt("nato-phonetic-converter", input="Hotel India / Five", direction="decode") == "HI 5"
    assert txt("nato-phonetic-converter", input="alfa juliett x-ray XRAY niner", direction="decode") == "AJXX9"
    assert txt("nato-phonetic-converter", input="Hotel Foo India", direction="decode") == "HI"
    assert txt("nato-phonetic-converter", input="Hi!", direction="encode") == "Hotel India"
    assert txt("nato-phonetic-converter", input="café") == "Charlie Alpha Foxtrot Echo"
    sample = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    assert txt("nato-phonetic-converter", input=txt("nato-phonetic-converter", input=sample, spelling="icao"), direction="decode") == sample
    assert err("nato-phonetic-converter", input="A!", unknown="error").code == "UNSUPPORTED_INPUT"
    assert err("nato-phonetic-converter", input="Hotel Foo", direction="decode", unknown="error").code == "UNSUPPORTED_INPUT"


def test_random_text_picker():
    items = "a\nb\nc\nd\ne\n\n  \n"
    got = txt("random-text-picker", input=items, count=3).split("\n")
    assert len(got) == 3 and len(set(got)) == 3 and set(got) <= set("abcde")
    assert txt("random-text-picker", input=items, count=3, seed="s1") == txt("random-text-picker", input=items, count=3, seed="s1")
    assert len({txt("random-text-picker", input="\n".join(map(str, range(50))), seed=str(i)) for i in range(10)}) > 1
    assert len(txt("random-text-picker", input="x\ny", count=10, unique=False).split("\n")) == 10
    assert txt("random-text-picker", input="only") == "only"
    assert err("random-text-picker", input="a\nb", count=3).code == "INVALID_OPTION"
    assert err("random-text-picker", input="a\nb", count=0).code == "INVALID_OPTION"
    assert err("random-text-picker", input="a\nb", count=1001, unique=False).code == "INVALID_OPTION"
    seen = {txt("random-text-picker", input="a\nb\nc\nd") for _ in range(60)}
    assert seen == {"a", "b", "c", "d"}                                                                   # unseeded picks really are random


# ----------------------------------------------------------------------------------------------------------------- big inputs
@pytest.mark.parametrize("slug,opts", [
    ("remove-extra-spaces", {}), ("remove-line-breaks", {}), ("remove-empty-lines", {}), ("strip-punctuation-symbols", {}), ("normalize-unicode-text", {}),
    ("reverse-text", {}), ("shuffle-lines", {"seed": "x"}), ("add-line-numbers", {}), ("join-split-text", {}), ("extract-numbers", {}), ("extract-hashtags-mentions", {}),
    ("find-and-replace-text", {"find": "a", "replace": "b"}), ("filter-lines", {"pattern": "a"}), ("extract-urls", {}), ("extract-phone-numbers", {}),
])
def test_one_million_characters_finish_quickly(slug, opts):
    text = ("lorem ipsum, dolor 123 sit amet #tag @user a@b.com https://x.io 012-345-678\n" * 13000)[:1_000_000]
    t0 = time.time()
    r = run(slug, input=text, **opts)
    assert r.data and time.time() - t0 < 15, slug


# ----------------------------------------------------------------------------------------------------------------- HTTP
def test_http_api_runs_text_tools_end_to_end(call):
    r = call("remove-extra-spaces", options={"input": "  a    b  "})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/plain") and r.content.decode() == "a b"
    j = call("word-frequency-counter", options={"input": "b a a", "format": "json"})
    assert j.status_code == 200 and j.headers["content-type"].startswith("application/json") and json.loads(j.content)["words"][0]["word"] == "a"
    bad = call("text-repeater", options={"input": "a" * 20_000, "count": 10_000})
    assert bad.status_code == 413 and bad.json()["data"]["errorCode"] == "OUTPUT_TOO_LARGE"
    empty = call("remove-extra-spaces", options={"input": ""})
    assert empty.status_code == 400 and empty.json()["data"]["errorCode"] == "MISSING_OPTION"
    assert call("remove-extra-spaces", [("a.txt", b"abc")], options={"input": "a"}).status_code in (400, 415, 422)
    t0 = time.time()
    redos = call("find-and-replace-text", options={"input": "a" * 60 + "b", "find": "(a|aa)+$", "replace": "x", "mode": "regex"})
    assert redos.status_code in (200, 422, 504) and time.time() - t0 < 20


# ----------------------------------------------------------------------------------------------------------------- catalog
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "text-tools.json"


@pytest.mark.skipif(not CATALOG.exists(), reason="catalog JSON is not available next to the worker")
def test_catalog_lists_exactly_the_registered_text_tools():
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    tools = data["tools"] if isinstance(data, dict) else data
    assert [t["slug"] for t in tools] == TEXT_SLUGS and len(tools) == 30
    assert len({t["code"] for t in tools}) == 30 and len({t["sortOrder"] for t in tools}) == 30
    for t in tools:
        d = t["definition"]
        assert d["files"] is None and d["output"] == "text" and t["status"] == "READY" and t["strategy"] == "SERVER_PYTHON" and t["categoryCode"] == "cat_text"
        assert t["engineCode"] == t["slug"] and t["name"] and t["khName"] and t["shortDescription"] and t["khShortDesc"] and t["limitations"]
        assert re.search(r"[ក-៿]", t["khName"]) and re.search(r"[ក-៿]", t["khShortDesc"])
        names = [f["name"] for f in d["options"]]
        assert len(names) == len(set(names)) and names[0] == "input"
        main = d["options"][0]
        assert main["type"] == "textarea" and main.get("placeholder") and main.get("example") and main.get("rows")


@pytest.mark.skipif(not CATALOG.exists(), reason="catalog JSON is not available next to the worker")
def test_catalog_sample_defaults_produce_a_result_for_every_tool_and_options_are_all_understood():
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    tools = data["tools"] if isinstance(data, dict) else data
    failures = []
    for t in tools:
        opts = {}
        for f in t["definition"]["options"]:
            if f.get("example") not in (None, ""):
                opts[f["name"]] = f["example"]
            elif "default" in f and f["default"] not in (None, ""):
                opts[f["name"]] = f["default"]
        try:
            r = REGISTRY[t["slug"]].fn([], None, opts, LIM)
            assert r.data
        except Exception as e:  # noqa: BLE001
            failures.append((t["slug"], str(e)[:120]))
        # every select value the form can send must be accepted by the engine
        for f in t["definition"]["options"]:
            if f["type"] != "select":
                continue
            for v in f["options"]:
                try:
                    REGISTRY[t["slug"]].fn([], None, {**opts, f["name"]: v["value"]}, LIM)
                except ToolError as e:
                    if e.code == "INVALID_OPTION" and "must be one of" in e.message:
                        failures.append((t["slug"], f["name"], v["value"]))
                except Exception as e:  # noqa: BLE001
                    failures.append((t["slug"], f["name"], v["value"], str(e)[:80]))
    assert not failures, failures
