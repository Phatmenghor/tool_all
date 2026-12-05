"""QR & Barcode Tools - scanning and checksums (4): qr-code-scanner, barcode-scanner, qr-from-pdf-scanner, barcode-check-digit-validator.

Scanning only reads codes: a link is never opened, a Wi-Fi password is never used and nothing in the code is run. Pictures go through the same
decompression-bomb caps as every image tool, and PDFs are limited in size and in the number of pages that are scanned."""
from __future__ import annotations

import re

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import image_common as ic
from . import qr_common as q
from ._common import pdf_in


def _scan(img, *, qr: bool, barcodes: bool, hard: bool) -> list[dict]:
    """Try the picture as it is; if nothing is found, try a bigger and a higher-contrast copy (small or washed-out pictures)."""
    from PIL import Image, ImageOps
    found = q.decode_image(img, qr=qr, barcodes=barcodes, hard=hard)
    if found:
        return found
    gray = ImageOps.autocontrast(img.convert("L"))
    found = q.decode_image(gray, qr=qr, barcodes=barcodes, hard=hard)
    if found or max(img.size) >= 1600:
        return found
    big = gray.resize((img.width * 2, img.height * 2), Image.LANCZOS)
    return q.decode_image(big, qr=qr, barcodes=barcodes, hard=hard)


def _dedupe(codes: list[dict]) -> list[dict]:
    seen, out = set(), []
    for c in codes:
        key = (c["type"], c["text"], round(c.get("position", {}).get("x", 0) / 8), round(c.get("position", {}).get("y", 0) / 8))
        if key not in seen:
            seen.add(key)
            out.append(c)
    return out


def _scan_images(files, options, limits, *, qr: bool, barcodes: bool, stem: str):
    o = Opts(options)
    hard = o.bool("tryHarder", True)
    loaded = ic.load_all(files, q.IMAGE_EXT, limits, 1, q.MAX_SCAN_FILES)
    report, total = [], 0
    for name, img, _fmt in loaded:
        codes = _dedupe(_scan(img, qr=qr, barcodes=barcodes, hard=hard))
        total += len(codes)
        report.append({"file": fc.ascii_name(name, "image"), "width": img.width, "height": img.height, "count": len(codes), "codes": codes})
    out = {"totalCodes": total, "images": len(loaded), "files": report}
    if total == 0:
        out["note"] = "No code was found. Try a sharper, larger picture with the whole code in view and a plain border around it."
    return fc.json_result(out, f"{stem}.json", limits, {"codes": total, "images": len(loaded)})


def qr_code_scanner(files, extra, options, limits):
    return _scan_images(files, options, limits, qr=True, barcodes=False, stem="qr-scan")


def barcode_scanner(files, extra, options, limits):
    return _scan_images(files, options, limits, qr=Opts(options).bool("includeQr", False), barcodes=True, stem="barcode-scan")


def qr_from_pdf_scanner(files, extra, options, limits):
    from PIL import Image
    o = Opts(options)
    doc = pdf_in(files, limits)
    try:
        total_pages = len(doc)
        limit = o.int("maxPages", 20, 1, q.MAX_SCAN_PAGES) or 20
        dpi = o.int("dpi", 150, 72, 300) or 150
        want_bars = o.bool("includeBarcodes", False)
        hard = o.bool("tryHarder", True)
        report, total = [], 0
        for pno in range(min(total_pages, limit)):
            page = doc[pno]
            w_in, h_in = page.rect.width / 72, page.rect.height / 72
            use = dpi
            while w_in * h_in * use * use > 30_000_000 and use > 36:   # about 30 megapixels per page at most
                use = int(use * 0.8)
            pix = page.get_pixmap(dpi=use, alpha=False)
            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            codes = _dedupe(_scan(img, qr=True, barcodes=want_bars, hard=hard))
            total += len(codes)
            report.append({"page": pno + 1, "count": len(codes), "codes": codes})
        out = {"pagesInFile": total_pages, "pagesScanned": len(report), "totalCodes": total, "pages": [p for p in report if p["count"]] if o.bool("onlyPagesWithCodes", True) else report}
        if total_pages > limit:
            out["note"] = f"Only the first {limit} of {total_pages} pages were scanned. Raise the page limit (up to {q.MAX_SCAN_PAGES}) or split the PDF."
        elif total == 0:
            out["note"] = "No code was found on the scanned pages."
        return fc.json_result(out, "pdf-qr-scan.json", limits, {"pages": total_pages, "pagesScanned": len(report), "codes": total})
    finally:
        doc.close()


# ---------------------------------------------------------------------------------------------------------------------------- check digits
def _detect(s: str, mode: str) -> str | None:
    n = len(s)
    if mode == "validate":
        if n == 8:
            return "ean8"
        if n == 12:
            return "upca"
        if n == 13:
            return "isbn13" if s.startswith(("978", "979")) else "ean13"
        if n == 10:
            return "isbn10"
    else:
        if n == 7:
            return "ean8"
        if n == 11:
            return "upca"
        if n == 12:
            return "isbn13" if s.startswith(("978", "979")) else "ean13"
        if n == 9:
            return "isbn10"
    return None


def barcode_check_digit_validator(files, extra, options, limits):
    if files:
        raise ToolError("WRONG_FILE_COUNT", "This tool does not take files.")
    o = Opts(options)
    kind = o.str("type", "auto", choices=("auto",) + ("ean13", "ean8", "upca", "isbn13", "isbn10")) or "auto"
    mode = o.str("mode", "validate", choices=("validate", "calculate")) or "validate"
    items = q.lines_in(o, "codes", label="code", max_items=1000, max_line=40)
    rows, valid = [], 0
    for raw in items:
        s = re.sub(r"[\s-]", "", raw).upper()
        k = kind if kind != "auto" else _detect(s, mode)
        row: dict = {"input": raw}
        try:
            if k is None:
                raise ToolError("INVALID_BARCODE", "The length does not match EAN-8, UPC-A, EAN-13, ISBN-10 or ISBN-13.")
            body_len = {"ean13": 12, "ean8": 7, "upca": 11, "isbn13": 12, "isbn10": 9}[k]
            if mode == "calculate" and len(s) != body_len:
                raise ToolError("INVALID_BARCODE", f"Enter {body_len} digits without the check digit.")
            if mode == "validate" and len(s) != body_len + 1:
                raise ToolError("INVALID_BARCODE", f"A {k.upper()} code has {body_len + 1} characters.")
            code = q.build_code(k, s)
            row.update({"type": k, "valid": True, "checkDigit": code.check_digit, "fullCode": code.text})
            valid += 1
        except ToolError as e:
            row["type"] = k
            row["valid"] = False
            row["error"] = e.code
            row["message"] = e.message
            if e.code == "INVALID_CHECKSUM" and k:
                body_len = {"ean13": 12, "ean8": 7, "upca": 11, "isbn13": 12, "isbn10": 9}[k]
                try:
                    row["correctCode"] = q.build_code(k, s[:body_len]).text
                except ToolError:
                    pass
        rows.append(row)
    summary = {"checked": len(rows), "valid": valid, "invalid": len(rows) - valid, "mode": mode}
    return fc.json_result({"summary": summary, "results": rows}, "check-digits.json", limits, {"checked": len(rows), "valid": valid, "issues": len(rows) - valid})
