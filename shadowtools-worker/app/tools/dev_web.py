"""Developer Tools - group 5: web, CSS, SVG, Markdown and front-end helpers (10 tools).

Security notes: Markdown is rendered with raw HTML DISABLED (so a <script> in the Markdown becomes visible text), unsafe link schemes are dropped,
HTML / SVG results are returned as downloadable text and shown as text - the browser never renders them into the page."""
from __future__ import annotations

import colorsys
import html as htmllib
import io
import re
from typing import Any

from ..errors import ToolError
from ..options import Opts
from .dev_common import MAX_SMALL_CHARS, R, choice, devtool, dump_json, parse_xml, text_in


# ----------------------------------------------------------------------------------------------------------------- Markdown -> HTML
@devtool
def markdown_to_html(o: Opts) -> R:
    from markdown_it import MarkdownIt
    text = text_in(o, label="some Markdown")
    md = MarkdownIt("commonmark", {"html": False, "linkify": False, "typographer": False, "breaks": o.bool("lineBreaks", False)})
    if o.bool("gfm", True):
        md.enable(["table", "strikethrough"])
    body = md.render(text)
    if o.bool("fullDocument", False):
        title = htmllib.escape((o.str("title", "Document", max_len=200) or "Document").replace("\n", " "), quote=True)
        body = ("<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
                f"<title>{title}</title>\n</head>\n<body>\n{body}</body>\n</html>\n")
    return R(body, "document.html", {"note": "Raw HTML inside the Markdown was escaped, not passed through."})


# ----------------------------------------------------------------------------------------------------------------- HTML -> Markdown
_SKIP = {"script", "style", "head", "noscript", "iframe", "object", "embed", "template", "svg", "canvas", "meta", "link", "title"}
_BLOCK = {"p", "div", "section", "article", "header", "footer", "main", "aside", "nav", "figure", "figcaption", "address", "details", "summary", "form", "fieldset"}
_SAFE_URL = re.compile(r"^(https?:|mailto:|tel:|#|/|\.{0,2}/|[A-Za-z0-9_\-.~%]+(/|$|\?|#))", re.I)


def _safe_url(u: str) -> bool:
    u = u.strip()
    if not u:
        return False
    if re.match(r"^[A-Za-z][A-Za-z0-9+.\-]*:", u):
        return bool(re.match(r"^(https?|mailto|tel):", u, re.I))
    return True


def _md_inline_url(u: str) -> str:
    return u.strip().replace(" ", "%20").replace("(", "%28").replace(")", "%29")


def _conv(node, depth: int = 0, in_pre: bool = False, list_stack: tuple = ()) -> str:
    from bs4 import Comment, NavigableString, Tag
    if isinstance(node, Comment):
        return ""
    if isinstance(node, NavigableString):
        s = str(node)
        return s if in_pre else re.sub(r"[ \t\r\n\f]+", " ", s)
    if not isinstance(node, Tag):
        return ""
    if depth > 80:
        return node.get_text(" ", strip=True)
    name = (node.name or "").lower()
    if name in _SKIP:
        return ""

    def kids(ip: bool = in_pre, ls: tuple = list_stack) -> str:
        return "".join(_conv(c, depth + 1, ip, ls) for c in node.children)

    if re.fullmatch(r"h[1-6]", name):
        t = re.sub(r"\s+", " ", kids().strip())
        return f"\n\n{'#' * int(name[1])} {t}\n\n" if t else ""
    if name in _BLOCK:
        t = kids().strip()
        return f"\n\n{t}\n\n" if t else ""
    if name == "br":
        return "\ue000\n"   # placeholder for a Markdown hard break: trailing spaces are stripped later, this survives
    if name == "hr":
        return "\n\n---\n\n"
    if name in ("strong", "b"):
        t = kids().strip()
        return f"**{t}**" if t else ""
    if name in ("em", "i"):
        t = kids().strip()
        return f"*{t}*" if t else ""
    if name in ("del", "s", "strike"):
        t = kids().strip()
        return f"~~{t}~~" if t else ""
    if name == "code" and not in_pre:
        t = node.get_text()
        fence = "``" if "`" in t else "`"
        return f"{fence}{t}{fence}" if t else ""
    if name == "pre":
        code = node.find("code")
        lang = ""
        if code is not None:
            for c in code.get("class") or []:
                if c.startswith("language-"):
                    lang = c[9:]
        t = (code or node).get_text().strip("\n")
        fence = "````" if "```" in t else "```"
        return f"\n\n{fence}{lang}\n{t}\n{fence}\n\n"
    if name == "a":
        t = kids().strip()
        href = node.get("href", "")
        if t and href and _safe_url(href):
            title = node.get("title")
            return f"[{t}]({_md_inline_url(href)}{' ' + chr(34) + title.replace(chr(34), chr(39)) + chr(34) if title else ''})"
        return t
    if name == "img":
        src, alt = node.get("src", ""), node.get("alt", "")
        return f"![{alt}]({_md_inline_url(src)})" if src and _safe_url(src) else alt
    if name in ("ul", "ol"):
        items = [c for c in node.children if getattr(c, "name", None) == "li"]
        out = []
        for i, li in enumerate(items, 1):
            marker = f"{i}. " if name == "ol" else "- "
            body = _conv_li(li, depth + 1, list_stack + (name,)).strip("\n")
            pad = " " * len(marker)
            out.append(marker + body.replace("\n", "\n" + pad))
        return ("\n\n" if not list_stack else "\n") + "\n".join(out) + ("\n\n" if not list_stack else "\n")
    if name == "li":
        return _conv_li(node, depth, list_stack)
    if name == "blockquote":
        t = kids().strip()
        return "\n\n" + "\n".join("> " + ln if ln.strip() else ">" for ln in t.split("\n")) + "\n\n" if t else ""
    if name == "table":
        return _conv_table(node, depth)
    return kids()


def _conv_li(li, depth: int, stack: tuple) -> str:
    return re.sub(r"\n{3,}", "\n\n", "".join(_conv(c, depth + 1, False, stack) for c in li.children)).strip()


def _conv_table(table, depth: int) -> str:
    rows = []
    for tr in table.find_all("tr"):
        cells = [re.sub(r"\s+", " ", "".join(_conv(c, depth + 1) for c in td.children)).strip().replace("|", "\\|") for td in tr.find_all(["th", "td"], recursive=False)]
        if cells:
            rows.append(cells)
    if not rows:
        return ""
    width = max(len(r) for r in rows)
    rows = [r + [""] * (width - len(r)) for r in rows]
    lines = ["| " + " | ".join(rows[0]) + " |", "|" + " --- |" * width] + ["| " + " | ".join(r) + " |" for r in rows[1:]]
    return "\n\n" + "\n".join(lines) + "\n\n"


@devtool
def html_to_markdown(o: Opts) -> R:
    from bs4 import BeautifulSoup
    text = text_in(o, label="some HTML")
    soup = BeautifulSoup(text, "html.parser")
    body = soup.body or soup
    md = _conv(body)
    md = re.sub(r"[ \t]+\n", "\n", md)
    md = re.sub(r"\n{3,}", "\n\n", md).strip().replace("\ue000\n", "  \n").replace("\ue000", "")
    if not md:
        raise ToolError("EMPTY_RESULT", "No readable content was found in this HTML.")
    return R(md + "\n", "converted.md", {"note": "Scripts, styles, iframes and unsafe link schemes (javascript:) were dropped."})


# ----------------------------------------------------------------------------------------------------------------- minifiers
_BLOCK_TAGS = {"html", "head", "body", "div", "p", "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "section", "article", "header", "footer",
               "nav", "main", "aside", "form", "h1", "h2", "h3", "h4", "h5", "h6", "meta", "link", "title", "script", "style", "blockquote", "hr", "br", "dl", "dt", "dd",
               "figure", "figcaption", "pre", "select", "option", "fieldset", "legend", "label", "details", "summary", "base", "noscript", "template", "caption", "colgroup", "col"}
_RAW = ("pre", "textarea", "script", "style")
_TAGNAME = re.compile(r"</?\s*([A-Za-z][A-Za-z0-9:-]*)")


def _minify_html(src: str, keep_comments: bool, minify_inline: bool) -> str:
    from rcssmin import cssmin
    from rjsmin import jsmin
    out: list[str] = []
    n, i = len(src), 0
    missing: set[str] = set()      # "no closing tag/comment exists after here" - found once, true for every later position
    lower = src.lower()
    text_buf: list[str] = []
    last_tag: str | None = None

    def flush_text(next_tag: str | None) -> None:
        nonlocal last_tag
        if not text_buf:
            return
        t = "".join(text_buf)
        text_buf.clear()
        if not t.strip():
            if last_tag in _BLOCK_TAGS or next_tag in _BLOCK_TAGS or last_tag is None and next_tag is None:
                return
            out.append(" ")
            return
        t = re.sub(r"\s+", " ", t)
        if last_tag in _BLOCK_TAGS or last_tag is None:
            t = t.lstrip()
        if next_tag in _BLOCK_TAGS or next_tag is None:
            t = t.rstrip()
        out.append(t)

    while i < n:
        j = src.find("<", i)
        if j < 0:
            text_buf.append(src[i:])
            break
        if j > i:
            text_buf.append(src[i:j])
        i = j
        if src.startswith("<!--", i):
            if "-->" in missing:
                end = -1
            else:
                end = src.find("-->", i + 4)
                if end < 0:
                    missing.add("-->")
            if end < 0:
                text_buf.append(src[i:])
                break
            comment = src[i:end + 3]
            if keep_comments or comment.startswith(("<!--[if", "<!--<![endif")):
                flush_text(None)
                out.append(comment)
            i = end + 3
            continue
        gt = src.find(">", i)
        if gt < 0:
            text_buf.append(src[i:])
            break
        tag = src[i:gt + 1]
        m = _TAGNAME.match(tag)
        name = m.group(1).lower() if m else ""
        flush_text(name if name else "")
        if name in _RAW and not tag.startswith("</") and not tag.endswith("/>"):
            close = f"</{name}"
            end = -1 if close in missing else lower.find(close, gt + 1)
            if end < 0:
                missing.add(close)
                out.append(tag)
                i = gt + 1
                last_tag = name
                continue
            inner = src[gt + 1:end]
            end_gt = src.find(">", end)
            end_gt = n - 1 if end_gt < 0 else end_gt
            if minify_inline and name == "style":
                inner = cssmin(inner)
            elif minify_inline and name == "script" and not re.search(r"type\s*=\s*[\"']?(?!text/javascript|module|application/javascript)[^\"'>\s]", tag, re.I):
                inner = jsmin(inner)
            out.append(tag + inner + src[end:end_gt + 1])
            i = end_gt + 1
            last_tag = name
            continue
        out.append(re.sub(r"\s+", " ", tag) if "\n" in tag or "\t" in tag else tag)
        last_tag = name
        i = gt + 1
    flush_text(None)
    return "".join(out).strip()


@devtool
def html_minifier(o: Opts) -> R:
    text = text_in(o, label="some HTML")
    out = _minify_html(text, o.bool("keepComments", False), o.bool("minifyInline", True))
    a, b = len(text.encode()), len(out.encode())
    return R(out + "\n", "minified.html", {"originalBytes": a, "minifiedBytes": b, "savedPercent": round(100 * (a - b) / a, 1) if a else 0})


def _check_balanced(code: str, kind: str) -> None:
    """String/comment aware bracket check so an obviously broken file is reported instead of silently minified."""
    stack, i, n = [], 0, len(code)
    pairs = {")": "(", "]": "[", "}": "{"}
    while i < n:
        c = code[i]
        if c in "\"'`" and (kind == "js" or c != "`"):
            q, i = c, i + 1
            while i < n and code[i] != q:
                if code[i] == "\\":
                    i += 1
                elif code[i] == "\n" and q != "`":
                    break
                i += 1
        elif code.startswith("/*", i):
            e = code.find("*/", i + 2)
            if e < 0:
                raise ToolError("INVALID_CODE", "A /* comment is never closed.")
            i = e + 1
        elif kind == "js" and code.startswith("//", i):
            e = code.find("\n", i)
            i = n if e < 0 else e
        elif c in "([{":
            stack.append(c)
        elif c in pairs:
            if not stack or stack.pop() != pairs[c]:
                line = code.count("\n", 0, i) + 1
                raise ToolError("INVALID_CODE", f"Unbalanced '{c}' on line {line}.")
        i += 1
    if stack:
        raise ToolError("INVALID_CODE", f"A '{stack[-1]}' is never closed.")


@devtool
def css_minifier(o: Opts) -> R:
    from rcssmin import cssmin
    text = text_in(o, label="some CSS")
    _check_balanced(text, "css")
    out = cssmin(text, keep_bang_comments=o.bool("keepBangComments", False))
    a, b = len(text.encode()), len(out.encode())
    return R(out + "\n", "styles.min.css", {"originalBytes": a, "minifiedBytes": b, "savedPercent": round(100 * (a - b) / a, 1) if a else 0})


@devtool
def js_minifier(o: Opts) -> R:
    from rjsmin import jsmin
    text = text_in(o, label="some JavaScript")
    _check_balanced(text, "js")
    out = jsmin(text, keep_bang_comments=o.bool("keepBangComments", False))
    a, b = len(text.encode()), len(out.encode())
    return R(out + "\n", "script.min.js", {"originalBytes": a, "minifiedBytes": b, "savedPercent": round(100 * (a - b) / a, 1) if a else 0,
                                          "note": "Whitespace and comments were removed; variable names were not shortened."})


# ----------------------------------------------------------------------------------------------------------------- colours
try:
    from PIL import ImageColor
    _NAMED = {k: v for k, v in ImageColor.colormap.items() if v.startswith("#") and len(v) == 7}
except Exception:  # pragma: no cover
    _NAMED = {}


def _pct_or_num(tok: str, scale: float) -> float:
    tok = tok.strip()
    if tok.endswith("%"):
        return float(tok[:-1]) / 100 * scale
    return float(tok)


def parse_color(text: str) -> tuple[float, float, float, float]:
    """-> (r, g, b, a) with r,g,b in 0..255 and a in 0..1. Accepts hex, rgb[a](), hsl[a](), hsv()/hsb(), cmyk(), CSS names and bare 'r, g, b'."""
    s = text.strip().lower()
    if not s or len(s) > 200:
        raise ToolError("INVALID_COLOR", "Enter a colour such as #3366ff, rgb(51, 102, 255), hsl(220, 100%, 60%) or a name like tomato.")
    if s in _NAMED:
        s = _NAMED[s]
    if s == "transparent":
        return 0.0, 0.0, 0.0, 0.0
    m = re.fullmatch(r"#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})", s)
    if m and (s.startswith("#") or len(m.group(1)) in (6, 8) and re.search(r"[a-f]|^\d{6}$", s)):
        h = m.group(1)
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
        return float(r), float(g), float(b), (int(h[6:8], 16) / 255 if len(h) == 8 else 1.0)
    m = re.fullmatch(r"(rgba?|hsla?|hsv|hsb|cmyk)?\s*\(?\s*([^()]*?)\s*\)?", s)
    if not m:
        raise ToolError("INVALID_COLOR", f"'{text.strip()[:40]}' is not a colour this tool understands.")
    fn, body = m.group(1) or "rgb", m.group(2)
    parts = [p for p in re.split(r"[\s,/]+", body) if p]
    try:
        alpha = 1.0
        if fn == "cmyk":
            if len(parts) != 4:
                raise ValueError
            c, mm, y, k = (min(max(_pct_or_num(p, 1.0) / (100 if not p.endswith("%") and _pct_or_num(p, 1.0) > 1 else 1), 0), 1) for p in parts)
            return 255 * (1 - c) * (1 - k), 255 * (1 - mm) * (1 - k), 255 * (1 - y) * (1 - k), 1.0
        if len(parts) not in (3, 4):
            raise ValueError
        if len(parts) == 4:
            alpha = min(max(_pct_or_num(parts[3], 1.0), 0), 1)
        if fn in ("rgb", "rgba"):
            r, g, b = (min(max(_pct_or_num(p, 255), 0), 255) for p in parts[:3])
            return r, g, b, alpha
        hue = float(parts[0].rstrip("deg")) % 360
        s_ = min(max(_pct_or_num(parts[1], 1.0) / (100 if not parts[1].endswith("%") and float(parts[1]) > 1 else 1), 0), 1)
        v_ = min(max(_pct_or_num(parts[2], 1.0) / (100 if not parts[2].endswith("%") and float(parts[2]) > 1 else 1), 0), 1)
        if fn in ("hsl", "hsla"):
            r, g, b = colorsys.hls_to_rgb(hue / 360, v_, s_)
        else:
            r, g, b = colorsys.hsv_to_rgb(hue / 360, s_, v_)
        return r * 255, g * 255, b * 255, alpha
    except ValueError:
        raise ToolError("INVALID_COLOR", f"'{text.strip()[:40]}' is not a colour this tool understands.") from None


def _nearest_name(r: float, g: float, b: float) -> tuple[str, bool]:
    best, bd = "", 1e9
    for n, hx in _NAMED.items():
        rr, gg, bb = (int(hx[i:i + 2], 16) for i in (1, 3, 5))
        d = (rr - r) ** 2 + (gg - g) ** 2 + (bb - b) ** 2
        if d < bd:
            best, bd = n, d
    return best, bd == 0


@devtool
def color_converter(o: Opts) -> R:
    r, g, b, a = parse_color(text_in(o, max_len=300, label="a colour"))
    ri, gi, bi = round(r), round(g), round(b)
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    hv, sv, vv = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    k = 1 - max(r, g, b) / 255
    cy = 0 if k == 1 else (1 - r / 255 - k) / (1 - k)
    ma = 0 if k == 1 else (1 - g / 255 - k) / (1 - k)
    ye = 0 if k == 1 else (1 - b / 255 - k) / (1 - k)
    hex6 = f"#{ri:02x}{gi:02x}{bi:02x}"
    name, exact = _nearest_name(r, g, b)
    pc = lambda x: round(x * 100)  # noqa: E731
    out = {"hex": hex6, "hexUpper": hex6.upper(), "rgb": f"rgb({ri}, {gi}, {bi})", "hsl": f"hsl({round(h * 360)}, {pc(s)}%, {pc(l)}%)", "hsv": f"hsv({round(hv * 360)}, {pc(sv)}%, {pc(vv)}%)",
           "cmyk": f"cmyk({pc(cy)}%, {pc(ma)}%, {pc(ye)}%, {pc(k)}%)", "decimal": ri * 65536 + gi * 256 + bi, "cssName": name if exact else None, "nearestCssName": name}
    if a < 1:
        out["alpha"] = round(a, 3)
        out["hex8"] = hex6 + f"{round(a * 255):02x}"
        out["rgba"] = f"rgba({ri}, {gi}, {bi}, {round(a, 3)})"
        out["hsla"] = f"hsla({round(h * 360)}, {pc(s)}%, {pc(l)}%, {round(a, 3)})"
    return R(dump_json(out) + "\n", "color.json", {"hex": hex6})


def _lum(r: float, g: float, b: float) -> float:
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4  # noqa: E731
    return 0.2126 * f(r / 255) + 0.7152 * f(g / 255) + 0.0722 * f(b / 255)


@devtool
def wcag_contrast_checker(o: Opts) -> R:
    fg = parse_color(o.str("foreground", None, required=True, max_len=200) or "")
    bg = parse_color(o.str("background", None, required=True, max_len=200) or "")
    if bg[3] < 1:  # a translucent background is shown over white; a translucent foreground over the background
        bg = tuple(bg[i] * bg[3] + 255 * (1 - bg[3]) for i in range(3)) + (1.0,)
    if fg[3] < 1:
        fg = tuple(fg[i] * fg[3] + bg[i] * (1 - fg[3]) for i in range(3)) + (1.0,)
    l1, l2 = _lum(*fg[:3]), _lum(*bg[:3])
    ratio = (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)
    rr = round(ratio, 2)
    hx = lambda c: "#%02x%02x%02x" % tuple(round(x) for x in c[:3])  # noqa: E731
    checks = {"AA normal text (4.5:1)": ratio >= 4.5, "AA large text (3:1)": ratio >= 3, "AAA normal text (7:1)": ratio >= 7, "AAA large text (4.5:1)": ratio >= 4.5,
              "UI components and graphics (3:1)": ratio >= 3}
    verdict = "Excellent (AAA)" if ratio >= 7 else "Good (AA)" if ratio >= 4.5 else "Only large text passes (AA large)" if ratio >= 3 else "Fails WCAG"
    report = {"foreground": hx(fg), "background": hx(bg), "contrastRatio": rr, "ratioText": f"{rr}:1", "verdict": verdict, "results": {k: ("pass" if v else "fail") for k, v in checks.items()}}
    return R(dump_json(report) + "\n", "contrast.json", {"ratio": rr, "verdict": verdict})


# ----------------------------------------------------------------------------------------------------------------- meta tags
def _attr(v: str) -> str:
    return htmllib.escape(re.sub(r"[\x00-\x1f\x7f]+", " ", v).strip(), quote=True)


def _url(v: str, label: str) -> str:
    v = v.strip()
    if not re.match(r"^https?://[^\s<>\"']+$", v, re.I):
        raise ToolError("INVALID_URL", f"{label} must be a full web address starting with http:// or https://.")
    return v


@devtool
def meta_tag_generator(o: Opts) -> R:
    title = (o.str("title", None, required=True, max_len=300) or "").strip()
    desc = (o.str("description", "", max_len=1000) or "").strip()
    url = o.str("url", "", max_len=2000) or ""
    image = o.str("image", "", max_len=2000) or ""
    site = o.str("siteName", "", max_len=200) or ""
    author = o.str("author", "", max_len=200) or ""
    keywords = o.str("keywords", "", max_len=500) or ""
    twitter = (o.str("twitterHandle", "", max_len=50) or "").strip().lstrip("@")
    theme = o.str("themeColor", "", max_len=20) or ""
    robots = choice(o, "robots", ("index, follow", "noindex, follow", "index, nofollow", "noindex, nofollow"), "index, follow")
    og_type = choice(o, "type", ("website", "article", "profile", "product"), "website")
    card = choice(o, "twitterCard", ("summary_large_image", "summary"), "summary_large_image")
    locale = (o.str("locale", "", max_len=20) or "").strip()
    if twitter and not re.fullmatch(r"[A-Za-z0-9_]{1,15}", twitter):
        raise ToolError("INVALID_OPTION", "A Twitter/X handle can only use letters, numbers and underscores (max 15).")
    if theme and not re.fullmatch(r"#[0-9a-fA-F]{3,8}", theme.strip()):
        raise ToolError("INVALID_OPTION", "The theme colour must be a hex colour like #3366ff.")
    if locale and not re.fullmatch(r"[A-Za-z]{2,3}([_-][A-Za-z0-9]{2,8})?", locale):
        raise ToolError("INVALID_OPTION", "The locale must look like en_US or km_KH.")
    lines = ['<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">', f"<title>{htmllib.escape(title)}</title>"]
    if desc:
        lines.append(f'<meta name="description" content="{_attr(desc)}">')
    if keywords:
        lines.append(f'<meta name="keywords" content="{_attr(keywords)}">')
    if author:
        lines.append(f'<meta name="author" content="{_attr(author)}">')
    lines.append(f'<meta name="robots" content="{robots}">')
    if theme:
        lines.append(f'<meta name="theme-color" content="{_attr(theme)}">')
    if url:
        u = _url(url, "The page URL")
        if o.bool("canonical", True):
            lines.append(f'<link rel="canonical" href="{_attr(u)}">')
    lines += ["", "<!-- Open Graph -->", f'<meta property="og:title" content="{_attr(title)}">', f'<meta property="og:type" content="{og_type}">']
    if desc:
        lines.append(f'<meta property="og:description" content="{_attr(desc)}">')
    if url:
        lines.append(f'<meta property="og:url" content="{_attr(_url(url, "The page URL"))}">')
    if image:
        lines.append(f'<meta property="og:image" content="{_attr(_url(image, "The image URL"))}">')
    if site:
        lines.append(f'<meta property="og:site_name" content="{_attr(site)}">')
    if locale:
        lines.append(f'<meta property="og:locale" content="{_attr(locale.replace("-", "_"))}">')
    lines += ["", "<!-- Twitter / X -->", f'<meta name="twitter:card" content="{card if image else "summary"}">', f'<meta name="twitter:title" content="{_attr(title)}">']
    if desc:
        lines.append(f'<meta name="twitter:description" content="{_attr(desc)}">')
    if image:
        lines.append(f'<meta name="twitter:image" content="{_attr(_url(image, "The image URL"))}">')
    if twitter:
        lines.append(f'<meta name="twitter:site" content="@{twitter}">')
    warnings = []
    if len(title) > 60:
        warnings.append("The title is longer than 60 characters; search engines may cut it off.")
    if desc and len(desc) > 160:
        warnings.append("The description is longer than 160 characters; search engines may cut it off.")
    if not desc:
        warnings.append("Add a description: it is what search results usually show under the title.")
    meta: dict[str, Any] = {"tags": sum(1 for x in lines if x.startswith("<meta") or x.startswith("<link") or x.startswith("<title"))}
    if warnings:
        meta["warnings"] = warnings
    return R("\n".join(lines) + "\n", "meta-tags.html", meta)


# ----------------------------------------------------------------------------------------------------------------- SVG optimizer
_SVG_NS = "http://www.w3.org/2000/svg"
_XLINK = "http://www.w3.org/1999/xlink"
_EDITOR_NS = ("inkscape", "sodipodi", "rdf", "purl.org/dc", "creativecommons", "adobe.com", "ns.adobe", "illustrator", "serif.com", "bohemiancoding", "figma")
_NUM_ATTRS = {"d", "points", "transform", "viewBox", "x", "y", "cx", "cy", "r", "rx", "ry", "x1", "x2", "y1", "y2", "width", "height", "stroke-width", "offset",
              "stroke-miterlimit", "opacity", "fill-opacity", "stroke-opacity", "stdDeviation", "dx", "dy", "gradientTransform", "patternTransform", "stroke-dasharray", "font-size"}
_NUMBER = re.compile(r"-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?")
_DROP_TAGS = {"script", "foreignObject", "iframe", "object", "embed", "audio", "video", "canvas"}
_META_TAGS = {"metadata", "title", "desc", "defs-empty"}


def _round_numbers(v: str, p: int, strip_zero: bool) -> str:
    def sub(m: re.Match) -> str:
        t = m.group(0)
        try:
            x = round(float(t), p)
        except ValueError:
            return t
        s = f"{x:.{p}f}".rstrip("0").rstrip(".") if p else str(int(x))
        if s in ("-0", ""):
            s = "0"
        if strip_zero:
            s = re.sub(r"^(-?)0\.", r"\1.", s)
        return s
    return _NUMBER.sub(sub, v)


def _ns_split(tag: str) -> tuple[str, str]:
    if tag.startswith("{"):
        ns, _, local = tag[1:].partition("}")
        return ns, local
    return "", tag


@devtool
def svg_optimizer(o: Opts) -> R:
    import xml.etree.ElementTree as ET
    text = text_in(o, label="some SVG code")
    root = parse_xml(text)
    ns, local = _ns_split(root.tag)
    if local != "svg":
        raise ToolError("INVALID_SVG", "The root element must be <svg>.")
    precision = o.int("precision", 3, 0, 8)
    precision = 3 if precision is None else precision
    rm_meta, rm_empty, sanitize = o.bool("removeMetadata", True), o.bool("removeEmptyGroups", True), o.bool("removeScripts", True)
    stats = {"elementsRemoved": 0, "attributesRemoved": 0}

    def clean(el, depth: int = 0) -> None:
        if depth > 200:
            raise ToolError("INPUT_TOO_LARGE", "The SVG is nested too deeply.", 413)
        for child in list(el):
            cns, cl = _ns_split(child.tag) if isinstance(child.tag, str) else ("", "")
            drop = any(e in cns for e in _EDITOR_NS) or (sanitize and cl.lower() in {t.lower() for t in _DROP_TAGS}) or (rm_meta and cl in ("metadata", "title", "desc"))
            if drop:
                el.remove(child)
                stats["elementsRemoved"] += 1
                continue
            clean(child, depth + 1)
            if rm_empty and cl == "g" and len(child) == 0 and not (child.text or "").strip() and not any(k in ("id", "class") for k in child.attrib):
                el.remove(child)
                stats["elementsRemoved"] += 1
        for k in list(el.attrib):
            ans, al = _ns_split(k)
            v = el.attrib[k]
            if any(e in ans for e in _EDITOR_NS) or (sanitize and al.lower().startswith("on")) or al == "xml:space":
                del el.attrib[k]
                stats["attributesRemoved"] += 1
                continue
            if al == "href" and not v.strip().startswith("#") and not re.match(r"^data:image/(png|jpe?g|gif|webp);base64,", v.strip(), re.I):
                del el.attrib[k]
                stats["attributesRemoved"] += 1
                continue
            if re.search(r"url\(\s*['\"]?\s*(?!#)", v, re.I) or re.search(r"javascript:|expression\(", v, re.I):
                el.attrib[k] = re.sub(r"url\(\s*['\"]?(?!#)[^)]*\)", "none", v, flags=re.I)
            if al in _NUM_ATTRS and not ans:
                nv = _round_numbers(v, precision, al in ("d", "points"))
                nv = re.sub(r"\s+", " ", nv).strip()
                el.attrib[k] = nv
        if el.text is not None and not el.text.strip():
            el.text = None
        if el.tag.endswith("}style") or el.tag == "style":
            from rcssmin import cssmin
            css = re.sub(r"@import[^;]*;?", "", el.text or "", flags=re.I)
            el.text = cssmin(css) or None
        if el.tail is not None and not el.tail.strip():
            el.tail = None

    clean(root)
    ET.register_namespace("", _SVG_NS)
    ET.register_namespace("xlink", _XLINK)
    out = ET.tostring(root, encoding="unicode", short_empty_elements=True)
    a, b = len(text.encode()), len(out.encode())
    return R(out + "\n", "optimized.svg", {"originalBytes": a, "optimizedBytes": b, "savedPercent": round(100 * (a - b) / a, 1) if a else 0, **stats})


# ----------------------------------------------------------------------------------------------------------------- QR
@devtool
def qr_code_generator(o: Opts) -> R:
    import segno
    text = text_in(o, max_len=4000, label="the text or link to encode")
    if len(text.encode("utf-8")) > 2000:
        raise ToolError("INPUT_TOO_LARGE", "A QR code can hold about 2,000 characters at most. Shorten the text.", 413)
    ec = choice(o, "errorCorrection", ("L", "M", "Q", "H"), "M")
    fmt = choice(o, "format", ("png", "svg"), "png")
    scale = o.int("scale", 8, 1, 40) or 8
    border = o.int("border", 4, 0, 20)
    border = 4 if border is None else border
    colors = {}
    for k, d in (("dark", "#000000"), ("light", "#ffffff")):
        v = (o.str(k, d, max_len=20) or d).strip()
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", v):
            raise ToolError("INVALID_OPTION", f"The {k} colour must be a hex colour like {d}.")
        colors[k] = v
    try:
        qr = segno.make(text, error=ec.lower(), micro=False, boost_error=False)
    except (segno.DataOverflowError, ValueError):
        raise ToolError("INPUT_TOO_LARGE", "This text is too long for a QR code at this error-correction level. Shorten it or choose a lower level (L).", 413) from None
    w, h = qr.symbol_size(scale=scale, border=border)
    if w > 4000 and fmt == "png":
        raise ToolError("INVALID_OPTION", "The image would be larger than 4000 pixels. Lower the scale.")
    buf = io.BytesIO()
    if fmt == "png":
        qr.save(buf, kind="png", scale=scale, border=border, dark=colors["dark"], light=colors["light"])
        return R(buf.getvalue(), "qr-code.png", {"version": qr.version, "errorCorrection": ec, "widthPx": w, "heightPx": h}, "image/png")
    qr.save(buf, kind="svg", scale=scale, border=border, dark=colors["dark"], light=colors["light"], xmldecl=True, nl=False)
    return R(buf.getvalue().decode("utf-8") + "\n", "qr-code.svg", {"version": qr.version, "errorCorrection": ec}, "image/svg+xml")
