"""Category 22: Printing & Scanning Tools (cat_print). 12 tools on Pillow, OpenCV (headless), PyMuPDF and ReportLab; no network access."""
from __future__ import annotations

import io
import math

import cv2
import fitz
import numpy as np
from PIL import Image, ImageOps
from reportlab.lib.pagesizes import A4, LETTER
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas as rl

from . import file_common as fc
from . import xkit
from .doc_common import _BOLD, _FONT, PDF_LIMITS, hex_color
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "print"
MM = 72 / 25.4
xkit.group_limits(CAT, {
    "sheets": PDF_LIMITS + " Pictures must be PNG, JPG or WebP, checked by content, up to 16 million pixels.",
    "scan": "Pictures must be PNG, JPG or WebP (PDF where stated), checked by content, up to 16 million pixels and 20 PDF pages. Everything is processed on our server and deleted shortly after.",
    "calc": "Numbers are limited to sensible ranges. Results follow standard rules, but your printer and print shop may differ, so do a test print first.",
})
IMG_KINDS = ("png", "jpg", "webp")
IMG = xkit.files_spec("Picture (PNG, JPG or WebP)", [".png", ".jpg", ".jpeg", ".webp"], 1, 1, IMG_KINDS)
IMGPDF = xkit.files_spec("Picture or PDF", [".png", ".jpg", ".jpeg", ".webp", ".pdf"], 1, 1, IMG_KINDS + ("pdf",))
PAPER_OPT = sel("paper", "Paper size", "A4", [("A4", "A4"), ("LETTER", "US Letter")])


def _paper(name: str):
    return A4 if name == "A4" else LETTER


def _rgb(files_in) -> Image.Image:
    im = xkit.open_img(files_in[0][1])
    if getattr(im, "n_frames", 1) > 1:
        im.seek(0)
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, (255, 255, 255))
        bg.paste(im, mask=im.getchannel("A"))
        return bg
    return im.convert("RGB")


def _png(im: Image.Image, dpi=None) -> bytes:
    b = io.BytesIO()
    im.save(b, "PNG", optimize=False, **({"dpi": (dpi, dpi)} if dpi else {}))
    return b.getvalue()


def _pdf_doc(data: bytes, cap=20):
    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except Exception:
        raise err("INVALID_PDF", "The PDF could not be read.") from None
    if doc.needs_pass:
        raise err("PDF_ENCRYPTED", "The PDF is password protected. Remove the password first.")
    if doc.page_count < 1:
        raise err("INVALID_PDF", "The PDF has no pages.")
    if doc.page_count > cap:
        raise err("TOO_MANY_PAGES", f"The PDF has {doc.page_count} pages. The limit is {cap}.")
    return doc


def _is_pdf(files_in) -> bool:
    return files_in[0][1][:5] == b"%PDF-"


# ------------------------------------------------------------------ 1
_PHOTO = {"2x2in": (50.8, 50.8, "2 x 2 in (US passport)"), "35x45": (35.0, 45.0, "35 x 45 mm (UK, EU, India, Cambodia visa)"), "4x6cm": (40.0, 60.0, "4 x 6 cm"), "33x48": (33.0, 48.0, "33 x 48 mm (Cambodia ID)"), "5x5cm": (50.0, 50.0, "5 x 5 cm")}
_SHEET = {"4x6in": (101.6, 152.4), "5x7in": (127.0, 177.8), "a4": (210.0, 297.0), "letter": (215.9, 279.4)}


@tool(CAT, "id-passport-photo-sheet-maker", "sheets", "ID & Passport Photo Sheet Maker", "ឧបករណ៍បង្កើតសន្លឹករូបថតអត្តសញ្ញាណប័ណ្ណ និងលិខិតឆ្លងដែន",
      "Crop a portrait to a passport or ID size and tile as many copies as fit on a 4x6 in, 5x7 in, A4 or Letter print sheet.",
      "កាត់រូបបញ្ឈរតាមទំហំលិខិតឆ្លងដែន ឬអត្តសញ្ញាណប័ណ្ណ ហើយតម្រៀបច្បាប់ចម្លងឱ្យបានច្រើនតាមដែលដាក់បានលើសន្លឹក 4x6 in 5x7 in A4 ឬ Letter។",
      [sel("size", "Photo size", "35x45", [(k, v[2]) for k, v in _PHOTO.items()]), sel("sheet", "Print sheet", "4x6in", [("4x6in", "4 x 6 in"), ("5x7in", "5 x 7 in"), ("a4", "A4"), ("letter", "US Letter")]), sel("dpi", "Print resolution", "300", [("300", "300 dpi"), ("600", "600 dpi")]),
       num("face_y", "Face height in the crop (0 = top, 100 = bottom)", 38, 0, 100), num("zoom", "Zoom in (%)", 100, 100, 300), num("gap", "Gap between photos (mm)", 2.0, 0, 20), boolean("guides", "Draw thin cut guides", True), sel("format", "Result", "png", [("png", "PNG picture"), ("pdf", "PDF")])], IMG, "png|pdf")
def id_passport_photo_sheet_maker(p, files_in, limits):
    src = _rgb(files_in)
    dpi = int(p["dpi"])
    pw_mm, ph_mm, _ = _PHOTO[p["size"]]
    pw, ph = round(pw_mm / 25.4 * dpi), round(ph_mm / 25.4 * dpi)
    sw_mm, sh_mm = _SHEET[p["sheet"]]
    sw, sh = round(sw_mm / 25.4 * dpi), round(sh_mm / 25.4 * dpi)
    gap, margin = round(p["gap"] / 25.4 * dpi), round(4 / 25.4 * dpi)
    # crop: cover the target ratio, optional zoom, vertical bias
    ratio = pw / ph
    w, h = src.size
    cw, ch = (w, w / ratio) if w / h < ratio else (h * ratio, h)
    cw, ch = cw / (p["zoom"] / 100), ch / (p["zoom"] / 100)
    x0 = (w - cw) / 2
    y0 = (h - ch) * p["face_y"] / 100 if ch < h else 0
    photo = src.crop((round(x0), round(y0), round(x0 + cw), round(y0 + ch))).resize((pw, ph), Image.LANCZOS)
    best = None
    for land in (False, True):
        W, H = (sh, sw) if land else (sw, sh)
        cols, rows = max((W - 2 * margin + gap) // (pw + gap), 0), max((H - 2 * margin + gap) // (ph + gap), 0)
        if best is None or cols * rows > best[0] * best[1]:
            best = (cols, rows, W, H, land)
    cols, rows, W, H, land = best
    if cols * rows < 1:
        raise err("SHEET_TOO_SMALL", "The photo does not fit on that sheet. Choose a larger sheet or a smaller photo.")
    sheet = Image.new("RGB", (W, H), "white")
    gx, gy = cols * pw + (cols - 1) * gap, rows * ph + (rows - 1) * gap
    ox, oy = (W - gx) // 2, (H - gy) // 2
    for r in range(rows):
        for c in range(cols):
            sheet.paste(photo, (ox + c * (pw + gap), oy + r * (ph + gap)))
    if p["guides"]:
        from PIL import ImageDraw
        d = ImageDraw.Draw(sheet)
        for r in range(rows):
            for c in range(cols):
                x, y = ox + c * (pw + gap), oy + r * (ph + gap)
                d.rectangle((x - 1, y - 1, x + pw, y + ph), outline=(170, 170, 170), width=1)
    meta = {"photos": cols * rows, "columns": cols, "rows": rows, "photoPixels": f"{pw}x{ph}", "sheetPixels": f"{W}x{H}", "orientation": "landscape" if land else "portrait", "effectivePpi": round(min(cw / (pw_mm / 25.4), ch / (ph_mm / 25.4)))}
    if meta["effectivePpi"] < 200:
        meta["warning"] = "The source picture is small for this print size, so the photo may look soft."
    if p["format"] == "pdf":
        b = io.BytesIO()
        sheet.save(b, "PDF", resolution=dpi)
        return binary(p, b.getvalue(), "photo-sheet.pdf", "application/pdf", limits, meta)
    return binary(p, _png(sheet, dpi), "photo-sheet.png", "image/png", limits, meta)


# ------------------------------------------------------------------ 2
_LABELS = {"a4-21": ("A4", 63.5, 38.1, 3, 7, 7.2, 15.15, 66.04, 38.1, "21 per sheet, 63.5 x 38.1 mm (Avery L7160)"), "a4-14": ("A4", 99.1, 38.1, 2, 7, 4.65, 15.15, 101.6, 38.1, "14 per sheet, 99.1 x 38.1 mm (Avery L7163)"),
           "a4-10": ("A4", 99.1, 57.0, 2, 5, 4.65, 6.0, 101.6, 57.0, "10 per sheet, 99.1 x 57 mm (Avery L7173)"), "a4-8": ("A4", 99.1, 67.7, 2, 4, 4.65, 13.1, 101.6, 67.7, "8 per sheet, 99.1 x 67.7 mm (Avery L7165)"),
           "letter-30": ("LETTER", 66.675, 25.4, 3, 10, 4.76, 12.7, 69.85, 25.4, "30 per sheet, 2-5/8 x 1 in (Avery 5160)"), "letter-20": ("LETTER", 101.6, 33.867, 2, 10, 4.76, 12.7, 107.95, 33.867, "20 per sheet, 4 x 1-1/3 in (Avery 5161)")}


def _fit_lines(lines, font, max_w, max_h, start=14.0, low=5.5):
    size = start
    while size >= low:
        wrapped = [w for ln in lines for w in (simpleSplit(ln, font, size, max_w) or [""])]
        if len(wrapped) * size * 1.2 <= max_h:
            return size, wrapped
        size -= 0.5
    wrapped = [w for ln in lines for w in (simpleSplit(ln, font, low, max_w) or [""])]
    return low, wrapped[: max(1, int(max_h // (low * 1.2)))]


@tool(CAT, "address-shipping-label-sheet-pdf", "sheets", "Address & Shipping Label Sheet", "ឧបករណ៍បង្កើតសន្លឹកស្លាកអាសយដ្ឋាន និងការដឹកជញ្ជូន",
      "Turn a list of addresses into a PDF sheet of multi-up labels for Avery-style A4 or Letter label paper.",
      "បំលែងបញ្ជីអាសយដ្ឋានទៅជាសន្លឹក PDF ស្លាកច្រើនក្នុងមួយសន្លឹក សម្រាប់ក្រដាសស្លាកបែប Avery A4 ឬ Letter។",
      [area("addresses", "Addresses (blank line between labels, or one per line with | for line breaks)", "Sok Dara\n12 Main Street\nPhnom Penh 12000\n\nMaly Chan\n34 River Road\nSiem Reap 17000\n\nAcme Co | Accounts | 88 Trade Road | Bangkok"), sel("layout", "Label sheet", "a4-21", [(k, v[9]) for k, v in _LABELS.items()]),
       num("skip", "Labels already used on the first sheet", 0, 0, 40), num("copies", "Copies of each label", 1, 1, 100), num("font", "Largest text size (pt)", 11.0, 6, 24), sel("align", "Text position", "left", [("left", "Left"), ("center", "Centred")]), boolean("border", "Draw label outlines (for a test print)", False)], None, "pdf")
def address_shipping_label_sheet_pdf(p, files_in, limits):
    raw = p["addresses"].replace("\r", "")
    if "\n\n" in raw.strip():
        blocks = [[l.strip() for l in b.split("\n") if l.strip()] for b in raw.strip().split("\n\n") if b.strip()]
    else:
        blocks = [[x.strip() for x in l.split("|") if x.strip()] for l in lines_of(raw, cap=1000)]
    blocks = [b for b in blocks if b]
    if not blocks:
        raise err("EMPTY_INPUT", "Please add at least one address.")
    labels = [b for b in blocks for _ in range(p["copies"])]
    if len(labels) > 1000:
        raise err("TOO_MANY_LABELS", "The limit is 1,000 labels per PDF.")
    paper, lw, lh, cols, rows, lx, ty, px, py, _ = _LABELS[p["layout"]]
    per = cols * rows
    if p["skip"] >= per:
        raise err("INVALID_SKIP", f"The sheet has {per} labels, so you can skip at most {per - 1}.")
    page = _paper(paper)
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=page)
    seq = [None] * p["skip"] + labels
    pages = math.ceil(len(seq) / per)
    for i, lab in enumerate(seq):
        pos = i % per
        if i and pos == 0:
            c.showPage()
        if lab is None:
            continue
        col, row = pos % cols, pos // cols
        x, y = (lx + col * px) * MM, page[1] - (ty + row * py + lh) * MM
        pad = 3 * MM
        if p["border"]:
            c.setLineWidth(0.3)
            c.setStrokeColorRGB(0.6, 0.6, 0.6)
            c.roundRect(x, y, lw * MM, lh * MM, 2 * MM)
        size, wrapped = _fit_lines(lab, _FONT, lw * MM - 2 * pad, lh * MM - 2 * pad, p["font"])
        c.setFont(_FONT, size)
        top = y + lh * MM - pad - size
        for k, ln in enumerate(wrapped):
            if p["align"] == "center":
                c.drawCentredString(x + lw * MM / 2, top - k * size * 1.2, ln)
            else:
                c.drawString(x + pad, top - k * size * 1.2, ln)
    c.save()
    return binary(p, buf.getvalue(), "address-labels.pdf", "application/pdf", limits, {"labels": len(labels), "sheets": pages, "perSheet": per, "layout": _LABELS[p["layout"]][9]})


# ------------------------------------------------------------------ 3
def _bg_divide(gray: np.ndarray, k: int) -> np.ndarray:
    k |= 1
    bg = cv2.medianBlur(cv2.dilate(gray, np.ones((7, 7), np.uint8)), k)
    return bg


@tool(CAT, "scan-cleanup-whiteboard-enhancer", "scan", "Scan Cleanup & Whiteboard Enhancer", "ឧបករណ៍សម្អាតស្កេន និងធ្វើឱ្យក្តារស ច្បាស់",
      "Remove shadows and uneven lighting, whiten the paper and sharpen text on scanned pages, photos of documents and whiteboards.",
      "លុបស្រមោល និងពន្លឺមិនស្មើ ធ្វើឱ្យក្រដាសសស្អាត និងធ្វើឱ្យអក្សរច្បាស់ លើទំព័រស្កេន រូបថតឯកសារ និងក្តារស។",
      [sel("mode", "Style", "color", [("color", "Colour (whiteboard or colour page)"), ("gray", "Grey"), ("bw", "Black and white text")]), num("contrast", "Contrast boost", 1.3, 0.5, 3.0), num("block", "Lighting detail size (px, larger = smoother)", 31, 11, 101), sel("format", "Result", "png", [("png", "PNG"), ("jpg", "JPG (smaller)")])], IMG, "png|jpg")
def scan_cleanup_whiteboard_enhancer(p, files_in, limits):
    im = _rgb(files_in)
    arr = np.array(im)
    bgr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
    k = p["block"] | 1
    if p["mode"] == "bw":
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        norm = cv2.divide(gray, _bg_divide(gray, k), scale=255)
        out = cv2.adaptiveThreshold(norm, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, k, max(2, int(8 / p["contrast"])))
        res = Image.fromarray(out).convert("RGB")
    else:
        chans = []
        src = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY) if p["mode"] == "gray" else None
        for ch in ([src] if src is not None else cv2.split(bgr)):
            n = cv2.divide(ch, _bg_divide(ch, k), scale=255).astype(np.float32)
            n = np.clip((n - 128) * p["contrast"] + 128 + (p["contrast"] - 1) * 40, 0, 255)
            chans.append(n.astype(np.uint8))
        out = chans[0] if src is not None else cv2.cvtColor(cv2.merge(chans), cv2.COLOR_BGR2RGB)
        res = Image.fromarray(out).convert("RGB")
    meta = {"size": f"{res.width}x{res.height}", "mode": p["mode"]}
    if p["format"] == "jpg":
        b = io.BytesIO()
        res.save(b, "JPEG", quality=90)
        return binary(p, b.getvalue(), f"{xkit.stem_of(files_in, 'scan')}-clean.jpg", "image/jpeg", limits, meta)
    return binary(p, _png(res), f"{xkit.stem_of(files_in, 'scan')}-clean.png", "image/png", limits, meta)


# ------------------------------------------------------------------ 4
def _skew_angle(gray: np.ndarray, limit: float) -> float:
    h, w = gray.shape
    s = 900 / max(h, w)
    small = cv2.resize(gray, (max(1, int(w * s)), max(1, int(h * s))), interpolation=cv2.INTER_AREA) if s < 1 else gray
    blur = cv2.GaussianBlur(small, (3, 3), 0)
    _, bw = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    hh, ww = bw.shape
    pad = int(max(hh, ww) * 0.2)
    bw = cv2.copyMakeBorder(bw, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0)
    cx, cy = bw.shape[1] / 2, bw.shape[0] / 2

    def score(a: float) -> float:
        m = cv2.getRotationMatrix2D((cx, cy), a, 1.0)
        r = cv2.warpAffine(bw, m, (bw.shape[1], bw.shape[0]), flags=cv2.INTER_NEAREST)
        prof = r.sum(axis=1).astype(np.float64)
        return float(np.sum(np.diff(prof) ** 2))
    best = max((score(a), a) for a in np.arange(-limit, limit + 0.01, 1.0))[1]
    best = max((score(a), a) for a in np.arange(best - 1.0, best + 1.001, 0.1))[1]
    best = max((score(a), a) for a in np.arange(best - 0.1, best + 0.101, 0.02))[1]
    return float(best)


@tool(CAT, "scan-auto-deskew-straightener", "scan", "Scan Auto-Deskew Straightener", "ឧបករណ៍ធ្វើឱ្យស្កេនត្រង់ដោយស្វ័យប្រវត្តិ",
      "Detect how much a scanned page or photo of text is tilted and rotate it straight, with the angle reported.",
      "រកមើលថាទំព័រស្កេន ឬរូបថតអក្សរទ្រេតប៉ុណ្ណា ហើយបង្វិលវាឱ្យត្រង់ ព្រមទាំងរាយការណ៍មុំ។",
      [num("limit", "Largest tilt to look for (degrees)", 15.0, 1, 45), boolean("expand", "Keep the whole page (expand the canvas)", True), sel("format", "Result", "png", [("png", "PNG"), ("jpg", "JPG (smaller)")])], IMG, "png|jpg")
def scan_auto_deskew_straightener(p, files_in, limits):
    im = _rgb(files_in)
    gray = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2GRAY)
    ang = _skew_angle(gray, float(p["limit"]))
    w, h = im.size
    fill = tuple(int(v) for v in np.median(np.array(im).reshape(-1, 3), axis=0))
    out = im.rotate(ang, resample=Image.BICUBIC, expand=bool(p["expand"]), fillcolor=fill)
    meta = {"angleDegrees": round(ang, 2), "direction": "counter-clockwise" if ang > 0 else "clockwise" if ang < 0 else "none", "size": f"{out.width}x{out.height}", "alreadyStraight": abs(ang) < 0.1}
    if p["format"] == "jpg":
        b = io.BytesIO()
        out.save(b, "JPEG", quality=92)
        return binary(p, b.getvalue(), f"{xkit.stem_of(files_in, 'scan')}-straight.jpg", "image/jpeg", limits, meta)
    return binary(p, _png(out), f"{xkit.stem_of(files_in, 'scan')}-straight.png", "image/png", limits, meta)


# ------------------------------------------------------------------ 5
@tool(CAT, "poster-tiling-page-splitter", "sheets", "Poster Tiling Page Splitter", "ឧបករណ៍បំបែកផ្ទាំងរូបភាពធំទៅជាទំព័រ",
      "Split a large picture over 2x2, 3x3 or any columns by rows of A4 or Letter pages with overlap and cut guides, then tape them into a poster.",
      "បំបែករូបភាពធំលើទំព័រ A4 ឬ Letter តាមជួរឈរ និងជួរដេក ជាមួយការត្រួតគ្នា និងបន្ទាត់កាត់ ហើយបិទជាប់គ្នាធ្វើជាផ្ទាំងរូប។",
      [num("cols", "Pages across", 3, 1, 10), num("rows", "Pages down", 2, 1, 10), PAPER_OPT, sel("orient", "Page direction", "auto", [("auto", "Best fit"), ("portrait", "Portrait"), ("landscape", "Landscape")]), num("overlap", "Overlap between pages (mm)", 10.0, 0, 40), num("margin", "Page margin (mm)", 5.0, 0, 30),
       sel("fit", "Picture fit", "fill", [("fill", "Fill the poster (crop edges)"), ("fit", "Fit inside (white bars)")]), boolean("guides", "Draw cut marks and page labels", True)], IMG, "pdf")
def poster_tiling_page_splitter(p, files_in, limits):
    cols, rows = p["cols"], p["rows"]
    if cols * rows > 50:
        raise err("TOO_MANY_PAGES", "That would need more than 50 pages. Use fewer columns or rows.")
    src = _rgb(files_in)
    pg = _paper(p["paper"])
    port = (pg[0], pg[1])
    land = (pg[1], pg[0])
    ratio = src.width / src.height
    if p["orient"] == "auto":
        def err_of(sz):
            pwm, phm = sz[0] / MM - 2 * p["margin"], sz[1] / MM - 2 * p["margin"]
            return abs(math.log((cols * pwm - (cols - 1) * p["overlap"]) / (rows * phm - (rows - 1) * p["overlap"]) / ratio))
        size = port if err_of(port) <= err_of(land) else land
    else:
        size = port if p["orient"] == "portrait" else land
    pw, ph = size[0] / MM - 2 * p["margin"], size[1] / MM - 2 * p["margin"]
    ov = p["overlap"]
    if ov >= min(pw, ph):
        raise err("INVALID_OVERLAP", "The overlap must be smaller than the printable area of a page.")
    PW, PH = cols * pw - (cols - 1) * ov, rows * ph - (rows - 1) * ov
    ppm = min(12.0, max(3.0, 5400 / max(PW, PH)))
    canvas_im = Image.new("RGB", (round(PW * ppm), round(PH * ppm)), "white")
    scale = max(canvas_im.width / src.width, canvas_im.height / src.height) if p["fit"] == "fill" else min(canvas_im.width / src.width, canvas_im.height / src.height)
    rs = src.resize((max(1, round(src.width * scale)), max(1, round(src.height * scale))), Image.LANCZOS)
    canvas_im.paste(rs, ((canvas_im.width - rs.width) // 2, (canvas_im.height - rs.height) // 2))
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=size)
    for r in range(rows):
        for k in range(cols):
            x0, y0 = k * (pw - ov), r * (ph - ov)
            tile = canvas_im.crop((round(x0 * ppm), round(y0 * ppm), round((x0 + pw) * ppm), round((y0 + ph) * ppm)))
            tb = io.BytesIO()
            tile.save(tb, "JPEG", quality=90)
            tb.seek(0)
            from reportlab.lib.utils import ImageReader
            c.drawImage(ImageReader(tb), p["margin"] * MM, p["margin"] * MM, pw * MM, ph * MM)
            if p["guides"]:
                c.setStrokeColorRGB(0.2, 0.2, 0.2)
                c.setLineWidth(0.4)
                m = p["margin"] * MM
                for (cx, cy) in ((m, m), (size[0] - m, m), (m, size[1] - m), (size[0] - m, size[1] - m)):
                    dx = -1 if cx > size[0] / 2 else 1
                    dy = -1 if cy > size[1] / 2 else 1
                    c.line(cx, cy, cx + dx * 4 * MM, cy)
                    c.line(cx, cy, cx, cy + dy * 4 * MM)
                if ov:
                    c.setDash(2, 2)
                    c.setStrokeColorRGB(0.9, 0.2, 0.2)
                    if k < cols - 1:
                        c.line(size[0] - m - ov * MM, m, size[0] - m - ov * MM, size[1] - m)
                    if r < rows - 1:
                        c.line(m, m + ov * MM, size[0] - m, m + ov * MM)
                    c.setDash()
                c.setFillColorRGB(0.1, 0.1, 0.1)
                c.setFont(_FONT, 7)
                c.drawString(m + 6 * MM, max(2, m - 4), f"Row {r + 1}, column {k + 1} of {rows} x {cols}  -  tape along the red lines")
            c.showPage()
    c.save()
    return binary(p, buf.getvalue(), "poster-tiles.pdf", "application/pdf", limits, {"pages": cols * rows, "posterSizeMm": f"{PW:.0f} x {PH:.0f}", "pageSize": "landscape" if size == land else "portrait", "tileOverlapMm": ov})


# ------------------------------------------------------------------ 6
@tool(CAT, "print-bleed-crop-marks-pdf", "sheets", "Print Bleed & Crop Marks PDF", "ឧបករណ៍បន្ថែម Bleed និងស្លាកកាត់សម្រាប់បោះពុម្ព",
      "Place a picture or PDF on a larger page with a bleed margin and corner crop marks, ready for a print shop.",
      "ដាក់រូបភាព ឬ PDF លើទំព័រធំជាងមួយដែលមានរឹម bleed និងស្លាកកាត់ជ្រុង រួចរាល់សម្រាប់ហាងបោះពុម្ព។",
      [num("bleed", "Bleed (mm)", 3.0, 0, 10), num("dpi", "Picture resolution for sizing (dpi)", 300, 72, 1200), sel("fill", "Bleed area for a picture", "mirror", [("mirror", "Mirror the edge"), ("edge", "Stretch the edge colour"), ("white", "Leave white")]),
       num("mark_len", "Crop mark length (mm)", 4.0, 1, 15), num("mark_gap", "Gap between bleed and mark (mm)", 1.0, 0, 10), boolean("marks", "Draw crop marks", True)], IMGPDF, "pdf")
def print_bleed_crop_marks_pdf(p, files_in, limits):
    bl, gap, ln = p["bleed"] * MM, p["mark_gap"] * MM, p["mark_len"] * MM
    ext = bl + (gap + ln if p["marks"] else 0)
    out = fitz.open()
    sizes = []
    if _is_pdf(files_in):
        doc = _pdf_doc(files_in[0][1])
        jobs = [(pg.rect.width, pg.rect.height, ("pdf", doc, i)) for i, pg in enumerate(doc)]
    else:
        im = _rgb(files_in)
        jobs = [(im.width / p["dpi"] * 72, im.height / p["dpi"] * 72, ("img", im, 0))]
    for tw, th, (kind, obj, idx) in jobs:
        pg = out.new_page(width=tw + 2 * ext, height=th + 2 * ext)
        trim = fitz.Rect(ext, ext, ext + tw, ext + th)
        if kind == "pdf":
            pg.show_pdf_page(trim, obj, idx)
        else:
            if bl > 0 and p["fill"] != "white":
                n = max(1, round(p["bleed"] / 25.4 * p["dpi"]))
                arr = np.array(obj)
                mode = "reflect" if p["fill"] == "mirror" else "edge"
                big = Image.fromarray(np.pad(arr, ((n, n), (n, n), (0, 0)), mode=mode))
                full = fitz.Rect(trim.x0 - n / p["dpi"] * 72, trim.y0 - n / p["dpi"] * 72, trim.x1 + n / p["dpi"] * 72, trim.y1 + n / p["dpi"] * 72)
            else:
                big, full = obj, trim
            b = io.BytesIO()
            big.save(b, "PNG")
            pg.insert_image(full, stream=b.getvalue())
        if p["marks"]:
            for (x, y, sx, sy) in ((trim.x0, trim.y0, -1, -1), (trim.x1, trim.y0, 1, -1), (trim.x0, trim.y1, -1, 1), (trim.x1, trim.y1, 1, 1)):
                pg.draw_line((x + sx * (bl + gap), y), (x + sx * (bl + gap + ln), y), color=(0, 0, 0), width=0.3)
                pg.draw_line((x, y + sy * (bl + gap)), (x, y + sy * (bl + gap + ln)), color=(0, 0, 0), width=0.3)
        sizes.append((round(tw / MM, 2), round(th / MM, 2), round((tw + 2 * ext) / MM, 2), round((th + 2 * ext) / MM, 2)))
    data = out.tobytes(garbage=3, deflate=True)
    return binary(p, data, "print-ready-bleed.pdf", "application/pdf", limits, {"pages": len(sizes), "trimSizeMm": f"{sizes[0][0]} x {sizes[0][1]}", "pageSizeMm": f"{sizes[0][2]} x {sizes[0][3]}", "bleedMm": p["bleed"]})


# ------------------------------------------------------------------ 7
@tool(CAT, "print-dpi-resolution-checker", "scan", "Print DPI & Resolution Checker", "ឧបករណ៍ពិនិត្យ DPI និងគុណភាពសម្រាប់បោះពុម្ព",
      "Check whether a picture or the pictures inside a PDF are sharp enough to print at a size you choose, at 150, 300 and 600 dpi.",
      "ពិនិត្យថារូបភាព ឬរូបភាពក្នុង PDF មានភាពច្បាស់គ្រប់គ្រាន់សម្រាប់បោះពុម្ពតាមទំហំដែលអ្នកជ្រើស នៅ 150 300 និង 600 dpi។",
      [num("width", "Print width", 20.0, 0.1, 5000), num("height", "Print height (0 = keep the picture's shape)", 0.0, 0, 5000), sel("unit", "Unit", "cm", [("cm", "Centimetres"), ("in", "Inches"), ("mm", "Millimetres")])], IMGPDF, "json")
def print_dpi_resolution_checker(p, files_in, limits):
    f = {"cm": 1 / 2.54, "in": 1.0, "mm": 1 / 25.4}[p["unit"]]
    tw = p["width"] * f

    def rate(ppi):
        return "excellent (600+)" if ppi >= 600 else "good for photos and print (300+)" if ppi >= 300 else "acceptable for posters viewed from a distance (150+)" if ppi >= 150 else "low: expect visible pixels (under 150)"
    if _is_pdf(files_in):
        doc = _pdf_doc(files_in[0][1])
        rows, lowest = [], None
        for pn, pg in enumerate(doc, 1):
            for info in pg.get_images(full=True):
                try:
                    rects = pg.get_image_rects(info[0])
                except Exception:
                    rects = []
                for r in rects[:1]:
                    wi = r.width / 72
                    ppi = info[2] / wi if wi > 0 else 0
                    lowest = ppi if lowest is None else min(lowest, ppi)
                    rows.append({"page": pn, "picture pixels": f"{info[2]}x{info[3]}", "size on page (in)": f"{r.width / 72:.2f} x {r.height / 72:.2f}", "effective ppi": round(ppi), "verdict": rate(ppi)})
        pgs = doc[0].rect
        d = {"answer": f"Lowest picture resolution {round(lowest)} ppi" if lowest is not None else "No pictures found: the text and shapes in this PDF are vector and print sharp at any size", "pages": doc.page_count, "pageSizeMm": f"{pgs.width / MM:.0f} x {pgs.height / MM:.0f}", "pictures": len(rows)}
        if rows:
            d["lowestEffectivePpi"] = round(lowest)
            d["pictureList"] = rows[:200]
        return rep(p, d, limits)
    im = _rgb(files_in)
    th = p["height"] * f if p["height"] else tw * im.height / im.width
    eff = min(im.width / tw, im.height / th)
    table = [{"dpi": d, "pixels needed": f"{math.ceil(tw * d)}x{math.ceil(th * d)}", "enough pixels": "yes" if im.width >= tw * d - 0.5 and im.height >= th * d - 0.5 else "no", "max print size (cm)": f"{im.width / d * 2.54:.1f} x {im.height / d * 2.54:.1f}"} for d in (150, 300, 600)]
    aspect = abs((im.width / im.height) / (tw / th) - 1)
    d = {"answer": f"Effective resolution {round(eff)} ppi: {rate(eff)}", "picturePixels": f"{im.width}x{im.height}", "printSize": f"{tw / f:.2f} x {th / f:.2f} {p['unit']}", "effectivePpi": round(eff), "verdict": rate(eff), "table": table}
    if aspect > 0.02:
        d["shapeWarning"] = f"The print shape differs from the picture by {aspect * 100:.0f}%, so part of the picture would be cropped or stretched."
    return rep(p, d, limits)


# ------------------------------------------------------------------ 8
_GRIDS = {"2x4": (2, 4), "3x3": (3, 3), "2x5": (2, 5), "3x4": (3, 4), "4x5": (4, 5)}


def _cards(raw: str):
    out = []
    for ln in lines_of(raw, cap=400):
        sep = "|" if "|" in ln else "\t" if "\t" in ln else ","
        a, _, b = ln.partition(sep)
        if not a.strip() or not b.strip():
            raise err("INVALID_CARD", f"Line '{ln[:40]}' needs a front and a back, like: Capital of France | Paris")
        out.append((a.strip().strip('"'), b.strip().strip('"')))
    if not out:
        raise err("EMPTY_INPUT", "Please add at least one card.")
    return out


@tool(CAT, "flashcard-printable-grid-pdf", "sheets", "Printable Flashcard Grid PDF", "ឧបករណ៍បង្កើតកាតរៀនបោះពុម្ពជាក្រឡា PDF",
      "Turn front and back text pairs into a double-sided printable flashcard PDF with the backs lined up for duplex printing.",
      "បំលែងអក្សរមុខ និងក្រោយទៅជា PDF កាតរៀនពីរមុខដែលអាចបោះពុម្ពបាន ដោយខាងក្រោយតម្រឹមសម្រាប់បោះពុម្ពពីរមុខ។",
      [area("cards", "Cards (front | back), one per line", "Capital of France | Paris\nH2O is | Water\n7 x 8 | 56\nLargest planet | Jupiter\nAuthor of 1984 | George Orwell\nSquare root of 144 | 12\nChemical symbol for gold | Au\nBinary for 5 | 101\nYear WW2 ended | 1945\nSmallest prime | 2"), sel("grid", "Cards per page", "2x4", [(k, f"{k.replace('x', ' x ')} ({a * b})") for k, (a, b) in _GRIDS.items()]), PAPER_OPT,
       sel("flip", "Printer flips on", "long", [("long", "Long edge (most printers)"), ("short", "Short edge")]), boolean("numbers", "Number the cards", True), text("accent", "Accent colour", "#2563EB", "#2563EB", "#2563EB"), boolean("two_sided", "Make a back page (turn off for fronts only)", True)], None, "pdf")
def flashcard_printable_grid_pdf(p, files_in, limits):
    cards = _cards(p["cards"])
    cols, rows = _GRIDS[p["grid"]]
    per = cols * rows
    pg = _paper(p["paper"])
    if p["flip"] == "short" and p["grid"] != "x":
        pass
    m = 10 * MM
    cw, ch = (pg[0] - 2 * m) / cols, (pg[1] - 2 * m) / rows
    acc = hex_color(p["accent"])
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=pg)
    sheets = math.ceil(len(cards) / per)

    def draw(i, idx, side):
        pos = i
        col, row = pos % cols, pos // cols
        if side == 1:
            col, row = (cols - 1 - col, row) if p["flip"] == "long" else (col, rows - 1 - row)
        x, y = m + col * cw, pg[1] - m - (row + 1) * ch
        if idx >= len(cards):
            return
        c.setStrokeColorRGB(0.65, 0.65, 0.65)
        c.setDash(3, 3)
        c.setLineWidth(0.5)
        c.rect(x, y, cw, ch)
        c.setDash()
        txt = cards[idx][side]
        size, wrapped = _fit_lines([txt], _BOLD if side == 0 else _FONT, cw - 16 * MM / 2 * 2, ch - 14 * MM, 22, 7)
        c.setFillColor(acc if side == 0 else __import__("reportlab.lib.colors", fromlist=["black"]).black)
        c.setFont(_BOLD if side == 0 else _FONT, size)
        top = y + ch / 2 + (len(wrapped) * size * 1.2) / 2 - size
        for k, ln in enumerate(wrapped):
            c.drawCentredString(x + cw / 2, top - k * size * 1.2, ln)
        if p["numbers"]:
            c.setFillColorRGB(0.5, 0.5, 0.5)
            c.setFont(_FONT, 7)
            c.drawString(x + 4 * MM, y + 3 * MM, f"{idx + 1} {'front' if side == 0 else 'back'}")
    for s in range(sheets):
        for i in range(per):
            draw(i, s * per + i, 0)
        c.showPage()
        if p["two_sided"]:
            for i in range(per):
                draw(i, s * per + i, 1)
            c.showPage()
    c.save()
    return binary(p, buf.getvalue(), "flashcards.pdf", "application/pdf", limits, {"cards": len(cards), "pagesPerSide": sheets, "totalPages": sheets * (2 if p["two_sided"] else 1), "cardsPerPage": per})


# ------------------------------------------------------------------ 9
@tool(CAT, "name-badge-tent-card-pdf", "sheets", "Name Badge & Tent Card PDF", "ឧបករណ៍បង្កើតស្លាកឈ្មោះ និងកាតតុ PDF",
      "Make printable conference name badges or folded table tent cards from a list of names and titles.",
      "បង្កើតស្លាកឈ្មោះសន្និសីទ ឬកាតតុបត់ដែលអាចបោះពុម្ពបានពីបញ្ជីឈ្មោះ និងតួនាទី។",
      [area("people", "People (name | title | company), one per line", "Sok Dara | Product Manager | Shadow Studio\nMaly Chan | Designer | Acme Co\nJohn Smith | Engineer\nLina Kim | Finance Lead | Beta Ltd\nVuthy Ros"), sel("kind", "Type", "badge", [("badge", "Name badge (90 x 60 mm, 8 per page)"), ("tent", "Table tent card (folded, 4 per page)")]), text("event", "Event name (optional)", "Annual Meetup 2026", "", "Annual Meetup 2026"),
       text("accent", "Accent colour", "#2563EB", "#2563EB", "#2563EB"), PAPER_OPT], None, "pdf")
def name_badge_tent_card_pdf(p, files_in, limits):
    ppl = []
    for ln in lines_of(p["people"], cap=400):
        parts = [x.strip() for x in ln.split("|")]
        ppl.append((parts[0], parts[1] if len(parts) > 1 else "", parts[2] if len(parts) > 2 else ""))
    if not ppl:
        raise err("EMPTY_INPUT", "Please add at least one name.")
    pg = _paper(p["paper"])
    acc = hex_color(p["accent"])
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=pg)

    def card(x, y, w, h, who, flip=False):
        c.saveState()
        c.translate(x + w / 2, y + h / 2)
        if flip:
            c.rotate(180)
        c.translate(-w / 2, -h / 2)
        c.setFillColor(acc)
        c.rect(0, h - 9 * MM, w, 9 * MM, stroke=0, fill=1)
        c.setFillColorRGB(1, 1, 1)
        c.setFont(_BOLD, 8)
        c.drawString(4 * MM, h - 6 * MM, p["event"][:60])
        name, title, comp = who
        size, wrapped = _fit_lines([name], _BOLD, w - 10 * MM, h * 0.34, 26, 10)
        c.setFillColorRGB(0.07, 0.07, 0.07)
        c.setFont(_BOLD, size)
        yy = h * 0.55
        for k, ln in enumerate(wrapped):
            c.drawCentredString(w / 2, yy - k * size * 1.2, ln)
        yy -= len(wrapped) * size * 1.2 + 2 * MM
        c.setFont(_FONT, 11)
        c.setFillColorRGB(0.25, 0.25, 0.25)
        for t in (title, comp):
            if t:
                c.drawCentredString(w / 2, yy, t[:60])
                yy -= 14
        c.restoreState()
    if p["kind"] == "badge":
        w, h, cols, rows = 90 * MM, 60 * MM, 2, 4
        per = cols * rows
        ox, oy = (pg[0] - cols * w) / 2, (pg[1] - rows * h) / 2
        for i, who in enumerate(ppl):
            if i and i % per == 0:
                c.showPage()
            pos = i % per
            x, y = ox + (pos % cols) * w, pg[1] - oy - (pos // cols + 1) * h
            card(x, y, w, h, who)
            c.setStrokeColorRGB(0.7, 0.7, 0.7)
            c.setDash(2, 2)
            c.rect(x, y, w, h)
            c.setDash()
        pages = math.ceil(len(ppl) / per)
    else:
        w, h, per = 180 * MM, 60 * MM, 4
        ox = (pg[0] - w) / 2
        oy = (pg[1] - per * 2 * h / 2 * 2) / 2 if False else (pg[1] - per * h) / 2
        for i, who in enumerate(ppl):
            if i and i % per == 0:
                c.showPage()
            y = pg[1] - oy - (i % per + 1) * h
            card(ox, y + h / 2, w, h / 2, who, flip=True)
            card(ox, y, w, h / 2, who)
            c.setStrokeColorRGB(0.7, 0.7, 0.7)
            c.setDash(3, 3)
            c.line(ox, y + h / 2, ox + w, y + h / 2)
            c.setDash(1, 2)
            c.rect(ox, y, w, h)
            c.setDash()
        pages = math.ceil(len(ppl) / per)
    c.showPage()
    c.save()
    return binary(p, buf.getvalue(), "badges.pdf" if p["kind"] == "badge" else "tent-cards.pdf", "application/pdf", limits, {"people": len(ppl), "pages": pages, "type": p["kind"]})


# ------------------------------------------------------------------ 10
@tool(CAT, "printable-graph-lined-dot-grid-pdf", "sheets", "Printable Graph, Lined & Dot Grid Paper", "ឧបករណ៍បង្កើតក្រដាសក្រាហ្វ បន្ទាត់ និងចំណុច",
      "Make printable ruled, graph, dot-grid, isometric or Cornell note pages in A4 or Letter with the spacing you choose.",
      "បង្កើតទំព័រកត់ត្រាដែលអាចបោះពុម្ពបានបែបបន្ទាត់ ក្រាហ្វ ចំណុច អ៊ីសូម៉េទ្រិក ឬ Cornell លើ A4 ឬ Letter តាមគម្លាតដែលអ្នកជ្រើស។",
      [sel("kind", "Paper type", "dots", [("lined", "Lined"), ("graph", "Graph (squares)"), ("dots", "Dot grid"), ("isometric", "Isometric dots"), ("cornell", "Cornell notes")]), num("spacing", "Spacing (mm)", 5.0, 2, 30), num("margin", "Margin (mm)", 10.0, 0, 40), PAPER_OPT, sel("orient", "Direction", "portrait", [("portrait", "Portrait"), ("landscape", "Landscape")]),
       num("pages", "Number of pages", 1, 1, 50), text("color", "Line colour", "#9CA3AF", "#9CA3AF", "#9CA3AF"), num("weight", "Line weight (pt)", 0.4, 0.1, 2), text("title", "Header text (optional)", "", "Notes", "Notes")], None, "pdf")
def printable_graph_lined_dot_grid_pdf(p, files_in, limits):
    pg = _paper(p["paper"])
    W, H = (pg[1], pg[0]) if p["orient"] == "landscape" else pg
    s, m = p["spacing"] * MM, p["margin"] * MM
    if W - 2 * m < s * 2 or H - 2 * m < s * 2:
        raise err("INVALID_LAYOUT", "The margin or spacing is too large for this page.")
    col = hex_color(p["color"])
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=(W, H))
    count = 0
    for _ in range(p["pages"]):
        c.setStrokeColor(col)
        c.setFillColor(col)
        c.setLineWidth(p["weight"])
        top = H - m - (8 * MM if p["title"] else 0)
        if p["title"]:
            c.setFillColorRGB(0.2, 0.2, 0.2)
            c.setFont(_BOLD, 12)
            c.drawString(m, H - m - 4 * MM, p["title"][:80])
            c.setFillColor(col)
        eps = 1e-6
        xs = [m + i * s for i in range(int((W - 2 * m) / s + eps) + 1)]
        ys = [top - i * s for i in range(int((top - m) / s + eps) + 1)]
        if p["kind"] == "lined":
            for y in ys:
                c.line(m, y, W - m, y)
                count += 1
        elif p["kind"] == "graph":
            for x in xs:
                c.line(x, ys[-1], x, ys[0])
            for y in ys:
                c.line(xs[0], y, xs[-1], y)
            count += len(xs) + len(ys)
        elif p["kind"] == "dots":
            r = max(p["weight"], 0.5) * 0.9
            for y in ys:
                for x in xs:
                    c.circle(x, y, r, stroke=0, fill=1)
                    count += 1
        elif p["kind"] == "isometric":
            r = max(p["weight"], 0.5) * 0.9
            dy = s * math.sqrt(3) / 2
            row = 0
            y = top
            while y >= m - 1e-6:
                off = (s / 2) if row % 2 else 0
                x = m + off
                while x <= W - m + 1e-6:
                    c.circle(x, y, r, stroke=0, fill=1)
                    count += 1
                    x += s
                y -= dy
                row += 1
        else:
            cue = m + (W - 2 * m) * 0.3
            summ = m + (top - m) * 0.2
            c.setStrokeColorRGB(0.35, 0.35, 0.35)
            c.setLineWidth(1)
            c.line(cue, top, cue, summ)
            c.line(m, summ, W - m, summ)
            c.setStrokeColor(col)
            c.setLineWidth(p["weight"])
            y = top - s
            while y > summ + 1e-6:
                c.line(cue, y, W - m, y)
                count += 1
                y -= s
            y = summ - s
            while y > m:
                c.line(m, y, W - m, y)
                count += 1
                y -= s
            c.setFillColorRGB(0.4, 0.4, 0.4)
            c.setFont(_BOLD, 8)
            c.drawString(m + 2, top - 9, "Cues")
            c.drawString(cue + 4, top - 9, "Notes")
            c.drawString(m + 2, summ - 10, "Summary")
        c.showPage()
    c.save()
    return binary(p, buf.getvalue(), f"{p['kind']}-paper.pdf", "application/pdf", limits, {"pages": p["pages"], "marksPerPage": count // p["pages"], "paper": f"{W / MM:.0f} x {H / MM:.0f} mm"})


# ------------------------------------------------------------------ 11
@tool(CAT, "duplex-page-order-calculator", "calc", "Duplex & Booklet Page Order Calculator", "ឧបករណ៍គណនាលំដាប់ទំព័របោះពុម្ពពីរមុខ និងសៀវភៅតូច",
      "Get the exact page order for manual two-sided printing or folding a stapled booklet, sheet by sheet.",
      "ទទួលបានលំដាប់ទំព័រត្រឹមត្រូវសម្រាប់បោះពុម្ពពីរមុខដោយដៃ ឬបត់សៀវភៅតូចដែលចាក់ជាប់ ទៅតាមសន្លឹកនីមួយៗ។",
      [num("pages", "Pages in the document", 8, 1, 2000), sel("mode", "What are you printing?", "booklet", [("booklet", "Folded booklet (2 pages per side)"), ("duplex", "Two-sided sheets (manual duplex)")]), sel("stack", "Printer puts the paper out", "face-down", [("face-down", "Face down (page 1 on the bottom)"), ("face-up", "Face up (page 1 on top)")]),
       sel("binding", "Reading direction", "ltr", [("ltr", "Left to right"), ("rtl", "Right to left")]), num("sheets_per_booklet", "Sheets per booklet group (0 = one booklet)", 0, 0, 40)])
def duplex_page_order_calculator(p, files_in, limits):
    n = p["pages"]
    if p["mode"] == "duplex":
        odd, even = list(range(1, n + 1, 2)), list(range(2, n + 1, 2))
        rev = p["stack"] == "face-down"
        pass2 = list(reversed(even)) if rev else even
        sheets = [{"sheet": i + 1, "front": o, "back": (o + 1) if o + 1 <= n else "blank"} for i, o in enumerate(odd)]
        return rep(p, {"answer": f"Print pages {','.join(map(str, odd[:12]))}{'...' if len(odd) > 12 else ''} first, then reload and print the even pages", "pages": n, "sheetsOfPaper": len(odd), "pass1OddPages": ", ".join(map(str, odd)), "pass2EvenPages": ", ".join(map(str, pass2)),
                       "pass2Note": "Even pages are listed in reverse because the first pass leaves page 1 at the bottom of the stack." if rev else "Even pages are in normal order because page 1 is on top.", "sheets": sheets[:500]}, limits)
    total = math.ceil(n / 4) * 4
    blanks = total - n
    per_group = p["sheets_per_booklet"] * 4 if p["sheets_per_booklet"] else total
    out, sheet_no = [], 0
    groups = [list(range(g, min(g + per_group, total))) for g in range(0, total, per_group)] if per_group != total else [list(range(0, total))]
    for gi, pages0 in enumerate(groups):
        base = pages0[0]
        cnt = len(pages0)
        for s in range(cnt // 4):
            sheet_no += 1
            fl, fr = base + cnt - 2 * s, base + 2 * s + 1
            bl, br = base + 2 * s + 2, base + cnt - 2 * s - 1
            if p["binding"] == "rtl":
                fl, fr, bl, br = fr, fl, br, bl

            def lab(v):
                return str(v) if v <= n else "blank"
            out.append({"group": gi + 1, "sheet": sheet_no, "front left": lab(fl), "front right": lab(fr), "back left": lab(bl), "back right": lab(br)})
    seq = []
    for r in out:
        seq += [r["front left"], r["front right"], r["back left"], r["back right"]]
    return rep(p, {"answer": f"{sheet_no} sheets of paper ({sheet_no * 2} printed sides), {blanks} blank page(s) added", "pages": n, "paddedTo": total, "blankPages": blanks, "sheetsOfPaper": sheet_no, "booklets": len(groups), "pdfPageSequence": ", ".join(seq),
                   "howToPrint": "Print the pages in this order as 2-up, double-sided with flip on the short edge, then fold the stack in half.", "sheets": out}, limits)


# ------------------------------------------------------------------ 12
def _cmyk_stats(rgb: np.ndarray):
    f = rgb.astype(np.float32) / 255.0
    k = 1 - f.max(axis=2)
    d = np.where(k < 1, 1 - k, 1)
    c, m, y = (1 - f[..., 0] - k) / d, (1 - f[..., 1] - k) / d, (1 - f[..., 2] - k) / d
    return [float(np.mean(v)) * 100 for v in (c, m, y, k)], float(np.mean(f.min(axis=2) < 0.97)) * 100


@tool(CAT, "ink-toner-coverage-estimator", "scan", "Ink & Toner Coverage Estimator", "ឧបករណ៍ប៉ាន់ស្មានគម្របទឹកថ្នាំ និង Toner",
      "Estimate how much cyan, magenta, yellow and black ink a picture or each PDF page covers, and how many pages a cartridge may print.",
      "ប៉ាន់ស្មានថារូបភាព ឬទំព័រ PDF នីមួយៗគ្របដណ្តប់ទឹកថ្នាំ cyan magenta yellow និង black ប៉ុន្មាន និងកំណត់ចំនួនទំព័រដែលកាតទ្រីជអាចបោះពុម្ព។",
      [num("yield_pages", "Cartridge rated yield (pages at 5% coverage)", 1500, 50, 100000), sel("which", "Cartridge for", "black", [("black", "Black"), ("cyan", "Cyan"), ("magenta", "Magenta"), ("yellow", "Yellow")]), num("copies", "Copies of each page", 1, 1, 10000)], IMGPDF, "json")
def ink_toner_coverage_estimator(p, files_in, limits):
    pages = []
    if _is_pdf(files_in):
        doc = _pdf_doc(files_in[0][1])
        for pg in doc:
            pm = pg.get_pixmap(dpi=72, colorspace=fitz.csRGB, alpha=False)
            pages.append(np.frombuffer(pm.samples, np.uint8).reshape(pm.height, pm.width, 3))
    else:
        im = _rgb(files_in)
        s = 1000 / max(im.size)
        if s < 1:
            im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.BOX)
        pages.append(np.array(im))
    rows, tot = [], np.zeros(4)
    for i, a in enumerate(pages, 1):
        (cc, mm, yy, kk), nonwhite = _cmyk_stats(a)
        tot += (cc, mm, yy, kk)
        rows.append({"page": i, "cyan %": round(cc, 2), "magenta %": round(mm, 2), "yellow %": round(yy, 2), "black %": round(kk, 2), "total ink %": round(cc + mm + yy + kk, 2), "non-white area %": round(nonwhite, 2)})
    avg = tot / len(pages)
    idx = {"cyan": 0, "magenta": 1, "yellow": 2, "black": 3}[p["which"]]
    cov = max(avg[idx], 0.01)
    est = p["yield_pages"] * 5 / cov
    d = {"answer": f"Average coverage C {avg[0]:.1f}% M {avg[1]:.1f}% Y {avg[2]:.1f}% K {avg[3]:.1f}%", "pages": len(pages), "averageCyan": round(float(avg[0]), 2), "averageMagenta": round(float(avg[1]), 2), "averageYellow": round(float(avg[2]), 2), "averageBlack": round(float(avg[3]), 2),
         "estimatedCartridgePages": int(est), "basis": f"{p['yield_pages']} pages at 5% {p['which']} coverage", "note": "Estimates use a simple RGB to CMYK model. Real printers use colour profiles and also spend ink on cleaning, so treat this as a guide.", "perPage": rows[:200]}
    if p["copies"] > 1:
        d["copiesCoverCartridgeFor"] = int(est // p["copies"])
    return rep(p, d, limits)


# ================================================================== top-up: tools 13-20
from decimal import Decimal as _Dec  # noqa: E402
from reportlab.lib.utils import ImageReader  # noqa: E402

IMGS = xkit.files_spec("Pictures (PNG, JPG or WebP)", [".png", ".jpg", ".jpeg", ".webp"], 1, 60, IMG_KINDS)


def _q(d):
    return d.quantize(_Dec("0.01"), rounding="ROUND_HALF_UP")


@tool(CAT, "business-card-sheet-pdf-maker", "sheets", "Business Card Sheet PDF Maker", "ឧបករណ៍បង្កើតសន្លឹកនាមប័ត្រ PDF",
      "Lay out business cards (90 x 55 mm, 10 per page) from a list of people, with light cut lines, ready to print on card stock.",
      "រៀបចំនាមប័ត្រ (៩០ x ៥៥ មម, ១០ សន្លឹកក្នុងមួយទំព័រ) ពីបញ្ជីមនុស្ស ជាមួយបន្ទាត់កាត់ស្រាល រួចរាល់សម្រាប់បោះពុម្ពលើក្រដាសកាត។",
      [area("people", "Cards (name | title | phone | email | company), one per line", "Sok Dara | Product Manager | +855 12 345 678 | dara@shadow.example | Shadow Studio\nMaly Chan | Designer | +855 97 111 222 | maly@acme.example | Acme Co"),
       num("copies", "Copies of each card", 5, 1, 100), text("accent", "Accent colour", "#2563EB", "#2563EB", "#2563EB"), boolean("cut_lines", "Draw light cut lines", True), PAPER_OPT], None, "pdf")
def business_card_sheet_pdf_maker(p, files_in, limits):
    ppl = []
    for i, ln in enumerate(lines_of(p["people"], cap=100), 1):
        parts = [x.strip() for x in ln.split("|")] + [""] * 5
        if not parts[0]:
            raise err("INVALID_LINE", f"Line {i} needs at least a name.")
        ppl.append(parts[:5])
    if not ppl:
        raise err("EMPTY_INPUT", "Please add at least one person.")
    cards = [c for c in ppl for _ in range(p["copies"])]
    if len(cards) > 500:
        raise err("TOO_MANY_CARDS", "That makes more than 500 cards. Lower the copies.")
    pg = _paper(p["paper"])
    cw, ch = 90 * MM, 55 * MM
    ox, oy = (pg[0] - 2 * cw) / 2, (pg[1] - 5 * ch) / 2
    acc = hex_color(p["accent"])
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=pg)
    for n, (nm, ti, ph, em, co) in enumerate(cards):
        k = n % 10
        if k == 0 and n:
            c.showPage()
        x, y = ox + (k % 2) * cw, pg[1] - oy - (k // 2 + 1) * ch
        c.setFillColor(acc)
        c.rect(x, y, 4 * MM, ch, stroke=0, fill=1)
        c.setFillColorRGB(0.07, 0.09, 0.15)
        c.setFont(_BOLD, 13)
        c.drawString(x + 10 * MM, y + ch - 14 * MM, nm[:34])
        c.setFont(_FONT, 9)
        c.setFillColorRGB(0.35, 0.37, 0.42)
        c.drawString(x + 10 * MM, y + ch - 20 * MM, ti[:46])
        c.setFillColor(acc)
        c.setFont(_BOLD, 9)
        c.drawString(x + 10 * MM, y + ch - 28 * MM, co[:40])
        c.setFillColorRGB(0.07, 0.09, 0.15)
        c.setFont(_FONT, 8.5)
        c.drawString(x + 10 * MM, y + 14 * MM, ph[:40])
        c.drawString(x + 10 * MM, y + 8 * MM, em[:46])
        if p["cut_lines"]:
            c.setStrokeColorRGB(0.8, 0.8, 0.8)
            c.setLineWidth(0.3)
            c.rect(x, y, cw, ch, stroke=1, fill=0)
    c.save()
    return binary(p, buf.getvalue(), "business-cards.pdf", "application/pdf", limits, {"cards": len(cards), "pages": math.ceil(len(cards) / 10), "cardSize": "90x55 mm", "people": len(ppl)})


@tool(CAT, "photo-contact-sheet-pdf-maker", "sheets", "Photo Contact Sheet PDF Maker", "ឧបករណ៍បង្កើតសន្លឹកបញ្ជីរូបថត PDF",
      "Put up to 60 pictures on printable PDF pages as a labelled contact sheet so you can review and choose.",
      "ដាក់រូបភាពរហូតដល់ ៦០ លើទំព័រ PDF ជាសន្លឹកបញ្ជីមានស្លាក ដើម្បីពិនិត្យ និងជ្រើសរើស។",
      [num("columns", "Pictures across", 4, 2, 8), num("rows", "Pictures down", 5, 2, 10), boolean("labels", "Print the file names", True), text("title", "Title (optional)", "Wedding shoot", "", "Wedding shoot"), PAPER_OPT], IMGS, "pdf")
def photo_contact_sheet_pdf_maker(p, files_in, limits):
    pg = _paper(p["paper"])
    cols, rows = p["columns"], p["rows"]
    per = cols * rows
    m = 12 * MM
    top = m + (10 * MM if p["title"].strip() else 0)
    cw, chh = (pg[0] - 2 * m) / cols, (pg[1] - top - m) / rows
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=pg)
    pages = math.ceil(len(files_in) / per)
    for n, (nm, data) in enumerate(files_in):
        k = n % per
        if k == 0:
            if n:
                c.showPage()
            if p["title"].strip():
                c.setFont(_BOLD, 12)
                c.drawString(m, pg[1] - m - 4 * MM, p["title"].strip()[:80])
                c.setFont(_FONT, 8)
                c.drawRightString(pg[0] - m, pg[1] - m - 4 * MM, f"Page {n // per + 1} of {pages}")
        try:
            im = xkit.open_img(data)
            if getattr(im, "n_frames", 1) > 1:
                im.seek(0)
            im = ImageOps.exif_transpose(im).convert("RGB")
        except Exception:
            raise err("INVALID_FILE", f"'{nm[:40]}' could not be read as a picture.") from None
        s = 600 / max(im.size)
        if s < 1:
            im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
        x0, y0 = m + (k % cols) * cw, pg[1] - top - (k // cols + 1) * chh
        pad, lab = 3 * MM, (5 * MM if p["labels"] else 0)
        bw, bh = cw - 2 * pad, chh - 2 * pad - lab
        r = min(bw / im.width, bh / im.height)
        w, h = im.width * r, im.height * r
        c.drawImage(ImageReader(im), x0 + (cw - w) / 2, y0 + pad + lab + (bh - h) / 2, w, h)
        if p["labels"]:
            c.setFont(_FONT, 6.5)
            c.setFillColorRGB(0.3, 0.3, 0.3)
            c.drawCentredString(x0 + cw / 2, y0 + pad + 1, (nm if len(nm) <= 28 else nm[:25] + "...")[:30])
            c.setFillColorRGB(0, 0, 0)
    c.save()
    return binary(p, buf.getvalue(), "contact-sheet.pdf", "application/pdf", limits, {"pictures": len(files_in), "pages": pages, "perPage": per})


_PAPERS = {"a4": (210.0, 297.0), "letter": (215.9, 279.4), "a3": (297.0, 420.0), "legal": (215.9, 355.6)}


@tool(CAT, "poster-banner-margin-calculator", "calc", "Poster & Banner Page Calculator", "ឧបករណ៍គណនាទំព័រសម្រាប់ផ្ទាំងរូបភាព និងបដា",
      "Work out how many sheets you need to print a poster or banner in tiles, with overlap and printer margins, and the best paper direction.",
      "គណនាចំនួនសន្លឹកដែលត្រូវការដើម្បីបោះពុម្ពផ្ទាំងរូបភាព ឬបដាជាក្រឡា ជាមួយការត្រួតគ្នា និងរឹមម៉ាស៊ីនបោះពុម្ព និងទិសក្រដាសល្អបំផុត។",
      [num("width", "Poster width", 100.0, 1, 100000), num("height", "Poster height", 70.0, 1, 100000), sel("unit", "Unit", "cm", [("cm", "Centimetres"), ("in", "Inches"), ("mm", "Millimetres")]), sel("paper", "Paper", "a4", [("a4", "A4"), ("letter", "US Letter"), ("a3", "A3"), ("legal", "US Legal")]),
       num("overlap", "Overlap between sheets (mm)", 10.0, 0, 50), num("margin", "Printer margin on each side (mm)", 0.0, 0, 30)])
def poster_banner_margin_calculator(p, files_in, limits):
    f = {"cm": 10.0, "in": 25.4, "mm": 1.0}[p["unit"]]
    W, H = p["width"] * f, p["height"] * f
    pw, ph = _PAPERS[p["paper"]]
    ov, mg = p["overlap"], p["margin"]
    res = []
    for name, (a, b) in (("portrait", (pw, ph)), ("landscape", (ph, pw))):
        ua, ub = a - 2 * mg, b - 2 * mg
        if ua <= ov or ub <= ov:
            raise err("OVERLAP_TOO_LARGE", "The overlap and margins leave no printable area on the sheet.")
        cols = max(1, math.ceil((W - ov) / (ua - ov)))
        rows_ = max(1, math.ceil((H - ov) / (ub - ov)))
        res.append({"orientation": name, "across": cols, "down": rows_, "sheets": cols * rows_, "coveredWidthMm": round(cols * (ua - ov) + ov, 1), "coveredHeightMm": round(rows_ * (ub - ov) + ov, 1)})
    best = min(res, key=lambda r: (r["sheets"], r["orientation"] != "portrait"))
    return rep(p, {"answer": f"{best['sheets']} sheets ({best['across']} across x {best['down']} down, {best['orientation']})", "posterMm": f"{W:g} x {H:g}", "bestOrientation": best["orientation"], "sheets": best["sheets"], "across": best["across"], "down": best["down"], "options": res,
                   "wasteMm": f"{round(best['coveredWidthMm'] - W, 1)} wide, {round(best['coveredHeightMm'] - H, 1)} high"}, limits)


_LB = {"bond": 3.7597, "text": 1.4802, "cover": 2.7036, "index": 1.8139}


@tool(CAT, "paper-weight-gsm-caliper-converter", "calc", "Paper Weight GSM & Caliper Converter", "ឧបករណ៍បម្លែងទម្ងន់ក្រដាស GSM និងកម្រាស់",
      "Convert paper weight between gsm and US pounds (bond, text, cover, index) and estimate the thickness of one sheet.",
      "បម្លែងទម្ងន់ក្រដាសរវាង gsm និងផោនអាមេរិក (bond, text, cover, index) ហើយប៉ាន់ស្មានកម្រាស់នៃសន្លឹកមួយ។",
      [num("value", "Paper weight", 80.0, 1, 1000), sel("unit", "Weight is in", "gsm", [("gsm", "gsm (g/m2)"), ("bond", "lb Bond"), ("text", "lb Text"), ("cover", "lb Cover"), ("index", "lb Index")]), sel("stock", "Paper type (for thickness)", "uncoated", [("uncoated", "Uncoated"), ("coated", "Coated / gloss"), ("card", "Card board")])])
def paper_weight_gsm_caliper_converter(p, files_in, limits):
    gsm = p["value"] if p["unit"] == "gsm" else p["value"] * _LB[p["unit"]]
    k = {"uncoated": 1.25, "coated": 0.95, "card": 1.35}[p["stock"]]
    micron = gsm * k
    conv = {u: round(gsm / v, 1) for u, v in _LB.items()}
    kind = "light (leaflets)" if gsm < 70 else "standard office paper" if gsm < 100 else "heavy (brochures, flyers)" if gsm < 170 else "light card (postcards)" if gsm < 250 else "thick card (covers)"
    return rep(p, {"answer": f"{gsm:.1f} gsm = {conv['bond']} lb bond; about {micron:.0f} microns thick", "gsm": round(gsm, 1), "lbBond": conv["bond"], "lbText": conv["text"], "lbCover": conv["cover"], "lbIndex": conv["index"], "caliperMicrons": round(micron), "caliperMm": round(micron / 1000, 3), "caliperPoints": round(micron / 25.4, 1),
                   "sheetsPer10mm": int(10000 / micron), "typicalUse": kind, "note": "Thickness is an estimate. Paper makers publish exact values."}, limits)


_ENV = {"dl": (220.0, 110.0, "DL"), "c5": (229.0, 162.0, "C5"), "c6": (162.0, 114.0, "C6"), "no10": (241.3, 104.8, "US #10")}


@tool(CAT, "envelope-address-layout-pdf", "sheets", "Envelope Address Layout PDF", "ឧបករណ៍រៀបចំអាសយដ្ឋានលើស្រោមសំបុត្រ PDF",
      "Print the sender and recipient addresses in the right place on a DL, C5, C6 or US #10 envelope, with an optional stamp box guide.",
      "បោះពុម្ពអាសយដ្ឋានអ្នកផ្ញើ និងអ្នកទទួលនៅកន្លែងត្រឹមត្រូវលើស្រោមសំបុត្រ DL, C5, C6 ឬ US #10 ជាមួយប្រអប់ត្រាស្ម័គ្រចិត្ត។",
      [sel("size", "Envelope", "dl", [(k, f"{v[2]} ({v[0]:g} x {v[1]:g} mm)") for k, v in _ENV.items()]), area("recipient", "To", "Mr Sok Dara\n12 Street 51\nPhnom Penh 12000\nCambodia"), area("sender", "From (optional)", "Shadow Studio\n7 Depot Lane\nPhnom Penh", required=False),
       num("font_size", "Address text size (pt)", 12, 7, 24), boolean("stamp_box", "Draw a dashed stamp area guide", True)], None, "pdf")
def envelope_address_layout_pdf(p, files_in, limits):
    w, h, nm = _ENV[p["size"]]
    to = [x for x in p["recipient"].splitlines() if x.strip()]
    if not to:
        raise err("EMPTY_INPUT", "Please enter the recipient address.")
    if len(to) > 8 or any(len(x) > 60 for x in to):
        raise err("ADDRESS_TOO_LONG", "Use at most 8 lines of up to 60 characters.")
    fr = [x for x in p["sender"].splitlines() if x.strip()][:6]
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=(w * MM, h * MM))
    fs = p["font_size"]
    c.setFont(_BOLD, fs)
    x, y = w * MM * 0.42, h * MM * 0.5 + len(to) * fs * 0.6
    for ln in to:
        c.drawString(x, y, ln)
        y -= fs * 1.3
        c.setFont(_FONT, fs)
    c.setFont(_FONT, max(7, fs * 0.7))
    y = h * MM - 10 * MM
    for ln in fr:
        c.drawString(8 * MM, y, ln)
        y -= max(7, fs * 0.7) * 1.25
    if p["stamp_box"]:
        c.setDash(2, 2)
        c.setStrokeColorRGB(0.6, 0.6, 0.6)
        c.rect(w * MM - 28 * MM, h * MM - 28 * MM, 20 * MM, 20 * MM)
    c.save()
    return binary(p, buf.getvalue(), f"envelope-{p['size']}.pdf", "application/pdf", limits, {"envelope": nm, "pageSizeMm": f"{w:g}x{h:g}", "recipientLines": len(to), "senderLines": len(fr)})


@tool(CAT, "receipt-thermal-58mm-80mm-preview", "sheets", "Thermal Receipt 58mm / 80mm Preview", "ឧបករណ៍មើលបង្កាន់ដៃកម្ដៅ ៥៨ម.ម / ៨០ម.ម ជាមុន",
      "Preview how a till receipt will look on a 58 mm or 80 mm thermal printer roll, with items, tax and total, as a PNG at printer resolution.",
      "មើលរូបរាងបង្កាន់ដៃលើក្រដាស thermal ទំហំ ៥៨ ឬ ៨០ ម.ម ជាមួយទំនិញ ពន្ធ និងសរុប ជា PNG តាមគុណភាពម៉ាស៊ីនបោះពុម្ព។",
      [sel("width", "Paper roll", "80", [("58", "58 mm (384 dots)"), ("80", "80 mm (576 dots)")]), text("store", "Store name", "Shadow Cafe", "Store", "Shadow Cafe"), area("items", "Items (name | qty | unit price)", "Latte | 2 | 3.50\nCroissant | 1 | 2.25\nBottled water | 3 | 0.80"),
       num("tax", "Tax (%)", 10.0, 0, 100), text("currency", "Currency symbol", "$", "$", "$"), text("footer", "Footer message", "Thank you! See you again.", "", "Thank you! See you again.")], None, "png")
def receipt_thermal_preview(p, files_in, limits):
    from .gif_common import font as _gf
    W = 384 if p["width"] == "58" else 576
    rows, sub = [], _Dec(0)
    for i, ln in enumerate(lines_of(p["items"], cap=80), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_ITEM", f"Line {i} ('{ln[:40]}') needs: name | quantity | unit price.")
        try:
            q, u = _Dec(parts[1]), _Dec(parts[2])
        except Exception:
            raise err("INVALID_NUMBER", f"Line {i} has a quantity or price that is not a number.") from None
        if q <= 0 or u < 0:
            raise err("INVALID_ITEM", f"Line {i} needs a quantity above zero and a price of 0 or more.")
        rows.append((parts[0], q, u))
        sub += q * u
    if not rows:
        raise err("NO_ITEMS", "Please add at least one item.")
    tax = _q(sub * _Dec(str(p["tax"])) / 100)
    total = sub.quantize(_Dec("0.01"), rounding="ROUND_HALF_UP") + tax
    f, fb = _gf(22), _gf(28)
    cur = p["currency"].strip()
    H = 120 + len(rows) * 66 + 260
    im = Image.new("RGB", (W, H), "white")
    from PIL import ImageDraw as _ID
    d = _ID.Draw(im)
    y = 20
    s = p["store"].strip()
    if s:
        tw = d.textlength(s, font=fb)
        d.text(((W - tw) / 2, y), s, font=fb, fill="black")
    y += 60
    d.line((10, y, W - 10, y), fill="black", width=2)
    y += 14
    for nm_, q, u in rows:
        d.text((10, y), nm_[:30 if W > 400 else 18], font=f, fill="black")
        y += 28
        amt = f"{cur}{(q * u).quantize(_Dec('0.01'), rounding='ROUND_HALF_UP')}"
        d.text((10, y), f"{q.normalize():f} x {cur}{u.quantize(_Dec('0.01'), rounding='ROUND_HALF_UP')}", font=f, fill=(80, 80, 80))
        d.text((W - 10 - d.textlength(amt, font=f), y), amt, font=f, fill="black")
        y += 38
    d.line((10, y, W - 10, y), fill="black", width=2)
    y += 12
    for lab, val in (("Subtotal", sub.quantize(_Dec("0.01"), rounding="ROUND_HALF_UP")), (f"Tax {p['tax']:g}%", tax), ("TOTAL", total)):
        fo = fb if lab == "TOTAL" else f
        v = f"{cur}{val}"
        d.text((10, y), lab, font=fo, fill="black")
        d.text((W - 10 - d.textlength(v, font=fo), y), v, font=fo, fill="black")
        y += 44 if lab == "TOTAL" else 32
    if p["footer"].strip():
        t = p["footer"].strip()[:40]
        d.text(((W - d.textlength(t, font=f)) / 2, y + 20), t, font=f, fill="black")
        y += 60
    im = im.crop((0, 0, W, min(H, y + 20)))
    b = io.BytesIO()
    im.save(b, "PNG", dpi=(203, 203))
    return binary(p, b.getvalue(), f"receipt-{p['width']}mm.png", "image/png", limits, {"paperMm": int(p["width"]), "dots": W, "items": len(rows), "subtotal": str(sub.quantize(_Dec("0.01"), rounding="ROUND_HALF_UP")), "tax": str(tax), "total": str(total), "heightDots": im.height, "lengthMm": round(im.height / 203 * 25.4, 1)})


_CAL = {"70": 0.09, "80": 0.10, "90": 0.11, "100": 0.12, "120gloss": 0.115, "news": 0.075}


@tool(CAT, "book-spine-width-calculator", "calc", "Book Spine Width Calculator", "ឧបករណ៍គណនាទទឹងកាំភ្លើងសៀវភៅ",
      "Find the spine width of a paperback or hardback from the page count and paper, plus the full cover width for your printer.",
      "រកទទឹងកាំភ្លើងសៀវភៅទន់ ឬរឹង ពីចំនួនទំព័រ និងក្រដាស ព្រមទាំងទទឹងគម្របពេញលេញសម្រាប់ម៉ាស៊ីនបោះពុម្ព។",
      [num("pages", "Number of pages", 300, 4, 3000), sel("paper", "Paper", "80", [("70", "70 gsm uncoated"), ("80", "80 gsm uncoated"), ("90", "90 gsm uncoated"), ("100", "100 gsm uncoated"), ("120gloss", "120 gsm gloss"), ("news", "Newsprint")]),
       num("caliper", "Custom thickness of one sheet in mm (0 = use the paper above)", 0.0, 0, 1), sel("binding", "Binding", "paperback", [("paperback", "Paperback"), ("hardback", "Hardback")]), num("trim_w", "Page width (mm)", 148.0, 50, 500), num("trim_h", "Page height (mm)", 210.0, 50, 700), num("bleed", "Bleed (mm)", 3.0, 0, 10)])
def book_spine_width_calculator(p, files_in, limits):
    pages = p["pages"]
    if pages % 2:
        pages += 1
    cal = p["caliper"] or _CAL[p["paper"]]
    block = pages / 2 * cal
    extra = 0.0 if p["binding"] == "paperback" else 6.0
    spine = block + extra
    cover_w = 2 * p["trim_w"] + spine + 2 * p["bleed"] + (2 * 17.0 if p["binding"] == "hardback" else 0)
    return rep(p, {"answer": f"Spine width {spine:.2f} mm for {pages} pages", "pagesUsed": pages, "sheets": pages // 2, "sheetThicknessMm": cal, "bookBlockMm": round(block, 2), "spineMm": round(spine, 2), "spineInches": round(spine / 25.4, 3), "fullCoverWidthMm": round(cover_w, 2), "fullCoverHeightMm": round(p["trim_h"] + 2 * p["bleed"] + (34.0 if p["binding"] == "hardback" else 0), 2),
                   "spineTextFits": "yes" if spine >= 6 else "no (under 6 mm, leave the spine blank)", "note": "Printers publish their own spine formula. Confirm with them before final artwork."}, limits)


@tool(CAT, "mirror-flip-iron-on-print-pdf", "sheets", "Mirror Flip Iron-On Print PDF", "ឧបករណ៍ត្រឡប់កញ្ចក់សម្រាប់បោះពុម្ពផ្ទេរដោយអ៊ុត PDF",
      "Mirror a picture and place it on a PDF page at an exact size for heat-transfer or iron-on paper, so text reads correctly on the garment.",
      "ត្រឡប់រូបភាពជាកញ្ចក់ ហើយដាក់លើទំព័រ PDF តាមទំហំពិតប្រាកដ សម្រាប់ក្រដាសផ្ទេរកម្ដៅ ឬអ៊ុត ដើម្បីឱ្យអក្សរអានត្រូវលើសម្លៀកបំពាក់។",
      [num("width_mm", "Printed width (mm)", 120.0, 10, 400), sel("mirror", "Mirror", "horizontal", [("horizontal", "Left to right (normal for iron-on)"), ("vertical", "Top to bottom"), ("none", "None (test print)")]), boolean("note", "Add a small 'mirrored' note at the page edge", True), PAPER_OPT], IMG, "pdf")
def mirror_flip_iron_on_print_pdf(p, files_in, limits):
    im = _rgb(files_in)
    if p["mirror"] == "horizontal":
        im = ImageOps.mirror(im)
    elif p["mirror"] == "vertical":
        im = ImageOps.flip(im)
    pg = _paper(p["paper"])
    w = p["width_mm"] * MM
    h = w * im.height / im.width
    if w > pg[0] - 10 * MM or h > pg[1] - 24 * MM:
        raise err("TOO_BIG_FOR_PAGE", f"At {p['width_mm']:g} mm wide the picture would be {h / MM:.0f} mm high and does not fit on the page. Lower the width.")
    s = 2400 / max(im.size)
    if s < 1:
        im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=pg)
    c.drawImage(ImageReader(im), (pg[0] - w) / 2, pg[1] - 14 * MM - h, w, h)
    if p["note"]:
        c.setFont(_FONT, 7)
        c.setFillColorRGB(0.5, 0.5, 0.5)
        c.drawString(8 * MM, 6 * MM, f"Mirrored ({p['mirror']}) - {p['width_mm']:g} x {h / MM:.1f} mm - print on transfer paper, do not scale")
    c.save()
    return binary(p, buf.getvalue(), f"{xkit.stem_of(files_in, 'design')}-mirrored.pdf", "application/pdf", limits, {"widthMm": round(p["width_mm"], 1), "heightMm": round(h / MM, 1), "mirror": p["mirror"], "pages": 1})
