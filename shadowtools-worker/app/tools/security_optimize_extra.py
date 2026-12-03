"""Additional PDF Security & Compress/Optimize engines."""
from __future__ import annotations

import io
import json
import os
import re
import subprocess
import tempfile

import pymupdf
from PIL import Image

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import pdf_in, pdf_result, save_pdf, stem


def set_pdf_permissions(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    owner_pw = o.str("owner_password", required=True, max_len=128)
    if len(owner_pw) < 6:
        raise ToolError("WEAK_PASSWORD", "Owner password must be at least 6 characters.")
    perm = 0
    if o.bool("allow_print", True):
        perm |= pymupdf.PDF_PERM_PRINT
    if o.bool("allow_copy", False):
        perm |= pymupdf.PDF_PERM_COPY
    if o.bool("allow_modify", False):
        perm |= pymupdf.PDF_PERM_MODIFY
    if o.bool("allow_annotate", False):
        perm |= pymupdf.PDF_PERM_ANNOTATE
    doc = pdf_in(files, limits)
    out = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, owner_pw=owner_pw, permissions=perm, deflate=True)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_permissions.pdf", limits, {"encrypted": True})


def redact_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    terms_raw = o.str("terms", max_len=2000)
    pattern_mode = o.str("pattern", "none", choices=("none", "emails", "phones", "all_pii"))
    if not terms_raw and pattern_mode == "none":
        raise ToolError("MISSING_OPTION", "Enter text terms to redact or choose a PII pattern.")
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    terms = [t.strip() for t in terms_raw.split(",") if t.strip()] if terms_raw else []
    regexes = []
    if pattern_mode in ("emails", "all_pii"):
        regexes.append(re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"))
    if pattern_mode in ("phones", "all_pii"):
        regexes.append(re.compile(r"\+?\d[\d\s\-().]{7,}\d"))
    redactions = 0
    for pno in pages:
        page = doc[pno]
        page_terms = list(terms)
        if regexes:
            txt = page.get_text("text")
            for rx in regexes:
                page_terms.extend(rx.findall(txt))
        for term in set(page_terms):
            for r in page.search_for(term):
                page.add_redact_annot(r, fill=(0, 0, 0))
                redactions += 1
        if redactions:
            page.apply_redactions()
    out = save_pdf(doc, garbage=4)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_redacted.pdf", limits, {"redactions": redactions})


def permanently_remove_sensitive_information(files, extra, options, limits: Limits) -> Result:
    return redact_pdf(files, extra, options, limits)


def remove_hidden_information(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    doc.set_metadata({})
    try:
        doc.del_xml_metadata()
    except Exception:
        pass
    doc.set_toc([])
    for name in list(doc.embfile_names()):
        doc.embfile_del(name)
    for pno in range(doc.page_count):
        page = doc[pno]
        for annot in list(page.annots() or []):
            page.delete_annot(annot)
    out = doc.tobytes(garbage=4, deflate=True, clean=True)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_sanitized.pdf", limits, {"cleaned": True})


def verify_pdf_integrity(files, extra, options, limits: Limits) -> Result:
    from ._common import need_files
    need_files(files, 1, 1, [".pdf"], limits)
    data = files[0][1]
    qpdf_ok = None
    qpdf_notes = []
    with tempfile.NamedTemporaryFile(suffix=".pdf") as tf:
        tf.write(data)
        tf.flush()
        try:
            proc = subprocess.run(["qpdf", "--check", tf.name], capture_output=True, text=True, timeout=30)
            qpdf_ok = proc.returncode in (0, 3)
            qpdf_notes = [line for line in (proc.stdout + "\n" + proc.stderr).splitlines() if line.strip()][:20]
        except FileNotFoundError:
            qpdf_ok = None
    doc = open_pdf(data, limits, allow_encrypted=True)
    report = {
        "valid_pdf": True,
        "page_count": doc.page_count,
        "encrypted": bool(doc.needs_pass),
        "xref_length": doc.xref_length(),
        "qpdf_check_passed": qpdf_ok,
        "notes": qpdf_notes,
    }
    doc.close()
    return Result(json.dumps(report, indent=2).encode("utf-8"), f"{stem(files[0][0])}_integrity.json", "application/json", report)


def convert_pdf_to_bw(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    dpi = o.int("dpi", 150, 72, limits.max_dpi) or 150
    threshold = o.int("threshold", 160, 50, 230) or 160
    doc = pdf_in(files, limits)
    out = pymupdf.open()
    for pno in range(doc.page_count):
        pix = doc[pno].get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY)
        im = Image.frombytes("L", (pix.width, pix.height), pix.samples)
        bw = im.point(lambda x: 255 if x > threshold else 0, mode="1")
        buf = io.BytesIO()
        bw.save(buf, format="PNG")
        r = doc[pno].rect
        np = out.new_page(width=r.width, height=r.height)
        np.insert_image(r, stream=buf.getvalue())
    data = save_pdf(out)
    n = out.page_count
    out.close()
    doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_bw.pdf", limits, {"pages": n})


def flatten_pdf(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    doc.bake(annots=True, widgets=True)
    out = save_pdf(doc, garbage=4)
    n = doc.page_count
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_flattened.pdf", limits, {"pages": n})


def linearize_pdf(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    doc.close()
    with tempfile.TemporaryDirectory(prefix="st_lin_") as tmp:
        src, dst = os.path.join(tmp, "in.pdf"), os.path.join(tmp, "lin.pdf")
        with open(src, "wb") as fh:
            fh.write(files[0][1])
        try:
            subprocess.run(["qpdf", "--linearize", src, dst], check=True, capture_output=True, timeout=60)
        except FileNotFoundError:
            raise ToolError("CONVERTER_UNAVAILABLE", "qpdf is not installed on this server.", 503) from None
        except subprocess.CalledProcessError:
            raise ToolError("LINEARIZE_FAILED", "Could not linearize this PDF.", 422) from None
        with open(dst, "rb") as fh:
            out = fh.read()
    return pdf_result(out, f"{stem(files[0][0])}_linearized.pdf", limits, {"linearized": True})


def repair_pdf(files, extra, options, limits: Limits) -> Result:
    from ._common import need_files
    need_files(files, 1, 1, [".pdf"], limits)
    try:
        doc = pymupdf.open(stream=files[0][1], filetype="pdf")
        out = doc.tobytes(garbage=4, deflate=True, clean=True)
        n = doc.page_count
        doc.close()
        return pdf_result(out, f"{stem(files[0][0])}_repaired.pdf", limits, {"pages": n})
    except Exception:
        with tempfile.TemporaryDirectory(prefix="st_rep_") as tmp:
            src, dst = os.path.join(tmp, "in.pdf"), os.path.join(tmp, "rep.pdf")
            with open(src, "wb") as fh:
                fh.write(files[0][1])
            try:
                subprocess.run(["qpdf", src, dst], check=True, capture_output=True, timeout=60)
                with open(dst, "rb") as fh:
                    out = fh.read()
                open_pdf(out, limits).close()
                return pdf_result(out, f"{stem(files[0][0])}_repaired.pdf", limits)
            except Exception:
                raise ToolError("REPAIR_FAILED", "This PDF is too damaged to repair.", 422) from None


def remove_duplicate_pdf_objects(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    before = len(files[0][1])
    out = doc.tobytes(garbage=4, deflate=True, clean=True)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_deduped.pdf", limits, {"before_bytes": before, "after_bytes": len(out)})


def remove_embedded_images(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    removed = 0
    for pno in range(doc.page_count):
        page = doc[pno]
        for img in page.get_images(full=True):
            try:
                page.delete_image(img[0])
                removed += 1
            except Exception:
                pass
    out = save_pdf(doc, garbage=4)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_no_images.pdf", limits, {"images_removed": removed})


def remove_embedded_fonts(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    doc.close()
    with tempfile.TemporaryDirectory(prefix="st_fonts_") as tmp:
        src, dst = os.path.join(tmp, "in.pdf"), os.path.join(tmp, "out.pdf")
        with open(src, "wb") as fh:
            fh.write(files[0][1])
        try:
            subprocess.run(
                ["gs", "-sDEVICE=pdfwrite", "-dBATCH", "-dNOPAUSE", "-dSubsetFonts=true", "-dCompressFonts=true", f"-sOutputFile={dst}", src],
                check=True, capture_output=True, timeout=60,
            )
            with open(dst, "rb") as fh:
                out = fh.read()
        except Exception:
            d = open_pdf(files[0][1], limits)
            out = d.tobytes(garbage=4, deflate=True, clean=True)
            d.close()
    return pdf_result(out, f"{stem(files[0][0])}_fonts_optimized.pdf", limits)
