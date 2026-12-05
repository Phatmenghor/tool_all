"""QR & Barcode Tools - printable PDF label sheets (2): qr-label-sheet-generator, barcode-label-sheet-generator.

Codes are drawn as vector rectangles (sharp at any print size). A sheet holds at most 200 different values, at most 1,000 labels and 40 pages;
captions use the built-in Latin font, so a caption with Khmer letters is left out (the code itself always carries the full text)."""
from __future__ import annotations

import io

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import qr_common as q

MAX_LABELS = 1_000
_PAGES = {"A4": (210.0, 297.0), "Letter": (215.9, 279.4)}


def _no_files(files) -> None:
    if files:
        raise ToolError("WRONG_FILE_COUNT", "This tool does not take files.")


def _layout(o: Opts):
    page = o.str("pageSize", "A4", choices=tuple(_PAGES)) or "A4"
    cols = o.int("columns", 3, 1, 8) or 3
    rows = o.int("rows", 8, 1, 14) or 8
    margin = o.num("margin", 10, 5, 30) or 10
    gap = o.num("gap", 2, 0, 10)
    gap = 2.0 if gap is None else gap
    copies = o.int("copies", 1, 1, 100) or 1
    skip = o.int("skipLabels", 0, 0, 200) or 0
    pw, ph = _PAGES[page]
    lw = (pw - 2 * margin - gap * (cols - 1)) / cols
    lh = (ph - 2 * margin - gap * (rows - 1)) / rows
    if lw < 12 or lh < 12:
        raise ToolError("INVALID_OPTION", "The labels would be smaller than 12 mm. Use fewer columns or rows, or smaller margins.")
    if skip >= cols * rows:
        raise ToolError("INVALID_OPTION", f"You can skip at most {cols * rows - 1} labels on a page of {cols * rows}.")
    return dict(page=page, pw=pw, ph=ph, cols=cols, rows=rows, margin=margin, gap=gap, copies=copies, skip=skip, lw=lw, lh=lh,
                border=o.bool("outline", False), caption=o.bool("showText", True))


def _caption(c, text: str, x: float, y: float, w: float, size: float) -> bool:
    try:
        text.encode("latin-1")
    except UnicodeEncodeError:
        return False
    from reportlab.pdfbase.pdfmetrics import stringWidth
    t = text
    while t and stringWidth(t, "Helvetica", size) > w:
        t = t[:-1]
    if t != text:
        t = t[:-1] + "..." if len(t) > 3 else t
    c.setFont("Helvetica", size)
    c.drawCentredString(x, y, t)
    return True


def _sheet(items: list[str], draw, lay: dict, limits, *, stem: str, extra_meta: dict):
    from reportlab.lib.units import mm
    from reportlab.pdfgen import canvas
    labels = [it for it in items for _ in range(lay["copies"])]
    if len(labels) > MAX_LABELS:
        raise ToolError("TOO_MANY_ITEMS", f"That makes {len(labels)} labels. The limit is {MAX_LABELS} per sheet. Lower the copies or split the list.", 413)
    per = lay["cols"] * lay["rows"]
    pages = (len(labels) + lay["skip"] + per - 1) // per
    if pages > q.MAX_PAGES:
        raise ToolError("TOO_MANY_PAGES", f"That would need {pages} pages. The limit is {q.MAX_PAGES}. Use more columns or rows, or split the list.", 413)
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(lay["pw"] * mm, lay["ph"] * mm), invariant=1, pageCompression=1)
    c.setTitle("Label sheet")
    c.setAuthor("ShadowTools")
    skipped_caps = 0
    for idx, text in enumerate(labels):
        pos = idx + lay["skip"]
        pg, cell = divmod(pos, per)
        if cell == 0 and pg > 0:
            c.showPage()
        r, col = divmod(cell, lay["cols"])
        x = lay["margin"] + col * (lay["lw"] + lay["gap"])
        y = lay["ph"] - lay["margin"] - (r + 1) * lay["lh"] - r * lay["gap"]
        if lay["border"]:
            c.setLineWidth(0.3)
            c.setStrokeGray(0.75)
            c.rect(x * mm, y * mm, lay["lw"] * mm, lay["lh"] * mm)
        if not draw(c, text, x, y, lay):
            skipped_caps += 1
    c.save()
    meta = {"labels": len(labels), "pages": pages, "pageSize": lay["page"], "labelSizeMm": f"{lay['lw']:.0f} x {lay['lh']:.0f}"}
    meta.update(extra_meta)
    if skipped_caps:
        meta["note"] = f"{skipped_caps} caption(s) were left out because they use letters the printed font cannot show. The codes themselves are complete."
    return fc.result(buf.getvalue(), f"{stem}.pdf", "application/pdf", meta, limits)


def qr_label_sheet_generator(files, extra, options, limits):
    from reportlab.lib.units import mm
    _no_files(files)
    o = Opts(options)
    lay = _layout(o)
    items = q.lines_in(o, "values", label="line of text or link")
    ec = o.str("errorCorrection", "M", choices=("L", "M", "Q", "H")) or "M"
    cache = {}
    for i, t in enumerate(items, 1):
        try:
            cache[t] = q.qr_matrix(q.make_qr(t, ec))
        except ToolError as e:
            raise ToolError(e.code, f"Line {i}: {e.message}", e.status) from None

    def draw(c, text, x, y, L) -> bool:
        m = cache[text]
        n = len(m)
        cap_h = 4.0 if L["caption"] else 0.0
        side = min(L["lw"] - 2, L["lh"] - 2 - cap_h) * 0.92
        qz = 2 / (n + 4)  # a little quiet zone is kept by the margin around the code
        u = side / n
        ox = x + (L["lw"] - side) / 2
        oy = y + cap_h + (L["lh"] - cap_h - side) / 2
        c.setFillGray(0)
        for ry, row in enumerate(m):
            cx = 0
            while cx < n:
                if row[cx]:
                    start = cx
                    while cx < n and row[cx]:
                        cx += 1
                    c.rect((ox + start * u) * mm, (oy + (n - 1 - ry) * u) * mm, (cx - start) * u * mm + 0.05, u * mm + 0.05, stroke=0, fill=1)
                else:
                    cx += 1
        if L["caption"]:
            return _caption(c, text, (x + L["lw"] / 2) * mm, (y + 1.2) * mm, (L["lw"] - 2) * mm, min(8, max(5, L["lw"] / 9)))
        return True

    return _sheet(items, draw, lay, limits, stem="qr-labels", extra_meta={"distinctCodes": len(items)})


def barcode_label_sheet_generator(files, extra, options, limits):
    from reportlab.lib.units import mm
    _no_files(files)
    o = Opts(options)
    lay = _layout(o)
    kind = o.str("type", "code128", choices=q.KINDS) or "code128"
    items = q.lines_in(o, "values", label="barcode value", max_line=120)
    codes = {}
    for i, t in enumerate(items, 1):
        try:
            codes[t] = q.build_code(kind, t)
        except ToolError as e:
            raise ToolError(e.code, f"Line {i} ({t[:30]}): {e.message}", e.status) from None

    def draw(c, text, x, y, L) -> bool:
        code = codes[text]
        n = len(code.bits)
        quiet = 10
        cap_h = 4.0 if L["caption"] else 0.0
        width = L["lw"] - 2
        u = width / (n + 2 * quiet)
        bar_h = max(6.0, (L["lh"] - 2 - cap_h) * 0.8)
        ox = x + 1 + quiet * u
        oy = y + cap_h + (L["lh"] - cap_h - bar_h) / 2
        c.setFillGray(0)
        for start, ln in q.runs(code.bits):
            c.rect((ox + start * u) * mm, oy * mm, ln * u * mm + 0.03, bar_h * mm, stroke=0, fill=1)
        if L["caption"]:
            return _caption(c, code.text, (x + L["lw"] / 2) * mm, (y + 1.2) * mm, (L["lw"] - 2) * mm, min(9, max(5, L["lw"] / 9)))
        return True

    return _sheet(items, draw, lay, limits, stem="barcode-labels", extra_meta={"type": kind, "distinctCodes": len(items)})
