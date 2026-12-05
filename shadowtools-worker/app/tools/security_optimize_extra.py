"""Additional PDF security and optimize engines: redact, flatten and repair."""
from __future__ import annotations

import os
import re
import subprocess
import tempfile

import pymupdf

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import pdf_in, pdf_result, save_pdf, stem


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


def flatten_pdf(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    doc.bake(annots=True, widgets=True)
    out = save_pdf(doc, garbage=4)
    n = doc.page_count
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_flattened.pdf", limits, {"pages": n})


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


