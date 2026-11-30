"""HTML to PDF (allow-list sanitiser, no network, no files) and Text to PDF."""
from __future__ import annotations

import io
import os
from html.parser import HTMLParser

import pymupdf

from ..errors import ToolError
from ..options import Opts
from ..validation import Limits
from ._common import pdf_result

_ALLOWED_TAGS = {"html", "body", "div", "span", "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "b", "strong", "i", "em", "u", "s", "small", "sub", "sup",
                 "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption", "pre", "code", "blockquote", "a", "center", "dl", "dt", "dd"}
_DROP_CONTENT = {"script", "style", "iframe", "object", "embed", "svg", "math", "template", "noscript", "head", "title", "link", "meta"}
_ALLOWED_ATTRS = {"class", "colspan", "rowspan", "align", "valign", "width", "height", "border", "cellpadding", "cellspacing", "start", "type"}
_VOID = {"br", "hr"}


class _Sanitizer(HTMLParser):
    """Rebuilds the markup from an allow-list: no scripts, no remote resources (img/link), no url() in CSS, no event handlers."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in _DROP_CONTENT:
            self.skip += 1
            return
        if self.skip or tag not in _ALLOWED_TAGS:
            return
        keep = []
        for k, v in attrs:
            if k in _ALLOWED_ATTRS and v is not None:
                keep.append(f'{k}="{_esc(v)}"')
            elif k == "style" and v is not None and "url(" not in v.lower() and "@import" not in v.lower() and "expression" not in v.lower():
                keep.append(f'style="{_esc(v)}"')
        self.out.append(f"<{tag}{(' ' + ' '.join(keep)) if keep else ''}>")

    def handle_endtag(self, tag):
        if tag in _DROP_CONTENT:
            self.skip = max(0, self.skip - 1)
        elif not self.skip and tag in _ALLOWED_TAGS and tag not in _VOID:
            self.out.append(f"</{tag}>")

    def handle_data(self, data):
        if not self.skip:
            self.out.append(_esc(data))


def _esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def sanitize_html(raw: str) -> str:
    p = _Sanitizer()
    p.feed(raw)
    p.close()
    return "".join(p.out)


_PAPER = {"A4": "a4", "Letter": "letter"}


def _story_pdf(html_doc: str, size: str, margin_mm: float, css: str, limits: Limits) -> bytes:
    mediabox = pymupdf.paper_rect(_PAPER[size])
    m = margin_mm * 72 / 25.4
    where = mediabox + (m, m, -m, -m)
    story = pymupdf.Story(html=html_doc, user_css=css)
    buf = io.BytesIO()
    writer = pymupdf.DocumentWriter(buf)
    more, pages = 1, 0
    while more:
        dev = writer.begin_page(mediabox)
        more, _ = story.place(where)
        story.draw(dev)
        writer.end_page()
        pages += 1
        if pages > limits.max_pages:
            raise ToolError("TOO_MANY_PAGES", f"The result would exceed {limits.max_pages} pages.", 413)
    writer.close()
    return buf.getvalue()


def html_to_pdf(files, extra, options, limits: Limits):
    o = Opts(options)
    raw = o.str("html", required=True, max_len=2_000_000) or ""
    clean = sanitize_html(raw)
    if not clean.strip():
        raise ToolError("EMPTY_CONTENT", "Nothing printable was left after removing scripts and external resources.")
    data = _story_pdf(f"<html><body>{clean}</body></html>", o.str("page_size", "A4", choices=("A4", "Letter")) or "A4", o.num("margin", 15, 0, 50) or 0, "", limits)
    return pdf_result(data, "document.pdf", limits)


def text_to_pdf(files, extra, options, limits: Limits):
    o = Opts(options)
    text = o.str("text", required=True, max_len=2_000_000) or ""
    size = o.num("font_size", 11, 6, 36) or 11
    family = "monospace" if o.bool("monospace", False) else "sans-serif"
    body = "".join(f"<p>{_esc(line) if line.strip() else '&nbsp;'}</p>" for line in text.replace("\r\n", "\n").split("\n"))
    css = f"body{{font-family:{family};font-size:{size}pt;}} p{{margin:0 0 2pt 0;white-space:pre-wrap;}}"
    data = _story_pdf(f"<html><body>{body}</body></html>", o.str("page_size", "A4", choices=("A4", "Letter")) or "A4", 18, css, limits)
    return pdf_result(data, "text.pdf", limits)
