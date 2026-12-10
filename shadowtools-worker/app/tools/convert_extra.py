"""Additional PDF <-> format conversions (WebP, TIFF, SVG, HTML, TXT, CSV, Markdown, JSON, PDF/A)."""
from __future__ import annotations

import csv
import html
import io
import json
import os
import subprocess
import tempfile

import pymupdf
from PIL import Image, ImageOps

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import need_files, pdf_in, pdf_result, stem, zip_result

MAX_PIXELS = 60_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def _render_page_pil(page: pymupdf.Page, dpi: int) -> Image.Image:
    pix = page.get_pixmap(dpi=dpi)
    if pix.width * pix.height > MAX_PIXELS:
        raise ToolError("IMAGE_TOO_LARGE", "Rendered page exceeds maximum pixel limit.", 413)
    mode = "RGBA" if pix.alpha else "RGB"
    return Image.frombytes(mode, (pix.width, pix.height), pix.samples)


def _pdf_to_raster(files, options, limits: Limits, fmt: str, ext: str, mime: str) -> Result:
    o = Opts(options)
    dpi = o.int("dpi", 150, 72, limits.max_dpi) or 150
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    base = stem(files[0][0])
    if fmt == "TIFF" and len(pages) > 1 and o.bool("multipage", True):
        imgs = [_render_page_pil(doc[pno], dpi).convert("RGB") for pno in pages]
        doc.close()
        buf = io.BytesIO()
        imgs[0].save(buf, format="TIFF", save_all=True, append_images=imgs[1:], compression="tiff_deflate")
        return Result(buf.getvalue(), f"{base}.tiff", mime, {"pages": len(pages)})
    if fmt == "GIF" and len(pages) > 1 and o.bool("animated", False):
        imgs = [_render_page_pil(doc[pno], dpi).convert("RGB") for pno in pages]
        doc.close()
        buf = io.BytesIO()
        imgs[0].save(buf, format="GIF", save_all=True, append_images=imgs[1:], duration=1000, loop=0)
        return Result(buf.getvalue(), f"{base}.gif", mime, {"pages": len(pages)})
    entries: list[tuple[str, bytes]] = []
    for pno in pages:
        img = _render_page_pil(doc[pno], dpi)
        if fmt in ("BMP", "GIF"):
            img = img.convert("RGB")
        buf = io.BytesIO()
        save_kw = {"quality": o.int("quality", 85, 10, 100) or 85} if fmt == "WEBP" else {}
        img.save(buf, format=fmt, **save_kw)
        entries.append((f"{base}_page_{pno + 1}.{ext}", buf.getvalue()))
    doc.close()
    if len(entries) == 1:
        return Result(entries[0][1], entries[0][0], mime, {"pages": 1})
    return zip_result(entries, f"{base}_{ext}.zip", limits)


def pdf_to_webp(files, extra, options, limits): return _pdf_to_raster(files, options, limits, "WEBP", "webp", "image/webp")


def pdf_to_html(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    parts = [f'<section data-page="{pno + 1}">{doc[pno].get_text("html")}</section>' for pno in pages]
    doc.close()
    body = "\n".join(parts)
    doc_html = f"<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>{html.escape(stem(files[0][0]))}</title></head><body>{body}</body></html>"
    return Result(doc_html.encode("utf-8"), f"{stem(files[0][0])}.html", "text/html; charset=utf-8", {"pages": len(pages)})


def pdf_to_txt(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    txt = "\n\n".join(doc[pno].get_text("text") for pno in pages)
    doc.close()
    return Result(txt.encode("utf-8"), f"{stem(files[0][0])}.txt", "text/plain; charset=utf-8", {"pages": len(pages)})


def pdf_to_csv(files, extra, options, limits: Limits) -> Result:
    import pdfplumber
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    doc.close()
    base = stem(files[0][0])
    entries: list[tuple[str, bytes]] = []
    with pdfplumber.open(io.BytesIO(files[0][1])) as pdf:
        for pno in pages:
            tables = pdf.pages[pno].extract_tables() or []
            for ti, table in enumerate(tables, 1):
                sbuf = io.StringIO()
                writer = csv.writer(sbuf)
                for row in table:
                    writer.writerow(["" if c is None else str(c) for c in row])
                entries.append((f"{base}_p{pno + 1}_t{ti}.csv", sbuf.getvalue().encode("utf-8")))
    if not entries:
        raise ToolError("NO_TABLES_FOUND", "No structured tables were found in the selected pages.")
    if len(entries) == 1:
        return Result(entries[0][1], entries[0][0], "text/csv; charset=utf-8", {"tables": 1})
    return zip_result(entries, f"{base}_tables.zip", limits)


def pdf_to_markdown(files, extra, options, limits: Limits) -> Result:
    import pymupdf4llm
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    md = pymupdf4llm.to_markdown(doc, pages=pages)
    doc.close()
    return Result(md.encode("utf-8"), f"{stem(files[0][0])}.md", "text/markdown; charset=utf-8", {"pages": len(pages)})


def pdf_to_json(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    payload = {
        "page_count": doc.page_count,
        "metadata": doc.metadata or {},
        "pages": [
            {
                "page": pno + 1,
                "width": round(doc[pno].rect.width, 2),
                "height": round(doc[pno].rect.height, 2),
                "text": doc[pno].get_text("text"),
                "links": [l.get("uri") for l in doc[pno].get_links() if l.get("uri")],
            }
            for pno in pages
        ],
    }
    doc.close()
    return Result(json.dumps(payload, indent=2, ensure_ascii=False).encode("utf-8"), f"{stem(files[0][0])}.json", "application/json", {"pages": len(pages)})


def ghostscript_path() -> str | None:
    """`gs` on Linux/macOS; the Windows installer ships `gswin64c` / `gswin32c` instead."""
    import shutil
    return shutil.which("gs") or shutil.which("gswin64c") or shutil.which("gswin32c")


def srgb_icc_path(exe: str) -> str | None:
    """The sRGB profile that ships with Ghostscript (Linux packages and the Windows installer)."""
    import glob
    exe_dir = os.path.dirname(os.path.realpath(exe))
    patterns = [
        "/usr/share/ghostscript/*/iccprofiles/srgb.icc",
        "/usr/local/share/ghostscript/*/iccprofiles/srgb.icc",
        "/opt/homebrew/share/ghostscript/*/iccprofiles/srgb.icc",
        os.path.join(exe_dir, "..", "iccprofiles", "srgb.icc"),
        os.path.join(exe_dir, "..", "share", "ghostscript", "*", "iccprofiles", "srgb.icc"),
    ]
    for pattern in patterns:
        hits = sorted(glob.glob(pattern))
        if hits:
            return os.path.abspath(hits[-1])
    return None


def _ps_string(value: str) -> str:
    return "(" + value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)") + ")"


def _pdfa_def(icc: str) -> str:
    """PostScript prologue that adds the sRGB OutputIntent every PDF/A file must carry (Ghostscript's PDFA_def.ps, trimmed)."""
    return f"""%!
/ICCProfile {_ps_string(icc.replace(os.sep, "/"))} def
[/_objdef {{icc_PDFA}} /type /stream /OBJ pdfmark
[{{icc_PDFA}} << /N 3 >> /PUT pdfmark
[{{icc_PDFA}} ICCProfile (r) file /PUT pdfmark
[/_objdef {{OutputIntent_PDFA}} /type /dict /OBJ pdfmark
[{{OutputIntent_PDFA}} <<
  /Type /OutputIntent
  /S /GTS_PDFA1
  /DestOutputProfile {{icc_PDFA}}
  /OutputConditionIdentifier (sRGB IEC61966-2.1)
  /Info (sRGB IEC61966-2.1)
>> /PUT pdfmark
[{{Catalog}} << /OutputIntents [ {{OutputIntent_PDFA}} ] >> /PUT pdfmark
"""


def pdf_to_pdfa(files, extra, options, limits: Limits) -> Result:
    """PDF/A-2b via Ghostscript: fonts embedded, colours converted to sRGB, the sRGB OutputIntent and the PDF/A XMP id added.
    The pages are meant to look the same: PDF/A changes how the file is stored for long-term archiving, not its content."""
    doc = pdf_in(files, limits)
    doc.close()
    exe = ghostscript_path()
    if not exe:
        raise ToolError("CONVERTER_UNAVAILABLE", "Ghostscript is not installed on this server.", 503)
    icc = srgb_icc_path(exe)
    if not icc:
        raise ToolError("CONVERTER_UNAVAILABLE", "The sRGB colour profile needed for PDF/A is missing on this server.", 503)
    with tempfile.TemporaryDirectory(prefix="st_pdfa_") as tmp:
        src = os.path.join(tmp, "in.pdf")
        dst = os.path.join(tmp, "out_pdfa.pdf")
        definition = os.path.join(tmp, "pdfa_def.ps")
        with open(src, "wb") as fh:
            fh.write(files[0][1])
        with open(definition, "w", encoding="ascii") as fh:
            fh.write(_pdfa_def(icc))
        cmd = [
            exe, "-dPDFA=2", "-dBATCH", "-dNOPAUSE", "-dNOOUTERSAVE", "-dQUIET",
            "-sColorConversionStrategy=RGB", "-sDEVICE=pdfwrite",
            "-dPDFACompatibilityPolicy=1", f"--permit-file-read={icc}",
            f"-sOutputFile={dst}", definition, src,
        ]
        try:
            subprocess.run(cmd, cwd=tmp, timeout=90, check=True, capture_output=True)
        except FileNotFoundError:
            raise ToolError("CONVERTER_UNAVAILABLE", "Ghostscript is not installed on this server.", 503) from None
        except subprocess.TimeoutExpired:
            raise ToolError("CONVERSION_FAILED", "Converting this PDF to PDF/A took too long.", 422) from None
        except subprocess.CalledProcessError:
            raise ToolError("CONVERSION_FAILED", "Could not convert this PDF to PDF/A.", 422) from None
        with open(dst, "rb") as fh:
            out = fh.read()
    check = open_pdf(out, limits)
    try:
        intents = check.xref_get_key(check.pdf_catalog(), "OutputIntents")
        unembedded = sorted({f[3] for page in check for f in page.get_fonts() if f[1] in ("", "n/a")})
    finally:
        check.close()
    # never hand back a file that claims PDF/A but is missing what PDF/A requires
    if intents[0] == "null":
        raise ToolError("CONVERSION_FAILED", "Could not add the colour profile PDF/A requires.", 422)
    if unembedded:
        raise ToolError("CONVERSION_FAILED", "Some fonts in this PDF could not be embedded, so it cannot be made PDF/A.", 422)
    return pdf_result(out, f"{stem(files[0][0])}_pdfa.pdf", limits, {
        "conformance": "PDF/A-2b",
        "colorProfile": "sRGB",
        "fonts": "All embedded",
        "note": "PDF/A changes how the file is stored for long-term archiving, so the pages look the same as before. "
                "Fonts are now embedded and an sRGB colour profile and the PDF/A mark were added.",
    })


def _images_to_pdf(files, options, limits: Limits, accept: list[str]) -> Result:
    if any(ext in (".heic", ".heif") for ext in accept):
        import pillow_heif
        pillow_heif.register_heif_opener()
    need_files(files, 1, 50, accept, limits)
    o = Opts(options)
    page_size = o.str("page_size", "A4", choices=("A4", "Letter", "fit"))
    sizes = {"A4": (595.28, 841.89), "Letter": (612.0, 792.0)}
    doc = pymupdf.open()
    for _, data in files:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
        if im.width * im.height > MAX_PIXELS:
            raise ToolError("IMAGE_TOO_LARGE", "Image exceeds maximum pixel limit.", 413)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=92)
        w, h = sizes[page_size] if page_size in sizes else (im.width * 72 / 96, im.height * 72 / 96)
        page = doc.new_page(width=w, height=h)
        page.insert_image(pymupdf.Rect(0, 0, w, h), stream=buf.getvalue(), keep_proportion=True)
    out = doc.tobytes(deflate=True)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}.pdf", limits, {"images": len(files)})


def webp_to_pdf(files, extra, options, limits): return _images_to_pdf(files, options, limits, [".webp"])
def tiff_to_pdf(files, extra, options, limits): return _images_to_pdf(files, options, limits, [".tiff", ".tif"])


def svg_to_pdf(files, extra, options, limits: Limits) -> Result:
    from .dev_common import parse_xml
    need_files(files, 1, 1, [".svg"], limits)
    try:
        text = files[0][1].decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ToolError("INVALID_FILE", "This SVG is not valid UTF-8 text.", 422) from None
    root = parse_xml(text)  # refuses DOCTYPE / ENTITY / external references before any renderer sees the file
    if not str(root.tag).lower().endswith("svg"):
        raise ToolError("INVALID_FILE", "This file is not an SVG image.", 422)
    try:
        import cairosvg
        out = cairosvg.svg2pdf(bytestring=files[0][1])
    except (ImportError, OSError):  # no libcairo on this host: PyMuPDF has its own SVG renderer
        try:
            with pymupdf.open(stream=files[0][1], filetype="svg") as svg:
                out = svg.convert_to_pdf()
        except Exception:
            raise ToolError("PROCESSING_FAILED", "This SVG could not be rendered.", 422) from None
    open_pdf(out, limits).close()
    return pdf_result(out, f"{stem(files[0][0])}.pdf", limits)


def _html_story_to_pdf(body_html: str, filename: str, limits: Limits) -> Result:
    story = pymupdf.Story(html=f"<html><body>{body_html}</body></html>")
    writer_buf = io.BytesIO()
    writer = pymupdf.DocumentWriter(writer_buf)
    rect = pymupdf.Rect(36, 36, 559, 806)
    more = True
    pages = 0
    while more and pages < limits.max_pages:
        dev = writer.begin_page(pymupdf.Rect(0, 0, 595, 842))
        more, _ = story.place(rect)
        story.draw(dev, None)
        writer.end_page()
        pages += 1
    writer.close()
    return pdf_result(writer_buf.getvalue(), filename, limits, {"pages": pages})


def markdown_to_pdf(files, extra, options, limits: Limits) -> Result:
    from markdown_it import MarkdownIt

    o = Opts(options)
    if files:
        need_files(files, 1, 1, [".md", ".markdown", ".txt"], limits)
        raw = files[0][1].decode("utf-8", errors="replace")
        name = f"{stem(files[0][0])}.pdf"
    else:
        raw = o.str("markdown", required=True, max_len=200_000)
        name = "markdown.pdf"
    # raw HTML inside the Markdown is escaped, never passed through
    rendered = MarkdownIt("commonmark", {"html": False}).enable("table").enable("strikethrough").render(raw)
    return _html_story_to_pdf(rendered, name, limits)


