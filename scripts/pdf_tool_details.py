"""Hand-written definitions for the 25 Release-1 PDF tools: file rules, option schemas, usage text, FAQ.
build_catalog.py merges this into catalog/tools.json. Option field types understood by the front end:
select | number | text | textarea | boolean | password | pageRange | color."""

PDF = {"accept": [".pdf"], "mime": ["application/pdf"]}
RANGE = lambda h="e.g. 1-3,5,8-": {"name": "pages", "label": "Pages", "type": "pageRange", "required": True, "help": h}

def f(min_=1, max_=1, accept=(".pdf",), label="PDF file"):
    return {"label": label, "accept": list(accept), "min": min_, "max": max_}

def faq(*pairs):
    return [{"q": q, "a": a} for q, a in pairs]

D = {
"pdf-to-word": dict(
    desc="Convert a PDF into an editable Word (.docx) document, keeping text, images and basic tables.",
    files=f(), out="docx", options=[
        {"name": "start_page", "label": "First page", "type": "number", "default": 1, "min": 1},
        {"name": "end_page", "label": "Last page (empty = all)", "type": "number", "min": 1}],
    steps=["Upload a text-based PDF.", "Optionally choose a page range.", "Convert and download the .docx."],
    faq=faq(("Will the layout be identical?", "Simple documents convert well. Multi-column pages, custom fonts and complex tables can shift; always review the result."),
            ("Does it work on scanned PDFs?", "Scanned PDFs contain pictures of text, so the Word file will contain images, not editable text. OCR is not part of this tool."))),
"word-to-pdf": dict(
    desc="Convert a Word (.docx / .doc) document to PDF.", files=f(accept=(".docx", ".doc"), label="Word document"), out="pdf", options=[],
    needs="libreoffice", steps=["Upload a .docx or .doc file.", "Convert and download the PDF."],
    faq=faq(("Why do fonts look different?", "Fonts that are not installed on the server are replaced by similar ones."))),
"pdf-to-excel": dict(
    desc="Extract tables from a PDF into an Excel (.xlsx) workbook, one sheet per table.", files=f(), out="xlsx", options=[
        {"name": "pages", "label": "Pages (empty = all)", "type": "pageRange", "help": "e.g. 1-3,5"}],
    steps=["Upload a PDF that contains tables.", "Optionally limit the pages.", "Download the workbook."],
    faq=faq(("Which tables are detected?", "Tables with visible ruling lines or clear column alignment in text-based PDFs. Scanned pages are not supported."),
            ("What if no table is found?", "You get a clear error instead of an empty file."))),
"excel-to-pdf": dict(
    desc="Convert an Excel workbook (.xlsx / .xls) to PDF.", files=f(accept=(".xlsx", ".xls"), label="Excel workbook"), out="pdf", options=[],
    needs="libreoffice", steps=["Upload a workbook.", "Convert and download the PDF."],
    faq=faq(("Wide sheets are split across pages", "Set a print area / fit-to-width in Excel before converting."))),
"pdf-to-powerpoint": dict(
    desc="Turn each PDF page into a PowerPoint (.pptx) slide.", files=f(), out="pptx", options=[
        {"name": "dpi", "label": "Slide image quality", "type": "select", "default": "150", "options": [{"value": "100", "label": "Standard (100 dpi)"}, {"value": "150", "label": "High (150 dpi)"}, {"value": "200", "label": "Very high (200 dpi)"}]}],
    steps=["Upload a PDF.", "Choose the image quality.", "Download the .pptx."],
    faq=faq(("Is the text editable?", "Slides are page images with the extracted text added to the speaker notes. Rebuilding editable layouts from a flat PDF is not reliable, so we do not pretend to."))),
"powerpoint-to-pdf": dict(
    desc="Convert a PowerPoint (.pptx / .ppt) presentation to PDF.", files=f(accept=(".pptx", ".ppt"), label="Presentation"), out="pdf", options=[],
    needs="libreoffice", steps=["Upload a presentation.", "Convert and download the PDF."],
    faq=faq(("Are animations kept?", "No. Slides become static pages."))),
"pdf-to-jpg": dict(
    desc="Render PDF pages as JPG images. Several pages are delivered as a ZIP.", files=f(), out="jpg|zip", options=[
        {"name": "dpi", "label": "Resolution", "type": "select", "default": "150", "options": [{"value": "72", "label": "72 dpi (screen)"}, {"value": "150", "label": "150 dpi"}, {"value": "300", "label": "300 dpi (print)"}]},
        {"name": "quality", "label": "JPG quality", "type": "number", "default": 85, "min": 30, "max": 100},
        {"name": "pages", "label": "Pages (empty = all)", "type": "pageRange"}],
    steps=["Upload a PDF.", "Pick resolution and pages.", "Download the image or ZIP."],
    faq=faq(("Why is my file limited?", "High resolution on many pages produces very large files, so page count and dpi are capped per plan."))),
"jpg-to-pdf": dict(
    desc="Combine JPG, PNG or WebP images into one PDF, one image per page.", files=f(1, 50, (".jpg", ".jpeg", ".png", ".webp"), "Images"), out="pdf", options=[
        {"name": "page_size", "label": "Page size", "type": "select", "default": "A4", "options": [{"value": "A4", "label": "A4"}, {"value": "Letter", "label": "US Letter"}, {"value": "fit", "label": "Fit to image"}]},
        {"name": "margin", "label": "Margin (mm)", "type": "number", "default": 10, "min": 0, "max": 50},
        {"name": "orientation", "label": "Orientation", "type": "select", "default": "auto", "options": [{"value": "auto", "label": "Automatic"}, {"value": "portrait", "label": "Portrait"}, {"value": "landscape", "label": "Landscape"}]}],
    steps=["Add images in the order you want.", "Choose page size and margin.", "Download the PDF."],
    faq=faq(("Is photo orientation respected?", "Yes. EXIF rotation from phones is applied automatically."))),
"merge-pdf": dict(
    desc="Join several PDF files into one document, in the order you choose.", files=f(2, 20, (".pdf",), "PDF files"), out="pdf", options=[],
    steps=["Add two or more PDFs.", "Drag them into the right order.", "Merge and download."],
    faq=faq(("Can I merge protected PDFs?", "Unlock them first with the Unlock PDF tool."))),
"split-pdf": dict(
    desc="Split a PDF by page ranges, into fixed-size chunks, or into single pages.", files=f(), out="pdf|zip", options=[
        {"name": "mode", "label": "Split mode", "type": "select", "default": "ranges", "options": [{"value": "ranges", "label": "By ranges"}, {"value": "every", "label": "Every N pages"}, {"value": "single", "label": "Every page"}]},
        {"name": "ranges", "label": "Ranges (one file per range)", "type": "text", "help": "e.g. 1-3,4-6,7- (ranges mode)"},
        {"name": "every", "label": "Pages per file", "type": "number", "default": 1, "min": 1, "help": "Every-N mode"}],
    steps=["Upload a PDF.", "Choose how to split.", "Download the PDF or ZIP."],
    faq=faq(("How are results delivered?", "One result is a PDF; several results are packed in a ZIP."))),
"compress-pdf": dict(
    limit="Recompresses embedded images (Light keeps them, Balanced targets about 150 dpi, Strong about 96 dpi) and removes unused data. Text-only or already optimised PDFs shrink little; if the result would be larger, your original is kept.",
    desc="Reduce PDF file size by recompressing images and cleaning unused data.", files=f(), out="pdf", options=[
        {"name": "level", "label": "Compression", "type": "select", "default": "balanced", "options": [{"value": "light", "label": "Light - best quality"}, {"value": "balanced", "label": "Balanced"}, {"value": "strong", "label": "Strong - smallest file"}]}],
    steps=["Upload a PDF.", "Choose a compression level.", "Compare sizes and download."],
    faq=faq(("Why did my file barely shrink?", "Text-only or already optimised PDFs have little to remove. We tell you the exact before/after size."))),
"rotate-pdf": dict(
    desc="Rotate all or selected pages by 90, 180 or 270 degrees.", files=f(), out="pdf", options=[
        {"name": "angle", "label": "Rotation", "type": "select", "default": "90", "options": [{"value": "90", "label": "90° clockwise"}, {"value": "180", "label": "180°"}, {"value": "270", "label": "90° counter-clockwise"}]},
        {"name": "pages", "label": "Pages (empty = all)", "type": "pageRange"}],
    steps=["Upload a PDF.", "Choose angle and pages.", "Download."], faq=faq(("Is quality lost?", "No. Only the page rotation flag changes."))),
"unlock-pdf": dict(
    desc="Remove the password from a PDF you are allowed to open. You must know the password.", files=f(), out="pdf", options=[
        {"name": "password", "label": "Current password", "type": "password", "required": True},
        {"name": "authorized", "label": "I confirm I own this file or have permission to unlock it", "type": "boolean", "required": True}],
    steps=["Upload the protected PDF.", "Enter its password and confirm you are authorised.", "Download the unlocked copy."],
    faq=faq(("Can you recover a forgotten password?", "No. This tool never guesses or cracks passwords; it only removes protection when you supply the correct one."))),
"protect-pdf": dict(
    desc="Encrypt a PDF with a password using AES-256.", files=f(), out="pdf", options=[
        {"name": "password", "label": "Open password", "type": "password", "required": True, "min": 6},
        {"name": "allow_print", "label": "Allow printing", "type": "boolean", "default": True},
        {"name": "allow_copy", "label": "Allow copying text", "type": "boolean", "default": False}],
    steps=["Upload a PDF.", "Set a strong password.", "Download the encrypted file."],
    faq=faq(("Do you store my password?", "No. It is used for this single operation and never written to disk or logs."))),
"edit-pdf": dict(
    limit="Adds text, highlights, white-out boxes and true redactions positioned by percentage of the page. It overlays content and cannot reflow or rewrite existing paragraphs; added text supports Latin and other scripts that fit the built-in fonts.",
    desc="Add text, highlights, white-out boxes or true redactions to PDF pages.", files=f(), out="pdf", options=[
        {"name": "edit_type", "label": "Edit", "type": "select", "default": "text", "options": [{"value": "text", "label": "Add text"}, {"value": "highlight", "label": "Highlight area"}, {"value": "whiteout", "label": "White-out area"}, {"value": "redact", "label": "Redact (permanently remove text)"}]},
        {"name": "pages", "label": "Pages", "type": "pageRange", "required": True},
        {"name": "text", "label": "Text (for Add text)", "type": "textarea"},
        {"name": "x", "label": "X from left (% of page)", "type": "number", "default": 10, "min": 0, "max": 100},
        {"name": "y", "label": "Y from top (% of page)", "type": "number", "default": 10, "min": 0, "max": 100},
        {"name": "width", "label": "Width (% of page)", "type": "number", "default": 40, "min": 1, "max": 100},
        {"name": "height", "label": "Height (% of page)", "type": "number", "default": 5, "min": 1, "max": 100},
        {"name": "font_size", "label": "Font size", "type": "number", "default": 12, "min": 6, "max": 96},
        {"name": "color", "label": "Colour", "type": "color", "default": "#000000"}],
    steps=["Upload a PDF.", "Pick the edit type and pages.", "Position it by percentages, then download."],
    faq=faq(("Does it reflow existing text?", "No. It overlays new content; it cannot rewrite the original paragraphs."),
            ("Is redaction permanent?", "Yes. Text under a redaction box is removed from the file, not just hidden."))),
"sign-pdf": dict(
    desc="Place a visual signature (drawn image or typed name) on a PDF page.", files=f(), out="pdf", options=[
        {"name": "mode", "label": "Signature type", "type": "select", "default": "text", "options": [{"value": "text", "label": "Typed name"}, {"value": "image", "label": "Image (PNG/JPG)"}]},
        {"name": "text", "label": "Name (typed)", "type": "text"},
        {"name": "page", "label": "Page", "type": "number", "default": 1, "min": 1},
        {"name": "x", "label": "X from left (%)", "type": "number", "default": 60, "min": 0, "max": 100},
        {"name": "y", "label": "Y from top (%)", "type": "number", "default": 85, "min": 0, "max": 100},
        {"name": "width", "label": "Width (%)", "type": "number", "default": 30, "min": 5, "max": 100}],
    extra_file={"name": "signature", "label": "Signature image (for image type)", "accept": [".png", ".jpg", ".jpeg"], "required": False},
    steps=["Upload the PDF.", "Type your name or upload a signature image.", "Position it and download."],
    faq=faq(("Is this a legally qualified digital signature?", "It is a visual electronic signature. It is not a certificate-based (PKCS#7) signature; check which your recipient needs."))),
"watermark-pdf": dict(
    desc="Stamp a text or image watermark on every page.", files=f(), out="pdf", options=[
        {"name": "mode", "label": "Watermark type", "type": "select", "default": "text", "options": [{"value": "text", "label": "Text"}, {"value": "image", "label": "Image"}]},
        {"name": "text", "label": "Text", "type": "text", "default": "CONFIDENTIAL"},
        {"name": "opacity", "label": "Opacity (%)", "type": "number", "default": 25, "min": 5, "max": 100},
        {"name": "rotation", "label": "Rotation (°)", "type": "number", "default": 45, "min": 0, "max": 360},
        {"name": "font_size", "label": "Font size", "type": "number", "default": 56, "min": 8, "max": 200},
        {"name": "color", "label": "Colour", "type": "color", "default": "#888888"},
        {"name": "pages", "label": "Pages (empty = all)", "type": "pageRange"}],
    extra_file={"name": "watermark", "label": "Watermark image (for image type)", "accept": [".png", ".jpg", ".jpeg"], "required": False},
    steps=["Upload a PDF.", "Choose text or image and style.", "Download."], faq=faq(("Can the watermark be removed?", "It is part of the page content, but a determined editor can remove it. It is a deterrent, not protection."))),
"add-page-numbers": dict(
    limit="Numbers are drawn with a standard Latin font in the position you choose. Existing page content is not moved, so a number can overlap very full margins.",
    desc="Number the pages of a PDF in the position and format you choose.", files=f(), out="pdf", options=[
        {"name": "position", "label": "Position", "type": "select", "default": "bottom-center", "options": [{"value": p, "label": p.replace("-", " ").title()} for p in ("bottom-center", "bottom-right", "bottom-left", "top-center", "top-right", "top-left")]},
        {"name": "format", "label": "Format", "type": "select", "default": "n", "options": [{"value": "n", "label": "1, 2, 3"}, {"value": "page_n", "label": "Page 1"}, {"value": "n_of_total", "label": "1 of 10"}]},
        {"name": "start", "label": "Start number", "type": "number", "default": 1, "min": 0},
        {"name": "font_size", "label": "Font size", "type": "number", "default": 11, "min": 6, "max": 36},
        {"name": "pages", "label": "Pages (empty = all)", "type": "pageRange"}],
    steps=["Upload a PDF.", "Pick position and format.", "Download."], faq=faq(("Can I skip the cover page?", "Yes. Enter a range such as 2- in Pages."))),
"extract-pdf-pages": dict(
    desc="Create a new PDF containing only the pages you pick.", files=f(), out="pdf", options=[RANGE()],
    steps=["Upload a PDF.", "Enter the pages to keep.", "Download."], faq=faq(("Which range syntax is supported?", "Numbers, ranges and open ranges: 1-3,5,8-"))),
"delete-pdf-pages": dict(
    desc="Remove unwanted pages from a PDF.", files=f(), out="pdf", options=[RANGE("Pages to delete, e.g. 2,4-6")],
    steps=["Upload a PDF.", "Enter the pages to delete.", "Download."], faq=faq(("Can I delete every page?", "No. At least one page must remain."))),
"rearrange-pdf-pages": dict(
    desc="Reorder PDF pages by giving the new page order.", files=f(), out="pdf", options=[
        {"name": "order", "label": "New order", "type": "text", "required": True, "help": "e.g. 3,1,2 or 4-1 (reverse) - pages not listed are dropped"}],
    steps=["Upload a PDF.", "Type the new order.", "Download."], faq=faq(("Can I duplicate a page?", "Yes. List it more than once: 1,1,2."))),
"html-to-pdf": dict(
    desc="Turn HTML and CSS into a PDF. External resources are not fetched.", files=None, out="pdf", options=[
        {"name": "html", "label": "HTML", "type": "textarea", "required": True},
        {"name": "page_size", "label": "Page size", "type": "select", "default": "A4", "options": [{"value": "A4", "label": "A4"}, {"value": "Letter", "label": "US Letter"}]},
        {"name": "margin", "label": "Margin (mm)", "type": "number", "default": 15, "min": 0, "max": 50}],
    steps=["Paste your HTML.", "Choose page size.", "Download the PDF."],
    faq=faq(("Are web pages with scripts supported?", "No. Only static HTML and basic CSS are rendered; scripts and remote images/stylesheets are ignored for security."))),
"text-to-pdf": dict(
    desc="Convert plain text into a clean, paginated PDF.", files=None, out="pdf", options=[
        {"name": "text", "label": "Text", "type": "textarea", "required": True},
        {"name": "page_size", "label": "Page size", "type": "select", "default": "A4", "options": [{"value": "A4", "label": "A4"}, {"value": "Letter", "label": "US Letter"}]},
        {"name": "font_size", "label": "Font size", "type": "number", "default": 11, "min": 6, "max": 36},
        {"name": "monospace", "label": "Monospace font", "type": "boolean", "default": False}],
    steps=["Paste or type text.", "Choose size and font.", "Download."], faq=faq(("Which scripts are supported?", "Latin, Cyrillic and Greek. Scripts without a bundled font (for example Khmer) may not render correctly."))),
"pdf-metadata-viewer": dict(
    desc="Inspect a PDF: title, author, dates, producer, page sizes, encryption and more.", files=f(), out="json", options=[],
    steps=["Upload a PDF.", "Read the report."], faq=faq(("Is anything changed?", "No. The tool is read-only."))),
"pdf-comparison": dict(
    limit="Compares the extracted text of the two PDFs page by page. It does not compare layout or images, and scanned pages without a text layer cannot be compared.",
    desc="Compare the text of two PDFs and list what was added, removed or changed per page.", files=f(2, 2, (".pdf",), "Two PDFs (original first)"), out="json", options=[
        {"name": "ignore_whitespace", "label": "Ignore whitespace differences", "type": "boolean", "default": True}],
    steps=["Upload the original and the revised PDF.", "Run the comparison.", "Review differences page by page."],
    faq=faq(("Does it compare layout or images?", "No. It compares extracted text. Scanned pages without a text layer cannot be compared."))),
}
