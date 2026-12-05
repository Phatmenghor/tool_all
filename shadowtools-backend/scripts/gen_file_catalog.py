#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/file-archive-tools.json (28 tools, en + kh).

File & Archive Tools take uploaded files (zip, tar.gz, gz, xlsx, csv, json, sqlite, any file for the hash / chunk tools) except the Base64
decoder, which takes pasted text. Everything runs locally on the server: no network, no AI. `accept: ["*"]` means any extension - the
engine still checks the file's content. Usage: python3 gen_file_catalog.py <destination.json>"""
import json
import sys

ANY = ["*"]
ZIP, GZ, SQL = [".zip"], [".gz", ".tgz", ".tar"], [".sqlite", ".sqlite3", ".db", ".db3"]
CSV = [".csv", ".tsv", ".txt"]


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


LEVEL = lambda choices=(("0", "Store only (no compression)"), ("1", "Fast"), ("6", "Balanced"), ("9", "Smallest")): sel("level", "Compression", "6", list(choices))
LEVEL_NO_STORE = lambda: LEVEL((("1", "Fast"), ("6", "Balanced"), ("9", "Smallest")))
SKIP_JUNK = lambda: boolean("skipJunk", "Leave out junk files (__MACOSX, .DS_Store, Thumbs.db)", True)
DELIMS = [("comma", "Comma ( , )"), ("semicolon", "Semicolon ( ; )"), ("tab", "Tab"), ("pipe", "Pipe ( | )")]
SRC_DELIM = lambda label="Delimiter in the file": sel("delimiter", label, "auto", [("auto", "Detect automatically")] + DELIMS)
ENCODING = lambda: sel("encoding", "Text encoding of the file", "auto", [("auto", "Detect automatically"), ("utf-8", "UTF-8"), ("windows-1252", "Windows-1252"), ("iso-8859-1", "ISO-8859-1 (Latin-1)"), ("utf-16", "UTF-16")])
ALGOS = [("md5", "MD5"), ("sha1", "SHA-1"), ("sha256", "SHA-256"), ("sha512", "SHA-512"), ("sha3-256", "SHA3-256"), ("blake2b", "BLAKE2b"), ("crc32", "CRC32")]
LINE_END = lambda: sel("lineEnding", "Line endings", "lf", [("lf", "LF (Linux, macOS)"), ("crlf", "CRLF (Windows)")])

LIM = {
    "archives": "Up to 100 MB once expanded and at most 1,000 entries per archive. Links, devices, absolute or '..' paths and extreme compression ratios (ZIP bombs) are refused.",
    "tabular": "Up to 1,048,576 rows and 16,384 columns per sheet. Only .xlsx workbooks are read (cached values, never macros or formulas).",
    "inspect": "Files are only read as bytes: nothing is opened, run or extracted. The file size limit of your plan applies to each file.",
    "utilities": "The file size limit of your plan applies. Files are processed in memory and the result is deleted shortly after.",
}

T = []


def add(slug, group, en, kh, den, dkh, files, options, output, limits=None):
    T.append(dict(slug=slug, group=group, en=en, kh=kh, den=den, dkh=dkh, files=files, options=options, output=output, limits=limits))


# ======================================================================================================== 1. archives and compression (9)
add("create-zip-archive", "archives", "Create ZIP Archive", "បង្កើតឯកសារ ZIP",
    "Pack up to 50 files into one ZIP. Choose how much to compress. The same files always give the same ZIP.",
    "ដាក់ឯកសារអតិបរមា ៥០ ចូលក្នុង ZIP តែមួយ។ ជ្រើសកម្រិតបង្រួម។ ឯកសារដូចគ្នាតែងតែបានជា ZIP ដូចគ្នា។",
    ("Files to zip", ANY, 1, 50), [text("archiveName", "Name of the ZIP (without .zip)", default="archive", placeholder="archive"), LEVEL()], "zip")
add("extract-zip-archive", "archives", "Extract ZIP Archive", "ស្រាយឯកសារ ZIP",
    "Open a ZIP safely. Every file is checked first and junk like __MACOSX is left out. You get a clean ZIP back, or just the one file you name.",
    "ស្រាយ ZIP ដោយសុវត្ថិភាព។ ឯកសារនីមួយៗត្រូវបានពិនិត្យជាមុន ហើយឯកសារមិនចាំបាច់ដូចជា __MACOSX ត្រូវបានលុបចោល។ អ្នកទទួលបាន ZIP ស្អាត ឬតែឯកសារមួយដែលអ្នកបញ្ជាក់ឈ្មោះ។",
    ("ZIP file", ZIP, 1, 1), [text("entry", "Extract only this file (optional)", placeholder="folder/file.txt", help="Type the exact path shown in the ZIP. Leave empty to get every file."), SKIP_JUNK()], "zip")
add("zip-inspector", "archives", "ZIP Inspector", "ពិនិត្យឯកសារ ZIP",
    "See what is inside a ZIP without opening it: every file, its size, and whether the archive looks safe or like a ZIP bomb.",
    "មើលអ្វីដែលមាននៅក្នុង ZIP ដោយមិនស្រាយវា៖ ឯកសារនីមួយៗ ទំហំរបស់វា និងថាតើបណ្ណសារមើលទៅមានសុវត្ថិភាព ឬជា ZIP bomb។",
    ("ZIP file", ZIP, 1, 1), [num("showEntries", "How many entries to list", 200, 1, 1000)], "json",
    limits="Only the table of contents is read, so it is safe even on hostile ZIPs. Lists up to 1,000 entries.")
add("create-tar-gz-archive", "archives", "Create TAR.GZ Archive", "បង្កើតឯកសារ TAR.GZ",
    "Pack files into a .tar.gz archive, the format used on Linux and macOS servers. The same files always give the same archive.",
    "ដាក់ឯកសារចូលក្នុងបណ្ណសារ .tar.gz ដែលជាទម្រង់ប្រើលើម៉ាស៊ីនបម្រើ Linux និង macOS។ ឯកសារដូចគ្នាតែងតែបានបណ្ណសារដូចគ្នា។",
    ("Files to archive", ANY, 1, 50), [text("archiveName", "Name of the archive (without .tar.gz)", default="archive", placeholder="archive"), LEVEL_NO_STORE()], "tar.gz")
add("extract-tar-gz-archive", "archives", "Extract TAR.GZ Archive", "ស្រាយឯកសារ TAR.GZ",
    "Open a .tar.gz, .tgz or .tar archive safely. Links, devices and unsafe paths are refused. You get a clean ZIP back, or the one file you name.",
    "ស្រាយបណ្ណសារ .tar.gz, .tgz ឬ .tar ដោយសុវត្ថិភាព។ តំណ ឧបករណ៍ និងផ្លូវមិនសុវត្ថិភាពត្រូវបានបដិសេធ។ អ្នកទទួលបាន ZIP ស្អាត ឬឯកសារមួយដែលអ្នកបញ្ជាក់ឈ្មោះ។",
    ("TAR.GZ, TGZ or TAR file", GZ, 1, 1), [text("entry", "Extract only this file (optional)", placeholder="folder/file.txt", help="Type the exact path inside the archive. Leave empty to get every file."), SKIP_JUNK()], "zip")
add("gzip-compress-file", "archives", "GZIP Compress File", "បង្រួមឯកសារជា GZIP",
    "Compress one file with gzip (.gz), the format used by web servers and Linux tools.",
    "បង្រួមឯកសារមួយជាមួយ gzip (.gz) ដែលជាទម្រង់ប្រើដោយម៉ាស៊ីនបម្រើគេហទំព័រ និងឧបករណ៍ Linux។",
    ("File to compress", ANY, 1, 1), [sel("level", "Compression", "6", [("1", "Fast"), ("6", "Balanced"), ("9", "Smallest")])], "gz")
add("gzip-decompress-file", "archives", "GZIP Decompress File", "ស្រាយឯកសារ GZIP",
    "Unpack a .gz file back to the original. Files that would expand suspiciously large are stopped.",
    "ស្រាយឯកសារ .gz ត្រឡប់ជាឯកសារដើម។ ឯកសារដែលនឹងពង្រីកធំគួរឲ្យសង្ស័យនឹងត្រូវបានបញ្ឈប់។",
    ("GZ file", [".gz", ".tgz"], 1, 1), [], "file")
add("zip-to-tar-gz", "archives", "ZIP to TAR.GZ", "បំលែង ZIP ទៅ TAR.GZ",
    "Convert a ZIP into a .tar.gz archive. Every entry is checked on the way, so unsafe paths and links never come through.",
    "បំលែង ZIP ទៅជាបណ្ណសារ .tar.gz។ ធាតុនីមួយៗត្រូវបានពិនិត្យតាមផ្លូវ ដូច្នេះផ្លូវមិនសុវត្ថិភាព និងតំណមិនឆ្លងកាត់ឡើយ។",
    ("ZIP file", ZIP, 1, 1), [SKIP_JUNK(), LEVEL_NO_STORE()], "tar.gz")
add("tar-gz-to-zip", "archives", "TAR.GZ to ZIP", "បំលែង TAR.GZ ទៅ ZIP",
    "Convert a .tar.gz, .tgz or .tar archive into a ZIP that opens anywhere. Links, devices and unsafe paths are refused.",
    "បំលែងបណ្ណសារ .tar.gz, .tgz ឬ .tar ទៅជា ZIP ដែលបើកបានគ្រប់ទីកន្លែង។ តំណ ឧបករណ៍ និងផ្លូវមិនសុវត្ថិភាពត្រូវបានបដិសេធ។",
    ("TAR.GZ, TGZ or TAR file", GZ, 1, 1), [SKIP_JUNK(), LEVEL()], "zip")

# ======================================================================================================== 2. spreadsheets and tabular files (6)
add("csv-to-excel", "tabular", "CSV to Excel", "បំលែង CSV ទៅ Excel",
    "Turn a CSV file into an Excel (.xlsx) workbook with a bold, frozen header row. Delimiter and encoding are detected, and text like =1+1 stays text.",
    "បំលែងឯកសារ CSV ទៅជាសៀវភៅ Excel (.xlsx) ដែលមានជួរក្បាលអក្សរដិត។ សញ្ញាបំបែក និងការអ៊ិនកូដត្រូវបានរកឃើញដោយស្វ័យប្រវត្តិ ហើយអក្សរដូចជា =1+1 នៅតែជាអក្សរ។",
    ("CSV file", CSV, 1, 1), [SRC_DELIM(), ENCODING(), boolean("header", "The first row is a header (bold)", True), boolean("freeze", "Freeze the header row", True),
                             boolean("numbers", "Turn numbers into numbers (leading zeros and long ids stay text)", True), text("sheetName", "Sheet name", default="Sheet1", placeholder="Sheet1")], "xlsx")
add("excel-to-csv", "tabular", "Excel to CSV", "បំលែង Excel ទៅ CSV",
    "Save a sheet of an Excel workbook as CSV, or every sheet as a ZIP of CSVs. Cells that a spreadsheet could run as a formula are made safe.",
    "រក្សាទុកសន្លឹកមួយនៃសៀវភៅ Excel ជា CSV ឬគ្រប់សន្លឹកជា ZIP នៃឯកសារ CSV។ ក្រឡាដែលកម្មវិធីសៀវភៅបញ្ជីអាចដំណើរការជារូបមន្តត្រូវបានធ្វើឲ្យមានសុវត្ថិភាព។",
    ("Excel workbook", [".xlsx"], 1, 1), [text("sheet", "Sheet (name or number, optional)", placeholder="First sheet", help="Leave empty for the first sheet."), boolean("allSheets", "Export every sheet (ZIP of CSV files)"),
                                         sel("delimiter", "Delimiter", "comma", DELIMS), LINE_END(), boolean("quoteAll", "Put quotes around every value"),
                                         boolean("protect", "Make formula-like text safe (adds ' before = + - @)", True), boolean("bom", "Add a BOM so Excel shows Khmer and accents correctly", True)], "text")
add("excel-to-json", "tabular", "Excel to JSON", "បំលែង Excel ទៅ JSON",
    "Turn an Excel sheet into JSON: a list of records named by the header row, or plain rows. Dates become ISO text.",
    "បំលែងសន្លឹក Excel ទៅជា JSON៖ បញ្ជីកំណត់ត្រាដែលដាក់ឈ្មោះតាមជួរក្បាល ឬជួរធម្មតា។ កាលបរិច្ឆេទក្លាយជាអក្សរ ISO។",
    ("Excel workbook", [".xlsx"], 1, 1), [text("sheet", "Sheet (name or number, optional)", placeholder="First sheet", help="Leave empty for the first sheet."), boolean("allSheets", "Export every sheet (an object with one list per sheet)"),
                                         boolean("header", "The first row is a header (use it as the key names)", True), boolean("pretty", "Indent the JSON so it is easy to read", True)], "text")
add("json-file-to-excel", "tabular", "JSON File to Excel", "បំលែងឯកសារ JSON ទៅ Excel",
    "Turn a JSON file (a list of records, or an object of lists) into an Excel workbook. Nested objects become columns like address.city.",
    "បំលែងឯកសារ JSON (បញ្ជីកំណត់ត្រា ឬវត្ថុនៃបញ្ជី) ទៅជាសៀវភៅ Excel។ វត្ថុជ្រៀតក្លាយជាជួរឈរដូចជា address.city។",
    ("JSON file", [".json"], 1, 1), [text("sheetName", "Sheet name", default="Sheet1", placeholder="Sheet1"), boolean("flatten", "Turn nested objects into separate columns", True)], "xlsx")
add("csv-delimiter-converter", "tabular", "CSV Delimiter Converter", "បំលែងសញ្ញាបំបែក CSV",
    "Change the separator of a CSV between comma, semicolon, tab and pipe without breaking values that contain quotes or line breaks.",
    "ប្តូរសញ្ញាបំបែករបស់ CSV រវាងក្បៀស ចុចក្បៀស ថេប និងបន្ទាត់បញ្ឈរ ដោយមិនបំបាក់តម្លៃដែលមានសញ្ញាសម្រង់ ឬការចុះបន្ទាត់។",
    ("CSV file", CSV, 1, 1), [SRC_DELIM("Current delimiter"), sel("to", "New delimiter", "semicolon", DELIMS), ENCODING(), boolean("quoteAll", "Put quotes around every value"), LINE_END(),
                             boolean("bom", "Add a BOM so Excel shows Khmer and accents correctly"), boolean("protect", "Make formula-like text safe (adds ' before = + - @)")], "text")
add("merge-csv-files", "tabular", "Merge CSV Files", "បញ្ចូលឯកសារ CSV ចូលគ្នា",
    "Combine 2 to 20 CSV files into one, matching the columns by their header names.",
    "បញ្ចូលឯកសារ CSV ពី ២ ដល់ ២០ ឲ្យទៅជាឯកសារតែមួយ ដោយផ្គូផ្គងជួរឈរតាមឈ្មោះក្បាល។",
    ("CSV files", CSV, 2, 20), [sel("headers", "How to combine", "match", [("match", "Match columns by header name"), ("same", "Every file must have the same header"), ("none", "No headers: just stack the rows")]),
                                boolean("addSource", "Add a column with the name of the source file"), SRC_DELIM("Delimiter in the files"), sel("to", "Delimiter of the result", "comma", DELIMS),
                                boolean("bom", "Add a BOM so Excel shows Khmer and accents correctly"), boolean("protect", "Make formula-like text safe (adds ' before = + - @)")], "text")

# ======================================================================================================== 3. inspection, checksums and comparison (6)
add("file-hash-generator", "inspect", "File Hash Generator", "បង្កើតតម្លៃ Hash របស់ឯកសារ",
    "Get the MD5, SHA-1, SHA-256, SHA-512, SHA3 or BLAKE2 fingerprint of any file. The result uses the same format as sha256sum.",
    "ទទួលបានស្នាមម្រាមដៃ MD5, SHA-1, SHA-256, SHA-512, SHA3 ឬ BLAKE2 របស់ឯកសារណាមួយ។ លទ្ធផលប្រើទម្រង់ដូចគ្នានឹង sha256sum។",
    ("Files", ANY, 1, 10), [sel("algorithm", "Hash type", "sha256", [("all", "Show every type")] + ALGOS), boolean("uppercase", "Show in UPPERCASE")], "text",
    limits="MD5 and SHA-1 are fine for spotting accidental changes but are not safe against a deliberate attacker. Prefer SHA-256 or better.")
add("file-checksum-verifier", "inspect", "File Checksum Verifier", "ផ្ទៀងផ្ទាត់ Checksum ឯកសារ",
    "Paste a checksum and check that a downloaded file matches it exactly. The hash type is recognised from its length.",
    "បិទភ្ជាប់ checksum ហើយពិនិត្យថាឯកសារដែលបានទាញយកត្រូវគ្នាបេះបិទ។ ប្រភេទ hash ត្រូវបានស្គាល់ពីប្រវែងរបស់វា។",
    ("File to check", ANY, 1, 1), [area("expected", "Expected checksum", "Paste the checksum, or a line from a .sha256 file", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  file.zip", True, 3),
                                   sel("algorithm", "Hash type", "auto", [("auto", "Detect from the length")] + ALGOS)], "json")
add("file-type-detector", "inspect", "File Type Detector", "ស្គាល់ប្រភេទឯកសារ",
    "Find out what a file really is from its content, not its name, and see whether its extension is misleading.",
    "ស្វែងរកថាឯកសារពិតជាអ្វីពីខ្លឹមសាររបស់វា មិនមែនពីឈ្មោះទេ ហើយមើលថាតើកន្ទុយឯកសារបំភាន់ឬអត់។",
    ("Files", ANY, 1, 10), [], "json", limits="Recognises about 50 common types (images, documents, archives, audio, video, programs, databases and text). Nothing is opened or run.")
add("file-size-analyzer", "inspect", "File Size Analyzer", "វិភាគទំហំឯកសារ",
    "See exact file sizes in every unit, how much gzip would save, and what takes the space inside a ZIP or TAR.GZ.",
    "មើលទំហំឯកសារច្បាស់លាស់គ្រប់ឯកតា ចំនួនដែល gzip អាចសន្សំបាន និងអ្វីដែលចំណាយទំហំនៅក្នុង ZIP ឬ TAR.GZ។",
    ("Files", ANY, 1, 20), [num("top", "How many of the biggest files to list", 10, 1, 50)], "json")
add("compare-two-files", "inspect", "Compare Two Files", "ប្រៀបធៀបឯកសារពីរ",
    "Compare two files. Text files get a line-by-line diff. Other files show the first byte that differs.",
    "ប្រៀបធៀបឯកសារពីរ។ ឯកសារអក្សរទទួលបានលទ្ធផលខុសគ្នាតាមបន្ទាត់។ ឯកសារផ្សេងទៀតបង្ហាញបៃដំបូងដែលខុសគ្នា។",
    ("The two files", ANY, 2, 2), [boolean("ignoreWhitespace", "Ignore differences in spaces"), boolean("ignoreCase", "Ignore upper and lower case"), num("context", "Lines of context around each change", 3, 0, 10)], "text",
    limits="Line-by-line diffs work up to 40,000 lines in total. The first 3,000 lines of the diff are shown.")
add("hex-file-viewer", "inspect", "Hex File Viewer", "មើលឯកសារជា Hex",
    "View the raw bytes of any file as a hex dump with an ASCII column, from any position.",
    "មើលបៃដើមរបស់ឯកសារណាមួយជា hex dump ជាមួយជួរ ASCII ចាប់ពីទីតាំងណាក៏បាន។",
    ("File", ANY, 1, 1), [num("offset", "Start at byte", 0, 0, 1000000000), num("length", "How many bytes to show", 4096, 1, 262144), sel("bytesPerRow", "Bytes per row", "16", [("8", "8"), ("16", "16"), ("32", "32")]),
                          boolean("showAscii", "Show the text column", True), boolean("header", "Show the column numbers", True)], "text",
    limits="Shows up to 256 KB at a time. Use 'Start at byte' to move through bigger files.")

# ======================================================================================================== 4. chunking, encoding and utilities (7)
add("split-file-into-chunks", "utilities", "Split File into Chunks", "បំបែកឯកសារជាបំណែកៗ",
    "Cut a big file into numbered pieces by size or by count. A manifest is included so the pieces can be checked when they are put back together.",
    "កាត់ឯកសារធំជាបំណែកមានលេខ តាមទំហំ ឬតាមចំនួន។ មាន manifest ដើម្បីពិនិត្យបំណែកនៅពេលភ្ជាប់ត្រឡប់មកវិញ។",
    ("File to split", ANY, 1, 1), [sel("mode", "Split by", "size", [("size", "Size of each piece"), ("parts", "Number of pieces")]), num("chunkSize", "Size of each piece", 5, 0.001, 4096),
                                   sel("unit", "Unit", "MB", [("MB", "MB"), ("KB", "KB")]), num("parts", "Number of pieces", 3, 2, 200)], "zip",
    limits="At most 200 pieces, and each piece is at least 1 KB. The pieces come back in one ZIP.")
add("merge-file-chunks", "utilities", "Merge File Chunks", "ភ្ជាប់បំណែកឯកសារ",
    "Put the pieces of a split file back together in the right order. With the manifest from the split tool, the result is checked byte for byte.",
    "ភ្ជាប់បំណែកនៃឯកសារដែលបានបំបែកត្រឡប់មកវិញតាមលំដាប់ត្រឹមត្រូវ។ ជាមួយ manifest ពីឧបករណ៍បំបែក លទ្ធផលត្រូវបានផ្ទៀងផ្ទាត់បៃមួយៗ។",
    ("File chunks (and the .manifest.json file, if you have it)", ANY, 2, 201), [sel("order", "Order of the pieces", "name", [("name", "By file name (part2 before part10)"), ("upload", "The order I uploaded them")]),
                                                                           text("outputName", "Name of the merged file (optional)", placeholder="Taken from the pieces")], "file")
add("file-to-base64", "utilities", "File to Base64", "បំលែងឯកសារទៅ Base64",
    "Encode any file as Base64 text, as a data URI, or in 76-character lines for emails and APIs.",
    "អ៊ិនកូដឯកសារណាមួយជាអក្សរ Base64 ជា data URI ឬជាបន្ទាត់ ៧៦ តួអក្សរ សម្រាប់អ៊ីមែល និង API។",
    ("File", ANY, 1, 1), [sel("format", "Output", "plain", [("plain", "Plain Base64"), ("datauri", "Data URI (data:...;base64,...)"), ("wrapped", "Lines of 76 characters (email style)")]),
                          boolean("urlSafe", "URL-safe alphabet (- and _ instead of + and /)")], "text", limits="Files up to 15 MB. Base64 text is about a third bigger than the file.")
add("base64-file-decoder", "utilities", "Base64 File Decoder", "បកស្រាយ Base64 ទៅឯកសារ",
    "Paste Base64 text or a data URI and download the file it contains. The file type is detected for you.",
    "បិទភ្ជាប់អក្សរ Base64 ឬ data URI ហើយទាញយកឯកសារដែលវាផ្ទុក។ ប្រភេទឯកសារត្រូវបានរកឃើញដោយស្វ័យប្រវត្តិ។",
    None, [area("input", "Base64 text or data URI", "Paste the Base64 text here", "SGVsbG8sIFNoYWRvdyBUb29scyE=", True, 8), text("filename", "File name (optional)", placeholder="decoded", help="Leave empty and the type is detected.")], "file",
    limits="About 1.5 MB of decoded data per run. Web pages and scripts are returned as plain text, never as something that can run.")
add("line-ending-converter", "utilities", "Line Ending Converter", "បំលែងចុងបន្ទាត់",
    "Convert a text file between Windows (CRLF), Linux and macOS (LF) and old Mac (CR) line endings.",
    "បំលែងឯកសារអក្សររវាងចុងបន្ទាត់ Windows (CRLF), Linux និង macOS (LF) និង Mac ចាស់ (CR)។",
    ("Text file", ANY, 1, 1), [sel("to", "Convert to", "lf", [("lf", "LF (Linux, macOS)"), ("crlf", "CRLF (Windows)"), ("cr", "CR (old Mac)")]),
                              sel("finalNewline", "Line break at the end of the file", "keep", [("keep", "Leave as it is"), ("add", "Make sure there is one"), ("remove", "Remove it")])], "file",
    limits="Text files only. Binary files are refused so they are never damaged. UTF-16 files keep their byte order mark.")
add("file-encoding-converter", "utilities", "File Encoding Converter", "បំលែងការអ៊ិនកូដឯកសារ",
    "Re-save a text file in another character encoding, such as UTF-8, UTF-16, Windows-1252 or Shift-JIS, so it opens without garbled letters.",
    "រក្សាទុកឯកសារអក្សរឡើងវិញក្នុងការអ៊ិនកូដតួអក្សរផ្សេង ដូចជា UTF-8, UTF-16, Windows-1252 ឬ Shift-JIS ដើម្បីឲ្យបើកបានដោយគ្មានអក្សរវង្វេង។",
    ("Text file", ANY, 1, 1), [sel("from", "Current encoding", "auto", [("auto", "Detect automatically"), ("utf-8", "UTF-8"), ("utf-16", "UTF-16 (with BOM)"), ("utf-16le", "UTF-16 LE"), ("utf-16be", "UTF-16 BE"), ("utf-32", "UTF-32"),
                                                                     ("windows-1252", "Windows-1252 (Western)"), ("iso-8859-1", "ISO-8859-1 (Latin-1)"), ("iso-8859-15", "ISO-8859-15"), ("windows-1250", "Windows-1250 (Central European)"),
                                                                     ("windows-1251", "Windows-1251 (Cyrillic)"), ("windows-874", "Windows-874 (Thai)"), ("shift-jis", "Shift-JIS (Japanese)"), ("euc-jp", "EUC-JP (Japanese)"),
                                                                     ("euc-kr", "EUC-KR (Korean)"), ("gb18030", "GB18030 (Chinese)"), ("big5", "Big5 (Chinese)"), ("ascii", "ASCII")]),
                              sel("to", "Save as", "utf-8", [("utf-8", "UTF-8"), ("utf-8-bom", "UTF-8 with BOM (best for Excel)"), ("utf-16", "UTF-16 (with BOM)"), ("utf-16be", "UTF-16 BE"), ("utf-32", "UTF-32"),
                                                              ("windows-1252", "Windows-1252 (Western)"), ("iso-8859-1", "ISO-8859-1 (Latin-1)"), ("iso-8859-15", "ISO-8859-15"), ("windows-1250", "Windows-1250 (Central European)"),
                                                              ("windows-1251", "Windows-1251 (Cyrillic)"), ("windows-874", "Windows-874 (Thai)"), ("shift-jis", "Shift-JIS (Japanese)"), ("euc-kr", "EUC-KR (Korean)"),
                                                              ("gb18030", "GB18030 (Chinese)"), ("big5", "Big5 (Chinese)"), ("ascii", "ASCII")]),
                              sel("onError", "If a character does not fit", "strict", [("strict", "Stop and tell me which one"), ("replace", "Replace it with ?")])], "file",
    limits="Text files only. Choose UTF-8 to keep every language, including Khmer. Older encodings cannot hold every character.")
add("sqlite-db-inspector", "utilities", "SQLite Database Inspector", "ពិនិត្យមូលដ្ឋានទិន្នន័យ SQLite",
    "Look inside a SQLite database file: tables, columns, indexes, row counts and a preview of the first rows. It only reads, and never changes the file.",
    "មើលខាងក្នុងឯកសារមូលដ្ឋានទិន្នន័យ SQLite៖ តារាង ជួរឈរ លិបិក្រម ចំនួនជួរ និងការមើលជាមុននៃជួរដំបូងៗ។ វាអានតែប៉ុណ្ណោះ ហើយមិនដែលផ្លាស់ប្តូរឯកសារទេ។",
    ("SQLite database", SQL, 1, 1), [num("previewRows", "Rows to preview per table", 10, 0, 100), boolean("includeSql", "Show the CREATE statements")], "json",
    limits="Opened strictly read-only on a private copy. No SQL you write is ever run. Previews show at most 100 rows per table, with long text and blobs shortened.")

assert len(T) == 28 and len({t["slug"] for t in T}) == 28, len(T)

out = []
for i, t in enumerate(T, 1):
    files = None if t["files"] is None else {"label": t["files"][0], "accept": t["files"][1], "min": t["files"][2], "max": t["files"][3]}
    out.append({
        "code": f"file_{i:03d}",
        "slug": t["slug"],
        "categoryCode": "cat_file",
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
