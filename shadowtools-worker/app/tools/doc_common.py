"""Shared helpers for the accounting and business document tools (categories 20 and 21): Decimal parsing, line items and totals, and a reportlab PDF builder.
(fpdf2 is not installed in the worker image, so these documents are made with reportlab, which the worker already uses.)"""
from __future__ import annotations

import io
import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4, LETTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import HRFlowable, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from . import xkit
from .xkit import err

TWO = Decimal("0.01")
MAX_ITEMS = 200
BIG = Decimal("1000000000000")
_FONT, _BOLD = "Helvetica", "Helvetica-Bold"
for _reg, _bold in (("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"), ("/usr/share/fonts/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf")):
    try:
        pdfmetrics.registerFont(TTFont("DocSans", _reg))
        pdfmetrics.registerFont(TTFont("DocSans-Bold", _bold))
        pdfmetrics.registerFontFamily("DocSans", normal="DocSans", bold="DocSans-Bold")
        _FONT, _BOLD = "DocSans", "DocSans-Bold"
        break
    except Exception:
        continue


def D(v, label="A number") -> Decimal:
    try:
        d = Decimal(str(v).strip().replace(",", "").replace("$", "")) if not isinstance(v, Decimal) else v
    except (InvalidOperation, ValueError):
        raise err("INVALID_NUMBER", f"{label} must be a number, not '{str(v)[:20]}'.") from None
    if not d.is_finite() or abs(d) > BIG:
        raise err("INVALID_NUMBER", f"{label} is not a usable number.")
    return d


def q2(d: Decimal) -> Decimal:
    return d.quantize(TWO, ROUND_HALF_UP)


def money(d: Decimal, cur: str = "") -> str:
    s = f"{q2(d):,.2f}"
    return f"{cur}{s}" if cur and len(cur) <= 2 else (f"{s} {cur}".strip())


def esc(s: str) -> str:
    return escape(str(s)).replace("\n", "<br/>")


def parse_items(raw: str, label: str = "item", *, need_price=True, extra_cols=0):
    """Lines: description | quantity | unit price [| tax %]. Returns list of dicts."""
    items = []
    for i, ln in enumerate(xkit.lines_of(raw, cap=MAX_ITEMS), 1):
        parts = [x.strip() for x in (ln.split("|") if "|" in ln else ln.split("\t"))]
        if len(parts) < (3 if need_price else 2):
            raise err("INVALID_ITEM", f"Line {i} ('{ln[:40]}') needs: description | quantity" + (" | unit price" if need_price else "") + ".")
        qty = D(parts[1], f"The quantity on line {i}")
        price = D(parts[2], f"The unit price on line {i}") if need_price else Decimal(0)
        if qty < 0 and need_price is False:
            raise err("INVALID_ITEM", f"The quantity on line {i} cannot be negative.")
        tax = D(parts[3], f"The tax on line {i}") if len(parts) > 3 and parts[3] else None
        items.append({"desc": parts[0] or f"Item {i}", "qty": qty, "price": price, "tax": tax, "extra": parts[3:] if need_price is False else []})
    if not items:
        raise err("NO_ITEMS", f"Please add at least one {label}.")
    return items


def totals(items, tax_pct=Decimal(0), disc_kind="percent", disc_value=Decimal(0), shipping=Decimal(0)):
    sub = sum((q2(it["qty"] * it["price"]) for it in items), Decimal(0))
    if disc_kind == "percent":
        if not 0 <= disc_value <= 100:
            raise err("INVALID_DISCOUNT", "A percentage discount must be between 0 and 100.")
        disc = q2(sub * disc_value / 100)
    else:
        disc = q2(disc_value)
        if disc > sub:
            raise err("INVALID_DISCOUNT", "The discount is larger than the subtotal.")
    ratio = (sub - disc) / sub if sub else Decimal(1)
    tax = sum((q2(q2(it["qty"] * it["price"]) * ratio * (it["tax"] if it["tax"] is not None else tax_pct) / 100) for it in items), Decimal(0))
    total = sub - disc + tax + q2(shipping)
    return {"subtotal": q2(sub), "discount": disc, "tax": q2(tax), "shipping": q2(shipping), "total": q2(total)}


def words(n: int) -> str:
    ones = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
    tens = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()

    def below1000(x):
        out = []
        if x >= 100:
            out.append(ones[x // 100] + " hundred")
            x %= 100
        if x >= 20:
            out.append(tens[x // 10] + (("-" + ones[x % 10]) if x % 10 else ""))
        elif x or not out:
            out.append(ones[x])
        return " ".join(out)
    if n == 0:
        return "zero"
    parts, scales = [], [(10 ** 9, "billion"), (10 ** 6, "million"), (1000, "thousand")]
    for v, name in scales:
        if n >= v:
            parts.append(below1000(n // v) + " " + name)
            n %= v
    if n:
        parts.append(below1000(n))
    return " ".join(parts)


def amount_words(d: Decimal, unit="dollars", sub="cents") -> str:
    d = q2(d)
    whole, cents = int(d), int((d - int(d)) * 100)
    return f"{words(whole)} {unit}" + (f" and {words(cents)} {sub}" if cents else "") + " only"


def hex_color(v: str, default="#2563EB"):
    v = (v or default).strip()
    if not re.fullmatch(r"#[0-9A-Fa-f]{6}", v):
        raise err("INVALID_COLOR", "The colour must look like #2563EB.")
    return colors.HexColor(v)


def _styles(accent):
    s = lambda name, **k: ParagraphStyle(name, fontName=k.pop("fontName", _FONT), **k)
    return {"body": s("b", fontSize=9.5, leading=13), "small": s("s", fontSize=8.5, leading=11, textColor=colors.HexColor("#4B5563")), "bold": s("bo", fontName=_BOLD, fontSize=9.5, leading=13),
            "title": s("t", fontName=_BOLD, fontSize=24, leading=28, textColor=accent, alignment=TA_RIGHT), "right": s("r", fontSize=9.5, leading=13, alignment=TA_RIGHT), "h": s("h", fontName=_BOLD, fontSize=8.5, leading=11, textColor=colors.HexColor("#6B7280")),
            "big": s("bg", fontName=_BOLD, fontSize=12, leading=16)}


def build_pdf(*, title, from_block, to_block, to_label="Bill to", meta=None, columns=None, rows=None, col_widths=None, totals_rows=None, sections=None, accent="#2563EB", footer="", paper="A4", extra_top=None):
    """Returns PDF bytes. meta/totals_rows are lists of (label, value); sections is a list of (heading, text)."""
    acc = hex_color(accent)
    st = _styles(acc)
    buf = io.BytesIO()
    page = A4 if paper == "A4" else LETTER
    doc = SimpleDocTemplate(buf, pagesize=page, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm, title=title, author="ShadowTools")
    W = page[0] - 36 * mm
    story = []
    left = [Paragraph(esc(from_block), st["body"])] if from_block else [Paragraph("", st["body"])]
    head = Table([[left, [Paragraph(esc(title.upper()), st["title"])] + [Paragraph(f"<font color='#6B7280'>{esc(k)}:</font> {esc(v)}", st["right"]) for k, v in (meta or []) if str(v).strip()]]], colWidths=[W * 0.52, W * 0.48])
    head.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
    story += [head, Spacer(1, 6 * mm), HRFlowable(width="100%", thickness=2, color=acc), Spacer(1, 4 * mm)]
    if to_block:
        story += [Paragraph(esc(to_label.upper()), st["h"]), Paragraph(esc(to_block), st["body"]), Spacer(1, 5 * mm)]
    for blk in extra_top or []:
        story.append(blk)
    if columns:
        data = [[Paragraph(esc(c), ParagraphStyle("th", fontName=_BOLD, fontSize=8.5, textColor=colors.white, alignment=TA_RIGHT if i > 1 else 0)) for i, c in enumerate(columns)]]
        for r in rows or []:
            data.append([Paragraph(esc(c), st["right"] if i > 1 else st["body"]) for i, c in enumerate(r)])
        t = Table(data, colWidths=[w * W for w in (col_widths or [1 / len(columns)] * len(columns))], repeatRows=1)
        t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), acc), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F3F4F6")]), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                               ("LINEBELOW", (0, -1), (-1, -1), 0.6, colors.HexColor("#D1D5DB")), ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5)]))
        story += [t, Spacer(1, 4 * mm)]
    if totals_rows:
        tdata = [[Paragraph(esc(k), st["bold"] if last else st["right"]), Paragraph(esc(v), ParagraphStyle("tv", parent=st["bold"], alignment=TA_RIGHT) if last else st["right"])] for i, (k, v) in enumerate(totals_rows) for last in [i == len(totals_rows) - 1]]
        tt = Table(tdata, colWidths=[W * 0.22, W * 0.2], hAlign="RIGHT")
        tt.setStyle(TableStyle([("LINEABOVE", (0, -1), (-1, -1), 1, acc), ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#EFF6FF")), ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]))
        story += [KeepTogether([tt]), Spacer(1, 6 * mm)]
    for h, body in sections or []:
        if str(body).strip():
            story += [Paragraph(esc(h.upper()), st["h"]), Paragraph(esc(body), st["body"]), Spacer(1, 3 * mm)]

    def foot(c, d):
        c.saveState()
        c.setFont(_FONT, 8)
        c.setFillColor(colors.HexColor("#9CA3AF"))
        c.drawString(18 * mm, 10 * mm, footer[:110])
        c.drawRightString(page[0] - 18 * mm, 10 * mm, f"Page {d.page}")
        c.restoreState()
    doc.build(story, onFirstPage=foot, onLaterPages=foot)
    return buf.getvalue()


PAPER = ("paper", "Paper size", "A4", [("A4", "A4"), ("LETTER", "US Letter")])
PDF_LIMITS = "Text boxes are limited (up to 200 item lines). The PDF is made on our server from what you type and deleted shortly after. Check amounts, dates and tax rules before you send a document."
