"""Read-only tools: metadata viewer and text comparison. Both return JSON."""
from __future__ import annotations

import difflib
import json
import re

from ..options import Opts
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import need_files, pdf_in, stem


def _json(payload: dict, name: str) -> Result:
    return Result(json.dumps(payload, ensure_ascii=False, indent=2).encode(), name, "application/json", {})


def metadata(files, extra, options, limits: Limits) -> Result:
    need_files(files, 1, 1, [".pdf"], limits)
    doc = open_pdf(files[0][1], limits, allow_encrypted=True)
    encrypted = bool(doc.needs_pass)
    info: dict = {"fileName": files[0][0], "fileSizeBytes": len(files[0][1]), "encrypted": encrypted}
    if encrypted:
        info["note"] = "This PDF is password protected, so its contents cannot be read without the password."
        doc.close()
        return _json(info, f"{stem(files[0][0])}_metadata.json")
    md = doc.metadata or {}
    sizes: dict[str, int] = {}
    for page in doc:
        key = f"{round(page.rect.width)}x{round(page.rect.height)} pt"
        sizes[key] = sizes.get(key, 0) + 1
    info.update(
        pageCount=doc.page_count, pdfVersion=(md.get("format") or "").replace("PDF ", ""), title=md.get("title") or None,
        author=md.get("author") or None, subject=md.get("subject") or None, keywords=md.get("keywords") or None,
        creator=md.get("creator") or None, producer=md.get("producer") or None, created=md.get("creationDate") or None,
        modified=md.get("modDate") or None, pageSizes=sizes, hasForms=bool(doc.is_form_pdf), hasOutline=bool(doc.get_toc()),
        permissions={"print": bool(doc.permissions & 4), "copy": bool(doc.permissions & 16), "modify": bool(doc.permissions & 8)},
        hasTextLayer=any(len(p.get_text().strip()) > 0 for p in list(doc)[:5]))
    doc.close()
    return _json(info, f"{stem(files[0][0])}_metadata.json")


def extract_text(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    from ..pageranges import parse_pages
    pages = parse_pages(o.str("pages"), doc.page_count)
    extracted = []
    for pno in pages:
        txt = doc[pno].get_text("text").strip()
        extracted.append({"page": pno + 1, "text": txt, "charCount": len(txt)})
    doc.close()
    full_text = "\n\n".join(p["text"] for p in extracted if p["text"])
    return _json({"pages": extracted, "totalPages": len(extracted), "totalChars": len(full_text), "fullText": full_text},
                 f"{stem(files[0][0])}_text.json")


def remove_metadata(files, extra, options, limits: Limits) -> Result:
    from ._common import pdf_result, save_pdf
    doc = pdf_in(files, limits)
    doc.set_metadata({})
    try:
        doc.del_xml_metadata()
    except Exception:
        pass
    pages_count = doc.page_count
    data = save_pdf(doc)
    doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_clean_metadata.pdf", limits, {"pages": pages_count})


def _lines(doc, ignore_ws: bool) -> list[list[str]]:
    pages = []
    for page in doc:
        lines = [(re.sub(r"\s+", " ", ln).strip() if ignore_ws else ln.rstrip()) for ln in page.get_text().splitlines()]
        pages.append([ln for ln in lines if ln])
    return pages


def compare(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    need_files(files, 2, 2, [".pdf"], limits)
    a, b = open_pdf(files[0][1], limits), open_pdf(files[1][1], limits)
    ignore = o.bool("ignore_whitespace", True)
    la, lb = _lines(a, ignore), _lines(b, ignore)
    scanned_a, scanned_b = not any(la), not any(lb)
    pages, added, removed = [], 0, 0
    for i in range(max(len(la), len(lb))):
        left, right = la[i] if i < len(la) else [], lb[i] if i < len(lb) else []
        changes = []
        for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, left, right, autojunk=False).get_opcodes():
            if tag == "equal":
                continue
            changes.append({"type": {"replace": "changed", "delete": "removed", "insert": "added"}[tag], "before": left[i1:i2][:20], "after": right[j1:j2][:20]})
            added += j2 - j1
            removed += i2 - i1
        if changes:
            pages.append({"page": i + 1, "changes": changes[:200]})
    report = {"pagesA": a.page_count, "pagesB": b.page_count, "pagesWithChanges": len(pages), "linesAdded": added, "linesRemoved": removed,
              "identicalText": not pages, "warnings": (["The first PDF has no text layer (scanned?). Text comparison is not possible."] if scanned_a else [])
              + (["The second PDF has no text layer (scanned?). Text comparison is not possible."] if scanned_b else []), "pages": pages}
    a.close(); b.close()
    return _json(report, "comparison.json")
