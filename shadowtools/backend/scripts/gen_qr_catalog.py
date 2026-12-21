#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/qr-barcode-tools.json (22 tools, en + kh).

QR & Barcode Tools make QR codes (Wi-Fi, contact, email, SMS, phone, location, event, WhatsApp, styled, bulk) and 1D barcodes (EAN-13, UPC-A, Code 128, ISBN, bulk), read them back from pictures and PDFs, check digits, and print label sheets. Everything runs on the server with local libraries (segno, python-barcode, zxing-cpp, Pillow, reportlab): no network, no AI. Usage: python3 gen_qr_catalog.py <destination.json>"""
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





IMG = [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".tif", ".tiff"]
LOGO = [".png", ".jpg", ".jpeg", ".webp"]


def color(name, label, default, help=None):
    o = {"name": name, "label": label, "type": "color", "default": default}
    if help:
        o["help"] = help
    return o


EC = lambda default="M": sel("errorCorrection", "Error correction (more survives damage, but the code is denser)", default, [("L", "Low (7%)"), ("M", "Medium (15%)"), ("Q", "Quartile (25%)"), ("H", "High (30%)")])
QRSTYLE = lambda: [EC(), sel("format", "File type", "png", [("png", "PNG image"), ("svg", "SVG image (sharp at any size)")]), num("scale", "Size of each square (pixels)", 8, 1, 40),
                   num("border", "Quiet border (squares)", 4, 0, 20), color("dark", "Square colour", "#000000"), color("light", "Background colour", "#ffffff")]
KINDS = [("code128", "Code 128 (letters, digits, symbols)"), ("ean13", "EAN-13 (shop products)"), ("ean8", "EAN-8 (small products)"), ("upca", "UPC-A (North America)"), ("isbn13", "ISBN-13 (books)"),
         ("isbn10", "ISBN-10 (older books)"), ("code39", "Code 39 (capitals and digits)"), ("itf", "ITF / Interleaved 2 of 5 (digits)")]
BARSTYLE = lambda: [sel("format", "File type", "png", [("png", "PNG image"), ("svg", "SVG image (sharp at any size)")]), num("barWidth", "Width of the thinnest bar (pixels)", 3, 1, 12),
                    num("height", "Height of the bars (pixels)", 100, 20, 600), num("quietZone", "Empty space on each side (bar widths)", 10, 4, 30),
                    boolean("showText", "Show the number under the bars", True), color("dark", "Bar colour", "#000000"), color("light", "Background colour", "#ffffff")]
SHEET = lambda: [sel("pageSize", "Paper size", "A4", [("A4", "A4"), ("Letter", "US Letter")]), num("columns", "Labels across", 3, 1, 8), num("rows", "Labels down", 8, 1, 14),
                 num("margin", "Page margin (mm)", 10, 5, 30), num("gap", "Space between labels (mm)", 2, 0, 10), num("copies", "Copies of each label", 1, 1, 100),
                 num("skipLabels", "Skip this many labels on the first page", 0, 0, 200, help="Use it to print on a sheet whose first labels are already used."),
                 boolean("showText", "Print the text under each code", True), boolean("outline", "Draw a thin outline around each label")]
VALUES_QR = lambda: area("values", "Text or links (one per line)", "https://example.com/one\nhttps://example.com/two", "https://example.com/one\nhttps://example.com/two\nTable 5", rows=8, help="Up to 200 lines.")
LIM = {
    "qr": "A QR code holds about 2,000 characters at most. Colours need strong contrast: a dark code on a light background scans best. Always test a printed code before you use it.",
    "barcode": "Check digits are added or verified for you. A wrong length, a letter in a numeric code or a bad check digit is refused with a clear message. Test a printed barcode with a scanner before you use it.",
    "scan": "Nothing is opened, followed or run: you only see the text in the code. Large pictures are limited in size, and PDFs in size and in the number of pages scanned.",
    "sheet": "Up to 200 different values, 1,000 labels and 40 pages. Codes are drawn sharply, so print at 100% scale (no 'fit to page').",
}
T = []


def add(slug, group, en, kh, den, dkh, files, options, output, limits=None):
    T.append(dict(slug=slug, group=group, en=en, kh=kh, den=den, dkh=dkh, files=files, options=options, output=output, limits=limits))


# ===================================================================================================== 1. QR generators (10)
add("wifi-qr-generator", "qr", "Wi-Fi QR Code Generator", "បង្កើត QR Code Wi-Fi",
    "Make a QR code that lets guests join your Wi-Fi by scanning it, without typing the password. Special characters in the name or password are handled for you.",
    "បង្កើត QR code ដែលអនុញ្ញាតឲ្យភ្ញៀវភ្ជាប់ Wi-Fi របស់អ្នកដោយស្កេន ដោយមិនចាំបាច់វាយពាក្យសម្ងាត់។ តួអក្សរពិសេសក្នុងឈ្មោះ ឬពាក្យសម្ងាត់ត្រូវបានគ្រប់គ្រងឲ្យអ្នក។",
    None, [text("ssid", "Network name (SSID)", required=True, placeholder="MyHomeWiFi"), sel("security", "Security", "WPA", [("WPA", "WPA / WPA2 / WPA3 (most networks)"), ("WEP", "WEP (old)"), ("nopass", "No password (open network)")]),
           text("password", "Password", placeholder="At least 8 characters for WPA"), boolean("hidden", "The network is hidden")] + QRSTYLE(), "png|svg",
    "Anyone who scans the code can join the network, so only share or print it where you are happy for people to connect. The password is stored inside the code itself.")
add("vcard-qr-generator", "qr", "vCard Contact QR Code Generator", "បង្កើត QR Code បណ្ណាក់ទំនាក់ទំនង vCard",
    "Make a QR code with your contact details. Scanning it lets someone save your name, phone, email and address in one tap.",
    "បង្កើត QR code ដែលមានព័ត៌មានទំនាក់ទំនងរបស់អ្នក។ ការស្កេនវាអនុញ្ញាតឲ្យអ្នកដទៃរក្សាទុកឈ្មោះ ទូរស័ព្ទ អ៊ីមែល និងអាសយដ្ឋានរបស់អ្នកដោយចុចតែម្តង។",
    None, [text("firstName", "First name", placeholder="Dara"), text("lastName", "Last name", placeholder="Sok"), text("organization", "Company"), text("jobTitle", "Job title"),
           text("phone", "Work phone", placeholder="+85523123456"), text("mobile", "Mobile phone", placeholder="+85512345678"), text("email", "Email", placeholder="name@example.com"),
           text("website", "Website", placeholder="https://example.com"), text("street", "Street"), text("city", "City"), text("region", "Province or state"), text("postalCode", "Postal code"),
           text("country", "Country"), area("note", "Note", "Anything else", "", required=False, rows=3)] + QRSTYLE(), "png|svg",
    "Fill in at least a name or a company. Every field is escaped, so semicolons, commas and line breaks cannot change other fields. The more you add, the denser the code.")
add("email-qr-generator", "qr", "Email QR Code Generator", "បង្កើត QR Code អ៊ីមែល",
    "Make a QR code that opens a new email with the address, subject and message already filled in.",
    "បង្កើត QR code ដែលបើកអ៊ីមែលថ្មី ដោយមានអាសយដ្ឋាន ប្រធានបទ និងសារបំពេញរួចរាល់។",
    None, [text("to", "Send to", required=True, placeholder="hello@example.com"), text("cc", "Copy to (optional)"), text("subject", "Subject"), area("body", "Message", "Hello,", "", required=False, rows=4)] + QRSTYLE(), "png|svg")
add("sms-qr-generator", "qr", "SMS QR Code Generator", "បង្កើត QR Code សារ SMS",
    "Make a QR code that opens a text message to a number with your message already written.",
    "បង្កើត QR code ដែលបើកសារអត្ថបទទៅកាន់លេខមួយ ដោយមានសាររបស់អ្នកសរសេររួចរាល់។",
    None, [text("number", "Phone number", required=True, placeholder="+85512345678"), area("message", "Message", "Hello!", "", required=False, rows=3)] + QRSTYLE(), "png|svg")
add("phone-qr-generator", "qr", "Phone Number QR Code Generator", "បង្កើត QR Code លេខទូរស័ព្ទ",
    "Make a QR code that starts a phone call to your number when it is scanned.",
    "បង្កើត QR code ដែលចាប់ផ្តើមហៅទូរស័ព្ទទៅលេខរបស់អ្នកនៅពេលស្កេន។",
    None, [text("number", "Phone number", required=True, placeholder="+85512345678")] + QRSTYLE(), "png|svg")
add("geo-location-qr-generator", "qr", "Location QR Code Generator", "បង្កើត QR Code ទីតាំង",
    "Make a QR code that opens a place on the map. Enter the latitude and longitude, and a name if you like.",
    "បង្កើត QR code ដែលបើកទីកន្លែងមួយនៅលើផែនទី។ បញ្ចូលរយៈទទឹង រយៈបណ្តោយ និងឈ្មោះប្រសិនបើចង់បាន។",
    None, [text("latitude", "Latitude", required=True, placeholder="11.5564", help="A number from -90 to 90."), text("longitude", "Longitude", required=True, placeholder="104.9282", help="A number from -180 to 180."),
           text("label", "Place name (optional)", placeholder="Independence Monument"), sel("style", "Link type", "geo", [("geo", "Map app link (geo:)"), ("maps", "Google Maps web link")])] + QRSTYLE(), "png|svg",
    "Coordinates outside the valid range are refused. Write them as decimal numbers, for example 11.5564 and 104.9282.")
add("calendar-event-qr-generator", "qr", "Calendar Event QR Code Generator", "បង្កើត QR Code ព្រឹត្តិការណ៍ប្រតិទិន",
    "Make a QR code that adds an event to a calendar: title, date and time, place and notes.",
    "បង្កើត QR code ដែលបន្ថែមព្រឹត្តិការណ៍ទៅក្នុងប្រតិទិន៖ ចំណងជើង កាលបរិច្ឆេទ និងម៉ោង ទីកន្លែង និងកំណត់ចំណាំ។",
    None, [text("title", "Event title", required=True, placeholder="Team meeting"), text("startDate", "Start date", required=True, placeholder="2026-12-31", help="Write it as YYYY-MM-DD."),
           text("startTime", "Start time", placeholder="09:00", help="Write it as HH:MM, 24 hours."), text("endDate", "End date (optional)", placeholder="2026-12-31"), text("endTime", "End time (optional)", placeholder="10:00"),
           boolean("allDay", "All-day event"), sel("timezone", "Time", "floating", [("floating", "Local time of whoever scans it"), ("utc", "UTC (the same moment everywhere)")]),
           text("location", "Place"), area("description", "Notes", "", "", required=False, rows=3)] + QRSTYLE(), "png|svg",
    "Every field is escaped so line breaks and semicolons cannot add fake event fields. An event cannot end before it starts.")
add("whatsapp-qr-generator", "qr", "WhatsApp QR Code Generator", "បង្កើត QR Code WhatsApp",
    "Make a QR code that opens a WhatsApp chat with your number, with an optional first message.",
    "បង្កើត QR code ដែលបើកការជជែក WhatsApp ជាមួយលេខរបស់អ្នក ជាមួយសារដំបូងតាមជម្រើស។",
    None, [text("number", "WhatsApp number with country code", required=True, placeholder="85512345678", help="No leading 0 and no spaces, for example 85512345678 for Cambodia."), area("message", "First message (optional)", "Hello!", "", required=False, rows=3)] + QRSTYLE(), "png|svg")
add("styled-qr-code-generator", "qr", "Styled QR Code Generator", "បង្កើត QR Code មានរចនាប័ទ្ម",
    "Make a QR code with rounded squares or dots, a colour gradient and your logo in the middle. The result is checked by scanning it back.",
    "បង្កើត QR code ដែលមានការេមូល ឬចំណុច ពណ៌ gradient និងឡូហ្គោរបស់អ្នកនៅកណ្តាល។ លទ្ធផលត្រូវបានពិនិត្យដោយស្កេនត្រឡប់មកវិញ។",
    ("Logo (optional)", LOGO, 0, 1), [area("text", "Text or link", "https://example.com", "https://example.com", required=True, rows=3), sel("shape", "Square shape", "rounded", [("rounded", "Rounded"), ("dots", "Dots"), ("square", "Square")]),
           sel("eyes", "Corner squares", "rounded", [("rounded", "Rounded"), ("square", "Square")]), color("dark", "Code colour", "#111827"), color("dark2", "Second colour for a gradient", "#111827", help="Choose a different colour from the first to make a gradient."),
           color("light", "Background colour", "#ffffff"), num("logoSize", "Logo size (% of the code)", 20, 10, 24), num("scale", "Size of each square (pixels)", 12, 4, 30), num("border", "Quiet border (squares)", 4, 2, 12),
           EC("M")], "png",
    "With a logo the code always uses high error correction. Keep the logo small and the colours dark on light, and test the printed code. The tool tells you if it could not read its own result.")
add("bulk-qr-code-generator", "qr", "Bulk QR Code Generator", "បង្កើត QR Code ច្រើនក្នុងពេលតែមួយ",
    "Make many QR codes at once from a list of texts or links. You get a ZIP with one image for each line and a list of the files.",
    "បង្កើត QR code ច្រើនក្នុងពេលតែមួយពីបញ្ជីអត្ថបទ ឬតំណ។ អ្នកទទួលបាន ZIP ដែលមានរូបភាពមួយសម្រាប់បន្ទាត់នីមួយៗ និងបញ្ជីឯកសារ។",
    None, [VALUES_QR(), text("prefix", "File name start", default="qr", placeholder="qr"), sel("format", "File type", "png", [("png", "PNG images"), ("svg", "SVG images")]), EC(), num("scale", "Size of each square (pixels)", 6, 1, 20),
           num("border", "Quiet border (squares)", 4, 0, 10), color("dark", "Square colour", "#000000"), color("light", "Background colour", "#ffffff")], "zip",
    "Up to 200 lines per batch. File names are made safe, and the list file protects against spreadsheet formulas.")

# ===================================================================================================== 2. 1D barcode generators (6)
add("barcode-generator", "barcode", "Barcode Generator", "បង្កើតបាកូដ",
    "Make a barcode of the type you choose: Code 128, EAN-13, EAN-8, UPC-A, ISBN, Code 39 or ITF.",
    "បង្កើតបាកូដតាមប្រភេទដែលអ្នកជ្រើស៖ Code 128, EAN-13, EAN-8, UPC-A, ISBN, Code 39 ឬ ITF។",
    None, [sel("type", "Barcode type", "code128", KINDS), text("value", "Value", required=True, placeholder="Hello-123", help="Numeric types take digits only. EAN, UPC and ISBN: leave off the last digit and it is added for you.")] + BARSTYLE(), "png|svg", LIM["barcode"])
add("ean13-barcode-generator", "barcode", "EAN-13 Barcode Generator", "បង្កើតបាកូដ EAN-13",
    "Make an EAN-13 barcode for a product. Type 12 digits and the check digit is added, or type all 13 and it is verified.",
    "បង្កើតបាកូដ EAN-13 សម្រាប់ផលិតផល។ វាយ ១២ ខ្ទង់ ហើយខ្ទង់ត្រួតពិនិត្យនឹងត្រូវបានបន្ថែម ឬវាយទាំង ១៣ ខ្ទង់ដើម្បីផ្ទៀងផ្ទាត់។",
    None, [text("value", "12 or 13 digits", required=True, placeholder="590123412345")] + BARSTYLE(), "png|svg", LIM["barcode"])
add("upca-barcode-generator", "barcode", "UPC-A Barcode Generator", "បង្កើតបាកូដ UPC-A",
    "Make a UPC-A barcode for a product sold in North America. Type 11 digits and the check digit is added, or type all 12 and it is verified.",
    "បង្កើតបាកូដ UPC-A សម្រាប់ផលិតផលលក់នៅអាមេរិកខាងជើង។ វាយ ១១ ខ្ទង់ ហើយខ្ទង់ត្រួតពិនិត្យនឹងត្រូវបានបន្ថែម ឬវាយទាំង ១២ ខ្ទង់ដើម្បីផ្ទៀងផ្ទាត់។",
    None, [text("value", "11 or 12 digits", required=True, placeholder="03600029145")] + BARSTYLE(), "png|svg", LIM["barcode"])
add("code128-barcode-generator", "barcode", "Code 128 Barcode Generator", "បង្កើតបាកូដ Code 128",
    "Make a Code 128 barcode for any keyboard text, such as order numbers, serial numbers and tracking codes.",
    "បង្កើតបាកូដ Code 128 សម្រាប់អត្ថបទក្តារចុចណាមួយ ដូចជាលេខបញ្ជាទិញ លេខស៊េរី និងលេខតាមដាន។",
    None, [text("value", "Text", required=True, placeholder="ORDER-2026-0042", help="Standard keyboard characters only, up to 80.")] + BARSTYLE(), "png|svg",
    "Code 128 holds standard keyboard characters only. For Khmer text or links use a QR code. " + LIM["barcode"])
add("isbn-barcode-generator", "barcode", "ISBN Barcode Generator", "បង្កើតបាកូដ ISBN",
    "Make the barcode for a book from its ISBN-10 or ISBN-13. Hyphens are ignored and the check digit is verified.",
    "បង្កើតបាកូដសម្រាប់សៀវភៅពី ISBN-10 ឬ ISBN-13 របស់វា។ សញ្ញាដាច់ត្រូវបានមិនយកចិត្តទុកដាក់ ហើយខ្ទង់ត្រួតពិនិត្យត្រូវបានផ្ទៀងផ្ទាត់។",
    None, [text("value", "ISBN", required=True, placeholder="978-0-306-40615-7")] + BARSTYLE(), "png|svg",
    "An ISBN-10 is printed as its EAN-13 form (978 + the first nine digits + a new check digit). " + LIM["barcode"])
add("bulk-barcode-generator", "barcode", "Bulk Barcode Generator", "បង្កើតបាកូដច្រើនក្នុងពេលតែមួយ",
    "Make many barcodes at once from a list. You get a ZIP with one image for each line and a list of the files. A bad line is reported with its number.",
    "បង្កើតបាកូដច្រើនក្នុងពេលតែមួយពីបញ្ជី។ អ្នកទទួលបាន ZIP ដែលមានរូបភាពមួយសម្រាប់បន្ទាត់នីមួយៗ និងបញ្ជីឯកសារ។ បន្ទាត់ខុសត្រូវបានរាយការណ៍ជាមួយលេខរបស់វា។",
    None, [sel("type", "Barcode type", "code128", KINDS), area("values", "Values (one per line)", "ORDER-001\nORDER-002", "ORDER-001\nORDER-002\nORDER-003", rows=8, help="Up to 200 lines."),
           text("prefix", "File name start", default="barcode", placeholder="barcode")] + BARSTYLE(), "zip",
    "Up to 200 lines per batch. " + LIM["barcode"])

# ===================================================================================================== 3. scanning and checksums (4)
add("qr-code-scanner", "scan", "QR Code Scanner", "ស្កេន QR Code ពីរូបភាព",
    "Read QR codes from pictures: upload a screenshot or a photo and see the text, link, Wi-Fi name or contact inside. Nothing is opened for you.",
    "អាន QR code ពីរូបភាព៖ ផ្ទុកឡើងរូបថតអេក្រង់ ឬរូបថត ហើយមើលអត្ថបទ តំណ ឈ្មោះ Wi-Fi ឬទំនាក់ទំនងដែលនៅខាងក្នុង។ គ្មានអ្វីត្រូវបានបើកឲ្យអ្នកទេ។",
    ("Pictures with QR codes", IMG, 1, 10), [boolean("tryHarder", "Try harder (rotated, small or low-contrast codes)", True)], "json", LIM["scan"])
add("barcode-scanner", "scan", "Barcode Scanner", "ស្កេនបាកូដពីរូបភាព",
    "Read 1D barcodes (EAN, UPC, Code 128, Code 39, ITF and more) from pictures and see the numbers.",
    "អានបាកូដ 1D (EAN, UPC, Code 128, Code 39, ITF និងច្រើនទៀត) ពីរូបភាព ហើយមើលលេខ។",
    ("Pictures with barcodes", IMG, 1, 10), [boolean("includeQr", "Also read QR codes in the picture"), boolean("tryHarder", "Try harder (rotated, small or low-contrast codes)", True)], "json", LIM["scan"])
add("qr-from-pdf-scanner", "scan", "QR Code Scanner for PDF", "ស្កេន QR Code ពី PDF",
    "Find and read QR codes on the pages of a PDF, such as invoices, tickets and forms. You see which page each code is on.",
    "ស្វែងរក និងអាន QR code នៅលើទំព័រនៃ PDF ដូចជាវិក្កយបត្រ សំបុត្រ និងទម្រង់បែបបទ។ អ្នកឃើញថាកូដនីមួយៗនៅទំព័រណា។",
    ("PDF file", [".pdf"], 1, 1), [num("maxPages", "Most pages to scan", 20, 1, 50), num("dpi", "Scan quality (DPI)", 150, 72, 300, help="Higher finds smaller codes but takes longer."),
                                    boolean("includeBarcodes", "Also read 1D barcodes"), boolean("onlyPagesWithCodes", "List only pages that have a code", True), boolean("tryHarder", "Try harder", True)], "json",
    "Only the first pages are scanned (at most 50). " + LIM["scan"])
add("barcode-check-digit-validator", "scan", "Barcode Check Digit Validator", "ពិនិត្យខ្ទង់ត្រួតពិនិត្យបាកូដ",
    "Check or calculate the last digit of EAN-13, EAN-8, UPC-A and ISBN codes. Paste a list and see which ones are right.",
    "ពិនិត្យ ឬគណនាខ្ទង់ចុងក្រោយនៃកូដ EAN-13, EAN-8, UPC-A និង ISBN។ បិទភ្ជាប់បញ្ជី ហើយមើលថាកូដណាត្រឹមត្រូវ។",
    None, [area("codes", "Codes (one per line)", "5901234123457\n0306406152", "5901234123457\n5901234123458\n036000291452\n0306406152", rows=8, help="Up to 1,000 lines. Spaces and hyphens are ignored."),
           sel("mode", "What to do", "validate", [("validate", "Check the last digit"), ("calculate", "Work out the last digit (enter codes without it)")]),
           sel("type", "Code type", "auto", [("auto", "Detect from the length"), ("ean13", "EAN-13"), ("ean8", "EAN-8"), ("upca", "UPC-A"), ("isbn13", "ISBN-13"), ("isbn10", "ISBN-10")])], "json",
    "A correct check digit shows the number is well formed, not that the product exists.")

# ===================================================================================================== 4. label sheets (2)
add("qr-label-sheet-generator", "sheet", "QR Code Label Sheet Generator", "បង្កើតសន្លឹកស្លាកដែលមាន QR Code",
    "Lay out QR codes on a printable PDF sheet of labels, for example 3 across and 8 down on A4. Add a caption under each code.",
    "រៀបចំ QR code នៅលើសន្លឹក PDF ស្លាកដែលអាចបោះពុម្ពបាន ឧទាហរណ៍ ៣ ឆ្លងកាត់ និង ៨ ចុះក្រោមលើ A4។ បន្ថែមចំណងជើងក្រោមកូដនីមួយៗ។",
    None, [VALUES_QR(), EC()] + SHEET(), "pdf", LIM["sheet"])
add("barcode-label-sheet-generator", "sheet", "Barcode Label Sheet Generator", "បង្កើតសន្លឹកស្លាកដែលមានបាកូដ",
    "Lay out barcodes on a printable PDF sheet of labels for products, shelves or inventory. A bad value is reported with its line number.",
    "រៀបចំបាកូដនៅលើសន្លឹក PDF ស្លាកដែលអាចបោះពុម្ពបាន សម្រាប់ផលិតផល ធ្នើ ឬស្តុក។ តម្លៃខុសត្រូវបានរាយការណ៍ជាមួយលេខបន្ទាត់។",
    None, [sel("type", "Barcode type", "code128", KINDS), area("values", "Values (one per line)", "ITEM-0001\nITEM-0002", "ITEM-0001\nITEM-0002\nITEM-0003", rows=8, help="Up to 200 lines.")] + SHEET(), "pdf", LIM["sheet"])

assert len(T) == 22 and len({t["slug"] for t in T}) == 22, len(T)
out = []
for i, t in enumerate(T, 1):
    files = None if t["files"] is None else {"label": t["files"][0], "accept": t["files"][1], "min": t["files"][2], "max": t["files"][3]}
    out.append({
        "code": f"qr_{i:03d}", "slug": t["slug"], "categoryCode": "cat_qr", "name": t["en"], "khName": t["kh"], "shortDescription": t["den"], "khShortDesc": t["dkh"],
        "limitations": t["limits"] or LIM[t["group"]], "group": t["group"], "strategy": "SERVER_PYTHON", "engineCode": t["slug"], "status": "READY", "sortOrder": i,
        "definition": {"files": files, "options": t["options"], "output": t["output"]},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
