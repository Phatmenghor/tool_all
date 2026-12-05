"""Document & Office Tools - group 1: Word / DOCX (8 tools).

word-to-txt, word-to-html, word-to-markdown, txt-to-word, markdown-to-word, html-to-word, merge-word-documents, extract-images-from-word.

Every tool works through one small in-memory model of a document (headings, paragraphs, lists, tables, pictures, with bold / italic / links):

    reader (docx | txt | markdown | html)  ->  list of blocks  ->  writer (docx | html | markdown | txt)

so the same safety rules apply everywhere: the .docx container is validated before python-docx opens it, HTML and Markdown input is sanitised
(no raw HTML is ever carried into the result), only http / https / mailto links survive, pictures are re-checked with Pillow, and text is
always escaped on output. What is kept: text, headings, lists, tables, pictures, bold / italic / underline / strike, links.
What is not: page layout, headers and footers, comments, tracked changes, text boxes and fonts of the original."""
from __future__ import annotations

import datetime as dt
import io
import re
import zipfile
from dataclasses import dataclass, field

from docx import Document
from docx.enum.text import WD_BREAK
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt
from markdown_it import MarkdownIt
from PIL import Image

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import office_common as oc

MAX_BLOCKS = 200_000
MAX_CHARS = 5_000_000
MAX_TABLE_ROWS = 20_000
MAX_TABLE_COLS = 200
MAX_IMAGES = 300
MAX_IMAGE_BYTES = 100 * 1024 * 1024
MAX_PIXELS = 60_000_000
MAX_DOCS = 20
FONTS = ("Calibri", "Arial", "Times New Roman", "Cambria", "Georgia", "Verdana")
HEADING_RE = re.compile(r"^heading\s*(\d)$", re.I)


# ---------------------------------------------------------------------------------------------------------------- the model
@dataclass
class Run:
    text: str = ""
    bold: bool = False
    italic: bool = False
    underline: bool = False
    strike: bool = False
    code: bool = False
    link: str | None = None
    br: bool = False


@dataclass
class Para:
    runs: list[Run] = field(default_factory=list)
    kind: str = "p"          # p | h1..h6 | li | quote | code | hr | pagebreak
    level: int = 0           # list nesting depth, 0 based
    ordered: bool = False

    def text(self) -> str:
        return "".join("\n" if r.br else r.text for r in self.runs)


@dataclass
class Table:
    rows: list[list[list[Run]]]
    header: bool = False


@dataclass
class Img:
    data: bytes
    ext: str                 # png | jpg | gif
    alt: str = ""
    width: int = 0
    height: int = 0


Block = Para | Table | Img


class Budget:
    """Counts what a reader produced so a hostile file cannot build an enormous document."""

    def __init__(self) -> None:
        self.blocks = 0
        self.chars = 0
        self.images = 0
        self.image_bytes = 0
        self.skipped_images = 0

    def block(self, chars: int = 0) -> None:
        self.blocks += 1
        self.chars += chars
        if self.blocks > MAX_BLOCKS or self.chars > MAX_CHARS:
            raise ToolError("DOCUMENT_TOO_LARGE", "This document is too large to convert here (over 5 million characters or 200,000 blocks).", 413)

    def image(self, n: int) -> bool:
        if self.images >= MAX_IMAGES or self.image_bytes + n > MAX_IMAGE_BYTES:
            self.skipped_images += 1
            return False
        self.images += 1
        self.image_bytes += n
        return True


def clean_image(blob: bytes) -> tuple[bytes, str, int, int] | None:
    """Re-check a picture with Pillow. Returns (bytes, ext, width, height) as PNG / JPEG / GIF, or None when it cannot be used safely."""
    if not blob or len(blob) > 40 * 1024 * 1024:
        return None
    try:
        Image.MAX_IMAGE_PIXELS = MAX_PIXELS
        with Image.open(io.BytesIO(blob)) as im:
            fmt, (w, h) = im.format, im.size
            if w * h > MAX_PIXELS or w < 1 or h < 1:
                return None
            im.verify()
        if fmt in ("PNG", "JPEG", "GIF"):
            return blob, {"PNG": "png", "JPEG": "jpg", "GIF": "gif"}[fmt], w, h
        if fmt in ("BMP", "TIFF", "WEBP", "MPO"):
            with Image.open(io.BytesIO(blob)) as im:
                im.load()
                out = io.BytesIO()
                im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB").save(out, "PNG")
            return out.getvalue(), "png", w, h
    except Exception:
        return None
    return None


# ---------------------------------------------------------------------------------------------------------------- reader: docx
def _list_info(doc, p) -> tuple[bool, int, bool]:
    """(is a list item, nesting level, ordered) from the paragraph's numbering or its List Bullet / List Number style."""
    style = (p.style.name if p.style is not None else "") or ""
    ppr = p._p.pPr
    numpr = ppr.numPr if ppr is not None else None
    level = 0
    if numpr is not None:
        try:
            level = int(numpr.ilvl.val) if numpr.ilvl is not None else 0
        except Exception:
            level = 0
    m = re.search(r"(\d)\s*$", style)
    if style.lower().startswith("list bullet"):
        return True, max(0, int(m.group(1)) - 1) if m else level, False
    if style.lower().startswith("list number"):
        return True, max(0, int(m.group(1)) - 1) if m else level, True
    if numpr is None or numpr.numId is None or numpr.numId.val == 0:
        return False, 0, False
    ordered = False
    try:
        numbering = doc.part.numbering_part.element
        num_id = numpr.numId.val
        abstract = numbering.xpath(f"w:num[@w:numId='{num_id}']/w:abstractNumId/@w:val")
        if abstract:
            fmt = numbering.xpath(f"w:abstractNum[@w:abstractNumId='{abstract[0]}']/w:lvl[@w:ilvl='{level}']/w:numFmt/@w:val")
            ordered = bool(fmt) and fmt[0] not in ("bullet", "none")
    except Exception:
        ordered = False
    return True, min(level, 8), ordered


def _runs_of(paragraph) -> list[Run]:
    out: list[Run] = []
    try:
        items = list(paragraph.iter_inner_content())
    except Exception:
        items = list(paragraph.runs)
    for item in items:
        if hasattr(item, "url") and hasattr(item, "runs"):
            link = oc.safe_link(getattr(item, "url", None))
            for r in item.runs:
                out.extend(_run(r, link))
        else:
            out.extend(_run(item, None))
    return out


def _run(r, link: str | None) -> list[Run]:
    text = r.text or ""
    if not text:
        return []
    font = r.font
    base = dict(bold=bool(r.bold), italic=bool(r.italic), underline=bool(r.underline), strike=bool(font.strike), link=link,
                code=bool(font.name and font.name.lower() in ("consolas", "courier new", "courier", "monaco", "menlo")))
    parts: list[Run] = []
    for i, piece in enumerate(text.replace("\r", "").split("\n")):
        if i:
            parts.append(Run(br=True))
        piece = piece.replace("\t", "    ")
        if piece:
            parts.append(Run(oc.xml_text(piece), **base))
    return parts


def _cell_runs(cell) -> list[Run]:
    runs: list[Run] = []
    for i, p in enumerate(cell.paragraphs):
        if i and runs:
            runs.append(Run(br=True))
        runs.extend(_runs_of(p))
    return runs


def read_docx(data: bytes, budget: Budget, *, images: bool = True) -> list[Block]:
    zf = oc.open_office_zip(data, "docx")
    zf.close()
    try:
        doc = Document(io.BytesIO(data))
    except Exception:
        raise ToolError("DOCX_INVALID", "This Word document is damaged or uses features that could not be read.", 422) from None
    blocks: list[Block] = []
    body = doc.element.body
    from docx.table import Table as DocxTable
    from docx.text.paragraph import Paragraph
    try:
        for child in body.iterchildren():
            tag = child.tag
            if tag == qn("w:p"):
                p = Paragraph(child, doc)
                style = (p.style.name if p.style is not None else "") or ""
                runs = _runs_of(p)
                is_list, level, ordered = _list_info(doc, p)
                m = HEADING_RE.match(style)
                kind = "p"
                if m:
                    kind = f"h{min(6, max(1, int(m.group(1))))}"
                elif style.lower() == "title":
                    kind = "h1"
                elif style.lower() in ("quote", "intense quote"):
                    kind = "quote"
                elif is_list:
                    kind = "li"
                if child.xpath(".//w:br[@w:type='page']") and not runs:
                    blocks.append(Para(kind="pagebreak"))
                    budget.block()
                elif runs or kind != "p":
                    if runs or kind == "li":
                        blocks.append(Para(runs, kind, level, ordered))
                        budget.block(sum(len(r.text) for r in runs))
                elif not runs:
                    blocks.append(Para([], "p"))  # an empty paragraph keeps spacing between sections
                    budget.block()
                if images:
                    for rid in child.xpath(".//a:blip/@r:embed"):
                        part = doc.part.related_parts.get(rid)
                        cleaned = clean_image(part.blob) if part is not None else None
                        if cleaned and budget.image(len(cleaned[0])):
                            blocks.append(Img(*cleaned[:2], alt="", width=cleaned[2], height=cleaned[3]))
                            budget.block()
                        else:
                            budget.skipped_images += 1
            elif tag == qn("w:tbl"):
                t = DocxTable(child, doc)
                rows: list[list[list[Run]]] = []
                for row in t.rows[:MAX_TABLE_ROWS]:
                    seen: set[int] = set()
                    cells = []
                    for tc in row._tr.tc_lst[:MAX_TABLE_COLS]:
                        if id(tc) in seen:
                            continue
                        seen.add(id(tc))
                        from docx.table import _Cell
                        cells.append(_cell_runs(_Cell(tc, t)))
                    rows.append(cells)
                if rows:
                    blocks.append(Table(rows))
                    budget.block(sum(len(r.text) for row in rows for c in row for r in c))
    except ToolError:
        raise
    except Exception:
        raise ToolError("DOCX_INVALID", "This Word document is damaged or uses features that could not be read.", 422) from None
    while blocks and isinstance(blocks[-1], Para) and not blocks[-1].runs and blocks[-1].kind == "p":
        blocks.pop()
    return blocks


# ---------------------------------------------------------------------------------------------------------------- reader: text
def read_txt(text: str, mode: str, budget: Budget) -> list[Block]:
    text = oc.xml_text(text.replace("\r\n", "\n").replace("\r", "\n"), MAX_CHARS)
    blocks: list[Block] = []
    if mode == "paragraph":
        for chunk in re.split(r"\n\s*\n", text):
            chunk = chunk.strip("\n")
            if not chunk.strip():
                continue
            runs: list[Run] = []
            for i, line in enumerate(chunk.split("\n")):
                if i:
                    runs.append(Run(br=True))
                runs.append(Run(line))
            blocks.append(Para(runs))
            budget.block(len(chunk))
    else:
        for line in text.split("\n"):
            blocks.append(Para([Run(line)] if line else []))
            budget.block(len(line))
    while blocks and isinstance(blocks[-1], Para) and not blocks[-1].runs:
        blocks.pop()
    return blocks


# ---------------------------------------------------------------------------------------------------------------- reader: markdown
def _md() -> MarkdownIt:
    return MarkdownIt("commonmark", {"html": False, "linkify": False}).enable(["table", "strikethrough"])


def _md_inline(children, link_only_safe: bool = True) -> list[Run]:
    runs: list[Run] = []
    bold = italic = strike = 0
    link: list[str | None] = []
    for t in children or []:
        ty = t.type
        if ty == "text":
            runs.append(Run(oc.xml_text(t.content), bold > 0, italic > 0, False, strike > 0, False, link[-1] if link else None))
        elif ty == "code_inline":
            runs.append(Run(oc.xml_text(t.content), bold > 0, italic > 0, False, strike > 0, True, link[-1] if link else None))
        elif ty in ("softbreak",):
            runs.append(Run(" "))
        elif ty == "hardbreak":
            runs.append(Run(br=True))
        elif ty == "strong_open":
            bold += 1
        elif ty == "strong_close":
            bold -= 1
        elif ty == "em_open":
            italic += 1
        elif ty == "em_close":
            italic -= 1
        elif ty == "s_open":
            strike += 1
        elif ty == "s_close":
            strike -= 1
        elif ty == "link_open":
            link.append(oc.safe_link(t.attrGet("href")))
        elif ty == "link_close":
            if link:
                link.pop()
        elif ty == "image":
            alt = oc.xml_text(t.content or "")
            if alt:
                runs.append(Run(f"[{alt}]", italic=True))
        elif ty == "html_inline":
            runs.append(Run(oc.xml_text(t.content)))
    return runs


def read_markdown(text: str, budget: Budget) -> list[Block]:
    tokens = _md().parse(oc.xml_text(text.replace("\r\n", "\n").replace("\r", "\n"), MAX_CHARS))
    blocks: list[Block] = []
    lists: list[bool] = []          # stack of "ordered?" for the open lists
    quote = 0
    in_item_first = False
    i = 0
    while i < len(tokens):
        t = tokens[i]
        ty = t.type
        if ty in ("bullet_list_open", "ordered_list_open"):
            lists.append(ty == "ordered_list_open")
        elif ty in ("bullet_list_close", "ordered_list_close"):
            if lists:
                lists.pop()
        elif ty == "list_item_open":
            in_item_first = True
        elif ty == "blockquote_open":
            quote += 1
        elif ty == "blockquote_close":
            quote = max(0, quote - 1)
        elif ty == "heading_open":
            inline = tokens[i + 1]
            blocks.append(Para(_md_inline(inline.children), f"h{min(6, int(t.tag[1:]))}"))
            budget.block(len(inline.content))
            i += 2
        elif ty == "paragraph_open":
            inline = tokens[i + 1]
            runs = _md_inline(inline.children)
            if lists:
                kind = "li" if in_item_first else "p"
                blocks.append(Para(runs, kind, min(len(lists) - 1, 8), lists[-1]))
                in_item_first = False
            else:
                blocks.append(Para(runs, "quote" if quote else "p"))
            budget.block(len(inline.content))
            i += 2
        elif ty in ("fence", "code_block"):
            runs = []
            for k, line in enumerate(oc.xml_text(t.content).rstrip("\n").split("\n")):
                if k:
                    runs.append(Run(br=True))
                runs.append(Run(line, code=True))
            blocks.append(Para(runs, "code"))
            budget.block(len(t.content))
        elif ty == "hr":
            blocks.append(Para([], "hr"))
            budget.block()
        elif ty == "table_open":
            rows: list[list[list[Run]]] = []
            header_rows = 0
            j = i + 1
            while j < len(tokens) and tokens[j].type != "table_close":
                tj = tokens[j]
                if tj.type == "thead_open":
                    in_head = True
                elif tj.type == "tbody_open":
                    in_head = False
                elif tj.type == "tr_open":
                    rows.append([])
                    if len(rows) > MAX_TABLE_ROWS:
                        raise ToolError("DOCUMENT_TOO_LARGE", "This Markdown table has too many rows.", 413)
                elif tj.type in ("th_open", "td_open"):
                    inline = tokens[j + 1]
                    if len(rows[-1]) < MAX_TABLE_COLS:
                        rows[-1].append(_md_inline(inline.children))
                    if tj.type == "th_open":
                        header_rows = 1
                    j += 1
                j += 1
            if rows:
                blocks.append(Table(rows, header=bool(header_rows)))
                budget.block(sum(len(r.text) for row in rows for c in row for r in c))
            i = j
        i += 1
    return blocks


# ---------------------------------------------------------------------------------------------------------------- reader: html
_INLINE = {"a", "b", "strong", "i", "em", "u", "ins", "s", "strike", "del", "code", "kbd", "samp", "tt", "span", "small", "big", "sub", "sup", "mark",
           "abbr", "cite", "q", "font", "label", "br", "img"}
_SKIP_WS = re.compile(r"[ \t\r\n\f]+")


def read_html(markup: str, budget: Budget) -> list[Block]:
    soup = oc.sanitize_html(markup)
    root = soup.body or soup
    blocks: list[Block] = []

    def inline_runs(node, fmt: dict, link: str | None, pre: bool, out: list[Run], depth: int, imgs: list[Img]) -> None:
        if depth > 80:
            text = node.get_text(" ", strip=True) if hasattr(node, "get_text") else str(node)
            if text:
                out.append(Run(oc.xml_text(text), **fmt, link=link))
            return
        for child in node.children:
            if isinstance(child, str):
                text = str(child) if pre else _SKIP_WS.sub(" ", str(child))
                if text:
                    out.append(Run(oc.xml_text(text), link=link, **fmt))
                continue
            name = (child.name or "").lower()
            if name == "br":
                out.append(Run(br=True))
            elif name == "img":
                src = child.attrs.get("src") or ""
                m = re.match(r"^data:image/(?:png|jpe?g|gif);base64,(.*)$", src, re.I | re.S)
                if m:
                    import base64
                    try:
                        raw = base64.b64decode(m.group(1), validate=False)
                    except Exception:
                        raw = b""
                    cleaned = clean_image(raw)
                    if cleaned and budget.image(len(cleaned[0])):
                        imgs.append(Img(*cleaned[:2], alt=oc.xml_text(child.attrs.get("alt") or ""), width=cleaned[2], height=cleaned[3]))
                    else:
                        budget.skipped_images += 1
                alt = child.attrs.get("alt")
                if alt and not m:
                    out.append(Run(oc.xml_text(f"[{alt}]"), italic=True))
            else:
                f = dict(fmt)
                lk = link
                if name in ("b", "strong"):
                    f["bold"] = True
                elif name in ("i", "em", "cite", "q"):
                    f["italic"] = True
                elif name in ("u", "ins"):
                    f["underline"] = True
                elif name in ("s", "strike", "del"):
                    f["strike"] = True
                elif name in ("code", "kbd", "samp", "tt"):
                    f["code"] = True
                elif name == "a":
                    lk = oc.safe_link(child.attrs.get("href")) or link
                inline_runs(child, f, lk, pre, out, depth + 1, imgs)

    def flush(buf: list[Run], kind: str = "p", level: int = 0, ordered: bool = False) -> None:
        # trim leading / trailing spaces of the paragraph
        while buf and not buf[0].br and buf[0].text.strip() == "" and not buf[0].text.startswith("\n"):
            buf.pop(0)
        while buf and not buf[-1].br and buf[-1].text.strip() == "":
            buf.pop()
        if buf:
            if not buf[0].br:
                buf[0].text = buf[0].text.lstrip(" ")
            if not buf[-1].br:
                buf[-1].text = buf[-1].text.rstrip(" ")
            blocks.append(Para(list(buf), kind, level, ordered))
            budget.block(sum(len(r.text) for r in buf))
        buf.clear()

    def table_of(node) -> None:
        rows: list[list[list[Run]]] = []
        header = False
        for tr in node.find_all("tr")[:MAX_TABLE_ROWS]:
            cells = []
            for td in tr.find_all(["td", "th"], recursive=False)[:MAX_TABLE_COLS]:
                runs: list[Run] = []
                inline_runs(td, {}, None, False, runs, 0, [])
                while runs and runs[0].text.strip() == "" and not runs[0].br:
                    runs.pop(0)
                cells.append(runs)
                if td.name == "th" and not rows:
                    header = True
            if cells:
                rows.append(cells)
        if rows:
            blocks.append(Table(rows, header))
            budget.block(sum(len(r.text) for row in rows for c in row for r in c))

    def walk(node, depth: int, list_stack: list[bool]) -> None:
        buf: list[Run] = []
        imgs: list[Img] = []
        for child in node.children:
            if isinstance(child, str):
                text = _SKIP_WS.sub(" ", str(child))
                if text.strip() or (buf and text):
                    buf.append(Run(oc.xml_text(text)))
                continue
            name = (child.name or "").lower()
            if depth > 60:
                text = child.get_text(" ", strip=True)
                if text:
                    buf.append(Run(oc.xml_text(text)))
                continue
            if name in _INLINE:
                inline_runs(_Wrap(child), {}, None, False, buf, depth + 1, imgs)
                continue
            flush(buf)
            for im in imgs:
                blocks.append(im)
                budget.block()
            imgs.clear()
            if re.fullmatch(r"h[1-6]", name):
                runs: list[Run] = []
                inline_runs(child, {}, None, False, runs, 0, [])
                flush(runs, name)
            elif name in ("ul", "ol"):
                for li in child.find_all("li", recursive=False)[:MAX_TABLE_ROWS]:
                    runs = []
                    nested = []
                    for part in li.children:
                        if getattr(part, "name", None) in ("ul", "ol"):
                            nested.append(part)
                        elif isinstance(part, str):
                            runs.append(Run(oc.xml_text(_SKIP_WS.sub(" ", str(part)))))
                        else:
                            inline_runs(_Wrap(part), {}, None, False, runs, 0, [])
                    flush(runs, "li", min(len(list_stack), 8), name == "ol")
                    for n in nested:
                        walk(_Wrap(n), depth + 1, list_stack + [name == "ol"])
            elif name == "pre":
                runs = []
                inline_runs(child, {"code": True}, None, True, runs, 0, [])
                blocks.append(Para(_split_lines(runs), "code"))
                budget.block(sum(len(r.text) for r in runs))
            elif name == "blockquote":
                runs = []
                inline_runs(child, {}, None, False, runs, 0, [])
                flush(runs, "quote")
            elif name == "table":
                table_of(child)
            elif name == "hr":
                blocks.append(Para([], "hr"))
                budget.block()
            elif name == "p":
                runs = []
                inline_runs(child, {}, None, False, runs, 0, imgs)
                flush(runs)
                for im in imgs:
                    blocks.append(im)
                    budget.block()
                imgs.clear()
            else:
                walk(child, depth + 1, list_stack)
        flush(buf)
        for im in imgs:
            blocks.append(im)
            budget.block()

    walk(root, 0, [])
    return blocks


class _Wrap:
    """Presents a single tag as a 'parent' whose only child is that tag, so inline_runs handles the tag's own formatting."""

    def __init__(self, tag):
        self.children = [tag]
        self.name = "wrap"

    def get_text(self, *a, **k):
        return self.children[0].get_text(*a, **k)


def _split_lines(runs: list[Run]) -> list[Run]:
    out: list[Run] = []
    for r in runs:
        for k, piece in enumerate(r.text.split("\n")):
            if k:
                out.append(Run(br=True))
            if piece:
                out.append(Run(piece, code=True))
        if r.br:
            out.append(Run(br=True))
    while out and out[-1].br:
        out.pop()
    return out


# ---------------------------------------------------------------------------------------------------------------- writer: docx
def _set_fonts(doc, font: str, size: float) -> None:
    normal = doc.styles["Normal"]
    normal.font.name = font
    normal.font.size = Pt(size)
    rfonts = normal.element.get_or_add_rPr().get_or_add_rFonts()
    rfonts.set(qn("w:eastAsia"), font)
    rfonts.set(qn("w:cs"), "Khmer UI" if re.search(r"[ក-៿]", "") else "Khmer UI")  # complex-script (Khmer) text falls back to a Khmer-capable font


def _fmt_run(run, r: Run, base_size: float | None = None) -> None:
    run.bold = r.bold or None
    run.italic = r.italic or None
    run.underline = r.underline or None
    if r.strike:
        run.font.strike = True
    if r.code:
        run.font.name = "Consolas"
        run.font.size = Pt(max(8, (base_size or 11) - 1))
        rf = run._r.get_or_add_rPr().get_or_add_rFonts()
        rf.set(qn("w:cs"), "Consolas")


def _hyperlink(par, r: Run, base_size: float | None) -> None:
    rid = par.part.relate_to(r.link, RT.HYPERLINK, is_external=True)
    h = OxmlElement("w:hyperlink")
    h.set(qn("r:id"), rid)
    h.set(qn("w:history"), "1")
    new = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    if r.bold:
        rpr.append(OxmlElement("w:b"))
    if r.italic:
        rpr.append(OxmlElement("w:i"))
    if r.strike:
        rpr.append(OxmlElement("w:strike"))
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "0563C1")
    rpr.append(color)
    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    rpr.append(u)
    new.append(rpr)
    t = OxmlElement("w:t")
    t.text = r.text
    t.set(qn("xml:space"), "preserve")
    new.append(t)
    h.append(new)
    par._p.append(h)


def _add_runs(par, runs: list[Run], base_size: float | None = None, force_bold: bool = False) -> None:
    for r in runs:
        if r.br:
            par.add_run().add_break(WD_BREAK.LINE)
        elif r.link:
            _hyperlink(par, r, base_size)
        elif r.text:
            run = par.add_run(r.text)
            _fmt_run(run, r, base_size)
            if force_bold:
                run.bold = True


def _restart_numbering(doc) -> int:
    """A fresh numbered list that starts at 1 (the 'List Number' style alone would continue the numbers of an earlier list)."""
    numbering = doc.part.numbering_part.element
    base = doc.styles["List Number"].element.pPr.numPr.numId.val
    abstract = numbering.xpath(f"w:num[@w:numId='{base}']/w:abstractNumId/@w:val")[0]
    new_id = max(int(x) for x in numbering.xpath("w:num/@w:numId")) + 1
    num = OxmlElement("w:num")
    num.set(qn("w:numId"), str(new_id))
    a = OxmlElement("w:abstractNumId")
    a.set(qn("w:val"), abstract)
    num.append(a)
    ov = OxmlElement("w:lvlOverride")
    ov.set(qn("w:ilvl"), "0")
    so = OxmlElement("w:startOverride")
    so.set(qn("w:val"), "1")
    ov.append(so)
    num.append(ov)
    numbering.append(num)
    return new_id


def write_docx(blocks: list[Block], *, font: str = "Calibri", size: float = 11, title: str = "") -> bytes:
    doc = Document()
    _set_fonts(doc, font, size)
    cp = doc.core_properties
    cp.author = ""
    cp.last_modified_by = ""
    cp.comments = ""
    cp.title = oc.xml_text(title, 200)
    cp.created = cp.modified = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None, microsecond=0)
    cur_num: int | None = None
    for b in blocks:
        if not (isinstance(b, Para) and b.kind == "li"):
            cur_num = None
        if isinstance(b, Para):
            k = b.kind
            if k == "pagebreak":
                doc.add_page_break()
            elif k == "hr":
                par = doc.add_paragraph()
                ppr = par._p.get_or_add_pPr()
                pb = OxmlElement("w:pBdr")
                bottom = OxmlElement("w:bottom")
                for key, val in (("val", "single"), ("sz", "6"), ("space", "1"), ("color", "999999")):
                    bottom.set(qn(f"w:{key}"), val)
                pb.append(bottom)
                ppr.append(pb)
            elif re.fullmatch(r"h[1-6]", k):
                par = doc.add_paragraph(style=f"Heading {k[1]}")
                _add_runs(par, b.runs, size)
            elif k == "li":
                lvl = min(b.level, 8)
                if b.ordered:
                    if cur_num is None:
                        cur_num = _restart_numbering(doc)
                    par = doc.add_paragraph(style="List Number")
                    numpr = par._p.get_or_add_pPr().get_or_add_numPr()
                    numpr.get_or_add_numId().val = cur_num
                    numpr.get_or_add_ilvl().val = min(lvl, 8)
                    if lvl:
                        par.paragraph_format.left_indent = Inches(0.25 * (lvl + 1) + 0.1)
                else:
                    cur_num = None
                    par = doc.add_paragraph(style="List Bullet" if lvl == 0 else f"List Bullet {min(lvl + 1, 3)}")
                _add_runs(par, b.runs, size)
            elif k == "quote":
                par = doc.add_paragraph(style="Quote")
                _add_runs(par, b.runs, size)
            elif k == "code":
                par = doc.add_paragraph()
                par.paragraph_format.left_indent = Inches(0.2)
                _add_runs(par, [Run(r.text, code=True, br=r.br) for r in b.runs], size)
            else:
                par = doc.add_paragraph()
                _add_runs(par, b.runs, size)
        elif isinstance(b, Table):
            ncols = max((len(r) for r in b.rows), default=0)
            if not ncols:
                continue
            t = doc.add_table(rows=len(b.rows), cols=ncols)
            t.style = "Table Grid"
            for ri, row in enumerate(b.rows):
                for ci in range(ncols):
                    cell = t.cell(ri, ci)
                    _add_runs(cell.paragraphs[0], row[ci] if ci < len(row) else [], size, force_bold=b.header and ri == 0)
            doc.add_paragraph()
        elif isinstance(b, Img):
            try:
                width = Inches(min(6.0, max(0.5, b.width / 96))) if b.width else Inches(4)
                doc.add_picture(io.BytesIO(b.data), width=width)
            except Exception:
                continue
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


# ---------------------------------------------------------------------------------------------------------------- writer: html
_MIME = {"png": "image/png", "jpg": "image/jpeg", "gif": "image/gif"}


def _html_runs(runs: list[Run]) -> str:
    import base64  # noqa: F401  (imported lazily: only images need it)
    out: list[str] = []
    for r in runs:
        if r.br:
            out.append("<br>")
            continue
        t = oc.esc(r.text)
        if r.code:
            t = f"<code>{t}</code>"
        if r.bold:
            t = f"<strong>{t}</strong>"
        if r.italic:
            t = f"<em>{t}</em>"
        if r.underline:
            t = f"<u>{t}</u>"
        if r.strike:
            t = f"<s>{t}</s>"
        href = oc.safe_link(r.link)
        if href:
            t = f'<a href="{oc.esc(href)}" rel="noopener noreferrer">{t}</a>'
        out.append(t)
    return "".join(out)


_PAGE_CSS = ("body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans','Noto Sans Khmer',sans-serif;line-height:1.6;max-width:50rem;margin:2rem auto;padding:0 1rem;color:#1a1a1a}"
             "table{border-collapse:collapse;margin:1rem 0}td,th{border:1px solid #bbb;padding:.35rem .6rem;vertical-align:top}th{background:#f2f2f2}"
             "pre,code{font-family:ui-monospace,Consolas,monospace}pre{background:#f6f6f6;padding:.8rem;overflow:auto}blockquote{border-left:4px solid #ccc;margin-left:0;padding-left:1rem;color:#444}img{max-width:100%;height:auto}")


def write_html(blocks: list[Block], *, title: str = "", full_page: bool = True, images: bool = True) -> str:
    import base64
    out: list[str] = []
    stack: list[str] = []

    def close_lists(keep: int = 0) -> None:
        while len(stack) > keep:
            out.append(f"</li></{stack.pop()}>")

    for b in blocks:
        if isinstance(b, Para) and b.kind == "li":
            want = "ol" if b.ordered else "ul"
            lvl = min(b.level, 8)
            close_lists(lvl + 1)
            if len(stack) == lvl + 1:
                if stack[-1] != want:
                    close_lists(lvl)
                else:
                    out.append("</li>")
            while len(stack) < lvl + 1:
                out.append(f"<{want}>")
                stack.append(want)
            out.append(f"<li>{_html_runs(b.runs)}")
            continue
        close_lists()
        if isinstance(b, Para):
            k = b.kind
            if k == "pagebreak":
                out.append("<hr>")
            elif k == "hr":
                out.append("<hr>")
            elif re.fullmatch(r"h[1-6]", k):
                out.append(f"<{k}>{_html_runs(b.runs)}</{k}>")
            elif k == "quote":
                out.append(f"<blockquote><p>{_html_runs(b.runs)}</p></blockquote>")
            elif k == "code":
                out.append(f"<pre><code>{oc.esc(b.text())}</code></pre>")
            elif b.runs:
                out.append(f"<p>{_html_runs(b.runs)}</p>")
        elif isinstance(b, Table):
            rows = []
            for ri, row in enumerate(b.rows):
                tag = "th" if b.header and ri == 0 else "td"
                rows.append("<tr>" + "".join(f"<{tag}>{_html_runs(c)}</{tag}>" for c in row) + "</tr>")
            out.append("<table>" + "".join(rows) + "</table>")
        elif isinstance(b, Img) and images:
            out.append(f'<p><img alt="{oc.esc(b.alt)}" src="data:{_MIME[b.ext]};base64,{base64.b64encode(b.data).decode("ascii")}"></p>')
    close_lists()
    body = "\n".join(out)
    if not full_page:
        return body + "\n"
    return ("<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
            "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'\">\n"
            f"<title>{oc.esc(title or 'Document')}</title>\n<style>{_PAGE_CSS}</style>\n</head>\n<body>\n{body}\n</body>\n</html>\n")


# ---------------------------------------------------------------------------------------------------------------- writer: markdown / txt
_MD_SPECIAL = re.compile(r"([\\`*_\[\]<>|~])")


def _md_text(s: str) -> str:
    return _MD_SPECIAL.sub(r"\\\1", s)


def _wrap(text: str, mark: str) -> str:
    core = text.strip(" ")
    if not core:
        return text
    lead, trail = text[: len(text) - len(text.lstrip(" "))], text[len(text.rstrip(" ")):]
    return f"{lead}{mark}{core}{mark}{trail}"


def _md_runs(runs: list[Run], cell: bool = False) -> str:
    out: list[str] = []
    for r in runs:
        if r.br:
            out.append("<br>" if cell else "  \n")
            continue
        if r.code:
            ticks = "`" * (max((len(m) for m in re.findall(r"`+", r.text)), default=0) + 1)
            t = f"{ticks}{r.text}{ticks}" if r.text.strip() else r.text
        else:
            t = _md_text(r.text)
        if cell:
            t = t.replace("|", "\\|") if "|" in t and "\\|" not in t else t
        if r.bold:
            t = _wrap(t, "**")
        if r.italic:
            t = _wrap(t, "*")
        if r.strike:
            t = _wrap(t, "~~")
        href = oc.safe_link(r.link)
        if href and t.strip():
            t = f"[{t}]({href.replace(')', '%29').replace(' ', '%20')})"
        out.append(t)
    return "".join(out)


def write_markdown(blocks: list[Block], *, images: str = "placeholder") -> str:
    lines: list[str] = []
    counters: dict[int, int] = {}
    prev_li = False
    for b in blocks:
        is_li = isinstance(b, Para) and b.kind == "li"
        if not is_li:
            counters.clear()
        if is_li:
            lvl = min(b.level, 8)
            for deeper in [x for x in counters if x > lvl]:
                del counters[deeper]
            marker = "-"
            if b.ordered:
                counters[lvl] = counters.get(lvl, 0) + 1
                marker = f"{counters[lvl]}."
            if not prev_li:
                lines.append("")
            lines.append("  " * lvl + f"{marker} {_md_runs(b.runs)}")
            prev_li = True
            continue
        prev_li = False
        lines.append("")
        if isinstance(b, Para):
            k = b.kind
            if re.fullmatch(r"h[1-6]", k):
                lines.append("#" * int(k[1]) + " " + _md_runs(b.runs).replace("  \n", " "))
            elif k == "hr" or k == "pagebreak":
                lines.append("---" if k == "hr" else "")
            elif k == "quote":
                lines.extend("> " + ln for ln in (_md_runs(b.runs) or "").split("\n"))
            elif k == "code":
                code = b.text()
                fence = "`" * max(3, max((len(m) for m in re.findall(r"`+", code)), default=0) + 1)
                lines.extend([fence, code, fence])
            else:
                text = _md_runs(b.runs)
                lines.append(text if text.strip() else "")
        elif isinstance(b, Table):
            ncols = max((len(r) for r in b.rows), default=0)
            if not ncols:
                lines.pop()
                continue
            rows = [[_md_runs(c, True) for c in r] + [""] * (ncols - len(r)) for r in b.rows]
            lines.append("| " + " | ".join(rows[0]) + " |")
            lines.append("| " + " | ".join("---" for _ in range(ncols)) + " |")
            for r in rows[1:]:
                lines.append("| " + " | ".join(r) + " |")
        elif isinstance(b, Img):
            if images == "placeholder":
                lines.append("*[picture]*")
            else:
                lines.pop()
    text = "\n".join(lines)
    return re.sub(r"\n{3,}", "\n\n", text).strip("\n") + "\n"


def write_txt(blocks: list[Block], *, tables: bool = True, blank_lines: bool = True) -> str:
    out: list[str] = []
    counters: dict[int, int] = {}
    prev_li = False
    for b in blocks:
        is_li = isinstance(b, Para) and b.kind == "li"
        if not is_li:
            counters.clear()
            if prev_li and blank_lines:
                out.append("")
        prev_li = is_li
        if isinstance(b, Para):
            if b.kind == "li":
                lvl = min(b.level, 8)
                for deeper in [x for x in counters if x > lvl]:
                    del counters[deeper]
                prefix = "- "
                if b.ordered:
                    counters[lvl] = counters.get(lvl, 0) + 1
                    prefix = f"{counters[lvl]}. "
                out.append("  " * lvl + prefix + b.text())
                continue
            if b.kind == "hr":
                out.append("-" * 20)
            elif b.kind == "pagebreak":
                out.append("")
            else:
                out.append(b.text())
        elif isinstance(b, Table) and tables:
            for row in b.rows:
                out.append("\t".join(" ".join(r.text if not r.br else " " for r in cell) for cell in row))
        if blank_lines and not (isinstance(b, Para) and b.kind == "li"):
            out.append("")
    text = "\n".join(out)
    if blank_lines:
        text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip("\n") + "\n"


# ---------------------------------------------------------------------------------------------------------------- tools
def _one(files, limits, accept):
    name, data = fc.need_inputs(files, 1, 1, accept, limits)[0]
    return name, data


def _words(blocks: list[Block]) -> int:
    n = 0
    for b in blocks:
        if isinstance(b, Para):
            n += len(b.text().split())
        elif isinstance(b, Table):
            n += sum(len("".join(r.text for r in c).split()) for row in b.rows for c in row)
    return n


def _meta(blocks: list[Block], budget: Budget) -> dict:
    return {"paragraphs": sum(1 for b in blocks if isinstance(b, Para) and b.runs), "tables": sum(isinstance(b, Table) for b in blocks),
            "pictures": sum(isinstance(b, Img) for b in blocks), "words": _words(blocks), **({"picturesSkipped": budget.skipped_images} if budget.skipped_images else {})}


def _font_opts(o: Opts) -> tuple[str, float]:
    return o.str("font", "Calibri", choices=FONTS) or "Calibri", o.num("fontSize", 11, 8, 24) or 11


def word_to_txt(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits, [".docx"])
    budget = Budget()
    blocks = read_docx(data, budget, images=False)
    text = write_txt(blocks, tables=o.bool("includeTables", True), blank_lines=o.bool("blankLines", True))
    return fc.text_result(text, f"{oc.stem_of(name)}.txt", limits, _meta(blocks, budget))


def word_to_html(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits, [".docx"])
    budget = Budget()
    embed = o.str("images", "embed", choices=("embed", "omit")) == "embed"
    blocks = read_docx(data, budget, images=embed)
    page = write_html(blocks, title=oc.stem_of(name), full_page=o.bool("fullPage", True), images=embed)
    return fc.result(page.encode("utf-8"), f"{oc.stem_of(name)}.html", fc.safe_mime("x.html"), _meta(blocks, budget), limits)


def word_to_markdown(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits, [".docx"])
    budget = Budget()
    placeholder = o.str("images", "placeholder", choices=("placeholder", "omit"))
    blocks = read_docx(data, budget, images=placeholder == "placeholder")
    return fc.text_result(write_markdown(blocks, images=placeholder or "placeholder"), f"{oc.stem_of(name)}.md", limits, _meta(blocks, budget), "text/markdown")


def txt_to_word(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits, [".txt", ".text", ".log", ".csv", ".md"])
    if fc.looks_binary(data):
        raise ToolError("BINARY_FILE", "This looks like a binary file, not plain text.", 422)
    text, enc = fc.decode_text(data)
    budget = Budget()
    blocks = read_txt(text, o.str("mode", "paragraph", choices=("paragraph", "line")) or "paragraph", budget)
    if not blocks:
        raise ToolError("EMPTY_TEXT", "The text file has no text in it.", 422)
    font, size = _font_opts(o)
    out = write_docx(blocks, font=font, size=size, title=oc.stem_of(name))
    return fc.result(out, f"{oc.stem_of(name)}.docx", oc.DOCX_MIME, {**_meta(blocks, budget), "encoding": enc}, limits)


def markdown_to_word(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits, [".md", ".markdown", ".txt"])
    if fc.looks_binary(data):
        raise ToolError("BINARY_FILE", "This looks like a binary file, not Markdown text.", 422)
    text, enc = fc.decode_text(data)
    budget = Budget()
    blocks = read_markdown(text, budget)
    if not blocks:
        raise ToolError("EMPTY_TEXT", "The Markdown file has no text in it.", 422)
    font, size = _font_opts(o)
    out = write_docx(blocks, font=font, size=size, title=oc.stem_of(name))
    return fc.result(out, f"{oc.stem_of(name)}.docx", oc.DOCX_MIME, _meta(blocks, budget), limits)


def html_to_word(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits, [".html", ".htm", ".xhtml"])
    if fc.looks_binary(data):
        raise ToolError("BINARY_FILE", "This looks like a binary file, not an HTML page.", 422)
    text, enc = fc.decode_text(data)
    budget = Budget()
    blocks = read_html(text, budget)
    if not blocks:
        raise ToolError("EMPTY_TEXT", "The HTML page has no readable text in it.", 422)
    font, size = _font_opts(o)
    out = write_docx(blocks, font=font, size=size, title=oc.stem_of(name))
    return fc.result(out, f"{oc.stem_of(name)}.docx", oc.DOCX_MIME, _meta(blocks, budget), limits)


def merge_word_documents(files, extra, options, limits):
    o = Opts(options)
    docs = fc.need_inputs(files, 2, MAX_DOCS, [".docx"], limits, label="Word document")
    budget = Budget()
    merged: list[Block] = []
    for i, (name, data) in enumerate(docs):
        blocks = read_docx(data, budget, images=True)
        if i and o.bool("pageBreak", True):
            merged.append(Para(kind="pagebreak"))
        merged.extend(blocks)
    font, size = _font_opts(o)
    out = write_docx(merged, font=font, size=size, title="Merged document")
    return fc.result(out, "merged-document.docx", oc.DOCX_MIME, {**_meta(merged, budget), "documents": len(docs)}, limits)


_IMG_MAGIC = {".png": (b"\x89PNG\r\n\x1a\n",), ".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",), ".gif": (b"GIF87a", b"GIF89a"), ".bmp": (b"BM",),
              ".tif": (b"II*\x00", b"MM\x00*"), ".tiff": (b"II*\x00", b"MM\x00*"), ".webp": (b"RIFF",), ".wmf": (b"\xd7\xcd\xc6\x9a", b"\x01\x00\x09\x00", b"\x02\x00\x09\x00"),
              ".emf": (b"\x01\x00\x00\x00",)}
RASTER_EXT = (".png", ".jpg", ".jpeg", ".gif", ".bmp", ".tif", ".tiff", ".webp")


def extract_media(data: bytes, kind: str, folder: str, options: dict, limits, label: str):
    """Shared by extract-images-from-word / -powerpoint: pull the pictures out of word/media or ppt/media, verified and renamed."""
    o = Opts(options)
    want_png = o.str("format", "keep", choices=("keep", "png")) == "png"
    zf = oc.open_office_zip(data, kind)
    found: list[tuple[str, bytes]] = []
    skipped = 0
    try:
        names = sorted((i for i in zf.infolist() if i.filename.startswith(folder) and not i.is_dir()), key=lambda i: [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", i.filename)])
        for info in names[:2000]:
            ext = "." + info.filename.rsplit(".", 1)[-1].lower() if "." in info.filename else ""
            magic = _IMG_MAGIC.get(ext)
            if magic is None:
                skipped += 1           # svg (can carry scripts), audio, video, embedded objects ...
                continue
            blob = oc.read_member(zf, info.filename, 60 * 1024 * 1024)
            if not blob.startswith(magic):
                skipped += 1
                continue
            if want_png and ext in RASTER_EXT:
                cleaned = clean_image(blob)
                if cleaned is None:
                    skipped += 1
                    continue
                with Image.open(io.BytesIO(blob)) as im:
                    im.load()
                    buf = io.BytesIO()
                    im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB").save(buf, "PNG")
                blob, ext = buf.getvalue(), ".png"
            elif want_png:
                skipped += 1           # EMF / WMF vector pictures cannot be turned into PNG here
                continue
            found.append((ext.replace(".jpeg", ".jpg").replace(".tiff", ".tif"), blob))
    finally:
        zf.close()
    if not found:
        raise ToolError("NO_IMAGES", f"No pictures were found in this {label}.", 422)
    members, used = [], set()
    for n, (ext, blob) in enumerate(found, 1):
        members.append(fc.Member(fc.unique_name(f"image-{n:03d}{ext}", used), blob))
    total = sum(len(m.data or b"") for m in members)
    if total > fc.MAX_UNCOMPRESSED:
        raise ToolError("ARCHIVE_TOO_LARGE", "The pictures together are larger than allowed.", 413)
    return members, skipped


def extract_images_from_word(files, extra, options, limits):
    name, data = _one(files, limits, [".docx"])
    members, skipped = extract_media(data, "docx", "word/media/", options, limits, "Word document")
    meta = {"files": len(members), "bytes": sum(len(m.data or b"") for m in members), **({"skipped": skipped} if skipped else {}),
            "preview": [m.name for m in members[:20]]}
    return fc.result(fc.build_zip(members), f"{oc.stem_of(name)}-images.zip", "application/zip", meta, limits)



# ---------------------------------------------------------------------------------------------------------------- word-inspector
def _iso(v):
    return v.isoformat(sep=" ", timespec="seconds") if isinstance(v, (dt.datetime, dt.date)) else v


def word_inspector(files, extra, options, limits):
    name, data = _one(files, limits, [".docx"])
    zf = oc.open_office_zip(data, "docx")
    try:
        names = [i.filename for i in zf.infolist() if not i.is_dir()]
        rels = oc.read_member(zf, "word/_rels/document.xml.rels", 8 * 1024 * 1024) if "word/_rels/document.xml.rels" in names else b""
    finally:
        zf.close()
    ext_links = len(re.findall(rb'TargetMode="External"', rels))
    hyperlinks = len(re.findall(rb"relationships/hyperlink", rels))
    budget = Budget()
    blocks = read_docx(data, budget, images=False)
    try:
        doc = Document(io.BytesIO(data))
    except Exception:
        raise ToolError("DOCX_INVALID", "This Word document is damaged or uses features that could not be read.", 422) from None
    cp = doc.core_properties
    body = doc.element.body
    sec = doc.sections[0] if doc.sections else None
    outline = [{"level": int(b.kind[1]), "text": b.text()[:120]} for b in blocks if isinstance(b, Para) and re.fullmatch(r"h[1-6]", b.kind)]
    fonts = sorted({str(f) for f in doc.element.xpath("//w:rFonts/@w:ascii")} | {str(f) for f in doc.styles.element.xpath("//w:rFonts/@w:ascii")})[:20]
    report = {
        "file": fc.ascii_name(name), "kind": "Word document (.docx)",
        "properties": {k: _iso(getattr(cp, k)) for k in ("title", "subject", "author", "last_modified_by", "keywords", "comments", "category", "created", "modified", "revision") if getattr(cp, k, None) not in (None, "")},
        "content": {"paragraphs": sum(1 for b in blocks if isinstance(b, Para) and b.runs), "words": _words(blocks), "characters": budget.chars, "tables": sum(isinstance(b, Table) for b in blocks),
                    "headings": len(outline), "listItems": sum(1 for b in blocks if isinstance(b, Para) and b.kind == "li"), "pictures": sum(1 for n in names if n.startswith("word/media/")),
                    "sections": len(doc.sections), "fonts": fonts},
        "outline": outline[:60],
        "page": ({"widthInches": round(sec.page_width.inches, 2), "heightInches": round(sec.page_height.inches, 2), "orientation": "landscape" if sec.page_width > sec.page_height else "portrait"}
                 if sec is not None and sec.page_width and sec.page_height else None),
        "review": {"trackedInsertions": len(body.xpath(".//w:ins")), "trackedDeletions": len(body.xpath(".//w:del")), "comments": int("word/comments.xml" in names),
                   "footnotes": int("word/footnotes.xml" in names), "headersAndFooters": sum(1 for n in names if re.match(r"word/(header|footer)\d*\.xml$", n))},
        "safety": {"macros": False, "hyperlinks": hyperlinks, "externalReferences": ext_links, "embeddedObjects": sum(1 for n in names if n.startswith("word/embeddings/")), "parts": len(names)},
    }
    return fc.json_result(report, f"{oc.stem_of(name)}-inspection.json", limits, {"words": report["content"]["words"], "tables": report["content"]["tables"], "pictures": report["content"]["pictures"]})
