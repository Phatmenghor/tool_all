"""Category 24: Education, Career & Forms Tools (cat_edu). 16 tools on ReportLab, python-docx and the standard library; no network access."""
from __future__ import annotations

import csv as _csv
import datetime as dt
import html as _html
import io
import json
import math
import random
import re
import unicodedata

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, LETTER, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas as rl
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from . import xkit
from .acct_tools import _col, _date
from .chart_common import parse_table
from .doc_common import PDF_LIMITS, _BOLD, _FONT, build_pdf, esc, hex_color
from .gif_common import zip_bytes
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "edu"
xkit.group_limits(CAT, {
    "study": "Text boxes are limited (up to 1,000 lines). Dates must be YYYY-MM-DD. Results are study aids: always check citations against your institution's style guide.",
    "career": "Text boxes are limited. Documents are made on our server and deleted shortly after, and nothing is sent to an outside service. Always read and edit generated text before you send it.",
    "forms": PDF_LIMITS + " HTML snippets contain no scripts and escape every value you type.",
})
MM = 72 / 25.4
PAPER_OPT = sel("paper", "Paper size", "A4", [("A4", "A4"), ("LETTER", "US Letter")])
ACCENT = text("accent", "Accent colour", "#2563EB", "#2563EB", "#2563EB")


def _paper(n):
    return A4 if n == "A4" else LETTER


def _num(s, label, lo=None, hi=None) -> float:
    try:
        v = float(str(s).strip().replace(",", "").rstrip("%"))
    except ValueError:
        raise err("INVALID_NUMBER", f"{label} must be a number, not '{str(s)[:20]}'.") from None
    if not math.isfinite(v) or (lo is not None and v < lo) or (hi is not None and v > hi):
        raise err("INVALID_NUMBER", f"{label} must be between {lo} and {hi}.")
    return v


def _split(ln, n, label, sep="|"):
    parts = [x.strip() for x in ln.split(sep)]
    if len(parts) < n:
        raise err("INVALID_LINE", f"'{ln[:40]}' needs {n} parts separated by {sep}: {label}")
    return parts


# ------------------------------------------------------------------ citations (1, 2)
def _author(s: str):
    s = s.strip()
    if not s:
        return None
    if "," in s:
        last, _, first = s.partition(",")
    else:
        bits = s.split()
        last, first = (bits[-1], " ".join(bits[:-1])) if len(bits) > 1 else (s, "")
    return (last.strip(), first.strip())


def _initials(first: str) -> str:
    out = []
    for w in first.split():
        out.append("-".join(x[0].upper() + "." for x in w.split("-") if x))
    return " ".join(out)


def _pages(s: str) -> str:
    return re.sub(r"\s*[-–—]+\s*", "–", s.strip())


def _trim(s: str) -> str:
    return s.strip().rstrip(".") if s else ""


def _tail(s: str) -> str:
    s = s.strip()
    return s if not s or s[-1] in ".?!" else s + "."


def _link(c) -> str:
    if c.get("doi"):
        d = c["doi"].strip()
        return d if d.startswith("http") else "https://doi.org/" + re.sub(r"^doi:\s*", "", d, flags=re.I)
    return c.get("url", "").strip()


def _join(parts, sep=" "):
    return sep.join(x for x in parts if x)


def _pub(c):
    return f"{c['city']}: {c['publisher']}" if c["city"] and c["publisher"] else (c["publisher"] or c["city"])


def _apa(c):
    names = [f"{a[0]}, {_initials(a[1])}".strip().rstrip(",") for a in c["authors"]]
    if len(names) > 20:
        names = names[:19] + ["... " + names[-1]]
    ats = (", ".join(names[:-1]) + ", & " + names[-1]) if len(names) > 1 else (names[0] if names else "")
    t = c["type"]
    date = f"({c['year'] or 'n.d.'}" + (f", {c['month']} {c['day']}".rstrip() if t == "website" and c["month"] else "") + ")."
    if t == "book":
        body = _join([f"*{_trim(c['title'])}*" + (f" ({c['edition']} ed.)" if c["edition"] else "") + ".", _tail(c["publisher"])])
    elif t == "article":
        vol = f", *{c['volume']}*" if c["volume"] else ""
        iss = f"({c['issue']})" if c["issue"] else ""
        pg = f", {_pages(c['pages'])}" if c["pages"] else ""
        body = f"{_tail(c['title'])} *{c['container']}*{vol}{iss}{pg}."
    else:
        body = _tail(c["title"]) + (f" *{c['container']}*." if c["container"] else "")
    return _join([_tail(ats) if ats else "", date, body, _link(c)])


def _mla_authors(au):
    if not au:
        return ""
    if len(au) == 1:
        return f"{au[0][0]}, {au[0][1]}".strip().rstrip(",")
    if len(au) == 2:
        return f"{au[0][0]}, {au[0][1]}, and {au[1][1]} {au[1][0]}"
    return f"{au[0][0]}, {au[0][1]}, et al."


def _mla(c):
    a = _mla_authors(c["authors"])
    lead = _tail(a) if a else ""
    t = c["type"]
    if t == "book":
        return _join([lead, f"*{_trim(c['title'])}*." + (f" {c['edition']} ed.," if c["edition"] else ""), _join([c["publisher"], c["year"]], ", ") + "."])
    link = _link(c)
    if t == "article":
        parts = [f"*{c['container']}*"] + ([f"vol. {c['volume']}"] if c["volume"] else []) + ([f"no. {c['issue']}"] if c["issue"] else []) + ([c["year"]] if c["year"] else []) + ([f"pp. {_pages(c['pages'])}"] if c["pages"] else [])
        return _join([lead, f"\"{_tail(c['title'])}\"", ", ".join(parts) + ".", _tail(link) if link else ""])
    date = _join([c["day"], c["month"], c["year"]])
    acc = f"Accessed {c['accessed']}." if c["accessed"] else ""
    return _join([lead, f"\"{_tail(c['title'])}\"", (f"*{c['container']}*, " if c["container"] else "") + date + ("," if link else "."), (link + ".") if link else "", acc])


def _chicago(c):
    au = c["authors"]
    if not au:
        ats = ""
    elif len(au) == 1:
        ats = f"{au[0][0]}, {au[0][1]}"
    else:
        ats = ", ".join([f"{au[0][0]}, {au[0][1]}"] + [f"{a[1]} {a[0]}" for a in au[1:-1]]) + f", and {au[-1][1]} {au[-1][0]}"
    lead = _tail(ats.strip().rstrip(",")) if ats else ""
    t = c["type"]
    link = _link(c)
    if t == "book":
        return _join([lead, f"*{_trim(c['title'])}*." + (f" {c['edition']} ed." if c["edition"] else ""), _join([_pub(c), c["year"]], ", ") + "."])
    if t == "article":
        vol = (f" {c['volume']}" + (f", no. {c['issue']}" if c["issue"] else "")) if c["volume"] else ""
        return _join([lead, f"\"{_tail(c['title'])}\"", f"*{c['container']}*{vol}" + (f" ({c['year']})" if c["year"] else "") + (f": {_pages(c['pages'])}" if c["pages"] else "") + ".", _tail(link) if link else ""])
    date = _join([c["month"], (c["day"] + ",") if c["day"] else "", c["year"]])
    return _join([lead, f"\"{_tail(c['title'])}\"", (c["container"] + ".") if c["container"] else "", (date + ".") if date else "", _tail(link) if link else ""])


def _ieee(c):
    names = [f"{_initials(a[1])} {a[0]}".strip() for a in c["authors"]]
    if len(names) > 6:
        ats = names[0] + " et al."
    elif len(names) > 2:
        ats = ", ".join(names[:-1]) + ", and " + names[-1]
    else:
        ats = " and ".join(names)
    t = c["type"]
    link = _link(c)
    if t == "book":
        return _join([ats + "," if ats else "", f"*{_trim(c['title'])}*," + (f" {c['edition']} ed." if c["edition"] else ""), _join([_pub(c), c["year"]], ", ") + "."])
    if t == "article":
        parts = [f"*{c['container']}*"] + ([f"vol. {c['volume']}"] if c["volume"] else []) + ([f"no. {c['issue']}"] if c["issue"] else []) + ([f"pp. {_pages(c['pages'])}"] if c["pages"] else []) + ([c["year"]] if c["year"] else [])
        doi = f", doi: {re.sub('^https?://doi.org/', '', c['doi'])}" if c["doi"] else ""
        return _join([ats + "," if ats else "", f"\"{_trim(c['title'])},\"", ", ".join(parts) + doi + "."])
    acc = f" (accessed {c['accessed']})." if c["accessed"] else ""
    return _join([(ats + ".") if ats else "", f"\"{_tail(c['title'])}\"", (c["container"] + ".") if c["container"] else "", (f"[Online]. Available: {link}" + acc) if link else ""])


def _harvard(c):
    names = [f"{a[0]}, {_initials(a[1])}".strip().rstrip(",") for a in c["authors"]]
    ats = (", ".join(names[:-1]) + " and " + names[-1]) if len(names) > 1 else (names[0] if names else "")
    if len(names) > 3:
        ats = names[0] + " et al."
    lead = _join([ats, f"({c['year'] or 'n.d.'})"])
    t = c["type"]
    link = _link(c)
    if t == "book":
        return _join([lead, f"*{_trim(c['title'])}*." + (f" {c['edition']} edn." if c["edition"] else ""), (_pub(c) + ".") if _pub(c) else ""])
    if t == "article":
        vol = (f", {c['volume']}" + (f"({c['issue']})" if c["issue"] else "")) if c["volume"] else ""
        end = ("doi:" + re.sub("^https?://doi.org/", "", c["doi"]) + ".") if c["doi"] else (f"Available at: {link}." if link else "")
        return _join([lead, f"'{_trim(c['title'])}',", f"*{c['container']}*{vol}" + (f", pp. {_pages(c['pages'])}" if c["pages"] else "") + ".", end])
    acc = f" (Accessed: {c['accessed']})" if c["accessed"] else ""
    return _join([lead, f"*{_trim(c['title'])}*." + (f" {c['container']}." if c["container"] else ""), f"Available at: {link}{acc}." if link else ""])


def _bibkey(c) -> str:
    la = c["authors"][0][0] if c["authors"] else "anon"
    w = (re.sub(r"[^A-Za-z0-9 ]", "", c["title"]).split() or ["x"])[0]
    k = unicodedata.normalize("NFKD", la + c["year"] + w).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9]", "", k).lower() or "ref"


def _bibtex(c, key=None):
    et = {"book": "book", "article": "article", "website": "misc"}[c["type"]]
    esc_ = lambda s: re.sub(r"([&%$#_])", r"\\\1", s)
    f = []
    if c["authors"]:
        f.append(("author", " and ".join(f"{a[0]}, {a[1]}".strip().rstrip(",") for a in c["authors"])))
    f.append(("title", c["title"]))
    if c["type"] == "article":
        f += [("journal", c["container"]), ("year", c["year"]), ("volume", c["volume"]), ("number", c["issue"]), ("pages", re.sub(r"\s*[-–—]+\s*", "--", c["pages"])), ("doi", re.sub("^https?://doi.org/", "", c["doi"]))]
    elif c["type"] == "book":
        f += [("publisher", c["publisher"]), ("address", c["city"]), ("year", c["year"]), ("edition", c["edition"])]
    else:
        f += [("howpublished", c["container"]), ("year", c["year"]), ("url", c["url"]), ("note", f"Accessed {c['accessed']}" if c["accessed"] else "")]
    body = ",\n".join(f"  {k} = {{{(v if k in ('url', 'doi') else esc_(v))}}}" for k, v in f if v)
    return f"@{et}{{{key or _bibkey(c)},\n{body}\n}}"


STYLES = [("apa", "APA 7", _apa), ("mla", "MLA 9", _mla), ("chicago", "Chicago (bibliography)", _chicago), ("ieee", "IEEE", _ieee), ("harvard", "Harvard", _harvard)]
CITE_KEYS = ("year", "month", "day", "title", "container", "publisher", "city", "edition", "volume", "issue", "pages", "doi", "url", "accessed")


def _norm_cite(c):
    return {k: str(c.get(k, "")).strip() for k in CITE_KEYS} | {"type": c["type"], "authors": c["authors"]}


@tool(CAT, "citation-reference-generator", "study", "Citation & Reference Generator", "ឧបករណ៍បង្កើតការដកស្រង់ និងឯកសារយោង",
      "Fill in the details of a book, article or website and get the reference in APA 7, MLA 9, Chicago, IEEE, Harvard and BibTeX.",
      "បំពេញព័ត៌មានសៀវភៅ អត្ថបទ ឬគេហទំព័រ ហើយទទួលបានឯកសារយោងជា APA 7 MLA 9 Chicago IEEE Harvard និង BibTeX។",
      [sel("type", "Source type", "article", [("article", "Journal article"), ("book", "Book"), ("website", "Web page")]), area("authors", "Authors (one per line: Last, First)", "Smith, John A.\nDoe, Rita", required=False), text("year", "Year", "2020", "2020", "2020"), text("month", "Month (web pages)", "", "March", "March"), text("day", "Day (web pages)", "", "5", "5"),
       text("title", "Title", "Deep learning basics", "Title", "Deep learning basics"), text("container", "Journal or website name", "Journal of AI", "Journal of AI", "Journal of AI"), text("publisher", "Publisher (books)", "", "Oxford University Press", "Oxford University Press"), text("city", "City (books, Chicago, IEEE)", "", "London", "London"),
       text("edition", "Edition (e.g. 2nd)", "", "2nd", "2nd"), text("volume", "Volume", "12", "12", "12"), text("issue", "Issue", "3", "3", "3"), text("pages", "Pages (e.g. 45-67)", "45-67", "45-67", "45-67"), text("doi", "DOI", "10.1000/xyz123", "10.1000/xyz123", "10.1000/xyz123"), text("url", "URL", "", "https://example.org/page", "https://example.org/page"),
       text("accessed", "Date accessed", "", "5 March 2026", "5 March 2026")])
def citation_reference_generator(p, files_in, limits):
    au = [a for a in (_author(x) for x in lines_of(p["authors"], cap=40)) if a]
    if not p["title"].strip():
        raise err("MISSING_TITLE", "Please enter the title of the source.")
    if p["type"] == "article" and not p["container"].strip():
        raise err("MISSING_JOURNAL", "A journal article needs the journal name.")
    if p["url"].strip() and not re.match(r"^https?://", p["url"].strip(), re.I):
        raise err("INVALID_URL", "The URL must start with http:// or https://.")
    c = _norm_cite({"type": p["type"], "authors": au, **{k: p[k] for k in CITE_KEYS}})
    d = {"answer": f"{len(au)} author(s), {p['type']}, {c['year'] or 'no year'}", "note": "Words between *asterisks* should be set in italics in your document."}
    for k, n, fn in STYLES:
        d[k] = fn(c)
    d["bibtex"] = _bibtex(c)
    return rep(p, d, limits)


def _parse_bibtex(src: str):
    out, i, n = [], 0, len(src)
    head = re.compile(r"@(\w+)\s*\{", re.S)
    while True:
        m = head.search(src, i)
        if not m:
            break
        et = m.group(1).lower()
        j = m.end()
        depth, k = 1, j
        while k < n and depth:
            ch = src[k]
            if ch == "\\":
                k += 2
                continue
            depth += (ch == "{") - (ch == "}")
            k += 1
        body = src[j:k - 1]
        i = k
        if et in ("comment", "preamble", "string"):
            continue
        key, _, rest = body.partition(",")
        fields, pos = {}, 0
        fm = re.compile(r"\s*([A-Za-z][\w\-]*)\s*=\s*")
        while True:
            mm = fm.match(rest, pos)
            if not mm:
                break
            pos = mm.end()
            if pos >= len(rest):
                break
            if rest[pos] == "{":
                d2, q = 1, pos + 1
                while q < len(rest) and d2:
                    d2 += (rest[q] == "{") - (rest[q] == "}")
                    q += 1
                val, pos = rest[pos + 1:q - 1], q
            elif rest[pos] == '"':
                q = pos + 1
                while q < len(rest) and not (rest[q] == '"' and rest[q - 1] != "\\"):
                    q += 1
                val, pos = rest[pos + 1:q], q + 1
            else:
                q = pos
                while q < len(rest) and rest[q] not in ",\n":
                    q += 1
                val, pos = rest[pos:q].strip(), q
            fields[mm.group(1).lower()] = re.sub(r"\s+", " ", val.replace("\\&", "&").replace("\\%", "%").replace("\\_", "_").replace("{", "").replace("}", "")).strip()
            pos = re.compile(r"\s*,?").match(rest, pos).end()
        out.append((et, key.strip(), fields))
    return out


@tool(CAT, "bibtex-formatter-converter", "study", "BibTeX Formatter & Converter", "ឧបករណ៍រៀបចំ និងបំលែង BibTeX",
      "Clean and sort BibTeX entries, or turn them into APA, MLA, IEEE, Harvard, Chicago or JSON references.",
      "សម្អាត និងតម្រៀបធាតុ BibTeX ឬបំលែងវាទៅជាឯកសារយោង APA MLA IEEE Harvard Chicago ឬ JSON។",
      [area("bib", "BibTeX entries", "@article{smith2020,\n  author = {Smith, John A. and Doe, Rita},\n  title = {Deep learning basics},\n  journal = {Journal of AI},\n  year = 2020, volume = {12}, number = {3}, pages = {45--67},\n  doi = {10.1000/xyz123}\n}\n@book{lee2019, author={Lee, Min}, title={Data Handbook}, publisher={Acme Press}, year={2019}}"),
       sel("to", "Convert to", "clean", [("clean", "Clean BibTeX"), ("apa", "APA 7"), ("mla", "MLA 9"), ("chicago", "Chicago"), ("ieee", "IEEE"), ("harvard", "Harvard"), ("json", "JSON")]), boolean("sort", "Sort by key", True)], None, "bib|txt|json")
def bibtex_formatter_converter(p, files_in, limits):
    ents = _parse_bibtex(p["bib"])
    if not ents:
        raise err("NO_ENTRIES", "No BibTeX entries were found. Each entry starts with @article{key, ...}.")
    if len(ents) > 500:
        raise err("TOO_MANY_ENTRIES", "The limit is 500 entries.")
    warns, seen = [], set()
    for et, key, f in ents:
        if key in seen:
            warns.append(f"Duplicate key '{key}'.")
        seen.add(key)
        if not f.get("title"):
            warns.append(f"'{key}' has no title.")
        if not f.get("author") and not f.get("editor"):
            warns.append(f"'{key}' has no author.")
    if p["sort"]:
        ents.sort(key=lambda e: e[1].lower())

    def as_cite(et, f):
        t = "article" if et in ("article", "inproceedings", "incollection") else "book" if et in ("book", "phdthesis", "mastersthesis", "techreport", "proceedings") else "website"
        au = [a for a in (_author(x) for x in re.split(r"\s+and\s+", f.get("author", f.get("editor", "")))) if a]
        return _norm_cite({"type": t, "authors": au, "year": f.get("year", ""), "month": f.get("month", ""), "day": f.get("day", ""), "title": f.get("title", ""), "container": f.get("journal", f.get("booktitle", f.get("howpublished", f.get("site", "")))), "publisher": f.get("publisher", f.get("institution", f.get("school", ""))),
                           "city": f.get("address", ""), "edition": f.get("edition", ""), "volume": f.get("volume", ""), "issue": f.get("number", ""), "pages": f.get("pages", ""), "doi": f.get("doi", ""), "url": f.get("url", ""), "accessed": f.get("urldate", "")})
    meta = {"entries": len(ents), "warnings": len(warns), **({"warningList": " ".join(warns[:10])} if warns else {})}
    if p["to"] == "clean":
        outs = []
        order = ["author", "editor", "title", "journal", "booktitle", "publisher", "address", "year", "volume", "number", "pages", "edition", "doi", "url"]
        for et, key, f in ents:
            keys = [k for k in order if k in f] + sorted(k for k in f if k not in order)
            outs.append(f"@{et}{{{key},\n" + ",\n".join(f"  {k} = {{{f[k]}}}" for k in keys) + "\n}")
        return binary(p, ("\n\n".join(outs) + "\n").encode(), "references.bib", "application/x-bibtex", limits, meta)
    if p["to"] == "json":
        return binary(p, json.dumps([{"type": et, "key": key, **f} for et, key, f in ents], ensure_ascii=False, indent=2).encode(), "references.json", "application/json", limits, meta)
    fn = {k: f for k, _, f in STYLES}[p["to"]]
    lines = [fn(as_cite(et, f)) for et, key, f in ents]
    if p["to"] == "ieee":
        lines = [f"[{i}] {x}" for i, x in enumerate(lines, 1)]
    return binary(p, ("\n\n".join(lines) + "\n").encode(), f"references-{p['to']}.txt", "text/plain", limits, meta)


# ------------------------------------------------------------------ 3 quiz randomizer
def _parse_quiz(raw: str):
    qs, cur = [], None
    for ln in raw.replace("\r", "").split("\n"):
        s = ln.strip()
        if not s:
            continue
        m_c = re.match(r"^([A-Za-z])[\).:]\s+(.*)$", s)
        m_q = re.match(r"^(?:Q\s*)?(\d+)[\).:]\s+(.*)$", s, re.I)
        m_a = re.match(r"^answer\s*[:=]\s*([A-Za-z])", s, re.I)
        if m_q:
            cur = {"q": m_q.group(2).strip(), "c": [], "ans": None}
            qs.append(cur)
        elif m_a and cur is not None:
            cur["ans"] = m_a.group(1).upper()
        elif m_c and cur is not None:
            t = m_c.group(2).strip()
            cur["c"].append((t.rstrip("*").strip(), t.endswith("*")))
        elif cur is not None and not cur["c"]:
            cur["q"] += " " + s
    for i, q in enumerate(qs, 1):
        if len(q["c"]) < 2:
            raise err("INVALID_QUESTION", f"Question {i} needs at least two choices like 'A) text'.")
        if q["ans"]:
            idx = ord(q["ans"]) - 65
            if not 0 <= idx < len(q["c"]):
                raise err("INVALID_ANSWER", f"Question {i}: the answer {q['ans']} is not one of the choices.")
            q["c"] = [(t, j == idx) for j, (t, _) in enumerate(q["c"])]
        n = sum(1 for _, ok in q["c"] if ok)
        if n != 1:
            raise err("INVALID_ANSWER", f"Question {i} must have exactly one correct answer (mark it with * after the choice or add 'Answer: B'). Found {n}.")
    if not qs:
        raise err("EMPTY_INPUT", "No questions were found. Start each question with 1. or Q1.")
    return qs


def _exam_pdf(title, version, qs, paper, name_line):
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=_paper(paper), leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=18 * mm, title=f"{title} - Version {version}")
    body = ParagraphStyle("b", fontName=_FONT, fontSize=10.5, leading=14)
    bold = ParagraphStyle("bd", parent=body, fontName=_BOLD)
    ch = ParagraphStyle("ch", parent=body, leftIndent=14, spaceBefore=1)
    story = [Paragraph(f"{esc(title)} - Version {version}", ParagraphStyle("t", parent=bold, fontSize=16, leading=20)), Spacer(1, 4)]
    if name_line:
        story += [Paragraph("Name: ______________________________   Date: ______________   Score: ______", body), Spacer(1, 10)]
    for i, q in enumerate(qs, 1):
        story.append(Paragraph(f"{i}. {esc(q['q'])}", bold))
        story += [Paragraph(f"{chr(65 + j)}. {esc(t)}", ch) for j, (t, _) in enumerate(q["c"])]
        story.append(Spacer(1, 7))
    doc.build(story)
    return buf.getvalue()


@tool(CAT, "quiz-exam-randomizer-pdf", "study", "Quiz & Exam Randomizer PDF", "ឧបករណ៍លាយសំណួរប្រឡង PDF",
      "Turn multiple-choice questions into shuffled exam versions A, B, C and more as PDFs, plus a separate answer key PDF, in one ZIP.",
      "បំលែងសំណួរជ្រើសរើសទៅជាកំណែប្រឡងដែលលាយ A B C ជាដើមជា PDF ព្រមទាំង PDF កូនសោចម្លើយដាច់ដោយឡែក ក្នុង ZIP តែមួយ។",
      [text("title", "Exam title", "Geography quiz", "Title", "Geography quiz"), area("questions", "Questions (1. text, then A) B) C) choices; put * after the right choice, or add 'Answer: B')", "1. What is the capital of France?\nA) Berlin\nB) Paris*\nC) Madrid\nD) Rome\n\n2. Which planet is largest?\nA) Mars\nB) Earth\nC) Jupiter*\n\n3. How many continents are there?\nA) 5\nB) 6\nC) 7\nAnswer: C"),
       num("versions", "Number of versions", 3, 1, 6), boolean("shuffle_questions", "Shuffle question order", True), boolean("shuffle_choices", "Shuffle choices", True), num("seed", "Shuffle seed (same seed = same exams)", 1, 0, 999999), boolean("name_line", "Add a name and date line", True), PAPER_OPT], None, "zip")
def quiz_exam_randomizer_pdf(p, files_in, limits):
    qs = _parse_quiz(p["questions"])
    if len(qs) > 200:
        raise err("TOO_MANY_QUESTIONS", "The limit is 200 questions.")
    rnd = random.Random(p["seed"])
    members, key_rows = [], []
    for v in range(p["versions"]):
        letter = chr(65 + v)
        order = list(range(len(qs)))
        if p["shuffle_questions"]:
            rnd.shuffle(order)
        ver = []
        for oi in order:
            ch = list(qs[oi]["c"])
            if p["shuffle_choices"]:
                rnd.shuffle(ch)
            ver.append({"q": qs[oi]["q"], "c": ch, "orig": oi + 1})
        members.append((f"exam-{letter}.pdf", _exam_pdf(p["title"], letter, ver, p["paper"], p["name_line"])))
        key_rows.append((letter, [(i + 1, q["orig"], chr(65 + next(j for j, (_, ok) in enumerate(q["c"]) if ok)), next(t for t, ok in q["c"] if ok)) for i, q in enumerate(ver)]))
    kb = io.BytesIO()
    W, H = _paper(p["paper"])
    c = rl.Canvas(kb, pagesize=(W, H))
    y = H - 20 * MM
    c.setFont(_BOLD, 16)
    c.drawString(20 * MM, y, f"{p['title']} - Answer key")
    y -= 24
    for letter, rows in key_rows:
        if y < 40 * MM:
            c.showPage()
            y = H - 20 * MM
        c.setFont(_BOLD, 12)
        c.drawString(20 * MM, y, f"Version {letter}")
        y -= 16
        c.setFont(_FONT, 10)
        for qn, orig, ans, txt in rows:
            if y < 20 * MM:
                c.showPage()
                y = H - 20 * MM
                c.setFont(_FONT, 10)
            c.drawString(22 * MM, y, f"{qn}. {ans}   (original question {orig}: {txt[:60]})")
            y -= 13
        y -= 8
    c.save()
    members.append(("answer-key.pdf", kb.getvalue()))
    return binary(p, zip_bytes(members), "exam-versions.zip", "application/zip", limits, {"questions": len(qs), "versions": p["versions"], "files": len(members)})


# ------------------------------------------------------------------ 4 anki
@tool(CAT, "anki-flashcard-csv-tsv-builder", "study", "Anki & Quizlet Flashcard Builder", "ឧបករណ៍បង្កើតកាតរៀន Anki និង Quizlet",
      "Turn question and answer lines into a tab-separated file ready to import into Anki or Quizlet, with study statistics.",
      "បំលែងបន្ទាត់សំណួរ និងចម្លើយទៅជាឯកសារបំបែកដោយ tab ដែលរួចរាល់សម្រាប់នាំចូល Anki ឬ Quizlet ជាមួយស្ថិតិសិក្សា។",
      [area("cards", "Cards (question | answer | tags, optional)", "Capital of Cambodia | Phnom Penh | geography\nH2O | Water | chemistry\n7 x 8 | 56 | math\nLargest ocean | Pacific Ocean | geography"), sel("target", "Import into", "anki", [("anki", "Anki (front, back, tags)"), ("quizlet", "Quizlet (term, definition)")]),
       sel("format", "Result", "json", [("json", "Report with the file text"), ("tsv", "TSV file"), ("csv", "CSV file")]), num("days", "Study over how many days", 14, 1, 365), num("seconds", "Seconds per card review", 8, 2, 120), boolean("html_breaks", "Convert line breaks to <br> (Anki)", True)], None, "json|tsv|csv")
def anki_flashcard_csv_tsv_builder(p, files_in, limits):
    cards = []
    for i, ln in enumerate(lines_of(p["cards"], cap=2000), 1):
        sep = "|" if "|" in ln else "\t" if "\t" in ln else ","
        parts = [x.strip().strip('"') for x in ln.split(sep, 2)]
        if len(parts) < 2 or not parts[0] or not parts[1]:
            raise err("INVALID_CARD", f"Line {i} ('{ln[:40]}') needs a question and an answer, like: Question | Answer | tag")
        cards.append((parts[0], parts[1], parts[2].replace(" ", "_") if len(parts) > 2 else ""))
    if not cards:
        raise err("EMPTY_INPUT", "Please add at least one card.")
    seen, dup = set(), 0
    for q, _, _ in cards:
        dup += q.lower() in seen
        seen.add(q.lower())

    def cell(s):
        s = s.replace("\t", " ").replace("\\n", "\n")
        return s.replace("\n", "<br>") if p["html_breaks"] and p["target"] == "anki" else s.replace("\n", " ")
    rows = [[cell(a), cell(b)] + ([t] if p["target"] == "anki" else []) for a, b, t in cards]
    tsv = "\n".join("\t".join(r) for r in rows) + "\n"
    fw, bw = [len(a.split()) for a, _, _ in cards], [len(b.split()) for _, b, _ in cards]
    per_day = math.ceil(len(cards) / p["days"])
    stats = {"cards": len(cards), "duplicateFronts": dup, "avgWordsFront": round(sum(fw) / len(fw), 1), "avgWordsBack": round(sum(bw) / len(bw), 1), "longestBackWords": max(bw), "newCardsPerDay": per_day, "firstDayMinutes": round(per_day * p["seconds"] * 3 / 60, 1),
             "estimatedTotalMinutes": round(len(cards) * 4 * p["seconds"] / 60, 1), "tags": len({t for _, _, t in cards if t})}
    if p["format"] == "tsv":
        return binary(p, tsv.encode(), "flashcards.tsv", "text/tab-separated-values", limits, stats)
    if p["format"] == "csv":
        b = io.StringIO()
        _csv.writer(b).writerows(rows)
        return binary(p, b.getvalue().encode(), "flashcards.csv", "text/csv", limits, stats)
    how = "Anki: File > Import, choose the saved .tsv file, set the field separator to Tab and allow HTML." if p["target"] == "anki" else "Quizlet: Create > Import, paste the text and choose Tab between term and definition."
    return rep(p, {"answer": f"{len(cards)} cards, about {per_day} new cards per day", **stats, "howToImport": how, "importText": tsv.rstrip()}, limits)


# ------------------------------------------------------------------ 5 study schedule
@tool(CAT, "study-schedule-exam-planner", "study", "Study Schedule & Exam Planner", "ឧបករណ៍រៀបចំកាលវិភាគសិក្សា និងការប្រឡង",
      "Spread your study hours across the days before each exam, weighted by difficulty and urgency, and see any shortfall.",
      "បែងចែកម៉ោងសិក្សាក្នុងថ្ងៃមុនការប្រឡងនីមួយៗ តាមកម្រិតពិបាក និងភាពបន្ទាន់ ហើយមើលកង្វះខាត។",
      [text("start", "Start date (YYYY-MM-DD)", "2026-03-02", "2026-03-02", "2026-03-02"), area("subjects", "Subjects (name | exam date | difficulty 1-5 | hours needed, optional)", "Mathematics | 2026-03-12 | 5 | 12\nHistory | 2026-03-10 | 2 | 6\nChemistry | 2026-03-14 | 4 |"), num("hours", "Study hours per day", 3.0, 0.5, 16), sel("rest", "Rest day", "none", [("none", "No rest day"), ("sun", "Sunday"), ("sat", "Saturday"), ("both", "Saturday and Sunday")]),
       num("max_per_subject", "Most hours on one subject per day", 2.0, 0.5, 16)])
def study_schedule_exam_planner(p, files_in, limits):
    start = _date(p["start"], "The start date")
    subs = []
    for i, ln in enumerate(lines_of(p["subjects"], cap=30), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') needs: name | exam date | difficulty.")
        ex = _date(parts[1], f"The exam date on line {i}")
        if ex <= start:
            raise err("INVALID_DATES", f"The exam for '{parts[0][:20]}' is on or before the start date.")
        dif = _num(parts[2], f"Difficulty on line {i}", 1, 5)
        need = _num(parts[3], f"Hours needed on line {i}", 0.5, 1000) if len(parts) > 3 and parts[3] else dif * 5
        subs.append({"name": parts[0], "exam": ex, "dif": dif, "need": need, "left": need, "got": 0.0})
    if not subs:
        raise err("EMPTY_INPUT", "Please add at least one subject.")
    last = max(s["exam"] for s in subs)
    if (last - start).days > 365:
        raise err("TOO_LONG", "The plan can cover at most one year.")
    rest = {"none": (), "sun": (6,), "sat": (5,), "both": (5, 6)}[p["rest"]]
    days, d = [], start
    while d < last:
        plan = {}
        if d.weekday() not in rest:
            for _ in range(int(p["hours"] * 2)):
                act = [s for s in subs if s["exam"] > d and s["left"] > 1e-9 and plan.get(s["name"], 0) < p["max_per_subject"] - 1e-9]
                if not act:
                    break

                def urgency(s):
                    left_days = max(sum(1 for k in range((s["exam"] - d).days) if (d + dt.timedelta(days=k)).weekday() not in rest), 1)
                    return s["left"] / left_days * (0.8 + s["dif"] / 10)
                s = max(act, key=urgency)
                take = min(0.5, s["left"])
                s["left"] -= take
                s["got"] += take
                plan[s["name"]] = plan.get(s["name"], 0) + take
        exams = [s["name"] for s in subs if s["exam"] == d + dt.timedelta(days=1)]
        days.append({"date": str(d), "day": d.strftime("%a"), "plan": "; ".join(f"{k} {v:g}h" for k, v in plan.items()) or ("rest day" if d.weekday() in rest else "free"), "total hours": f"{sum(plan.values()):g}", "tomorrow": ("Exam: " + ", ".join(exams)) if exams else ""})
        d += dt.timedelta(days=1)
    summ = [{"subject": s["name"], "exam": str(s["exam"]), "hours needed": f"{s['need']:g}", "hours planned": f"{s['got']:g}", "shortfall": f"{s['left']:g}" if s["left"] > 1e-9 else "none"} for s in sorted(subs, key=lambda s: s["exam"])]
    short = sum(s["left"] for s in subs)
    return rep(p, {"answer": "Every subject fits in your time" if short < 1e-9 else f"{short:g} hours do not fit: add study hours or move something", "daysPlanned": len(days), "totalStudyHours": f"{sum(s['got'] for s in subs):g}", "shortfallHours": f"{short:g}", "subjects": summ, "dailyPlan": days}, limits)


# ------------------------------------------------------------------ 6 final grade
@tool(CAT, "weighted-final-grade-needed-calculator", "study", "Final Exam Score Needed Calculator", "ឧបករណ៍គណនាពិន្ទុត្រូវការនៅការប្រឡងចុងក្រោយ",
      "From your current scores and weights, find the exact score you need on the final exam to reach your target grade.",
      "ពីពិន្ទុបច្ចុប្បន្ន និងទម្ងន់របស់អ្នក រកពិន្ទុជាក់លាក់ដែលត្រូវការនៅការប្រឡងចុងក្រោយ ដើម្បីឈានដល់ពិន្ទុគោលដៅ។",
      [area("grades", "Graded work (name | score % | weight %)", "Homework | 90 | 20\nMidterm | 80 | 30"), num("final_weight", "Final exam weight (%)", 50.0, 0.1, 100), num("target", "Target course grade (%)", 85.0, 0, 100)])
def weighted_final_grade_needed_calculator(p, files_in, limits):
    got, wsum, rows = 0.0, 0.0, []
    for i, ln in enumerate(lines_of(p["grades"], cap=100), 1):
        n, sc, w = _split(ln, 3, "name | score % | weight %")[:3]
        sc, w = _num(sc, f"The score on line {i}", 0, 1000), _num(w, f"The weight on line {i}", 0, 100)
        got += sc * w / 100
        wsum += w
        rows.append({"item": n, "score %": f"{sc:g}", "weight %": f"{w:g}", "points earned": f"{sc * w / 100:.2f}"})
    fw = p["final_weight"]
    if abs(wsum + fw - 100) > 0.01:
        raise err("WEIGHTS_NOT_100", f"The weights add up to {wsum + fw:g}% (graded work {wsum:g}% + final {fw:g}%). They must total 100%.")
    need = (p["target"] - got) / (fw / 100)
    table = [{"grade": n, "course %": t, "needed on final": (f"{max((t - got) / (fw / 100), 0):.1f}%" if (t - got) / (fw / 100) <= 100 else "not reachable")} for n, t in (("A", 90), ("B", 80), ("C", 70), ("D", 60))]
    return rep(p, {"answer": f"You need {max(need, 0):.1f}% on the final" if need <= 100 else "The target cannot be reached", "currentPointsEarned": f"{got:.2f} of {wsum:g}", "currentAverage": f"{got / wsum * 100:.1f}%" if wsum else "n/a", "neededOnFinal": f"{need:.2f}%" if need > 0 else "0% (you have already reached it)",
                   "reachable": "yes" if need <= 100 else "no: even 100% is not enough", "gradeIfFinalIsZero": f"{got:.2f}%", "gradeIfFinalIs100": f"{got + fw:.2f}%", "otherTargets": table, "graded": rows}, limits)


# ------------------------------------------------------------------ 7 reading
@tool(CAT, "reading-time-comprehension-planner", "study", "Reading Time & Schedule Planner", "ឧបករណ៍គ្រោងពេលអាន និងកាលវិភាគអាន",
      "Estimate how long a book or document takes to read and plan daily reading sessions to finish by a date.",
      "ប៉ាន់ស្មានថាសៀវភៅ ឬឯកសារត្រូវចំណាយពេលអានប៉ុន្មាន ហើយគ្រោងវគ្គអានប្រចាំថ្ងៃដើម្បីបញ្ចប់តាមកាលបរិច្ឆេទ។",
      [sel("unit", "I know the", "pages", [("pages", "Number of pages"), ("words", "Number of words")]), num("amount", "Pages or words", 320, 1, 100000000), num("words_per_page", "Words per page", 250, 50, 1000), num("wpm", "Reading speed (words per minute)", 238, 50, 1500),
       sel("purpose", "Reading purpose", "normal", [("skim", "Skimming (1.5x faster)"), ("normal", "Normal reading"), ("study", "Careful study (about half speed)")]), num("daily_minutes", "Minutes you can read per day", 30, 1, 1440), text("start", "Start date (YYYY-MM-DD)", "2026-03-02", "2026-03-02", "2026-03-02"), text("deadline", "Finish by (optional)", "", "2026-03-31", "2026-03-31")])
def reading_time_comprehension_planner(p, files_in, limits):
    words = p["amount"] * (p["words_per_page"] if p["unit"] == "pages" else 1)
    speed = p["wpm"] * {"skim": 1.5, "normal": 1.0, "study": 0.5}[p["purpose"]]
    total = words / speed
    days = math.ceil(total / p["daily_minutes"] - 1e-9)
    start = _date(p["start"], "The start date")
    d = {"answer": f"{total / 60:.1f} hours in total, about {days} days at {p['daily_minutes']:g} min a day", "totalWords": int(words), "effectiveSpeedWpm": round(speed), "totalMinutes": round(total, 1), "totalHours": f"{int(total // 60)}h {round(total % 60)}min", "daysNeeded": days,
         "finishDate": str(start + dt.timedelta(days=days - 1)), ("pagesPerDay" if p["unit"] == "pages" else "wordsPerDay"): round(p["amount"] / days, 1)}
    if p["deadline"].strip():
        avail = (_date(p["deadline"], "The deadline") - start).days + 1
        if avail < 1:
            raise err("INVALID_DATES", "The deadline must not be before the start date.")
        need = total / avail
        d["minutesPerDayForDeadline"] = round(need, 1)
        d["deadlineCheck"] = "On track" if need <= p["daily_minutes"] else f"Too slow: you need {need - p['daily_minutes']:.0f} more minutes a day"
    d["sessionTip"] = "Sessions over 45 minutes work better with a short break." if p["daily_minutes"] > 45 else "Short daily sessions are easy to keep up."
    return rep(p, d, limits)


# ------------------------------------------------------------------ 8 resume
def _blocks(raw: str):
    out, cur = [], None
    for ln in raw.replace("\r", "").split("\n"):
        if not ln.strip():
            cur = None
            continue
        if ln.strip().startswith(("-", "•", "*")) and cur is not None:
            cur["bullets"].append(ln.strip().lstrip("-•* ").strip())
        else:
            cur = {"head": [x.strip() for x in ln.split("|")], "bullets": []}
            out.append(cur)
    return out


@tool(CAT, "ats-resume-cv-pdf-builder", "career", "ATS-Friendly Resume Builder", "ឧបករណ៍បង្កើតប្រវត្តិរូបសង្ខេបត្រូវគ្នានឹង ATS",
      "Build a clean one-column resume or CV as PDF or Word with standard headings that applicant tracking systems can read.",
      "បង្កើតប្រវត្តិរូបសង្ខេបមួយជួរឈរស្អាត ជា PDF ឬ Word ជាមួយចំណងជើងស្តង់ដារដែលប្រព័ន្ធតាមដានអ្នកដាក់ពាក្យអាចអានបាន។",
      [text("name", "Full name", "Sok Dara", "Full name", "Sok Dara"), text("headline", "Professional headline", "Software Engineer", "Software Engineer", "Software Engineer"), text("email", "Email", "dara@example.com", "dara@example.com", "dara@example.com"), text("phone", "Phone", "+855 12 345 678", "+855 12 345 678", "+855 12 345 678"),
       text("location", "Location", "Phnom Penh, Cambodia", "City, Country", "Phnom Penh, Cambodia"), text("links", "Links (LinkedIn, portfolio)", "linkedin.com/in/dara", "linkedin.com/in/you", "linkedin.com/in/dara"), area("summary", "Professional summary", "Backend engineer with 6 years of experience building payment systems.", required=False),
       area("experience", "Experience (Title | Company | Location | Dates, then - bullets; blank line between jobs)", "Senior Engineer | Acme Bank | Phnom Penh | 2021 - Present\n- Led a team of 5 building a payment API\n- Cut settlement time by 40%\n\nEngineer | Beta Tech | Phnom Penh | 2018 - 2021\n- Built reporting tools used by 200 staff"),
       area("education", "Education (Degree | School | Location | Dates)", "BSc Computer Science | Royal University | Phnom Penh | 2014 - 2018", required=False), area("skills", "Skills (comma separated)", "Java, Python, SQL, Docker, REST APIs", required=False), area("certs", "Certifications (one per line)", "AWS Certified Developer", required=False),
       sel("format", "File type", "pdf", [("pdf", "PDF"), ("docx", "Word (DOCX)")]), PAPER_OPT], None, "pdf|docx")
def ats_resume_cv_pdf_builder(p, files_in, limits):
    if not p["name"].strip():
        raise err("MISSING_NAME", "Please enter your name.")
    r = {"name": p["name"].strip(), "headline": p["headline"].strip(), "contact": " | ".join(x.strip() for x in (p["email"], p["phone"], p["location"], p["links"]) if x.strip()), "summary": p["summary"].strip(), "exp": _blocks(p["experience"]), "edu": _blocks(p["education"]),
         "skills": [s.strip() for s in re.split(r"[,\n;]", p["skills"]) if s.strip()], "certs": lines_of(p["certs"], cap=30)}
    meta = {"jobs": len(r["exp"]), "skills": len(r["skills"]), "words": len(re.findall(r"\w+", json.dumps(r)))}
    sections = [s for s in (("PROFESSIONAL SUMMARY", "p", r["summary"]), ("EXPERIENCE", "b", r["exp"]), ("EDUCATION", "b", r["edu"]), ("SKILLS", "p", ", ".join(r["skills"])), ("CERTIFICATIONS", "l", r["certs"])) if s[2]]
    if p["format"] == "docx":
        from docx import Document
        from docx.shared import Pt
        doc = Document()
        doc.styles["Normal"].font.name = "Calibri"
        doc.styles["Normal"].font.size = Pt(10.5)
        run = doc.add_paragraph().add_run(r["name"])
        run.bold, run.font.size = True, Pt(20)
        for line in (r["headline"], r["contact"]):
            if line:
                doc.add_paragraph(line)
        for title, kind, body in sections:
            doc.add_heading(title.title(), level=2)
            if kind == "p":
                doc.add_paragraph(body)
            elif kind == "l":
                for x in body:
                    doc.add_paragraph(x, style="List Bullet")
            else:
                for b in body:
                    para = doc.add_paragraph()
                    para.add_run(" - ".join(x for x in b["head"][:2] if x)).bold = True
                    rest = " | ".join(x for x in b["head"][2:] if x)
                    if rest:
                        para.add_run("  " + rest)
                    for bl in b["bullets"]:
                        doc.add_paragraph(bl, style="List Bullet")
        buf = io.BytesIO()
        doc.save(buf)
        return binary(p, buf.getvalue(), "resume.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", limits, meta)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=_paper(p["paper"]), leftMargin=18 * mm, rightMargin=18 * mm, topMargin=15 * mm, bottomMargin=15 * mm, title=f"{r['name']} - Resume", author=r["name"])
    body = ParagraphStyle("b", fontName=_FONT, fontSize=10, leading=13.5)
    bold = ParagraphStyle("bd", parent=body, fontName=_BOLD)
    head = ParagraphStyle("h", parent=bold, fontSize=11, spaceBefore=9, spaceAfter=2)
    story = [Paragraph(esc(r["name"]), ParagraphStyle("n", parent=bold, fontSize=20, leading=24))]
    if r["headline"]:
        story.append(Paragraph(esc(r["headline"]), ParagraphStyle("hl", parent=body, fontSize=11.5, leading=15)))
    if r["contact"]:
        story.append(Paragraph(esc(r["contact"]), body))
    for title, kind, bodyv in sections:
        story += [Paragraph(title, head), Table([[""]], colWidths=[174 * mm], rowHeights=[1], style=[("LINEABOVE", (0, 0), (-1, 0), 0.8, colors.black)]), Spacer(1, 3)]
        if kind == "p":
            story.append(Paragraph(esc(bodyv), body))
        elif kind == "l":
            story += [Paragraph("• " + esc(x), body) for x in bodyv]
        else:
            for b in bodyv:
                hd = b["head"]
                story.append(Paragraph(f"<b>{esc(' - '.join(x for x in hd[:2] if x))}</b>" + (f"  {esc(' | '.join(x for x in hd[2:] if x))}" if len(hd) > 2 else ""), body))
                story += [Paragraph("• " + esc(x), ParagraphStyle("bl", parent=body, leftIndent=10)) for x in b["bullets"]]
                story.append(Spacer(1, 4))
    doc.build(story)
    return binary(p, buf.getvalue(), "resume.pdf", "application/pdf", limits, meta)


# ------------------------------------------------------------------ 9 cover letter
@tool(CAT, "cover-letter-generator", "career", "Cover Letter Generator", "ឧបករណ៍បង្កើតលិខិតគម្រប",
      "Write a formatted cover letter from the role, company, your highlights and a tone, as text or a PDF.",
      "សរសេរលិខិតគម្របដែលមានទម្រង់ពីតួនាទី ក្រុមហ៊ុន ចំណុចលេចធ្លោរបស់អ្នក និងសម្លេង ជាអត្ថបទ ឬ PDF។",
      [text("name", "Your name", "Sok Dara", "Your name", "Sok Dara"), text("contact", "Your email and phone", "dara@example.com | +855 12 345 678", "", "dara@example.com | +855 12 345 678"), text("role", "Role you apply for", "Backend Engineer", "Role", "Backend Engineer"), text("company", "Company", "Acme Bank", "Company", "Acme Bank"),
       text("manager", "Hiring manager (optional)", "Ms. Chan", "", "Ms. Chan"), text("date", "Date (YYYY-MM-DD)", "2026-03-06", "2026-03-06", "2026-03-06"), area("highlights", "Your highlights (one per line)", "6 years building payment APIs\nLed a team of 5 engineers\nCut settlement time by 40%"), text("why", "Why this company (one sentence)", "your commitment to safe digital payments", "", "your commitment to safe digital payments"),
       sel("tone", "Tone", "confident", [("formal", "Formal"), ("friendly", "Friendly"), ("confident", "Confident")]), sel("format", "Result", "txt", [("txt", "Text file"), ("pdf", "PDF")]), PAPER_OPT], None, "txt|pdf")
def cover_letter_generator(p, files_in, limits):
    d = _date(p["date"], "The date")
    hl = lines_of(p["highlights"], cap=8)
    if not hl:
        raise err("EMPTY_INPUT", "Please add at least one highlight.")
    if not p["role"].strip() or not p["company"].strip():
        raise err("MISSING_FIELD", "The role and the company are both needed.")
    greet = f"Dear {p['manager'].strip()}," if p["manager"].strip() else "Dear Hiring Manager,"
    tone = p["tone"]
    opener = {"formal": f"I am writing to apply for the position of {p['role']} at {p['company']}.", "friendly": f"I was excited to see the {p['role']} opening at {p['company']}, and I would love to be considered.", "confident": f"I am the {p['role']} that {p['company']} is looking for, and I am eager to show how I can contribute from day one."}[tone]
    why = f" I am especially drawn to {p['company']} because of {p['why'].strip().rstrip('.')}." if p["why"].strip() else ""
    bullets = "\n".join(f"- {h.rstrip('.')}." for h in hl)
    close = {"formal": "I would welcome the opportunity to discuss my application further. Thank you for your time and consideration.", "friendly": "I would really enjoy talking about how I can help. Thank you for reading, and I hope to hear from you soon!", "confident": "I would welcome a conversation about how I can help your team reach its goals. Thank you for your time."}[tone]
    sign = {"formal": "Yours sincerely,", "friendly": "Warm regards,", "confident": "Best regards,"}[tone]
    body = f"{d.strftime('%d %B %Y')}\n\n{greet}\n\n{opener}{why}\n\nHere is what I would bring to the role:\n{bullets}\n\n{close}\n\n{sign}\n{p['name']}"
    letter = f"{p['name']}\n{p['contact']}\n\n{body}\n"
    meta = {"words": len(letter.split()), "tone": tone}
    if p["format"] == "pdf":
        pdf = build_pdf(title="", from_block=f"{p['name']}\n{p['contact']}", to_block="", meta=[], sections=[("", body)], accent="#374151", footer="", paper=p["paper"])
        return binary(p, pdf, "cover-letter.pdf", "application/pdf", limits, meta)
    return binary(p, letter.encode(), "cover-letter.txt", "text/plain", limits, meta)


# ------------------------------------------------------------------ 10 tenure
def _add_months(a: dt.date, months: int) -> dt.date:
    mo = a.month - 1 + months
    y, m = a.year + mo // 12, mo % 12 + 1
    last = (dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1)).day
    return dt.date(y, m, min(a.day, last))


def _ymd(a: dt.date, b: dt.date):
    months = (b.year - a.year) * 12 + b.month - a.month - (1 if b.day < a.day else 0)
    y, m = divmod(months, 12)
    return y, m, (b - _add_months(a, months)).days


@tool(CAT, "work-experience-tenure-calculator", "career", "Work Experience & Tenure Calculator", "ឧបករណ៍គណនាបទពិសោធន៍ការងារ និងរយៈពេលបម្រើការ",
      "Add up job date ranges (overlapping or not, without double counting) into exact years, months and days, and find the gaps.",
      "បូកជួរកាលបរិច្ឆេទការងារ (ត្រួតគ្នា ឬមិនត្រួត ដោយមិនរាប់ពីរដង) ជាឆ្នាំ ខែ និងថ្ងៃច្បាស់លាស់ ហើយរកគម្លាត។",
      [area("jobs", "Jobs (start | end or 'present' | label, optional)", "2018-03-01 | 2021-06-30 | Beta Tech\n2021-01-01 | 2022-12-31 | Freelance\n2023-02-01 | present | Acme Bank"), text("as_of", "Count 'present' up to (YYYY-MM-DD)", "2026-03-01", "2026-03-01", "2026-03-01"), num("gap_days", "Report gaps longer than (days)", 30, 0, 3650)])
def work_experience_tenure_calculator(p, files_in, limits):
    asof = _date(p["as_of"], "The as-of date")
    rng = []
    for i, ln in enumerate(lines_of(p["jobs"], cap=200), 1):
        parts = _split(ln, 2, "start | end")
        s = _date(parts[0], f"The start on line {i}")
        e = asof if parts[1].lower() in ("present", "now", "current", "today") else _date(parts[1], f"The end on line {i}")
        if e < s:
            raise err("INVALID_DATES", f"Line {i}: the end date is before the start date.")
        rng.append((s, e, parts[2] if len(parts) > 2 else ""))
    if not rng:
        raise err("EMPTY_INPUT", "Please add at least one job.")
    rng.sort()
    merged = []
    for s, e, _ in rng:
        if merged and s <= merged[-1][1] + dt.timedelta(days=1):
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    rows = []
    for s, e, lab in rng:
        y, m, d = _ymd(s, e + dt.timedelta(days=1))
        rows.append({"job": lab or "(no label)", "from": str(s), "to": str(e), "length": f"{y}y {m}m {d}d", "days": (e - s).days + 1})
    tm = td = tdays = 0
    mrows = []
    for s, e in merged:
        y, m, d = _ymd(s, e + dt.timedelta(days=1))
        tm += y * 12 + m
        td += d
        tdays += (e - s).days + 1
        mrows.append({"from": str(s), "to": str(e), "length": f"{y}y {m}m {d}d"})
    tm += td // 30
    td %= 30
    gaps = [{"from": str(merged[i][1] + dt.timedelta(days=1)), "to": str(merged[i + 1][0] - dt.timedelta(days=1)), "days": (merged[i + 1][0] - merged[i][1]).days - 1} for i in range(len(merged) - 1) if (merged[i + 1][0] - merged[i][1]).days - 1 > p["gap_days"]]
    d = {"answer": f"{tm // 12} years, {tm % 12} months, {td} days of experience", "totalYears": tm // 12, "totalMonths": tm % 12, "totalDays": td, "totalCalendarDays": tdays, "decimalYears": round(tdays / 365.25, 2), "overlapDaysNotCounted": sum(r["days"] for r in rows) - tdays, "jobs": rows, "countedPeriods": mrows}
    if gaps:
        d["gaps"] = gaps
    return rep(p, d, limits)


# ------------------------------------------------------------------ 11 tracker
@tool(CAT, "job-application-tracker-csv-builder", "career", "Job Application Tracker Summary", "ឧបករណ៍សង្ខេបការតាមដានពាក្យសុំការងារ",
      "Summarise a CSV of job applications by stage, with response and interview rates and follow-ups that are due.",
      "សង្ខេប CSV នៃពាក្យសុំការងារតាមដំណាក់កាល ជាមួយអត្រាឆ្លើយតប សម្ភាសន៍ និងការតាមដានដែលដល់ពេល។",
      [area("rows", "Applications (CSV: company, role, applied, stage, follow_up)", "company,role,applied,stage,follow_up\nAcme Bank,Backend Engineer,2026-02-01,interview,2026-03-08\nBeta Tech,Developer,2026-02-05,applied,2026-02-19\nCato Ltd,Analyst,2026-02-10,rejected,\nDelta Co,Engineer,2026-02-12,offer,2026-03-10\nEcho,QA,2026-02-20,screen,2026-03-01"), text("as_of", "Today's date (YYYY-MM-DD)", "2026-03-06", "2026-03-06", "2026-03-06")])
def job_application_tracker_csv_builder(p, files_in, limits):
    heads, rows = parse_table(p["rows"], header=True, min_cols=3, label="applications")
    ci, ri, ai, si = _col(heads, "company", "employer"), _col(heads, "role", "position", "title"), _col(heads, "applied", "date", "applied_date"), _col(heads, "stage", "status")
    fi = _col(heads, "follow_up", "followup", "next", required=False)
    asof = _date(p["as_of"], "Today's date")
    order = ["applied", "screen", "interview", "offer", "accepted", "rejected", "withdrawn", "ghosted"]
    alias = {"screening": "screen", "phone screen": "screen", "interviewing": "interview", "interviews": "interview", "no response": "ghosted"}
    cnt, due, active, apps = {}, [], [], 0
    for n, r in enumerate(rows, 2):
        st = str(r[si]).strip().lower()
        st = alias.get(st, st)
        if st not in order:
            raise err("UNKNOWN_STAGE", f"Row {n}: the stage '{st[:20]}' is not known. Use: {', '.join(order)}.")
        a = _date(str(r[ai]), f"The applied date on row {n}")
        cnt[st] = cnt.get(st, 0) + 1
        apps += 1
        if st in ("applied", "screen", "interview"):
            active.append((asof - a).days)
        if fi is not None and str(r[fi]).strip():
            f = _date(str(r[fi]), f"The follow-up date on row {n}")
            if f <= asof and st in ("applied", "screen", "interview", "offer"):
                due.append({"company": str(r[ci]).strip(), "role": str(r[ri]).strip(), "stage": st, "follow up": str(f), "days overdue": (asof - f).days})
    responded = apps - cnt.get("applied", 0) - cnt.get("ghosted", 0)
    reached = sum(cnt.get(k, 0) for k in ("interview", "offer", "accepted"))
    d = {"answer": f"{apps} applications, {responded / apps * 100:.0f}% response rate, {reached} reached interview or better", "applications": apps, "responseRate": f"{responded / apps * 100:.1f}%", "interviewRate": f"{reached / apps * 100:.1f}%", "offerRate": f"{(cnt.get('offer', 0) + cnt.get('accepted', 0)) / apps * 100:.1f}%",
         "stillActive": len(active), "avgDaysActiveSinceApplied": round(sum(active) / len(active), 1) if active else 0, "byStage": [{"stage": s, "count": cnt[s], "share %": f"{cnt[s] / apps * 100:.1f}"} for s in order if s in cnt]}
    if due:
        d["followUpsDue"] = sorted(due, key=lambda x: -x["days overdue"])
    return rep(p, d, limits)


# ------------------------------------------------------------------ 12 STAR
@tool(CAT, "star-interview-answer-builder", "career", "STAR Interview Answer Builder", "ឧបករណ៍បង្កើតចម្លើយសម្ភាសន៍ STAR",
      "Combine your Situation, Task, Action and Result into a polished interview story and check its length and speaking time.",
      "ផ្សំស្ថានភាព កិច្ចការ សកម្មភាព និងលទ្ធផលរបស់អ្នកទៅជារឿងសម្ភាសន៍ដ៏ត្រចះត្រចង់ ហើយពិនិត្យប្រវែង និងពេលនិយាយ។",
      [text("question", "Interview question (optional)", "Tell me about a time you solved a hard problem.", "", "Tell me about a time you solved a hard problem."), area("situation", "Situation", "Our payment system slowed down during the month-end rush."), area("task", "Task", "I had to find the cause and restore speed within two days."),
       area("action", "Action", "I profiled the database queries, found a missing index and rewrote two slow reports. I also set up an alert for slow queries."), area("result", "Result", "Response time dropped by 60% and month-end processing finished 3 hours earlier. No complaints came in the following quarter."), num("wpm", "Speaking speed (words per minute)", 130, 80, 200)])
def star_interview_answer_builder(p, files_in, limits):
    parts = {k: p[k].strip() for k in ("situation", "task", "action", "result")}
    for k, v in parts.items():
        if not v:
            raise err("MISSING_PART", f"Please fill in the {k.capitalize()} box.")
    tidy = lambda s: s if s[-1] in ".!?" else s + "."
    story = " ".join(tidy(parts[k]) for k in ("situation", "task", "action", "result"))
    wc = {k: len(v.split()) for k, v in parts.items()}
    total = sum(wc.values())
    secs = total / p["wpm"] * 60
    tips = []
    if wc["action"] / total < 0.4:
        tips.append("Spend more time on your Action: interviewers want to hear what you did, ideally 40 to 60% of the story.")
    if not re.search(r"\d", parts["result"]):
        tips.append("Add a number to your Result (a percentage, a time or an amount) to make it concrete.")
    if re.search(r"\bwe\b", parts["action"], re.I) and not re.search(r"\bI\b", parts["action"]):
        tips.append("Use 'I' in your Action so it is clear what you personally did, not just the team.")
    if secs > 150:
        tips.append("The story takes more than 2.5 minutes to say. Trim the Situation and Task.")
    if secs < 45:
        tips.append("The story is under 45 seconds. Add detail to the Action and Result.")
    d = {"answer": f"{total} words, about {int(secs // 60)}:{int(secs % 60):02d} to say", "totalWords": total, "speakingTimeSeconds": round(secs), "balance": ", ".join(f"{k.capitalize()} {wc[k] / total * 100:.0f}%" for k in wc),
         "lengthCheck": "good (45 seconds to 2.5 minutes)" if 45 <= secs <= 150 else "outside the usual 1 to 2 minute range", "story": (f"Question: {p['question'].strip()}\n\n" if p["question"].strip() else "") + story}
    if tips:
        d["tips"] = [{"tip": t} for t in tips]
    return rep(p, d, limits)


# ------------------------------------------------------------------ 13 survey
@tool(CAT, "printable-survey-questionnaire-pdf", "forms", "Printable Survey Questionnaire PDF", "ឧបករណ៍បង្កើតកម្រងសំណួរសម្រាប់បោះពុម្ព PDF",
      "Turn a list of questions (multiple choice, Likert scale, yes/no and open text) into a clean printable survey form.",
      "បំលែងបញ្ជីសំណួរ (ជ្រើសរើស មាត្រដ្ឋាន Likert បាទ/ចាស ឬអត្ថបទបើក) ទៅជាទម្រង់កម្រងសំណួរស្អាតដែលអាចបោះពុម្ពបាន។",
      [text("title", "Survey title", "Customer feedback survey", "Title", "Customer feedback survey"), area("intro", "Introduction (optional)", "Thank you for your time. Your answers are anonymous.", required=False),
       area("questions", "Questions (# Section; [mcq] Question | A; B; C; [likert] Question; [yesno] Question; [open] Question)", "# About your visit\n[mcq] How did you hear about us? | Friend; Social media; Search; Other\n[yesno] Was it your first visit?\n# Your experience\n[likert] The staff were helpful\n[likert] The prices were fair\n[open] What could we improve?"),
       sel("scale", "Likert scale", "5", [("5", "5 points (Strongly disagree to Strongly agree)"), ("7", "7 points"), ("4", "4 points (no neutral)")]), num("lines", "Lines for each open answer", 4, 1, 12), ACCENT, PAPER_OPT], None, "pdf")
def printable_survey_questionnaire_pdf(p, files_in, limits):
    qs = []
    for i, ln in enumerate(lines_of(p["questions"], cap=200), 1):
        if ln.startswith("#"):
            qs.append(("h", ln.lstrip("# ").strip(), []))
            continue
        m = re.match(r"^\[(mcq|likert|yesno|open)\]\s*(.*)$", ln, re.I)
        if not m:
            raise err("INVALID_QUESTION", f"Line {i} ('{ln[:40]}') must start with [mcq], [likert], [yesno] or [open], or with # for a section.")
        t = m.group(1).lower()
        q, _, opts = m.group(2).partition("|")
        o = [x.strip() for x in opts.split(";") if x.strip()]
        if t == "mcq" and len(o) < 2:
            raise err("INVALID_QUESTION", f"Line {i}: a multiple-choice question needs options after a | separated by ;")
        qs.append((t, q.strip(), o))
    n_q = [x for x in qs if x[0] != "h"]
    if not n_q:
        raise err("EMPTY_INPUT", "Please add at least one question.")
    pg = _paper(p["paper"])
    W, H = pg
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=pg)
    m = 20 * MM
    acc = hex_color(p["accent"])
    labels = {"5": ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"], "7": ["1", "2", "3", "4", "5", "6", "7"], "4": ["Strongly disagree", "Disagree", "Agree", "Strongly agree"]}[p["scale"]]
    y = H - m

    def need(h):
        nonlocal y
        if y - h < m:
            c.showPage()
            y = H - m
    c.setFillColor(acc)
    c.setFont(_BOLD, 18)
    c.drawString(m, y - 14, p["title"][:70])
    y -= 30
    if p["intro"].strip():
        c.setFillColorRGB(0.25, 0.25, 0.25)
        c.setFont(_FONT, 10)
        for ln in simpleSplit(p["intro"], _FONT, 10, W - 2 * m):
            c.drawString(m, y, ln)
            y -= 13
        y -= 6
    qn = 0
    for t, q, o in qs:
        if t == "h":
            need(40)
            y -= 6
            c.setFillColor(acc)
            c.setFont(_BOLD, 12)
            c.drawString(m, y - 12, q)
            c.setStrokeColor(acc)
            c.line(m, y - 16, W - m, y - 16)
            y -= 28
            continue
        qn += 1
        wrapped = simpleSplit(f"{qn}. {q}", _BOLD, 10.5, W - 2 * m)
        need(len(wrapped) * 14 + {"mcq": len(o) * 15 + 4, "likert": 34, "yesno": 20, "open": p["lines"] * 20 + 4}[t] + 10)
        c.setFillColorRGB(0.07, 0.07, 0.07)
        c.setFont(_BOLD, 10.5)
        for ln in wrapped:
            c.drawString(m, y - 11, ln)
            y -= 14
        c.setFont(_FONT, 10)
        c.setStrokeColorRGB(0.2, 0.2, 0.2)
        c.setLineWidth(0.8)
        if t == "mcq":
            for x in o:
                c.rect(m + 8, y - 11, 9, 9)
                c.drawString(m + 24, y - 10, x[:90])
                y -= 15
        elif t == "yesno":
            for k, x in enumerate(("Yes", "No")):
                c.rect(m + 8 + k * 60, y - 13, 9, 9)
                c.drawString(m + 24 + k * 60, y - 12, x)
            y -= 20
        elif t == "likert":
            cw = (W - 2 * m - 16) / len(labels)
            for k, lab in enumerate(labels):
                cx = m + 8 + cw * (k + 0.5)
                c.circle(cx, y - 8, 5)
                c.setFont(_FONT, 7)
                for j, part in enumerate(simpleSplit(lab, _FONT, 7, cw - 2)[:2]):
                    c.drawCentredString(cx, y - 23 - j * 8, part)
            c.setFont(_FONT, 10)
            y -= 34
        else:
            for k in range(p["lines"]):
                c.line(m + 8, y - 16 - k * 20, W - m, y - 16 - k * 20)
            y -= p["lines"] * 20 + 4
        y -= 10
    c.save()
    return binary(p, buf.getvalue(), "survey.pdf", "application/pdf", limits, {"questions": len(n_q), "sections": sum(1 for x in qs if x[0] == "h")})


# ------------------------------------------------------------------ 14 HTML form
_FIELD_TYPES = ("text", "email", "tel", "url", "number", "date", "textarea", "select", "radio", "checkbox", "rating")


@tool(CAT, "html-feedback-form-generator", "forms", "HTML Feedback Form Generator", "ឧបករណ៍បង្កើតទម្រង់មតិយោបល់ HTML",
      "Describe your fields and get an accessible, responsive HTML and CSS form snippet with labels, required fields and no scripts.",
      "ពណ៌នាវាលរបស់អ្នក ហើយទទួលបានបំណែកទម្រង់ HTML និង CSS ដែលចូលប្រើបាន និងឆ្លើយតបតាមអេក្រង់ ជាមួយស្លាក វាលចាំបាច់ និងគ្មានស្គ្រីប។",
      [text("title", "Form heading", "Send us your feedback", "Heading", "Send us your feedback"), text("action", "Form action URL (https, or empty)", "", "https://example.com/feedback", "https://example.com/feedback"), sel("method", "Method", "post", [("post", "POST"), ("get", "GET")]),
       area("fields", "Fields (type | label | required yes/no | options for select, radio, checkbox)", "text | Your name | yes\nemail | Email | yes\nselect | Topic | yes | Praise; Question; Problem\nrating | How was your experience? | no\nradio | May we contact you? | no | Yes; No\ntextarea | Your message | yes"),
       text("submit", "Button text", "Send feedback", "Send", "Send feedback"), sel("theme", "Look", "light", [("light", "Light"), ("dark", "Dark"), ("plain", "No styling (HTML only)")]), ACCENT], None, "html")
def html_feedback_form_generator(p, files_in, limits):
    act = p["action"].strip()
    if act and not re.match(r"^(https://|/|#)", act):
        raise err("INVALID_ACTION", "The form action must start with https:// or / (or be empty). Other kinds of links are refused.")
    acc = p["accent"].strip()
    if not re.match(r"^#[0-9a-fA-F]{6}$", acc):
        raise err("INVALID_COLOR", "The accent colour must look like #2563EB.")
    e = _html.escape
    out, used = [], set()
    for i, ln in enumerate(lines_of(p["fields"], cap=40), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 2 or parts[0].lower() not in _FIELD_TYPES:
            raise err("INVALID_FIELD", f"Line {i} ('{ln[:40]}') must start with one of: {', '.join(_FIELD_TYPES)}, then | label.")
        t, label = parts[0].lower(), parts[1]
        req = len(parts) > 2 and parts[2].lower() in ("yes", "y", "true", "required", "1")
        opts = [x.strip() for x in (parts[3] if len(parts) > 3 else "").split(";") if x.strip()]
        base = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-") or f"field-{i}"
        fid, k = base, 2
        while fid in used:
            fid, k = f"{base}-{k}", k + 1
        used.add(fid)
        ra = ' required aria-required="true"' if req else ""
        star = ' <span class="req" aria-hidden="true">*</span>' if req else ""
        if t in ("select", "radio", "checkbox") and not opts:
            raise err("MISSING_OPTIONS", f"Line {i}: '{t}' needs options after the last |, separated by ;")
        if t in ("radio", "checkbox"):
            items = "".join(f'<label class="opt"><input type="{t}" name="{fid}{"[]" if t == "checkbox" else ""}" value="{e(o)}"{ra if (req and t == "radio") else ""}> {e(o)}</label>' for o in opts)
            out.append(f'  <fieldset class="field">\n    <legend>{e(label)}{star}</legend>\n    {items}\n  </fieldset>')
        elif t == "rating":
            items = "".join(f'<label class="opt"><input type="radio" name="{fid}" value="{n}"{ra if (req and n == 1) else ""}> {n}</label>' for n in range(1, 6))
            out.append(f'  <fieldset class="field">\n    <legend>{e(label)} (1 = poor, 5 = excellent){star}</legend>\n    {items}\n  </fieldset>')
        else:
            ac = {"email": ' autocomplete="email"', "tel": ' autocomplete="tel"'}.get(t, ' autocomplete="name"' if "name" in label.lower() else "")
            if t == "textarea":
                ctl = f'<textarea id="{fid}" name="{fid}" rows="5"{ra}></textarea>'
            elif t == "select":
                ctl = f'<select id="{fid}" name="{fid}"{ra}><option value="">Choose...</option>' + "".join(f"<option>{e(o)}</option>" for o in opts) + "</select>"
            else:
                ctl = f'<input id="{fid}" name="{fid}" type="{t}"{ac}{ra}>'
            out.append(f'  <div class="field">\n    <label for="{fid}">{e(label)}{star}</label>\n    {ctl}\n  </div>')
    if not out:
        raise err("EMPTY_INPUT", "Please add at least one field.")
    form = '<form class="fb-form" aria-labelledby="fb-title"' + (f' action="{e(act)}"' if act else "") + f' method="{p["method"]}">\n  <h2 id="fb-title">{e(p["title"])}</h2>\n' + "\n".join(out) + f'\n  <button type="submit">{e(p["submit"])}</button>\n</form>'
    css = ""
    if p["theme"] != "plain":
        bg, fg, bd, inp = ("#ffffff", "#111827", "#d1d5db", "#ffffff") if p["theme"] == "light" else ("#111827", "#f3f4f6", "#4b5563", "#1f2937")
        css = f""".fb-form {{ max-width: 36rem; margin: 0 auto; padding: 1.5rem; background: {bg}; color: {fg}; border: 1px solid {bd}; border-radius: .75rem; font: 1rem/1.5 system-ui, sans-serif; }}
.fb-form h2 {{ margin: 0 0 1rem; font-size: 1.4rem; }}
.fb-form .field {{ display: block; margin: 0 0 1rem; padding: 0; border: 0; }}
.fb-form label, .fb-form legend {{ display: block; margin-bottom: .35rem; font-weight: 600; }}
.fb-form .opt {{ display: inline-flex; align-items: center; gap: .35rem; margin: 0 1rem .35rem 0; font-weight: 400; }}
.fb-form input:not([type=radio]):not([type=checkbox]), .fb-form select, .fb-form textarea {{ width: 100%; box-sizing: border-box; padding: .6rem .7rem; font: inherit; color: {fg}; background: {inp}; border: 1px solid {bd}; border-radius: .5rem; }}
.fb-form :focus-visible {{ outline: 3px solid {acc}; outline-offset: 2px; }}
.fb-form .req {{ color: #dc2626; }}
.fb-form button {{ padding: .7rem 1.4rem; font: inherit; font-weight: 600; color: #fff; background: {acc}; border: 0; border-radius: .5rem; cursor: pointer; }}
.fb-form button:hover {{ filter: brightness(.92); }}
@media (max-width: 480px) {{ .fb-form {{ padding: 1rem; border-radius: 0; }} }}"""
    html = (f"<style>\n{css}\n</style>\n" if css else "") + form + "\n"
    return binary(p, html.encode(), "feedback-form.html", "text/html", limits, {"fields": len(out), "styled": bool(css), "scripts": 0})


# ------------------------------------------------------------------ 15 certificate
@tool(CAT, "certificate-of-completion-pdf-maker", "forms", "Certificate of Completion Maker", "ឧបករណ៍បង្កើតវិញ្ញាបនបត្របញ្ចប់ការសិក្សា",
      "Make a printable landscape certificate with the recipient, course, date, issuer, signature line and a border style.",
      "បង្កើតវិញ្ញាបនបត្រទិដ្ឋភាពផ្ដេកដែលអាចបោះពុម្ពបាន ជាមួយអ្នកទទួល វគ្គសិក្សា កាលបរិច្ឆេទ អ្នកចេញ បន្ទាត់ហត្ថលេខា និងរចនាប័ទ្មស៊ុម។",
      [text("recipient", "Recipient", "Sok Dara", "Recipient", "Sok Dara"), text("course", "Course or achievement", "Introduction to Data Analysis", "Course", "Introduction to Data Analysis"), text("date", "Date (YYYY-MM-DD)", "2026-03-06", "2026-03-06", "2026-03-06"), text("issuer", "Issued by", "Shadow Academy", "Organisation", "Shadow Academy"),
       text("signer", "Signer name", "Maly Chan", "", "Maly Chan"), text("signer_title", "Signer title", "Program Director", "", "Program Director"), text("detail", "Extra line (hours, grade...)", "Completed 24 hours of instruction", "", "Completed 24 hours of instruction"), text("cert_id", "Certificate ID (optional)", "CERT-2026-0001", "", "CERT-2026-0001"),
       sel("style", "Border", "classic", [("classic", "Classic double border"), ("modern", "Modern colour bar"), ("simple", "Simple")]), ACCENT, PAPER_OPT], None, "pdf")
def certificate_of_completion_pdf_maker(p, files_in, limits):
    if not p["recipient"].strip() or not p["course"].strip():
        raise err("MISSING_FIELD", "The recipient and the course are both needed.")
    d = _date(p["date"], "The date")
    pg = landscape(_paper(p["paper"]))
    W, H = pg
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=pg)
    acc = hex_color(p["accent"])
    c.setStrokeColor(acc)
    if p["style"] == "classic":
        c.setLineWidth(4)
        c.rect(12 * MM, 12 * MM, W - 24 * MM, H - 24 * MM)
        c.setLineWidth(1)
        c.rect(17 * MM, 17 * MM, W - 34 * MM, H - 34 * MM)
    elif p["style"] == "modern":
        c.setFillColor(acc)
        c.rect(0, H - 22 * MM, W, 22 * MM, stroke=0, fill=1)
        c.rect(0, 0, W, 10 * MM, stroke=0, fill=1)
    else:
        c.setLineWidth(1)
        c.rect(15 * MM, 15 * MM, W - 30 * MM, H - 30 * MM)
    cx = W / 2
    c.setFillColor(acc)
    c.setFont(_BOLD, 34)
    c.drawCentredString(cx, H - 52 * MM, "CERTIFICATE")
    c.setFont(_FONT, 14)
    c.setFillColorRGB(0.25, 0.25, 0.25)
    c.drawCentredString(cx, H - 62 * MM, "OF COMPLETION")
    c.setFont(_FONT, 12)
    c.drawCentredString(cx, H - 82 * MM, "This certificate is proudly presented to")
    name = p["recipient"].strip()
    size = 32
    while size > 14 and c.stringWidth(name, _BOLD, size) > W - 60 * MM:
        size -= 1
    c.setFillColorRGB(0.07, 0.07, 0.07)
    c.setFont(_BOLD, size)
    c.drawCentredString(cx, H - 100 * MM, name)
    c.setStrokeColorRGB(0.6, 0.6, 0.6)
    c.line(cx - 70 * MM, H - 104 * MM, cx + 70 * MM, H - 104 * MM)
    c.setFont(_FONT, 12)
    c.setFillColorRGB(0.25, 0.25, 0.25)
    c.drawCentredString(cx, H - 118 * MM, "for successfully completing")
    csz = 20
    while csz > 11 and c.stringWidth(p["course"], _BOLD, csz) > W - 60 * MM:
        csz -= 1
    c.setFont(_BOLD, csz)
    c.setFillColor(acc)
    c.drawCentredString(cx, H - 130 * MM, p["course"].strip())
    c.setFont(_FONT, 11)
    c.setFillColorRGB(0.25, 0.25, 0.25)
    if p["detail"].strip():
        c.drawCentredString(cx, H - 140 * MM, p["detail"].strip())
    base = 38 * MM
    c.setStrokeColorRGB(0.2, 0.2, 0.2)
    c.line(35 * MM, base, 95 * MM, base)
    c.line(W - 95 * MM, base, W - 35 * MM, base)
    c.setFont(_FONT, 10)
    c.drawCentredString(65 * MM, base - 12, d.strftime("%d %B %Y"))
    c.drawCentredString(65 * MM, base - 24, "Date")
    sig = (p["signer"].strip() + (", " + p["signer_title"].strip() if p["signer_title"].strip() else "")) if p["signer"].strip() else p["issuer"].strip()
    c.drawCentredString(W - 65 * MM, base - 12, sig)
    c.drawCentredString(W - 65 * MM, base - 24, "Signature")
    c.setFont(_BOLD, 12)
    c.drawCentredString(cx, base - 4, p["issuer"].strip())
    if p["cert_id"].strip():
        c.setFont(_FONT, 8)
        c.setFillColorRGB(0.5, 0.5, 0.5)
        c.drawCentredString(cx, 22 * MM, f"Certificate ID: {p['cert_id'].strip()}")
    c.save()
    return binary(p, buf.getvalue(), "certificate.pdf", "application/pdf", limits, {"recipient": name, "date": str(d)})


# ------------------------------------------------------------------ 16 rubric
def _rubric(p):
    levels = []
    for x in [x.strip() for x in re.split(r"[,\n;]", p["levels"]) if x.strip()]:
        m = re.match(r"^(.*?)\s*\(\s*(-?\d+(?:\.\d+)?)\s*\)\s*$", x)
        if not m:
            raise err("INVALID_LEVEL", f"The level '{x[:30]}' must look like Excellent (4).")
        levels.append((m.group(1).strip(), float(m.group(2))))
    if len(levels) < 2:
        raise err("INVALID_LEVEL", "Please give at least two levels, like: Excellent (4), Good (3), Fair (2), Poor (1)")
    levels.sort(key=lambda x: -x[1])
    crits = []
    for i, ln in enumerate(lines_of(p["criteria"], cap=40), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 2:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') needs: criterion | weight | descriptions separated by ;")
        desc = [x.strip() for x in (parts[2] if len(parts) > 2 else "").split(";")]
        crits.append((parts[0], _num(parts[1], f"The weight on line {i}", 0, 1000), (desc + [""] * len(levels))[:len(levels)]))
    if not crits:
        raise err("EMPTY_INPUT", "Please add at least one criterion.")
    return levels, crits


@tool(CAT, "rubric-grading-sheet-generator", "forms", "Rubric Grading Sheet Generator", "ឧបករណ៍បង្កើតតារាងវាយតម្លៃ Rubric",
      "Build a grading rubric from criteria, weights and performance levels, as a Markdown table, an HTML table or a printable PDF.",
      "បង្កើត rubric វាយតម្លៃពីលក្ខណៈវិនិច្ឆ័យ ទម្ងន់ និងកម្រិតសមត្ថភាព ជាតារាង Markdown តារាង HTML ឬ PDF សម្រាប់បោះពុម្ព។",
      [text("title", "Rubric title", "Essay rubric", "Title", "Essay rubric"), area("levels", "Performance levels (Name (points), highest first)", "Excellent (4), Good (3), Fair (2), Poor (1)"),
       area("criteria", "Criteria (name | weight | description for each level, separated by ;)", "Thesis | 3 | Clear, original thesis; Clear thesis; Thesis unclear; No thesis\nEvidence | 3 | Strong, relevant evidence; Adequate evidence; Little evidence; None\nWriting quality | 2 | Polished; Few errors; Many errors; Hard to read"),
       sel("format", "Result", "md", [("md", "Markdown"), ("html", "HTML table"), ("pdf", "PDF (landscape)")]), PAPER_OPT], None, "md|html|pdf")
def rubric_grading_sheet_generator(p, files_in, limits):
    levels, crits = _rubric(p)
    top = levels[0][1]
    maxpts = sum(w * top for _, w, _ in crits)
    meta = {"criteria": len(crits), "levels": len(levels), "maxPoints": maxpts, "totalWeight": sum(w for _, w, _ in crits)}
    head = ["Criterion", "Weight"] + [f"{n} ({s:g})" for n, s in levels] + ["Score"]
    rows = [[n, f"{w:g}"] + [(d or "-") + f"\n= {w * s:g} pts" for d, (_, s) in zip(ds, levels)] + [f"/ {w * top:g}"] for n, w, ds in crits]
    if p["format"] == "md":
        md = f"# {p['title']}\n\n| " + " | ".join(head) + " |\n|" + "---|" * len(head) + "\n" + "\n".join("| " + " | ".join(c.replace("\n", " ").replace("|", "/") for c in r) + " |" for r in rows) + f"\n\n**Total: ______ / {maxpts:g}**\n"
        return binary(p, md.encode(), "rubric.md", "text/markdown", limits, meta)
    if p["format"] == "html":
        e = _html.escape
        h = (f"<h2>{e(p['title'])}</h2>\n<table>\n<thead><tr>" + "".join(f'<th scope="col">{e(x)}</th>' for x in head) + "</tr></thead>\n<tbody>\n"
             + "\n".join("<tr>" + f'<th scope="row">{e(r[0])}</th>' + "".join(f"<td>{e(c).replace(chr(10), '<br>')}</td>" for c in r[1:]) + "</tr>" for r in rows)
             + f'\n</tbody>\n<tfoot><tr><th scope="row" colspan="{len(head) - 1}">Total</th><td>______ / {maxpts:g}</td></tr></tfoot>\n</table>\n')
        return binary(p, h.encode(), "rubric.html", "text/html", limits, meta)
    pg = landscape(_paper(p["paper"]))
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=pg, leftMargin=12 * mm, rightMargin=12 * mm, topMargin=12 * mm, bottomMargin=12 * mm, title=p["title"])
    cell = ParagraphStyle("c", fontName=_FONT, fontSize=8, leading=10)
    hd = ParagraphStyle("hd", fontName=_BOLD, fontSize=8.5, leading=10, textColor=colors.white)
    data = [[Paragraph(esc(x), hd) for x in head]] + [[Paragraph(esc(c).replace("\n", "<br/>"), cell) for c in r] for r in rows]
    avail = pg[0] - 24 * mm
    t = Table(data, colWidths=[avail * 0.16, avail * 0.06] + [avail * 0.62 / len(levels)] * len(levels) + [avail * 0.16], repeatRows=1)
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#374151")), ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#9CA3AF")), ("VALIGN", (0, 0), (-1, -1), "TOP"), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F3F4F6")])]))
    doc.build([Paragraph(esc(p["title"]), ParagraphStyle("t", fontName=_BOLD, fontSize=16, leading=20)), Spacer(1, 6), t, Spacer(1, 10), Paragraph(f"Student: ______________________   Total: ______ / {maxpts:g}", ParagraphStyle("f", fontName=_BOLD, fontSize=10))])
    return binary(p, buf.getvalue(), "rubric.pdf", "application/pdf", limits, meta)


# ================================================================== top-up: tools 17-20
@tool(CAT, "lesson-plan-template-pdf-generator", "forms", "Lesson Plan Template PDF Generator", "ឧបករណ៍បង្កើតផែនការមេរៀន PDF",
      "Fill in a one-page lesson plan with objectives, materials, a timed activity list, assessment and homework, and check the minutes add up.",
      "បំពេញផែនការមេរៀនមួយទំព័រជាមួយគោលបំណង សម្ភារៈ បញ្ជីសកម្មភាពមានពេលវេលា ការវាយតម្លៃ និងកិច្ចការផ្ទះ ហើយពិនិត្យថាចំនួននាទីត្រូវគ្នា។",
      [text("teacher", "Teacher", "Ms Sophea", "Teacher", "Ms Sophea"), text("subject", "Subject and topic", "Science: Water cycle", "Subject", "Science: Water cycle"), text("grade", "Class or grade", "Grade 5", "", "Grade 5"), text("date", "Date (YYYY-MM-DD)", "2027-02-01", "", "2027-02-01"), num("duration", "Lesson length (minutes)", 55, 5, 480),
       area("objectives", "Objectives (one per line)", "Name the stages of the water cycle\nExplain evaporation and condensation"), area("materials", "Materials (one per line)", "Whiteboard\nWater cycle diagram\nWorksheets", required=False),
       area("activities", "Activities (name | minutes)", "Warm-up question | 5\nTeach the cycle | 20\nGroup diagram task | 20\nWrap-up quiz | 10"), area("assessment", "Assessment", "Exit ticket: draw and label the cycle.", required=False), area("homework", "Homework", "Find an example of condensation at home.", required=False), ACCENT, PAPER_OPT], None, "pdf")
def lesson_plan_template_pdf_generator(p, files_in, limits):
    obj = lines_of(p["objectives"], cap=30)
    if not obj:
        raise err("EMPTY_INPUT", "Please add at least one objective.")
    acts, tot = [], 0
    for i, ln in enumerate(lines_of(p["activities"], cap=40), 1):
        parts = _split(ln, 2, "activity name | minutes")
        m = _num(parts[1], f"The minutes on line {i}", 1, 480)
        tot += m
        acts.append(parts)
    if not acts:
        raise err("EMPTY_INPUT", "Please add at least one activity.")
    d = _date(p["date"], "The date") if p["date"].strip() else None
    ok = abs(tot - p["duration"]) < 0.5
    t = 0
    rows = []
    for n, m in acts:
        rows.append([n, f"{t:g}-{t + float(m):g} min", f"{float(m):g} min", ""])
        t += float(m)
    pdf = build_pdf(title="Lesson plan", from_block=f"{p['teacher']}\n{p['grade']}".strip(), to_block=p["subject"], to_label="Subject", meta=[("Date", str(d) if d else ""), ("Length", f"{p['duration']:g} min")],
                    columns=["Activity", "Time", "Minutes", "Notes"], rows=rows, col_widths=[0.5, 0.2, 0.14, 0.16], totals_rows=[("Planned", f"{tot:g} of {p['duration']:g} min")],
                    sections=[("Objectives", "\n".join("- " + o for o in obj)), ("Materials", "\n".join("- " + m for m in lines_of(p["materials"], cap=40))), ("Assessment", p["assessment"]), ("Homework", p["homework"])], accent=p["accent"], footer=p["subject"], paper=p["paper"])
    return binary(p, pdf, "lesson-plan.pdf", "application/pdf", limits, {"objectives": len(obj), "activities": len(acts), "plannedMinutes": tot, "lessonMinutes": p["duration"], "timeMatches": "yes" if ok else f"no ({'short' if tot < p['duration'] else 'over'} by {abs(tot - p['duration']):g} min)"})


@tool(CAT, "attendance-sheet-printable-pdf", "forms", "Attendance Sheet Printable PDF", "ឧបករណ៍បង្កើតតារាងវត្តមានសម្រាប់បោះពុម្ព PDF",
      "Print a class attendance register with student names and a column for each school day of a month, or numbered columns.",
      "បោះពុម្ពសៀវភៅវត្តមានថ្នាក់ជាមួយឈ្មោះសិស្ស និងជួរសម្រាប់ថ្ងៃសិក្សានីមួយៗនៃខែ ឬជួរមានលេខ។",
      [text("class_name", "Class", "Grade 5A", "Class", "Grade 5A"), area("students", "Students (one per line)", "Sok Dara\nMaly Chan\nVuthy Ros\nLina Kim\nPich Sovann"), text("month", "Month (YYYY-MM, blank for numbered columns)", "2027-02", "2027-02", "2027-02"),
       num("columns", "Columns when no month is given", 20, 5, 31), boolean("weekdays_only", "Skip Saturdays and Sundays", True), num("blank_rows", "Extra blank rows at the bottom", 3, 0, 20), PAPER_OPT], None, "pdf")
def attendance_sheet_printable_pdf(p, files_in, limits):
    import calendar
    names = lines_of(p["students"], cap=100)
    if not names:
        raise err("EMPTY_INPUT", "Please add at least one student.")
    if p["month"].strip():
        try:
            y, m = (int(x) for x in p["month"].strip().split("-"))
            days = [dt.date(y, m, d) for d in range(1, calendar.monthrange(y, m)[1] + 1)]
        except (ValueError, calendar.IllegalMonthError):
            raise err("INVALID_MONTH", "Write the month as YYYY-MM, for example 2027-02.") from None
        if p["weekdays_only"]:
            days = [d for d in days if d.weekday() < 5]
        heads = [str(d.day) for d in days]
    else:
        heads = [str(i) for i in range(1, p["columns"] + 1)]
    pg = landscape(_paper(p["paper"]))
    data = [["#", "Student"] + heads] + [[str(i), n] for i, n in enumerate(names, 1)] + [[str(len(names) + i + 1), ""] for i in range(p["blank_rows"])]
    cw = [8 * mm, 48 * mm] + [(pg[0] - 28 * mm - 56 * mm) / len(heads)] * len(heads)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=pg, leftMargin=14 * mm, rightMargin=14 * mm, topMargin=14 * mm, bottomMargin=12 * mm, title="Attendance")
    t = Table(data, colWidths=cw, repeatRows=1)
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.4, colors.grey), ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E5E7EB")), ("FONTNAME", (0, 0), (-1, -1), _FONT), ("FONTSIZE", (0, 0), (-1, -1), 8), ("FONTNAME", (0, 0), (-1, 0), _BOLD), ("ALIGN", (2, 0), (-1, -1), "CENTER"), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F9FAFB")]), ("TOPPADDING", (0, 1), (-1, -1), 4), ("BOTTOMPADDING", (0, 1), (-1, -1), 4)]))
    head = Paragraph(f"<b>Attendance: {esc(p['class_name'])}</b>" + (f"  ({esc(p['month'].strip())})" if p["month"].strip() else "") + "   Mark: P present, A absent, L late", ParagraphStyle("h", fontName=_FONT, fontSize=11, spaceAfter=6))
    doc.build([head, t])
    return binary(p, buf.getvalue(), "attendance-sheet.pdf", "application/pdf", limits, {"students": len(names), "dayColumns": len(heads), "rows": len(data) - 1})


@tool(CAT, "word-bank-matching-worksheet-pdf", "study", "Word Bank Matching Worksheet PDF", "ឧបករណ៍បង្កើតលំហាត់ផ្គូផ្គងពាក្យ PDF",
      "Turn word and meaning pairs into a matching worksheet with a shuffled word bank and an answer key on a separate page.",
      "បំលែងគូពាក្យ និងអត្ថន័យទៅជាលំហាត់ផ្គូផ្គងដែលមានធនាគារពាក្យលាយ និងសោចម្លើយនៅទំព័រដាច់ដោយឡែក។",
      [text("title", "Worksheet title", "Vocabulary: Weather", "Title", "Vocabulary: Weather"), area("pairs", "Pairs (word | meaning), 3 to 30 lines", "Rain | Water falling from clouds\nSnow | Frozen water that falls in flakes\nWind | Moving air\nFog | Thick cloud near the ground\nStorm | Violent weather with strong wind\nDrought | A long time without rain"),
       num("seed", "Shuffle number (same number = same order)", 7, 0, 99999), boolean("answer_key", "Add an answer key page", True), PAPER_OPT], None, "pdf")
def word_bank_matching_worksheet_pdf(p, files_in, limits):
    pairs = [_split(ln, 2, "word | meaning") for ln in lines_of(p["pairs"], cap=31)]
    if not 3 <= len(pairs) <= 30:
        raise err("PAIR_COUNT", "Give between 3 and 30 pairs.")
    if len({a.lower() for a, _ in pairs}) != len(pairs):
        raise err("DUPLICATE_WORD", "Each word can appear only once.")
    rnd = random.Random(p["seed"])
    order = list(range(len(pairs)))
    rnd.shuffle(order)
    bank = list(range(len(pairs)))
    rnd.shuffle(bank)
    if len(pairs) > 1 and bank == list(range(len(pairs))):
        bank = bank[1:] + bank[:1]
    letter = {w: chr(65 + i) if i < 26 else f"A{chr(65 + i - 26)}" for i, w in enumerate(bank)}
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=_paper(p["paper"]))
    W, H = _paper(p["paper"])
    m = 18 * MM

    def head(sub):
        c.setFont(_BOLD, 16)
        c.drawString(m, H - m, p["title"][:60] + sub)
        c.setFont(_FONT, 9)
        c.drawRightString(W - m, H - m, "Name: ______________________")

    head("")
    c.setFont(_BOLD, 10)
    c.drawString(m, H - m - 22, "Write the letter of the matching word next to each meaning.")
    c.setFont(_BOLD, 11)
    c.drawString(m, H - m - 46, "Word bank")
    c.setFont(_FONT, 10.5)
    y, half = H - m - 62, math.ceil(len(pairs) / 2)
    for k, w in enumerate(bank):
        c.drawString(m + (0 if k < half else 85 * MM), y - (k % half) * 14, f"{letter[w]}.  {pairs[w][0]}")
    y -= half * 14 + 20
    c.setFont(_BOLD, 11)
    c.drawString(m, y, "Meanings")
    y -= 18
    for n, i in enumerate(order, 1):
        lines = simpleSplit(pairs[i][1], _FONT, 10.5, W - 2 * m - 40)
        if y - 14 * len(lines) < m:
            c.showPage()
            y = H - m
        c.setFont(_FONT, 10.5)
        c.drawString(m, y, "____")
        c.drawString(m + 34, y, f"{n}.  {lines[0]}")
        for ln in lines[1:]:
            y -= 13
            c.drawString(m + 52, y, ln)
        y -= 20
    if p["answer_key"]:
        c.showPage()
        head(" - Answer key")
        c.setFont(_FONT, 11)
        y = H - m - 30
        for n, i in enumerate(order, 1):
            c.drawString(m, y, f"{n}. {letter[i]}  ({pairs[i][0]})")
            y -= 16
    c.save()
    return binary(p, buf.getvalue(), "matching-worksheet.pdf", "application/pdf", limits, {"pairs": len(pairs), "answerKey": "yes" if p["answer_key"] else "no", "key": ", ".join(f"{n}={letter[i]}" for n, i in enumerate(order, 1))})


@tool(CAT, "salary-negotiation-counter-offer-calculator", "career", "Salary Negotiation Counter-Offer Calculator", "ឧបករណ៍គណនាការស្នើតម្លៃប្រាក់ខែឡើងវិញ",
      "Plan a counter to a job offer from the market range and your target: get an anchor, a walk-away number and sample wording.",
      "រៀបចំការស្នើតបទៅនឹងការផ្តល់ការងារ ពីជួរតម្លៃទីផ្សារ និងគោលដៅរបស់អ្នក៖ ទទួលបានលេខយោង លេខអប្បបរមា និងពាក្យសម្រាប់និយាយ។",
      [num("offer", "Their offer (yearly)", 12000.0, 1, 100000000), num("market_low", "Market range: low", 11000.0, 1, 100000000), num("market_high", "Market range: high", 16000.0, 1, 100000000), num("target", "Your target (yearly)", 14500.0, 1, 100000000),
       num("anchor_pct", "Ask above your target by (%)", 5.0, 0, 30), text("currency", "Currency symbol", "$", "$", "$"), text("months", "Pay months per year", "12", "12", "12")])
def salary_negotiation_counter_offer_calculator(p, files_in, limits):
    o, lo, hi, tg = p["offer"], p["market_low"], p["market_high"], p["target"]
    if lo > hi:
        raise err("INVALID_RANGE", "The market low cannot be above the market high.")
    mo = _num(p["months"], "Pay months", 1, 24)
    anchor = min(hi * 1.05, tg * (1 + p["anchor_pct"] / 100))
    anchor = math.ceil(anchor / 100) * 100
    walk = max(o, lo)
    cur = p["currency"].strip()
    pos = (o - lo) / (hi - lo) * 100 if hi > lo else 50.0
    verdict = "below the market range" if o < lo else "within the range, lower half" if pos < 50 else "within the range, upper half" if o <= hi else "above the market range"
    f = lambda v: f"{cur}{v:,.0f}"
    return rep(p, {"answer": f"Counter at {f(anchor)}; accept {f(max(tg, walk))} or more; walk away below {f(walk)}", "offerVsMarket": verdict, "offerPositionInRange": f"{max(0.0, min(100.0, pos)):.0f}%", "anchor": anchor, "target": tg, "walkAway": walk, "increaseAskedOverOffer": f"{(anchor / o - 1) * 100:.1f}%",
                   "increaseTargetOverOffer": f"{(tg / o - 1) * 100:.1f}%", "monthlyOffer": f"{o / mo:,.0f}", "monthlyAnchor": f"{anchor / mo:,.0f}", "monthlyTarget": f"{tg / mo:,.0f}", "gapToTargetPerYear": round(tg - o),
                   "scriptOpening": f"Thank you for the offer. I am excited about the role. Based on the market and what I bring, I was hoping for {f(anchor)}. Is there flexibility?", "scriptIfNoMoney": "If the salary is fixed, can we discuss a signing bonus, extra leave, remote days or a salary review in 6 months?"}, limits)
