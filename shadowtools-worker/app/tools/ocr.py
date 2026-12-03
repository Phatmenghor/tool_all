"""OCR & Scanning engines powered by Tesseract OCR, OCRmyPDF, OpenCV, and PyMuPDF."""
from __future__ import annotations

import csv
import io
import json
import os
import re
import subprocess
import sys
import tempfile

import cv2
import numpy as np
import pymupdf
import pytesseract
from PIL import Image, ImageOps

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits
from ._common import need_files, pdf_in, pdf_result, save_pdf, stem


def _page_to_cv(page: pymupdf.Page, dpi: int = 200) -> np.ndarray:
    pix = page.get_pixmap(dpi=dpi)
    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    if pix.n == 4:
        return cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR)
    if pix.n == 1:
        return cv2.cvtColor(arr, cv2.COLOR_GRAY2BGR)
    return cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)


def _cv_to_pil(img: np.ndarray) -> Image.Image:
    return Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))


def _ocr_page_text(page: pymupdf.Page, lang: str = "eng", dpi: int = 200, psm: int = 3) -> str:
    img = _cv_to_pil(_page_to_cv(page, dpi))
    try:
        return pytesseract.image_to_string(img, lang=lang, config=f"--psm {psm}")
    except pytesseract.TesseractNotFoundError:
        raise ToolError("OCR_UNAVAILABLE", "Tesseract OCR is not installed on this server.", 503) from None
    except pytesseract.TesseractError as e:
        raise ToolError("OCR_FAILED", f"OCR failed: {e}", 422) from None


def ocr_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    lang = o.str("lang", "eng", max_len=20)
    doc = pdf_in(files, limits)
    doc.close()
    with tempfile.TemporaryDirectory(prefix="st_ocr_") as tmp:
        src, dst = os.path.join(tmp, "in.pdf"), os.path.join(tmp, "ocr.pdf")
        with open(src, "wb") as fh:
            fh.write(files[0][1])
        cmd = [sys.executable, "-m", "ocrmypdf", "--force-ocr", "-l", lang, "--optimize", "1", src, dst]
        try:
            subprocess.run(cmd, check=True, capture_output=True, timeout=110)
        except FileNotFoundError:
            raise ToolError("OCR_UNAVAILABLE", "ocrmypdf / Tesseract is not installed on this server.", 503) from None
        except subprocess.CalledProcessError:
            raise ToolError("OCR_FAILED", "Could not run OCR on this PDF.", 422) from None
        with open(dst, "rb") as fh:
            out = fh.read()
    return pdf_result(out, f"{stem(files[0][0])}_ocr.pdf", limits, {"lang": lang})


def ocr_selected_pages(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    lang = o.str("lang", "eng", max_len=20)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages", "1"), doc.page_count)
    out = pymupdf.open()
    for pno in range(doc.page_count):
        if pno in pages:
            img = _cv_to_pil(_page_to_cv(doc[pno], 200))
            pdf_bytes = pytesseract.image_to_pdf_or_hocr(img, extension="pdf", lang=lang)
            part = pymupdf.open(stream=pdf_bytes, filetype="pdf")
            out.insert_pdf(part)
            part.close()
        else:
            out.insert_pdf(doc, from_page=pno, to_page=pno)
    data = save_pdf(out)
    out.close()
    doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_ocr_pages.pdf", limits, {"ocr_pages": len(pages)})


def ocr_selected_region(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    lang = o.str("lang", "eng", max_len=20)
    doc = pdf_in(files, limits)
    pno = (o.int("page", 1, 1, doc.page_count) or 1) - 1
    x = (o.num("x", 0, 0, 99) or 0) / 100
    y = (o.num("y", 0, 0, 99) or 0) / 100
    w = (o.num("width", 100, 1, 100) or 100) / 100
    h = (o.num("height", 100, 1, 100) or 100) / 100
    page = doc[pno]
    r = page.rect
    clip = pymupdf.Rect(r.width * x, r.height * y, min(r.width, r.width * (x + w)), min(r.height, r.height * (y + h)))
    pix = page.get_pixmap(dpi=220, clip=clip)
    img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    text = pytesseract.image_to_string(img, lang=lang).strip()
    doc.close()
    return Result(json.dumps({"page": pno + 1, "text": text}, indent=2, ensure_ascii=False).encode("utf-8"),
                  f"{stem(files[0][0])}_region_ocr.json", "application/json", {"chars": len(text)})


def scan_to_pdf(files, extra, options, limits: Limits) -> Result:
    need_files(files, 1, 30, [".jpg", ".jpeg", ".png", ".webp", ".tiff", ".tif"], limits)
    o = Opts(options)
    lang = o.str("lang", "eng", max_len=20)
    enhance = o.bool("enhance", True)
    out = pymupdf.open()
    for _, data in files:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
        if enhance:
            bgr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
            gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
            clean = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 21, 11)
            im = Image.fromarray(clean).convert("RGB")
        pdf_bytes = pytesseract.image_to_pdf_or_hocr(im, extension="pdf", lang=lang)
        part = pymupdf.open(stream=pdf_bytes, filetype="pdf")
        out.insert_pdf(part)
        part.close()
    res = save_pdf(out)
    n = out.page_count
    out.close()
    return pdf_result(res, f"{stem(files[0][0])}_scan.pdf", limits, {"pages": n})


def detect_pdf_document_language(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    sample_text = "\n".join(doc[i].get_text("text") for i in range(min(3, doc.page_count))).strip()
    osd_info = {}
    if not sample_text:
        sample_text = _ocr_page_text(doc[0])
    try:
        osd = pytesseract.image_to_osd(_cv_to_pil(_page_to_cv(doc[0], 150)), output_type=pytesseract.Output.DICT)
        osd_info = {"script": osd.get("script"), "orientation_deg": osd.get("orientation"), "rotate_needed": osd.get("rotate")}
    except Exception:
        pass
    doc.close()
    khmer_chars = len(re.findall(r"[\u1780-\u17FF]", sample_text))
    latin_chars = len(re.findall(r"[A-Za-z]", sample_text))
    detected = "khm" if khmer_chars > latin_chars else ("eng" if latin_chars > 0 else "unknown")
    payload = {"detected_language": detected, "khmer_chars": khmer_chars, "latin_chars": latin_chars, "osd": osd_info}
    return Result(json.dumps(payload, indent=2).encode("utf-8"), f"{stem(files[0][0])}_language.json", "application/json", payload)


def auto_rotate_scanned_pages(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    rotated = 0
    for pno in range(doc.page_count):
        try:
            osd = pytesseract.image_to_osd(_cv_to_pil(_page_to_cv(doc[pno], 150)), output_type=pytesseract.Output.DICT)
            angle = int(osd.get("rotate", 0) or 0)
            if angle in (90, 180, 270):
                doc[pno].set_rotation((doc[pno].rotation + angle) % 360)
                rotated += 1
        except Exception:
            pass
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_auto_rotated.pdf", limits, {"rotated_pages": rotated})


def _transform_scan_pages(files, limits: Limits, mode: str) -> Result:
    doc = pdf_in(files, limits)
    out = pymupdf.open()
    for pno in range(doc.page_count):
        bgr = _page_to_cv(doc[pno], 180)
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        if mode == "deskew":
            edges = cv2.Canny(gray, 50, 150)
            coords = np.column_stack(np.where(edges > 0))
            angle = 0.0
            if len(coords) > 20:
                rect = cv2.minAreaRect(coords)
                a = rect[-1]
                angle = -(90 + a) if a < -45 else -a
                if abs(angle) > 15:
                    angle = 0.0
            h, w = bgr.shape[:2]
            mat = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
            proc = cv2.warpAffine(bgr, mat, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        elif mode == "denoise":
            proc = cv2.medianBlur(bgr, 3)
        else:
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            enh = clahe.apply(gray)
            proc = cv2.cvtColor(enh, cv2.COLOR_GRAY2BGR)
        buf = io.BytesIO()
        _cv_to_pil(proc).save(buf, format="PNG")
        r = doc[pno].rect
        np_page = out.new_page(width=r.width, height=r.height)
        np_page.insert_image(r, stream=buf.getvalue())
    data = save_pdf(out)
    n = out.page_count
    out.close()
    doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_{mode}.pdf", limits, {"pages": n})


def deskew_scanned_pdf(files, extra, options, limits): return _transform_scan_pages(files, limits, "deskew")
def remove_scan_noise(files, extra, options, limits): return _transform_scan_pages(files, limits, "denoise")
def enhance_scanned_pdf(files, extra, options, limits): return _transform_scan_pages(files, limits, "enhance")


def _ocr_all_pages(files, options, limits: Limits, psm: int = 3) -> tuple[list[str], str]:
    o = Opts(options)
    lang = o.str("lang", "eng", max_len=20)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    texts = [_ocr_page_text(doc[pno], lang=lang, psm=psm) for pno in pages]
    doc.close()
    return texts, stem(files[0][0])


def ocr_to_txt(files, extra, options, limits: Limits) -> Result:
    texts, base = _ocr_all_pages(files, options, limits)
    return Result("\n\n".join(texts).encode("utf-8"), f"{base}_ocr.txt", "text/plain; charset=utf-8", {"pages": len(texts)})


def ocr_to_word(files, extra, options, limits: Limits) -> Result:
    from docx import Document
    texts, base = _ocr_all_pages(files, options, limits)
    d = Document()
    for i, t in enumerate(texts, 1):
        d.add_heading(f"Page {i}", level=2)
        for line in t.splitlines():
            if line.strip():
                d.add_paragraph(line)
    buf = io.BytesIO()
    d.save(buf)
    return Result(buf.getvalue(), f"{base}_ocr.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", {"pages": len(texts)})


def ocr_to_excel(files, extra, options, limits: Limits) -> Result:
    from openpyxl import Workbook
    texts, base = _ocr_all_pages(files, options, limits)
    wb = Workbook()
    ws = wb.active
    ws.title = "OCR"
    for p_idx, t in enumerate(texts, 1):
        for line in t.splitlines():
            if line.strip():
                cols = [c.strip() for c in re.split(r"\s{2,}|\t", line.strip())]
                ws.append([p_idx, *cols])
    buf = io.BytesIO()
    wb.save(buf)
    return Result(buf.getvalue(), f"{base}_ocr.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", {"pages": len(texts)})


def ocr_to_csv(files, extra, options, limits: Limits) -> Result:
    texts, base = _ocr_all_pages(files, options, limits)
    sbuf = io.StringIO()
    w = csv.writer(sbuf)
    w.writerow(["page", "line"])
    for p_idx, t in enumerate(texts, 1):
        for line in t.splitlines():
            if line.strip():
                w.writerow([p_idx, line.strip()])
    return Result(sbuf.getvalue().encode("utf-8"), f"{base}_ocr.csv", "text/csv; charset=utf-8", {"pages": len(texts)})


def ocr_to_json(files, extra, options, limits: Limits) -> Result:
    texts, base = _ocr_all_pages(files, options, limits)
    payload = {"pages": [{"page": i + 1, "text": t} for i, t in enumerate(texts)]}
    return Result(json.dumps(payload, indent=2, ensure_ascii=False).encode("utf-8"), f"{base}_ocr.json", "application/json", {"pages": len(texts)})


def ocr_handwriting(files, extra, options, limits: Limits) -> Result:
    texts, base = _ocr_all_pages(files, options, limits, psm=6)
    return Result(json.dumps({"mode": "handwriting", "pages": texts}, indent=2, ensure_ascii=False).encode("utf-8"), f"{base}_handwriting.json", "application/json")


def _ocr_structured_doc(files, options, limits: Limits, kind: str) -> Result:
    texts, base = _ocr_all_pages(files, options, limits, psm=6)
    full = "\n".join(texts)
    amounts = re.findall(r"[$€£]?\s?\d{1,6}(?:[.,]\d{2})", full)
    dates = re.findall(r"\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b|\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b", full)
    payload = {"document_type": kind, "raw_text": full, "detected_dates": dates, "detected_amounts": amounts}
    return Result(json.dumps(payload, indent=2, ensure_ascii=False).encode("utf-8"), f"{base}_{kind}.json", "application/json")


def ocr_receipt(files, extra, options, limits): return _ocr_structured_doc(files, options, limits, "receipt")
def ocr_invoice(files, extra, options, limits): return _ocr_structured_doc(files, options, limits, "invoice")
def ocr_id_card(files, extra, options, limits): return _ocr_structured_doc(files, options, limits, "id_card")
def ocr_passport(files, extra, options, limits): return _ocr_structured_doc(files, options, limits, "passport")
