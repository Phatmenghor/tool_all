"""Document & Office Tools - group 3: PowerPoint (6 tools).

powerpoint-to-txt, powerpoint-to-images, images-to-powerpoint, extract-images-from-powerpoint, merge-powerpoint-presentations, powerpoint-inspector.
(powerpoint-to-odp / odp-to-powerpoint live in office_convert: they need LibreOffice.)

Decks are opened only after the OOXML ZIP checks (entry count, size, ratio, zip-slip, macros, DOCTYPE/ENTITY). Pictures are re-verified with Pillow
before they are used. Merging rebuilds slides from text, tables and pictures: themes, animations, transitions and charts are not carried over."""
from __future__ import annotations

import io
import re

from PIL import Image
from pptx import Presentation
from pptx.util import Emu, Inches, Pt

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import office_common as oc
from . import office_word as ow

MAX_SLIDES = 500
MAX_DECKS = 20
MAX_IMAGES = 200
MAX_RENDER_PIXELS = 40_000_000
_NS_A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"


def _one(files, limits):
    return fc.need_inputs(files, 1, 1, [".pptx"], limits, label="PowerPoint presentation")[0]


def _open(data: bytes) -> Presentation:
    oc.check_office(data, "pptx")
    try:
        prs = Presentation(io.BytesIO(data))
    except Exception:
        raise ToolError("PPTX_INVALID", "This PowerPoint file is damaged or uses features that could not be read.", 422) from None
    if len(prs.slides) > MAX_SLIDES:
        raise ToolError("TOO_MANY_SLIDES", f"This presentation has more than {MAX_SLIDES} slides.", 413)
    return prs


def _shapes(shapes):
    for sh in shapes:
        yield sh
        if sh.shape_type == 6:  # group
            try:
                yield from _shapes(sh.shapes)
            except Exception:
                continue


def _para_text(p) -> str:
    return oc.xml_text("".join(r.text or "" for r in p.runs) if p.runs else (p.text or "")).strip()


def _slide_texts(slide, include_tables: bool = True) -> tuple[str, list[str], list[list[list[str]]]]:
    """(title, text paragraphs, tables) of one slide, in reading order."""
    title, texts, tables = "", [], []
    try:
        if slide.shapes.title is not None:
            title = oc.xml_text(slide.shapes.title.text_frame.text).strip()
    except Exception:
        pass
    for sh in _shapes(slide.shapes):
        try:
            if sh.has_text_frame:
                if slide.shapes.title is not None and sh.shape_id == slide.shapes.title.shape_id:
                    continue
                for p in sh.text_frame.paragraphs:
                    t = _para_text(p)
                    if t:
                        texts.append(("  " * min(p.level, 4)) + t)
            elif include_tables and getattr(sh, "has_table", False) and sh.has_table:
                tables.append([[oc.xml_text(c.text).strip().replace("\n", " ") for c in row.cells] for row in sh.table.rows])
        except Exception:
            continue
    return title, texts, tables


def _notes(slide) -> str:
    try:
        if slide.has_notes_slide:
            return oc.xml_text(slide.notes_slide.notes_text_frame.text).strip()
    except Exception:
        pass
    return ""


# ---------------------------------------------------------------------------------------------------------------- powerpoint-to-txt
def powerpoint_to_txt(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits)
    prs = _open(data)
    with_notes, with_tables, numbers = o.bool("includeNotes", True), o.bool("includeTables", True), o.bool("slideHeadings", True)
    out, words = [], 0
    for n, slide in enumerate(prs.slides, 1):
        title, texts, tables = _slide_texts(slide, with_tables)
        block = []
        if numbers:
            block.append(f"--- Slide {n}" + (f": {title}" if title else "") + " ---")
        elif title:
            block.append(title)
        block += texts
        for tb in tables:
            block += [" | ".join(r) for r in tb]
        if with_notes:
            nt = _notes(slide)
            if nt:
                block += ["", "Notes: " + nt.replace("\n", "\n       ")]
        text = "\n".join(block).strip()
        if text:
            words += len(text.split())
            out.append(text)
    if not out:
        raise ToolError("NO_TEXT", "No text was found in this presentation.", 422)
    return fc.text_result("\n\n".join(out) + "\n", f"{oc.stem_of(name)}.txt", limits, {"slides": len(prs.slides), "words": words})


# ---------------------------------------------------------------------------------------------------------------- powerpoint-to-images
def powerpoint_to_images(files, extra, options, limits):
    import pymupdf
    o = Opts(options)
    name, data = _one(files, limits)
    prs = _open(data)
    fmt = o.str("format", "png", choices=("png", "jpg"))
    dpi = o.int("dpi", 110, 50, 200)
    first = o.int("firstSlide", 1, 1, MAX_SLIDES)
    last = o.int("lastSlide", 0, 0, MAX_SLIDES)
    total = len(prs.slides)
    last = min(last or total, total)
    if first > last:
        raise ToolError("BAD_RANGE", f"This presentation has {total} slides; the first slide must not come after the last.", 422)
    if last - first + 1 > 100:
        raise ToolError("TOO_MANY_SLIDES", "Convert at most 100 slides at a time. Use the first / last slide options for the rest.", 413)
    clean = oc.strip_external_refs(data, "pptx")
    pdf = oc.run_soffice(clean, ".pptx", "pdf", limits=limits)
    members, used = [], set()
    try:
        doc = pymupdf.open(stream=pdf, filetype="pdf")
    except Exception:
        raise ToolError("CONVERSION_FAILED", "The slides could not be drawn.", 422) from None
    try:
        for i in range(first - 1, min(last, doc.page_count)):
            page = doc[i]
            w, h = page.rect.width * dpi / 72, page.rect.height * dpi / 72
            if w * h > MAX_RENDER_PIXELS:
                raise ToolError("IMAGE_TOO_LARGE", "These slides are too large to draw at this resolution. Lower the DPI.", 413)
            pix = page.get_pixmap(matrix=pymupdf.Matrix(dpi / 72, dpi / 72), alpha=False)
            blob = pix.tobytes("png") if fmt == "png" else pix.tobytes("jpeg", jpg_quality=88)
            members.append(fc.Member(fc.unique_name(f"slide-{i + 1:03d}.{fmt}", used), blob))
    finally:
        doc.close()
    if not members:
        raise ToolError("CONVERSION_FAILED", "No slides could be drawn.", 422)
    meta = {"slides": len(members), "dpi": dpi, "format": fmt, "preview": [m.name for m in members[:12]]}
    return fc.result(fc.build_zip(members), f"{oc.stem_of(name)}-slides.zip", "application/zip", meta, limits)


# ---------------------------------------------------------------------------------------------------------------- images-to-powerpoint
def images_to_powerpoint(files, extra, options, limits):
    o = Opts(options)
    items = fc.need_inputs(files, 1, MAX_IMAGES, [".png", ".jpg", ".jpeg", ".gif", ".bmp", ".tif", ".tiff", ".webp"], limits, label="image")
    ratio = o.str("slideSize", "16:9", choices=("16:9", "4:3"))
    fit = o.str("fit", "contain", choices=("contain", "cover"))
    prs = Presentation()
    prs.slide_width, prs.slide_height = (Inches(13.333), Inches(7.5)) if ratio == "16:9" else (Inches(10), Inches(7.5))
    sw, sh = prs.slide_width, prs.slide_height
    blank = prs.slide_layouts[6]
    used, skipped = 0, []
    budget = ow.Budget()
    for name, blob in items:
        cleaned = ow.clean_image(blob)
        if cleaned is None or not budget.image(len(blob)):
            skipped.append(fc.ascii_name(name))
            continue
        img, _, w, h = cleaned
        slide = prs.slides.add_slide(blank)
        scale = min(sw / w, sh / h) if fit == "contain" else max(sw / w, sh / h)
        dw, dh = int(w * scale), int(h * scale)
        left, top = (sw - dw) // 2, (sh - dh) // 2
        pic = slide.shapes.add_picture(io.BytesIO(img), left, top, dw, dh)
        if fit == "cover":
            ow_, oh_ = max(0, dw - sw), max(0, dh - sh)
            pic.crop_left = pic.crop_right = (ow_ / 2 / dw) if dw else 0
            pic.crop_top = pic.crop_bottom = (oh_ / 2 / dh) if dh else 0
            pic.left, pic.top, pic.width, pic.height = 0, 0, min(dw, sw), min(dh, sh)
        used += 1
    if not used:
        raise ToolError("NO_VALID_IMAGES", "None of these files could be read as pictures.", 422)
    prs.core_properties.author = ""
    prs.core_properties.last_modified_by = ""
    buf = io.BytesIO()
    prs.save(buf)
    meta = {"slides": used, "slideSize": ratio, **({"skipped": skipped[:20]} if skipped else {})}
    return fc.result(buf.getvalue(), "images.pptx", oc.PPTX_MIME, meta, limits)


# ---------------------------------------------------------------------------------------------------------------- extract-images-from-powerpoint
def extract_images_from_powerpoint(files, extra, options, limits):
    name, data = _one(files, limits)
    members, skipped = ow.extract_media(data, "pptx", "ppt/media/", options, limits, "PowerPoint presentation")
    meta = {"files": len(members), "bytes": sum(len(m.data or b"") for m in members), **({"skipped": skipped} if skipped else {}),
            "preview": [m.name for m in members[:20]]}
    return fc.result(fc.build_zip(members), f"{oc.stem_of(name)}-images.zip", "application/zip", meta, limits)


# ---------------------------------------------------------------------------------------------------------------- merge-powerpoint-presentations
def _copy_slide(src_slide, dst_prs, dst_layout, scale_x: float, scale_y: float, budget: "ow.Budget", with_notes: bool) -> None:
    slide = dst_prs.slides.add_slide(dst_layout)
    for ph in list(slide.placeholders):
        ph._element.getparent().remove(ph._element)
    for sh in _shapes(src_slide.shapes):
        try:
            left, top = int((sh.left or 0) * scale_x), int((sh.top or 0) * scale_y)
            width, height = max(1, int((sh.width or Emu(914400)) * scale_x)), max(1, int((sh.height or Emu(914400)) * scale_y))
            if sh.shape_type == 13:  # picture
                cleaned = ow.clean_image(sh.image.blob)
                if cleaned and budget.image(len(sh.image.blob)):
                    slide.shapes.add_picture(io.BytesIO(cleaned[0]), left, top, width, height)
            elif getattr(sh, "has_table", False) and sh.has_table:
                rows, cols = len(sh.table.rows), len(sh.table.columns)
                if rows and cols and rows * cols <= 5000:
                    gt = slide.shapes.add_table(rows, cols, left, top, width, height).table
                    for r, row in enumerate(sh.table.rows):
                        for c, cell in enumerate(row.cells):
                            gt.cell(r, c).text = oc.xml_text(cell.text)
            elif sh.has_text_frame and sh.text_frame.text.strip():
                tb = slide.shapes.add_textbox(left, top, width, height)
                tf = tb.text_frame
                tf.word_wrap = True
                first = True
                for p in sh.text_frame.paragraphs:
                    t = _para_text(p)
                    if not t and first:
                        continue
                    para = tf.paragraphs[0] if first else tf.add_paragraph()
                    first = False
                    para.level = min(p.level, 8)
                    run = para.add_run()
                    run.text = t
                    try:
                        src_run = p.runs[0] if p.runs else None
                        if src_run is not None and src_run.font.size:
                            run.font.size = src_run.font.size
                        if src_run is not None and src_run.font.bold:
                            run.font.bold = True
                    except Exception:
                        pass
        except ToolError:
            raise
        except Exception:
            continue
    if with_notes:
        nt = _notes(src_slide)
        if nt:
            slide.notes_slide.notes_text_frame.text = nt


def merge_powerpoint_presentations(files, extra, options, limits):
    o = Opts(options)
    items = fc.need_inputs(files, 2, MAX_DECKS, [".pptx"], limits, label="PowerPoint presentation")
    with_notes = o.bool("includeNotes", True)
    ratio = o.str("slideSize", "first", choices=("first", "16:9", "4:3"))
    decks = [_open(d) for _, d in items]
    out = Presentation()
    if ratio == "first":
        out.slide_width, out.slide_height = decks[0].slide_width, decks[0].slide_height
    else:
        out.slide_width, out.slide_height = (Inches(13.333), Inches(7.5)) if ratio == "16:9" else (Inches(10), Inches(7.5))
    layout = out.slide_layouts[6]
    budget, count = ow.Budget(), 0
    for prs in decks:
        sx, sy = out.slide_width / (prs.slide_width or out.slide_width), out.slide_height / (prs.slide_height or out.slide_height)
        for slide in prs.slides:
            _copy_slide(slide, out, layout, sx, sy, budget, with_notes)
            count += 1
            if count > 1000:
                raise ToolError("TOO_MANY_SLIDES", "The merged presentation would have more than 1,000 slides.", 413)
    out.core_properties.author = ""
    out.core_properties.last_modified_by = ""
    buf = io.BytesIO()
    out.save(buf)
    meta = {"presentations": len(decks), "slides": count, **({"skippedPictures": budget.skipped_images} if budget.skipped_images else {})}
    return fc.result(buf.getvalue(), "merged-presentation.pptx", oc.PPTX_MIME, meta, limits)


# ---------------------------------------------------------------------------------------------------------------- powerpoint-inspector
def powerpoint_inspector(files, extra, options, limits):
    name, data = _one(files, limits)
    zf = oc.open_office_zip(data, "pptx")
    try:
        names = [i.filename for i in zf.infolist() if not i.is_dir()]
        rels = b"".join(oc.read_member(zf, n, 4 * 1024 * 1024) for n in names if n.startswith("ppt/slides/_rels/") and n.endswith(".rels"))
        media_bytes = sum(i.file_size for i in zf.infolist() if i.filename.startswith("ppt/media/"))
    finally:
        zf.close()
    prs = _open(data)
    cp = prs.core_properties
    props = {k: (v.isoformat(sep=" ", timespec="seconds") if hasattr(v, "isoformat") else v) for k, v in
             (("title", cp.title), ("author", cp.author), ("lastModifiedBy", cp.last_modified_by), ("created", cp.created), ("modified", cp.modified), ("revision", cp.revision)) if v not in (None, "", 0)}
    slides, words, pictures, tables, notes_n, hidden = [], 0, 0, 0, 0, 0
    for n, slide in enumerate(prs.slides, 1):
        title, texts, tbls = _slide_texts(slide)
        nt = _notes(slide)
        pics = sum(1 for sh in _shapes(slide.shapes) if sh.shape_type == 13)
        is_hidden = slide._element.get("show") == "0"
        w = sum(len(t.split()) for t in texts) + len(title.split())
        words += w
        pictures += pics
        tables += len(tbls)
        notes_n += 1 if nt else 0
        hidden += 1 if is_hidden else 0
        slides.append({"slide": n, "title": title[:100], "words": w, "pictures": pics, "tables": len(tbls), "hasNotes": bool(nt), "hidden": is_hidden})
    report = {
        "file": fc.ascii_name(name), "kind": "PowerPoint presentation (.pptx)", "properties": props,
        "size": {"widthCm": round(prs.slide_width / 360000, 2), "heightCm": round(prs.slide_height / 360000, 2), "shape": "16:9" if abs(prs.slide_width / prs.slide_height - 16 / 9) < 0.02 else ("4:3" if abs(prs.slide_width / prs.slide_height - 4 / 3) < 0.02 else "custom")},
        "content": {"slides": len(slides), "words": words, "pictures": pictures, "tables": tables, "slidesWithNotes": notes_n, "hiddenSlides": hidden, "mediaBytes": media_bytes},
        "slides": slides[:200],
        "safety": {"macros": False, "externalLinks": len(re.findall(rb'TargetMode="External"', rels)), "embeddedObjects": sum(1 for n in names if n.startswith("ppt/embeddings/")),
                   "audioVideo": sum(1 for n in names if re.match(r"ppt/media/.*\.(mp3|mp4|wav|m4a|mov|wmv|avi)$", n, re.I)), "comments": sum(1 for n in names if n.startswith("ppt/comments/"))},
    }
    return fc.json_result(report, f"{oc.stem_of(name)}-inspection.json", limits, {"slides": len(slides), "words": words})
