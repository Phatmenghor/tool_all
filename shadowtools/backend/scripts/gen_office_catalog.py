#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/document-office-tools.json (34 tools, en + kh).

Document & Office Tools convert, merge, inspect and clean Word / RTF / ODT, Excel / ODS and PowerPoint / ODP files. Everything runs on the server
with local libraries (python-docx, openpyxl, python-pptx, Pillow, PyMuPDF) and LibreOffice: no network, no AI. Usage: python3 gen_office_catalog.py <destination.json>"""
import json
import sys



def sel(name, label, default, choices, **kw):
    return {"name": name, "label": label, "type": "select", "default": default, "options": [{"value": v, "label": l} for v, l in choices], **kw}


def num(name, label, default, lo, hi, required=False, help=None):
    o = {"name": name, "label": label, "type": "number", "min": lo, "max": hi}
    if default is not None:
        o["default"] = default
    if required:
        o["required"] = True
    if help:
        o["help"] = help
    return o


def boolean(name, label, default=False, help=None):
    o = {"name": name, "label": label, "type": "boolean", "default": default}
    if help:
        o["help"] = help
    return o


def text(name, label, required=False, default=None, placeholder=None, example=None, help=None):
    o = {"name": name, "label": label, "type": "text", "required": required}
    if default is not None:
        o["default"] = default
    if placeholder:
        o["placeholder"] = placeholder
    if example is not None:
        o["example"] = example
    if help:
        o["help"] = help
    return o


def area(name, label, placeholder, example, required=True, rows=8, help=None):
    o = {"name": name, "label": label, "type": "textarea", "required": required, "placeholder": placeholder, "example": example, "rows": rows}
    if help:
        o["help"] = help
    return o



DOCX, XLSX, PPTX, ODT, ODS, ODP, RTF = [".docx"], [".xlsx"], [".pptx"], [".odt"], [".ods"], [".odp"], [".rtf"]
IMG = [".png", ".jpg", ".jpeg", ".gif", ".bmp", ".tif", ".tiff", ".webp"]
ANY_OFFICE = [".docx", ".xlsx", ".pptx", ".odt", ".ods", ".odp"]
FONT = lambda: sel("font", "Font", "Calibri", [(f, f) for f in ("Calibri", "Arial", "Times New Roman", "Cambria", "Georgia", "Verdana")])
FSIZE = lambda: num("fontSize", "Font size (pt)", 11, 8, 24)
SHEET = lambda: text("sheet", "Sheet (name or number, optional)", placeholder="First sheet", help="Leave empty for the first sheet.")
HEADER = lambda lbl="The first row is a header": boolean("header", lbl, True)

LIM = {
    "word": "Only .docx files are read (not the old .doc). Password-protected files and files with macros are refused. Up to 5 million characters and 300 pictures.",
    "excel": "Only .xlsx files are read: the last saved value of each cell, never formulas or macros. Styles, charts and pictures are not carried over. Up to 10 million cells.",
    "ppt": "Only .pptx files are read (not the old .ppt). Password-protected files and files with macros are refused. Up to 500 slides.",
    "convert": "Conversion is done by LibreOffice on the server, in a private temporary profile with a time limit. Complex layouts may look slightly different. Password-protected and macro files are refused.",
    "text": "Reads the text only; pictures, fonts and layout are left out. Files are checked for ZIP bombs and unsafe content before they are opened.",
    "privacy": "Removes author, company, reviewer names, thumbnails, saved paths and revision data. The visible content is not changed. Macro and password-protected files are refused.",
}

T = []


def add(slug, group, en, kh, den, dkh, files, options, output, limits=None):
    T.append(dict(slug=slug, group=group, en=en, kh=kh, den=den, dkh=dkh, files=files, options=options, output=output, limits=limits))


# ===================================================================================================== 1. Word / RTF / ODT (12)
add("word-to-txt", "word", "Word to TXT", "បំលែង Word ទៅ TXT",
    "Get the plain text out of a Word document: headings, paragraphs, lists and tables, with no formatting.",
    "ទាញយកអត្ថបទធម្មតាពីឯកសារ Word៖ ចំណងជើង កថាខណ្ឌ បញ្ជី និងតារាង ដោយគ្មានទម្រង់។",
    ("Word document", DOCX, 1, 1), [boolean("includeTables", "Include tables", True), boolean("blankLines", "Keep a blank line between paragraphs", True)], "txt", LIM["text"])
add("word-to-html", "word", "Word to HTML", "បំលែង Word ទៅ HTML",
    "Turn a Word document into a clean, safe web page with headings, lists, tables, links and pictures.",
    "បំលែងឯកសារ Word ទៅជាទំព័របណ្តាញស្អាត និងមានសុវត្ថិភាព ជាមួយចំណងជើង បញ្ជី តារាង តំណ និងរូបភាព។",
    ("Word document", DOCX, 1, 1), [boolean("fullPage", "Make a complete web page (not just the body)", True), sel("images", "Pictures", "embed", [("embed", "Keep pictures inside the page"), ("omit", "Leave pictures out")])], "html", LIM["word"])
add("word-to-markdown", "word", "Word to Markdown", "បំលែង Word ទៅ Markdown",
    "Convert a Word document to Markdown: headings, bold, italics, links, lists and tables.",
    "បំលែងឯកសារ Word ទៅជា Markdown៖ ចំណងជើង អក្សរដិត អក្សរទ្រេត តំណ បញ្ជី និងតារាង។",
    ("Word document", DOCX, 1, 1), [sel("images", "Pictures", "placeholder", [("placeholder", "Show a [image] note"), ("omit", "Leave pictures out")])], "md", LIM["word"])
add("word-to-rtf", "convert", "Word to RTF", "បំលែង Word ទៅ RTF",
    "Save a Word document as RTF, a format almost every word processor can open.",
    "រក្សាទុកឯកសារ Word ជា RTF ដែលជាទម្រង់ដែលកម្មវិធីសរសេរអត្ថបទស្ទើរតែទាំងអស់អាចបើកបាន។",
    ("Word document", DOCX, 1, 1), [], "rtf", LIM["convert"])
add("word-to-odt", "convert", "Word to ODT", "បំលែង Word ទៅ ODT",
    "Save a Word document as an OpenDocument text file for LibreOffice and other open-source office apps.",
    "រក្សាទុកឯកសារ Word ជាឯកសារអត្ថបទ OpenDocument សម្រាប់ LibreOffice និងកម្មវិធីការិយាល័យបើកចំហផ្សេងទៀត។",
    ("Word document", DOCX, 1, 1), [], "odt", LIM["convert"])
add("txt-to-word", "word", "TXT to Word", "បំលែង TXT ទៅ Word",
    "Turn a plain text file into a Word document. Khmer and other languages are kept.",
    "បំលែងឯកសារអត្ថបទធម្មតាទៅជាឯកសារ Word។ ភាសាខ្មែរ និងភាសាផ្សេងទៀតត្រូវបានរក្សាទុក។",
    ("Text file", [".txt", ".text", ".log"], 1, 1), [sel("mode", "Paragraphs", "paragraph", [("paragraph", "A blank line starts a new paragraph"), ("line", "Every line is its own paragraph")]), FONT(), FSIZE()], "docx",
    "UTF-8, UTF-16 and common legacy encodings are detected. Up to 5 million characters.")
add("markdown-to-word", "word", "Markdown to Word", "បំលែង Markdown ទៅ Word",
    "Turn Markdown into a Word document with real headings, bullet and numbered lists, tables and links.",
    "បំលែង Markdown ទៅជាឯកសារ Word ជាមួយចំណងជើង បញ្ជីចំណុច បញ្ជីលេខ តារាង និងតំណពិតប្រាកដ។",
    ("Markdown file", [".md", ".markdown", ".txt"], 1, 1), [FONT(), FSIZE()], "docx", "Raw HTML inside the Markdown is shown as text, never run. Only http, https and mailto links are kept.")
add("html-to-word", "word", "HTML to Word", "បំលែង HTML ទៅ Word",
    "Turn a saved web page into a Word document. Scripts, forms and unsafe content are removed first.",
    "បំលែងទំព័របណ្តាញដែលបានរក្សាទុកទៅជាឯកសារ Word។ ស្គ្រីប ទម្រង់បែបបទ និងមាតិកាមិនសុវត្ថិភាពត្រូវបានលុបជាមុន។",
    ("HTML file", [".html", ".htm"], 1, 1), [FONT(), FSIZE()], "docx", "Scripts, styles, frames, forms and event handlers are removed. Only embedded PNG, JPEG and GIF pictures are kept. Nothing is fetched from the internet.")
add("odt-to-word", "convert", "ODT to Word", "បំលែង ODT ទៅ Word",
    "Open an OpenDocument text file as a Word document.",
    "បើកឯកសារអត្ថបទ OpenDocument ជាឯកសារ Word។",
    ("ODT file", ODT, 1, 1), [], "docx", LIM["convert"])
add("rtf-to-word", "convert", "RTF to Word", "បំលែង RTF ទៅ Word",
    "Turn an RTF file into a Word document.",
    "បំលែងឯកសារ RTF ទៅជាឯកសារ Word។",
    ("RTF file", RTF, 1, 1), [], "docx", LIM["convert"])
add("merge-word-documents", "word", "Merge Word Documents", "បញ្ចូលឯកសារ Word ចូលគ្នា",
    "Join 2 to 20 Word documents into one, in the order you give them.",
    "ភ្ជាប់ឯកសារ Word ចំនួន ២ ដល់ ២០ ចូលជាមួយគ្នា តាមលំដាប់ដែលអ្នកដាក់។",
    ("Word documents", DOCX, 2, 20), [boolean("pageBreak", "Start each document on a new page", True), FONT(), FSIZE()], "docx",
    "Text, headings, lists, tables, links and pictures are carried over. Page layout, headers, footers and styles of the originals are not.")
add("extract-images-from-word", "word", "Extract Images from Word", "ទាញយករូបភាពពី Word",
    "Save every picture inside a Word document as its own file, in a ZIP.",
    "រក្សាទុករូបភាពទាំងអស់នៅក្នុងឯកសារ Word ជាឯកសារដាច់ដោយឡែក ក្នុង ZIP។",
    ("Word document", DOCX, 1, 1), [sel("format", "Picture format", "keep", [("keep", "Keep the original format"), ("png", "Convert all to PNG")])], "zip",
    "Each picture is checked before it is saved. SVG files are never extracted.")

# ===================================================================================================== 2. Inspect / text (3)
add("rtf-to-txt", "text", "RTF to TXT", "បំលែង RTF ទៅ TXT",
    "Read the plain text of an RTF file, including accents and Khmer, without opening a word processor.",
    "អានអត្ថបទធម្មតានៃឯកសារ RTF រួមទាំងអក្សរមានសញ្ញា និងអក្សរខ្មែរ ដោយមិនចាំបាច់បើកកម្មវិធីសរសេរអត្ថបទ។",
    ("RTF file", RTF, 1, 1), [], "txt", "Files that link to outside content (linked objects, pictures by path, templates) are refused. Up to 60 MB.")
add("odt-to-txt", "text", "ODT to TXT", "បំលែង ODT ទៅ TXT",
    "Get the plain text out of an OpenDocument text file: headings, paragraphs, lists and tables.",
    "ទាញយកអត្ថបទធម្មតាពីឯកសារអត្ថបទ OpenDocument៖ ចំណងជើង កថាខណ្ឌ បញ្ជី និងតារាង។",
    ("ODT file", ODT, 1, 1), [boolean("blankLines", "Keep a blank line between paragraphs", True)], "txt", LIM["text"])
add("word-inspector", "text", "Word Inspector", "ពិនិត្យឯកសារ Word",
    "See what is inside a Word document: author, dates, word count, headings, tables, pictures, comments, tracked changes and anything that looks risky.",
    "មើលអ្វីដែលមាននៅក្នុងឯកសារ Word៖ អ្នកនិពន្ធ កាលបរិច្ឆេទ ចំនួនពាក្យ ចំណងជើង តារាង រូបភាព មតិយោបល់ ការកែតម្រូវ និងអ្វីដែលមើលទៅមានហានិភ័យ។",
    ("Word document", DOCX, 1, 1), [], "json", "Only reads the file. Nothing is run or changed.")

# ===================================================================================================== 3. Excel / Calc (10)
add("merge-excel-workbooks", "excel", "Merge Excel Workbooks", "បញ្ចូលសៀវភៅ Excel ចូលគ្នា",
    "Join 2 to 20 workbooks: keep every sheet side by side, or stack the first sheets into one long table.",
    "ភ្ជាប់សៀវភៅ Excel ចំនួន ២ ដល់ ២០៖ រក្សាគ្រប់សន្លឹកទាំងអស់ ឬបន្តជួរនៃសន្លឹកដំបូងចូលជាតារាងវែងមួយ។",
    ("Excel workbooks", XLSX, 2, 20), [sel("mode", "How to merge", "sheets", [("sheets", "Keep every sheet (one sheet per original)"), ("stack", "Stack the first sheets into one table")]),
                                       HEADER("The first row is a header (stack mode keeps it once)"), boolean("addSource", "Add a column with the source file name (stack mode)")], "xlsx", LIM["excel"])
add("split-excel-sheets", "excel", "Split Excel Sheets", "បំបែកសន្លឹក Excel",
    "Save each sheet of a workbook as its own file, in a ZIP.",
    "រក្សាទុកសន្លឹកនីមួយៗនៃសៀវភៅជាឯកសារដាច់ដោយឡែក ក្នុង ZIP។",
    ("Excel workbook", XLSX, 1, 1), [sel("format", "Save each sheet as", "xlsx", [("xlsx", "Excel workbook (.xlsx)"), ("csv", "CSV file (.csv)")])], "zip", LIM["excel"])
add("excel-to-html", "excel", "Excel to HTML", "បំលែង Excel ទៅ HTML",
    "Turn a sheet into a clean HTML table. All text is escaped, so it is safe to publish.",
    "បំលែងសន្លឹកទៅជាតារាង HTML ស្អាត។ អត្ថបទទាំងអស់ត្រូវបានការពារ ដូច្នេះមានសុវត្ថិភាពក្នុងការផ្សព្វផ្សាយ។",
    ("Excel workbook", XLSX, 1, 1), [SHEET(), boolean("allSheets", "Include every sheet"), HEADER(), boolean("fullPage", "Make a complete web page", True)], "html", LIM["excel"] + " Shows up to 50,000 rows per sheet.")
add("excel-to-markdown", "excel", "Excel to Markdown", "បំលែង Excel ទៅ Markdown",
    "Turn a sheet into a Markdown table, ready for GitHub, wikis and documents.",
    "បំលែងសន្លឹកទៅជាតារាង Markdown រួចរាល់សម្រាប់ GitHub វិគី និងឯកសារ។",
    ("Excel workbook", XLSX, 1, 1), [SHEET(), boolean("allSheets", "Include every sheet"), HEADER()], "md", LIM["excel"] + " Shows up to 50,000 rows per sheet.")
add("excel-to-ods", "convert", "Excel to ODS", "បំលែង Excel ទៅ ODS",
    "Save an Excel workbook as an OpenDocument spreadsheet for LibreOffice Calc.",
    "រក្សាទុកសៀវភៅ Excel ជាសៀវភៅបញ្ជី OpenDocument សម្រាប់ LibreOffice Calc។",
    ("Excel workbook", XLSX, 1, 1), [], "ods", LIM["convert"])
add("ods-to-excel", "convert", "ODS to Excel", "បំលែង ODS ទៅ Excel",
    "Open an OpenDocument spreadsheet as an Excel workbook.",
    "បើកសៀវភៅបញ្ជី OpenDocument ជាសៀវភៅ Excel។",
    ("ODS file", ODS, 1, 1), [], "xlsx", LIM["convert"])
add("clean-excel-whitespace", "excel", "Clean Excel Whitespace", "សម្អាតចន្លោះក្នុង Excel",
    "Remove extra spaces, non-breaking spaces and invisible characters from every text cell.",
    "លុបចន្លោះលើស ចន្លោះមិនបំបែក និងតួអក្សរមើលមិនឃើញពីក្រឡាអត្ថបទទាំងអស់។",
    ("Excel workbook", XLSX, 1, 1), [boolean("trim", "Trim spaces at the start and end", True), boolean("collapse", "Turn runs of spaces into one space", True),
                                     boolean("removeInvisible", "Remove invisible and control characters", True), boolean("removeLineBreaks", "Turn line breaks inside cells into spaces"),
                                     boolean("allSheets", "Clean every sheet", True), SHEET()], "xlsx", LIM["excel"])
add("remove-duplicate-excel-rows", "excel", "Remove Duplicate Excel Rows", "លុបជួរស្ទួនក្នុង Excel",
    "Remove rows that repeat. Compare whole rows, or only the columns you choose.",
    "លុបជួរដែលស្ទួន។ ប្រៀបធៀបជួរទាំងមូល ឬតែជួរឈរដែលអ្នកជ្រើស។",
    ("Excel workbook", XLSX, 1, 1), [SHEET(), text("columns", "Compare only these columns (optional)", placeholder="A, C or Name, Email", help="Use column letters, numbers or header names, separated by commas. Leave empty to compare whole rows."),
                                     HEADER(), sel("keep", "Keep", "first", [("first", "The first of each group"), ("last", "The last of each group")]),
                                     boolean("caseSensitive", "Treat A and a as different"), boolean("trimSpaces", "Ignore spaces at the start and end", True)], "xlsx", LIM["excel"])
add("excel-formula-to-values", "excel", "Excel Formulas to Values", "បំលែងរូបមន្ត Excel ទៅជាតម្លៃ",
    "Replace every formula with its last saved result, so the numbers stay the same wherever you send the file.",
    "ជំនួសរូបមន្តនីមួយៗដោយលទ្ធផលដែលបានរក្សាទុកចុងក្រោយ ដើម្បីឲ្យលេខនៅដដែលទោះផ្ញើឯកសារទៅណា។",
    ("Excel workbook", XLSX, 1, 1), [], "xlsx", LIM["excel"] + " A workbook that was never saved in Excel has no results to keep: the tool tells you how many cells are affected.")
add("excel-sheet-inspector", "excel", "Excel Sheet Inspector", "ពិនិត្យសន្លឹក Excel",
    "See what is inside a workbook: sheets, sizes, column types, hidden sheets, formulas, links, comments and anything that looks risky.",
    "មើលអ្វីដែលមាននៅក្នុងសៀវភៅ៖ សន្លឹក ទំហំ ប្រភេទជួរឈរ សន្លឹកលាក់ រូបមន្ត តំណ មតិយោបល់ និងអ្វីដែលមើលទៅមានហានិភ័យ។",
    ("Excel workbook", XLSX, 1, 1), [num("previewRows", "Rows to preview per sheet", 5, 0, 20)], "json", "Only reads the file. Nothing is run or changed.")

# ===================================================================================================== 4. PowerPoint / Impress (8)
add("powerpoint-to-txt", "ppt", "PowerPoint to TXT", "បំលែង PowerPoint ទៅ TXT",
    "Get the text of every slide: titles, bullets, tables and speaker notes.",
    "ទាញយកអត្ថបទនៃស្លាយនីមួយៗ៖ ចំណងជើង ចំណុច តារាង និងកំណត់ចំណាំអ្នកនិយាយ។",
    ("PowerPoint file", PPTX, 1, 1), [boolean("slideHeadings", "Mark each slide (--- Slide 1: Title ---)", True), boolean("includeTables", "Include tables", True), boolean("includeNotes", "Include speaker notes", True)], "txt", LIM["ppt"])
add("powerpoint-to-images", "convert", "PowerPoint to Images", "បំលែង PowerPoint ទៅរូបភាព",
    "Turn each slide into a PNG or JPG picture, in a ZIP.",
    "បំលែងស្លាយនីមួយៗទៅជារូបភាព PNG ឬ JPG ក្នុង ZIP។",
    ("PowerPoint file", PPTX, 1, 1), [sel("format", "Picture format", "png", [("png", "PNG (sharp)"), ("jpg", "JPG (smaller)")]), num("dpi", "Resolution (DPI)", 110, 50, 200),
                                      num("firstSlide", "First slide", 1, 1, 500), num("lastSlide", "Last slide (0 = the end)", 0, 0, 500)], "zip", LIM["convert"] + " Up to 100 slides at a time.")
add("images-to-powerpoint", "ppt", "Images to PowerPoint", "បំលែងរូបភាពទៅ PowerPoint",
    "Put pictures into a presentation, one picture per slide, in the order you give them.",
    "ដាក់រូបភាពចូលក្នុងបទបង្ហាញ មួយរូបភាពក្នុងមួយស្លាយ តាមលំដាប់ដែលអ្នកដាក់។",
    ("Pictures", IMG, 1, 200), [sel("slideSize", "Slide shape", "16:9", [("16:9", "Widescreen 16:9"), ("4:3", "Standard 4:3")]), sel("fit", "Fit", "contain", [("contain", "Show the whole picture"), ("cover", "Fill the slide (crop the edges)")])], "pptx",
    "Every picture is checked before it is used. Pictures above 60 megapixels are skipped.")
add("extract-images-from-powerpoint", "ppt", "Extract Images from PowerPoint", "ទាញយករូបភាពពី PowerPoint",
    "Save every picture inside a presentation as its own file, in a ZIP.",
    "រក្សាទុករូបភាពទាំងអស់នៅក្នុងបទបង្ហាញជាឯកសារដាច់ដោយឡែក ក្នុង ZIP។",
    ("PowerPoint file", PPTX, 1, 1), [sel("format", "Picture format", "keep", [("keep", "Keep the original format"), ("png", "Convert all to PNG")])], "zip", "Each picture is checked before it is saved. SVG, audio and video are never extracted.")
add("merge-powerpoint-presentations", "ppt", "Merge PowerPoint Presentations", "បញ្ចូលបទបង្ហាញ PowerPoint ចូលគ្នា",
    "Join 2 to 20 presentations into one. Text, tables, pictures and notes are carried over.",
    "ភ្ជាប់បទបង្ហាញចំនួន ២ ដល់ ២០ ចូលជាមួយគ្នា។ អត្ថបទ តារាង រូបភាព និងកំណត់ចំណាំត្រូវបានយកទៅជាមួយ។",
    ("PowerPoint files", PPTX, 2, 20), [sel("slideSize", "Slide size", "first", [("first", "Use the size of the first presentation"), ("16:9", "Widescreen 16:9"), ("4:3", "Standard 4:3")]), boolean("includeNotes", "Keep speaker notes", True)], "pptx",
    "Slides are rebuilt from their text, tables and pictures. Themes, animations, transitions, charts and videos are not carried over.")
add("powerpoint-to-odp", "convert", "PowerPoint to ODP", "បំលែង PowerPoint ទៅ ODP",
    "Save a presentation as an OpenDocument presentation for LibreOffice Impress.",
    "រក្សាទុកបទបង្ហាញជាបទបង្ហាញ OpenDocument សម្រាប់ LibreOffice Impress។",
    ("PowerPoint file", PPTX, 1, 1), [], "odp", LIM["convert"])
add("odp-to-powerpoint", "convert", "ODP to PowerPoint", "បំលែង ODP ទៅ PowerPoint",
    "Open an OpenDocument presentation as a PowerPoint file.",
    "បើកបទបង្ហាញ OpenDocument ជាឯកសារ PowerPoint។",
    ("ODP file", ODP, 1, 1), [], "pptx", LIM["convert"])
add("powerpoint-inspector", "ppt", "PowerPoint Inspector", "ពិនិត្យបទបង្ហាញ PowerPoint",
    "See what is inside a presentation: slides, words, pictures, tables, notes, hidden slides, links and anything that looks risky.",
    "មើលអ្វីដែលមាននៅក្នុងបទបង្ហាញ៖ ស្លាយ ពាក្យ រូបភាព តារាង កំណត់ចំណាំ ស្លាយលាក់ តំណ និងអ្វីដែលមើលទៅមានហានិភ័យ។",
    ("PowerPoint file", PPTX, 1, 1), [], "json", "Only reads the file. Nothing is run or changed.")

# ===================================================================================================== 5. Privacy (1)
add("remove-office-metadata", "privacy", "Remove Office Metadata", "លុបទិន្នន័យលាក់ក្នុងឯកសារការិយាល័យ",
    "Clean the hidden details from Word, Excel, PowerPoint and OpenDocument files: author, company, reviewer names, thumbnails and saved paths.",
    "សម្អាតព័ត៌មានលាក់ពីឯកសារ Word, Excel, PowerPoint និង OpenDocument៖ អ្នកនិពន្ធ ក្រុមហ៊ុន ឈ្មោះអ្នកពិនិត្យ រូបតូច និងផ្លូវរក្សាទុក។",
    ("Office files", ANY_OFFICE, 1, 10), [boolean("keepTitle", "Keep the document title"), boolean("anonymizeReviewers", "Replace reviewer names in comments with 'Author'", True)], "file|zip", LIM["privacy"])

assert len(T) == 34 and len({t["slug"] for t in T}) == 34, len(T)

out = []
for i, t in enumerate(T, 1):
    files = {"label": t["files"][0], "accept": t["files"][1], "min": t["files"][2], "max": t["files"][3]}
    out.append({
        "code": f"office_{i:03d}",
        "slug": t["slug"],
        "categoryCode": "cat_office",
        "name": t["en"],
        "khName": t["kh"],
        "shortDescription": t["den"],
        "khShortDesc": t["dkh"],
        "limitations": t["limits"] or LIM[t["group"]],
        "group": t["group"],
        "strategy": "SERVER_PYTHON",
        "engineCode": t["slug"],
        "status": "READY",
        "sortOrder": i,
        "definition": {"files": files, "options": t["options"], "output": t["output"]},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
