"""Document & Office Tools - group 4: format conversion through LibreOffice, RTF / ODT text readers, and the privacy tool.

LibreOffice tools (word-to-rtf, word-to-odt, odt-to-word, rtf-to-word, excel-to-ods, ods-to-excel, powerpoint-to-odp, odp-to-powerpoint):
  input is validated first (ZIP bomb rules, container parts, no macros, no DOCTYPE/ENTITY), references to outside files are removed, then
  `soffice --headless` runs in a throw-away profile with a hard timeout, and the result is validated again before it is returned.
Native readers (rtf-to-txt, odt-to-txt) need no LibreOffice.
remove-office-metadata rewrites the package without author, company, dates, thumbnails and reviewer names."""
from __future__ import annotations

import re
import zipfile
import io

from lxml import etree

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import office_common as oc
from .office_word import Budget, Img, Para, Run, Table, write_txt

FILTERS = {"docx": "MS Word 2007 XML", "xlsx": "Calc MS Excel 2007 XML", "pptx": "Impress MS PowerPoint 2007 XML", "rtf": "Rich Text Format"}
OUT_MIME = {"docx": oc.DOCX_MIME, "xlsx": oc.XLSX_MIME, "pptx": oc.PPTX_MIME, "odt": oc.ODT_MIME, "ods": oc.ODS_MIME, "odp": oc.ODP_MIME, "rtf": oc.RTF_MIME}


def _soffice_convert(files, limits, *, src: str, dst: str, label: str):
    """src / dst are extensions without the dot (docx, odt, rtf, xlsx, ods, pptx, odp)."""
    name, data = fc.need_inputs(files, 1, 1, [f".{src}"], limits, label=label)[0]
    if src == "rtf":
        oc.check_rtf(data)
    else:
        data = oc.strip_external_refs(data, src)
    flt = FILTERS.get(dst)
    out = oc.run_soffice(data, f".{src}", dst, convert_filter=flt, limits=limits)
    if dst == "rtf":
        if not out.lstrip().startswith(b"{\\rtf"):
            raise ToolError("CONVERSION_FAILED", "The document could not be converted.", 422)
    else:
        oc.check_office(out, dst)
    return fc.result(out, f"{oc.stem_of(name)}.{dst}", OUT_MIME[dst], {"from": src, "to": dst, "sizeBefore": len(data), "sizeAfter": len(out)}, limits)


def word_to_rtf(files, extra, options, limits): return _soffice_convert(files, limits, src="docx", dst="rtf", label="Word document")
def word_to_odt(files, extra, options, limits): return _soffice_convert(files, limits, src="docx", dst="odt", label="Word document")
def odt_to_word(files, extra, options, limits): return _soffice_convert(files, limits, src="odt", dst="docx", label="OpenDocument text")
def rtf_to_word(files, extra, options, limits): return _soffice_convert(files, limits, src="rtf", dst="docx", label="RTF document")
def excel_to_ods(files, extra, options, limits): return _soffice_convert(files, limits, src="xlsx", dst="ods", label="Excel workbook")
def ods_to_excel(files, extra, options, limits): return _soffice_convert(files, limits, src="ods", dst="xlsx", label="OpenDocument spreadsheet")
def powerpoint_to_odp(files, extra, options, limits): return _soffice_convert(files, limits, src="pptx", dst="odp", label="PowerPoint presentation")
def odp_to_powerpoint(files, extra, options, limits): return _soffice_convert(files, limits, src="odp", dst="pptx", label="OpenDocument presentation")


# ---------------------------------------------------------------------------------------------------------------- rtf-to-txt
_RTF_TOKEN = re.compile(r"\\([a-zA-Z]+)(-?\d+)? ?|\\'([0-9a-fA-F]{2})|\\([^a-zA-Z])|([{}])|([^\\{}]+)", re.S)
_RTF_SKIP = {"fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "header", "headerl", "headerr", "headerf", "footer", "footerl", "footerr", "footerf", "private",
             "themedata", "datastore", "latentstyles", "listtable", "listoverridetable", "rsidtbl", "generator", "xmlnstbl", "fldinst", "filetbl", "revtbl", "pgptbl",
             "colorschememapping", "falt", "panose", "bkmkstart", "bkmkend", "shpinst", "nonshppict", "blipuid", "mmathPr", "wgrffmtfilter", "userprops", "xmlopen"}
_RTF_CHARS = {"par": "\n", "line": "\n", "sect": "\n\n", "page": "\n\n", "tab": "\t", "cell": "\t", "row": "\n", "emspace": " ", "enspace": " ", "qmspace": " ",
              "lquote": "\u2018", "rquote": "\u2019", "ldblquote": "\u201c", "rdblquote": "\u201d", "endash": "\u2013", "emdash": "\u2014", "bullet": "\u2022", "zwj": "\u200d", "zwnj": "\u200c"}
_CODEPAGES = {437: "cp437", 850: "cp850", 874: "cp874", 932: "cp932", 936: "gbk", 949: "cp949", 950: "cp950", 1250: "cp1250", 1251: "cp1251", 1252: "cp1252", 1253: "cp1253",
              1254: "cp1254", 1255: "cp1255", 1256: "cp1256", 1257: "cp1257", 1258: "cp1258", 10000: "mac_roman", 65001: "utf-8"}
MAX_RTF_TEXT_INPUT = 30 * 1024 * 1024


def rtf_text(data: bytes) -> str:
    text = data.decode("latin-1")
    codec = "cp1252"
    out: list[str] = []
    pending = bytearray()
    stack: list[tuple[bool, int]] = []
    skip, uc, skip_chars = False, 1, 0

    def flush() -> None:
        if pending:
            out.append(pending.decode(codec, "replace"))
            pending.clear()

    for m in _RTF_TOKEN.finditer(text):
        word, num, hexa, sym, brace, plain = m.groups()
        if brace == "{":
            stack.append((skip, uc))
            if len(stack) > 500:
                raise ToolError("DOCUMENT_TOO_LARGE", "This RTF file is nested too deeply.", 422)
        elif brace == "}":
            flush()
            if stack:
                skip, uc = stack.pop()
        elif word:
            if word == "ansicpg" and num:
                codec = _CODEPAGES.get(int(num), codec)
            elif word == "uc" and num:
                uc = max(0, min(int(num), 8))
            elif word in _RTF_SKIP:
                skip = True
            elif word == "u" and num is not None and not skip:
                flush()
                n = int(num)
                out.append(chr(n + 65536 if n < 0 else n) if 0 <= (n + 65536 if n < 0 else n) <= 0x10FFFF and not 0xD800 <= (n + 65536 if n < 0 else n) <= 0xDFFF else "\ufffd")
                skip_chars = uc
            elif word in _RTF_CHARS and not skip:
                flush()
                out.append(_RTF_CHARS[word])
        elif hexa:
            if skip_chars:
                skip_chars -= 1
            elif not skip:
                pending.append(int(hexa, 16))
        elif sym:
            if sym == "*":
                skip = True
            elif sym in "\\{}" and not skip:
                flush()
                out.append(sym)
            elif sym == "~" and not skip:
                flush()
                out.append("\u00a0")
            elif sym == "_" and not skip:
                flush()
                out.append("\u2011")
            elif sym in "\r\n" and not skip:
                flush()
                out.append("\n")
        elif plain and not skip:
            flush()
            if skip_chars:
                cut = min(skip_chars, len(plain))
                plain, skip_chars = plain[cut:], skip_chars - cut
            out.append(plain.replace("\r", "").replace("\n", ""))
    flush()
    s = "".join(out)
    s = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", s)
    return re.sub(r"\n{3,}", "\n\n", s).strip("\n") + "\n"


def rtf_to_txt(files, extra, options, limits):
    name, data = fc.need_inputs(files, 1, 1, [".rtf"], limits)[0]
    oc.check_rtf(data)
    if len(data) > MAX_RTF_TEXT_INPUT:
        raise ToolError("FILE_TOO_LARGE", "This RTF file is too large to read as text here (limit 30 MB).", 413)
    text = rtf_text(data)
    if not text.strip():
        raise ToolError("EMPTY_TEXT", "No text was found in this RTF file.", 422)
    return fc.text_result(text, f"{oc.stem_of(name)}.txt", limits, {"characters": len(text), "words": len(text.split())})


# ---------------------------------------------------------------------------------------------------------------- odt-to-txt
_NS = {"text": "urn:oasis:names:tc:opendocument:xmlns:text:1.0", "table": "urn:oasis:names:tc:opendocument:xmlns:table:1.0", "office": "urn:oasis:names:tc:opendocument:xmlns:office:1.0"}
_T = "{%s}" % _NS["text"]
_TB = "{%s}" % _NS["table"]


def _odf_runs(el, out: list[Run], depth: int = 0) -> None:
    if depth > 60:
        return
    if el.text:
        out.append(Run(oc.xml_text(el.text)))
    for child in el:
        tag = child.tag if isinstance(child.tag, str) else ""
        if tag == _T + "s":
            out.append(Run(" " * min(int(child.get(_T + "c", "1") or 1), 200)))
        elif tag == _T + "tab":
            out.append(Run("\t"))
        elif tag == _T + "line-break":
            out.append(Run(br=True))
        elif tag in (_T + "span", _T + "a"):
            _odf_runs(child, out, depth + 1)
        elif tag in (_T + "note", _T + "note-body"):
            pass
        elif tag.startswith(_T):
            _odf_runs(child, out, depth + 1)
        if child.tail:
            out.append(Run(oc.xml_text(child.tail)))


def read_odt(data: bytes, budget: Budget) -> list:
    zf = oc.open_office_zip(data, "odt")
    try:
        xml = oc.read_member(zf, "content.xml", 100 * 1024 * 1024)
    finally:
        zf.close()
    try:
        root = etree.fromstring(xml, etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False, huge_tree=False))
    except etree.XMLSyntaxError:
        raise ToolError("ODT_INVALID", "This OpenDocument file is damaged or uses features that could not be read.", 422) from None
    body = root.find(".//office:body/office:text", _NS)
    blocks: list = []
    if body is None:
        return blocks

    def walk(parent, level: int, ordered: bool, in_list: bool, depth: int) -> None:
        if depth > 60:
            return
        for el in parent:
            tag = el.tag if isinstance(el.tag, str) else ""
            if tag == _T + "h":
                runs: list[Run] = []
                _odf_runs(el, runs)
                n = min(6, max(1, int(el.get(_T + "outline-level", "1") or 1)))
                blocks.append(Para(runs, f"h{n}"))
                budget.block(sum(len(r.text) for r in runs))
            elif tag == _T + "p":
                runs = []
                _odf_runs(el, runs)
                blocks.append(Para(runs, "li" if in_list else "p", level, ordered))
                budget.block(sum(len(r.text) for r in runs))
            elif tag == _T + "list":
                walk_items(el, level, depth + 1)
            elif tag == _TB + "table":
                rows = []
                for tr in el.iter(_TB + "table-row"):
                    cells = []
                    for tc in tr.findall(_TB + "table-cell"):
                        runs = []
                        for k, p in enumerate(tc.iter(_T + "p")):
                            if k:
                                runs.append(Run(br=True))
                            _odf_runs(p, runs)
                        cells.append(runs)
                    if cells:
                        rows.append(cells[:200])
                    if len(rows) > 20000:
                        raise ToolError("DOCUMENT_TOO_LARGE", "This document has too many table rows.", 413)
                if rows:
                    blocks.append(Table(rows))
                    budget.block(sum(len(r.text) for row in rows for c in row for r in c))
            elif tag in (_T + "section", _T + "index-body", _T + "table-of-content", _T + "alphabetical-index"):
                walk(el, level, ordered, in_list, depth + 1)

    def walk_items(lst, level: int, depth: int) -> None:
        for item in lst.findall(_T + "list-item"):
            for sub in item:
                if sub.tag == _T + "list":
                    walk_items(sub, level + 1, depth + 1)
                else:
                    holder = etree.Element("holder")
                    holder.append(sub)
                    walk(holder, min(level, 8), False, True, depth + 1)

    walk(body, 0, False, False, 0)
    return blocks


def odt_to_txt(files, extra, options, limits):
    o = Opts(options)
    name, data = fc.need_inputs(files, 1, 1, [".odt"], limits)[0]
    budget = Budget()
    blocks = read_odt(data, budget)
    text = write_txt(blocks, tables=True, blank_lines=o.bool("blankLines", True))
    if not text.strip():
        raise ToolError("EMPTY_TEXT", "No text was found in this OpenDocument file.", 422)
    return fc.text_result(text, f"{oc.stem_of(name)}.txt", limits, {"characters": len(text), "words": len(text.split())})


# ---------------------------------------------------------------------------------------------------------------- remove-office-metadata
CORE_MIN = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">{title}</cp:coreProperties>')
APP_MIN = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"/>'
CUSTOM_MIN = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" '
              'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"/>')
META_MIN = ('<?xml version="1.0" encoding="UTF-8"?>\n<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.3">'
            '<office:meta>{title}</office:meta></office:document-meta>')
_FIELDS = (("creator", "author"), ("lastModifiedBy", "last editor"), ("Company", "company"), ("Manager", "manager"), ("title", "title"), ("subject", "subject"),
           ("keywords", "keywords"), ("description", "comments"), ("Template", "template"), ("Application", "application"))
_AUTHOR_ATTR = re.compile(rb'(\bw:author|\bw:initials)="[^"]*"')
_XLSX_ABSPATH = re.compile(rb"<mc:AlternateContent[^>]*>\s*<mc:Choice[^>]*>\s*<x15ac:absPath[^>]*/>\s*</mc:Choice>\s*</mc:AlternateContent>", re.S)
_ODF_CREATOR = re.compile(rb"<dc:creator>[^<]*</dc:creator>")
_PRESENT = re.compile(r"<(?:dc:|cp:|dcterms:)?(creator|lastModifiedBy|Company|Manager|title|subject|keywords|description|Template|Application|initial-creator|creation-date|date)\b[^>]*>([^<]+)<")


def _kind_of(name: str) -> str:
    ext = fc.ext_of(name)
    kind = ext.lstrip(".")
    if kind not in ("docx", "xlsx", "pptx", "odt", "ods", "odp"):
        raise ToolError("UNSUPPORTED_TYPE", f"Unsupported file type '{ext or 'unknown'}'.", 415)
    return kind


def _clean_one(name: str, data: bytes, keep_title: bool, anonymize: bool) -> tuple[bytes, list[str]]:
    kind = _kind_of(name)
    zf = oc.open_office_zip(data, kind)
    cleared: list[str] = []
    out = io.BytesIO()
    odf = kind in oc.ODF_MIME
    try:
        title = ""
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as dst:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                n = info.filename
                low = n.lower()
                if odf and low.startswith("thumbnails/"):
                    cleared.append("thumbnail")
                    continue
                if not odf and low.startswith("docprops/thumbnail"):
                    cleared.append("thumbnail")
                    continue
                blob = zf.read(n)
                if (odf and low == "meta.xml") or (not odf and low in ("docprops/core.xml", "docprops/app.xml", "docprops/custom.xml")):
                    text = blob.decode("utf-8", "replace")
                    for tag, label in _FIELDS:
                        if re.search(rf"<(?:\w+:)?{tag}\b[^>]*>[^<]+<", text) and label not in cleared:
                            cleared.append(label)
                    if re.search(r"<(?:\w+:)?(?:initial-creator|creation-date|created|modified|date)\b[^>]*>[^<]+<", text):
                        cleared.append("dates")
                    if "custom.xml" in low and "<property" in text.lower():
                        cleared.append("custom properties")
                    m = re.search(r"<(?:dc:)?title[^>]*>([^<]+)<", text)
                    title = oc.esc(m.group(1)) if (m and keep_title) else ""
                    t_xml = f"<dc:title>{title}</dc:title>" if title else ""
                    if odf:
                        blob = META_MIN.format(title=t_xml).encode()
                    elif low.endswith("core.xml"):
                        blob = CORE_MIN.format(title=t_xml).encode()
                    elif low.endswith("app.xml"):
                        blob = APP_MIN.encode()
                    else:
                        blob = CUSTOM_MIN.encode()
                elif low == "_rels/.rels" and not odf:
                    blob = re.sub(rb"<Relationship\b[^>]*thumbnail[^>]*/>", b"", blob)
                elif low == "meta-inf/manifest.xml" and odf:
                    blob = re.sub(rb"<manifest:file-entry\b[^>]*Thumbnails/[^>]*/>", b"", blob)
                elif anonymize and (low.endswith(".xml")) and (low.startswith(("word/", "xl/comments", "xl/threadedcomments", "ppt/comment")) or low == "content.xml"):
                    new = blob
                    if not odf:
                        new = _AUTHOR_ATTR.sub(lambda m: m.group(1) + b'="Author"', new)
                        if low.startswith("xl/comments"):
                            new = re.sub(rb"<author>[^<]*</author>", b"<author>Author</author>", new)
                    else:
                        new = _ODF_CREATOR.sub(b"<dc:creator>Author</dc:creator>", new)
                    if new != blob:
                        cleared.append("reviewer names")
                    blob = new
                elif anonymize and low in ("ppt/commentauthors.xml", "xl/persons/person.xml"):
                    new = re.sub(rb'(\bname|\binitials|\bdisplayName|\buserId)="[^"]*"', lambda m: m.group(1) + b'="Author"', blob)
                    if new != blob:
                        cleared.append("reviewer names")
                    blob = new
                elif low == "xl/workbook.xml" and not odf:
                    new = _XLSX_ABSPATH.sub(b"", blob)
                    if new != blob:
                        cleared.append("saved file path")
                    blob = new
                zi = zipfile.ZipInfo(n, (1980, 1, 1, 0, 0, 0))
                zi.compress_type = zipfile.ZIP_STORED if n == "mimetype" else zipfile.ZIP_DEFLATED
                dst.writestr(zi, blob)
    finally:
        zf.close()
    cleaned = out.getvalue()
    oc.check_office(cleaned, kind)
    seen: list[str] = []
    for c in cleared:
        if c not in seen:
            seen.append(c)
    return cleaned, seen


def remove_office_metadata(files, extra, options, limits):
    o = Opts(options)
    items = fc.need_inputs(files, 1, 10, [".docx", ".xlsx", ".pptx", ".odt", ".ods", ".odp"], limits, label="Office file")
    keep_title = o.bool("keepTitle", False)
    anonymize = o.bool("anonymizeReviewers", True)
    results, used, all_cleared = [], set(), []
    for name, data in items:
        cleaned, cleared = _clean_one(name, data, keep_title, anonymize)
        ext = fc.ext_of(name)
        out_name = fc.unique_name(f"{oc.stem_of(name)}-clean{ext}", used)
        results.append((out_name, cleaned, ext))
        all_cleared.extend(c for c in cleared if c not in all_cleared)
    meta = {"files": len(results), "cleared": ", ".join(all_cleared) if all_cleared else "nothing to remove"}
    if len(results) == 1:
        n, d, ext = results[0]
        return fc.result(d, n, OUT_MIME[ext.lstrip(".")], meta, limits)
    return fc.result(fc.build_zip([fc.Member(n, d) for n, d, _ in results]), "clean-documents.zip", "application/zip", {**meta, "preview": [n for n, _, _ in results]}, limits)
