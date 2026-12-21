#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/text-tools.json (30 tools, en + kh).

Every Text Tool is a text tool: the form has an `input` textarea (plus a few simple options) and the result is shown as text with
one-click Copy and Download. No uploaded file, no network, no AI. Usage: python3 gen_text_catalog.py <destination.json>"""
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


def area(name, label, placeholder, example, required=True, rows=8):
    return {"name": name, "label": label, "type": "textarea", "required": required, "placeholder": placeholder, "example": example, "rows": rows}


def INPUT(label, placeholder, example, rows=8):
    return area("input", label, placeholder, example, True, rows)


UNIQUE = lambda default=True: boolean("unique", "Remove duplicates", default)
SORT = lambda: sel("sort", "Order", "none", [("none", "Keep the order found"), ("az", "A to Z"), ("za", "Z to A")])
LISTFMT = lambda: sel("listFormat", "Show the list as", "lines", [("lines", "One per line"), ("comma", "Separated by commas"), ("json", "JSON list")])

LIM = {
    "clean": "Text up to 1,000,000 characters per run. The result is shown as text that you can copy or download.",
    "lines": "Text up to 1,000,000 characters per run. Lines can end with Windows, Mac or Linux line breaks.",
    "extract": "Text up to 1,000,000 characters per run. Up to 100,000 matches are listed.",
    "transform": "Short texts work best (up to 20,000 characters for the style and cipher tools). Everything runs on the server with no outside services.",
}

T = []


def add(slug, group, en, kh, den, dkh, options, limits=None):
    T.append(dict(slug=slug, group=group, en=en, kh=kh, den=den, dkh=dkh, options=options, limits=limits))


# ======================================================================================================== 1. clean, format & whitespace (8)
add("remove-extra-spaces", "clean", "Remove Extra Spaces", "លុបចន្លោះលើស",
    "Turn double and triple spaces into one, trim every line and fix odd no-break spaces, so pasted text looks clean.",
    "ប្តូរចន្លោះពីរ ឬបីជាមួយ កាត់ចន្លោះដើម និងចុងបន្ទាត់ និងកែចន្លោះចម្លែក ដើម្បីឲ្យអក្សរដែលបិទភ្ជាប់មើលទៅស្អាត។",
    [INPUT("Text", "Paste text with extra spaces here", "  Hello     world,   this   text   has   too    many spaces.  \n\tSecond   line   with  a tab.  "),
     boolean("trimLines", "Trim spaces at the start and end of every line", True), boolean("keepIndent", "Keep the indentation at the start of lines"),
     boolean("fixSpecial", "Treat no-break and wide spaces as normal spaces", True)])
add("remove-line-breaks", "clean", "Remove Line Breaks", "លុបការចុះបន្ទាត់",
    "Join broken lines into one flowing paragraph, for text copied from a PDF, an email or a chat.",
    "ភ្ជាប់បន្ទាត់ដែលដាច់ៗ ឲ្យទៅជាកថាខណ្ឌតែមួយ សម្រាប់អក្សរដែលចម្លងពី PDF អ៊ីមែល ឬការជជែក។",
    [INPUT("Text", "Paste text with line breaks here", "This sentence was copied\nfrom a PDF and every line\nends too early.\n\nThis is a new paragraph\nwith two lines."),
     sel("replaceWith", "Replace each line break with", "space", [("space", "A space"), ("nothing", "Nothing (join directly)"), ("comma", "A comma and a space"), ("custom", "My own text")]),
     text("custom", "My own text", placeholder="For example  |  ", example=" | "), boolean("keepParagraphs", "Keep blank lines between paragraphs"),
     boolean("trim", "Trim spaces around every line", True)])
add("add-line-breaks", "clean", "Add Line Breaks", "បន្ថែមការចុះបន្ទាត់",
    "Wrap long text at a set width, or start a new line after every sentence, every few words or after a character you choose.",
    "ចុះបន្ទាត់អក្សរវែងតាមទទឹងដែលកំណត់ ឬចុះបន្ទាត់ថ្មីបន្ទាប់ពីប្រយោគនីមួយៗ ពាក្យមួយចំនួន ឬតួអក្សរដែលអ្នកជ្រើស។",
    [INPUT("Text", "Paste your text here", "Shadow Tools is a free set of online tools. It works in your browser. You do not need to sign up! Try it now."),
     sel("mode", "Start a new line", "width", [("width", "When a line gets too long"), ("sentence", "After every sentence"), ("words", "After every few words"), ("delimiter", "After a character or text")]),
     num("width", "Maximum line width (characters)", 80, 10, 500), num("words", "Words per line", 10, 1, 200),
     text("delimiter", "Break after this text", placeholder="For example a comma , or a semicolon ;", example=","), boolean("keepDelimiter", "Keep that text at the end of the line", True)],
    limits="Sentences are found by . ! ? and the Khmer full stops, so an abbreviation such as Mr. also starts a new line.")
add("remove-empty-lines", "clean", "Remove Empty Lines", "លុបបន្ទាត់ទទេ",
    "Delete blank lines, or keep just one blank line between blocks of text.",
    "លុបបន្ទាត់ទទេ ឬទុកបន្ទាត់ទទេតែមួយរវាងប្លុកអក្សរ។",
    [INPUT("Text", "Paste text with blank lines here", "First line\n\n\nSecond line\n   \nThird line\n\n\n\nLast line"),
     sel("mode", "What to do", "all", [("all", "Remove all empty lines"), ("collapse", "Keep at most one empty line in a row")]),
     boolean("whitespaceOnly", "Treat lines that only contain spaces as empty", True), boolean("trimEnds", "Also remove empty lines at the very start and end (when keeping one)", True)])
add("strip-punctuation-symbols", "clean", "Remove Punctuation and Symbols", "លុបសញ្ញាវណ្ណយុត្តិ និងនិមិត្តសញ្ញា",
    "Strip commas, full stops, quotes, brackets and symbols such as $ and +, in any language, and choose which characters to keep.",
    "លុបក្បៀស ចុច សញ្ញាសម្រង់ វង់ក្រចក និងនិមិត្តសញ្ញាដូចជា $ និង + ក្នុងភាសាណាក៏បាន ហើយជ្រើសតួអក្សរដែលចង់រក្សាទុក។",
    [INPUT("Text", "Paste your text here", "Hello, World! It's 50% off - today only (limited stock) & more... សួស្តី។"),
     sel("remove", "Remove", "both", [("both", "Punctuation and symbols"), ("punctuation", "Punctuation only"), ("symbols", "Symbols only (such as $ + = <)")]),
     text("keep", "Characters to keep (optional)", placeholder="For example '-", example="'-", help="Type every character you want to keep, with no spaces between them."),
     sel("replaceWith", "Replace each removed character with", "nothing", [("nothing", "Nothing"), ("space", "A space")])],
    limits="Letters, digits and Khmer vowel signs are never removed. The Khmer full stops are removed as punctuation.")
add("normalize-unicode-text", "clean", "Normalize Unicode Text", "រៀបចំអក្សរ Unicode ឲ្យត្រឹមត្រូវ",
    "Fix text that looks the same but is built differently: combine accents, remove invisible characters, straighten curly quotes and more.",
    "កែអក្សរដែលមើលទៅដូចគ្នាតែសាងសង់ខុសគ្នា៖ បញ្ចូលសញ្ញាសំឡេង លុបតួអក្សរមើលមិនឃើញ ធ្វើឲ្យសញ្ញាសម្រង់កោងត្រង់ និងច្រើនទៀត។",
    [INPUT("Text", "Paste text with strange characters here", "Café “quoted” — text… with odd spaces and a zero-width​ space"),
     sel("form", "Unicode form", "NFC", [("NFC", "NFC - combine letters and accents (best for most uses)"), ("NFD", "NFD - split letters and accents"),
                                          ("NFKC", "NFKC - also turn fancy letters into plain ones"), ("NFKD", "NFKD - split and turn fancy letters into plain ones")]),
     sel("invisible", "Invisible characters", "safe", [("safe", "Remove unwanted marks (keeps the joiners that Khmer needs)"), ("none", "Keep everything"), ("all", "Remove all, including zero-width spaces and joiners")]),
     boolean("fixSpaces", "Turn odd spaces into normal spaces", True), boolean("simplifyPunctuation", "Straighten curly quotes, long dashes and the ellipsis"),
     boolean("stripAccents", "Remove accents from Latin letters (e with an accent becomes e)")],
    limits="Removing all invisible characters can break Khmer, Persian and Indic words that use joiners, so the default keeps them.")
add("find-and-replace-text", "clean", "Find and Replace Text", "ស្វែងរក និងជំនួសអក្សរ",
    "Replace every match of a word or phrase in one go. Plain text by default, with optional whole-word and pattern (regex) modes.",
    "ជំនួសរាល់ពាក្យ ឬឃ្លាដែលត្រូវគ្នាក្នុងពេលតែមួយ។ លំនាំដើមជាអក្សរធម្មតា ហើយមានជម្រើសពាក្យទាំងមូល និងលំនាំ (regex)។",
    [INPUT("Text", "Paste your text here", "The cat sat on the mat. Cat naps are long, and a cat loves a warm mat."),
     text("find", "Find", required=True, placeholder="The word or text to find", example="cat"), text("replace", "Replace with", placeholder="Leave empty to delete the match", example="dog"),
     sel("mode", "Match", "plain", [("plain", "Exact text"), ("word", "Whole words only"), ("regex", "Pattern (regex)")]),
     boolean("caseSensitive", "Match upper and lower case exactly", True), boolean("multiline", "In pattern mode, ^ and $ match every line", True),
     num("maxReplacements", "Replace only the first matches (0 = replace all)", 0, 0, 1000000)],
    limits="Pattern mode accepts up to 200,000 characters of text and patterns up to 1,000 characters, and stops patterns that run too long. Use \\1 and \\2 in the replacement to reuse groups.")
add("indent-unindent-text", "clean", "Indent or Unindent Text", "ចូល ឬដកការចូលបន្ទាត់អក្សរ",
    "Add spaces or tabs to the start of every line, or remove them again, for code, lists and quotes.",
    "បន្ថែមចន្លោះ ឬ tab នៅដើមបន្ទាត់នីមួយៗ ឬដកវាចេញ សម្រាប់កូដ បញ្ជី និងការដកស្រង់។",
    [INPUT("Text", "Paste your text here", "first line\nsecond line\n\nfourth line"),
     sel("action", "Action", "indent", [("indent", "Indent (add)"), ("unindent", "Unindent (remove)")]), num("size", "How many spaces or tabs", 4, 1, 16),
     sel("style", "Indent with", "spaces", [("spaces", "Spaces"), ("tabs", "Tabs")]), boolean("skipEmpty", "Leave empty lines untouched", True)])

# ======================================================================================================== 2. line operations, lists & tables (8)
add("reverse-text", "lines", "Reverse Text", "បញ្ច្រាសអក្សរ",
    "Flip text backwards, reverse the order of words or lines, or reverse the letters inside each word. Accents and Khmer syllables stay intact.",
    "បញ្ច្រាសអក្សរទៅក្រោយ ប្តូរលំដាប់ពាក្យ ឬបន្ទាត់ ឬបញ្ច្រាសអក្សរក្នុងពាក្យនីមួយៗ។ សញ្ញាសំឡេង និងព្យាង្គខ្មែរនៅដដែល។",
    [INPUT("Text", "Type or paste text to reverse", "Hello World\nShadow Tools is fun", rows=6),
     sel("mode", "Reverse", "characters", [("characters", "Every character (hello becomes olleh)"), ("words", "The order of words on each line"), ("lines", "The order of lines"),
                                            ("letters-in-words", "The letters inside each word")])])
add("shuffle-lines", "lines", "Shuffle Lines", "លាយបន្ទាត់",
    "Put the lines of a list in random order, for raffles, quizzes and fair draws. Add a seed to get the same order again.",
    "តម្រៀបបន្ទាត់នៃបញ្ជីតាមលំដាប់ចៃដន្យ សម្រាប់ការចាប់ឆ្នោត សំណួរ និងការចាប់ជ្រើសរើសដោយយុត្តិធម៌។ ដាក់ seed ដើម្បីបានលំដាប់ដដែលម្តងទៀត។",
    [INPUT("Lines", "Paste a list, one item on each line", "Sok\nDara\nSreyleak\nVisal\nMony\nChenda"),
     boolean("keepFirst", "Keep the first line in place (for example a header)"), boolean("removeEmpty", "Remove empty lines"),
     text("seed", "Seed (optional)", placeholder="Any word or number", help="Use the same seed to get the same order again. Leave it empty for a different order every time.")])
add("add-line-numbers", "lines", "Add Line Numbers", "បន្ថែមលេខបន្ទាត់",
    "Number every line of your text with the style, start number and step you choose.",
    "ដាក់លេខលើបន្ទាត់នីមួយៗនៃអក្សររបស់អ្នក តាមរបៀប លេខចាប់ផ្តើម និងជំហានដែលអ្នកជ្រើស។",
    [INPUT("Text", "Paste your lines here", "Buy rice\nCall the bank\n\nSend the report\nBook a ticket"),
     num("start", "Start at", 1, 0, 1000000000), num("step", "Step", 1, 1, 1000),
     sel("style", "Style", "dot", [("dot", "1. text"), ("paren", "1) text"), ("colon", "1: text"), ("dash", "1 - text"), ("space", "1 text"), ("tab", "1 (tab) text"), ("custom", "My own separator")]),
     text("custom", "My own separator", placeholder="For example  |  ", example=" | "),
     sel("pad", "Line up the numbers", "none", [("none", "No padding"), ("spaces", "Pad with spaces"), ("zeros", "Pad with zeros (001, 002)")]),
     boolean("skipEmpty", "Do not number empty lines")])
add("add-prefix-suffix-lines", "lines", "Add Prefix or Suffix to Lines", "បន្ថែមអក្សរមុខ ឬក្រោយបន្ទាត់",
    "Put the same text at the start, the end or both ends of every line, for quotes, bullets, SQL lists and code.",
    "ដាក់អក្សរដូចគ្នានៅដើម ចុង ឬទាំងពីរនៃបន្ទាត់នីមួយៗ សម្រាប់សញ្ញាសម្រង់ ចំណុច បញ្ជី SQL និងកូដ។",
    [INPUT("Lines", "Paste your lines here", "apple\nbanana\n\ncherry"),
     text("prefix", "Text at the start of every line", placeholder="For example '", example="'"), text("suffix", "Text at the end of every line", placeholder="For example ',", example="',"),
     boolean("skipEmpty", "Leave empty lines untouched", True), boolean("trim", "Trim spaces around every line first")],
    limits="Type a prefix, a suffix or both. Spaces you type are kept.")
add("filter-lines", "lines", "Filter Lines", "ច្រោះបន្ទាត់",
    "Keep only the lines that contain a word, start or end with it, match it exactly or fit a pattern, or remove those lines instead.",
    "រក្សាតែបន្ទាត់ដែលមានពាក្យ ចាប់ផ្តើម ឬបញ្ចប់ដោយពាក្យនោះ ត្រូវគ្នាពិតប្រាកដ ឬត្រូវនឹងលំនាំ ឬលុបបន្ទាត់ទាំងនោះវិញ។",
    [INPUT("Lines", "Paste your lines here", "2024-05-01 INFO Server started\n2024-05-01 ERROR Disk is full\n2024-05-02 INFO User signed in\n2024-05-02 ERROR Payment failed"),
     text("pattern", "Look for", required=True, placeholder="The word, text or pattern to look for", example="ERROR"),
     sel("mode", "A line matches when it", "contains", [("contains", "Contains the text"), ("starts", "Starts with the text"), ("ends", "Ends with the text"), ("equals", "Is exactly the text"), ("regex", "Fits the pattern (regex)")]),
     sel("action", "Then", "keep", [("keep", "Keep the matching lines"), ("remove", "Remove the matching lines")]), boolean("caseSensitive", "Match upper and lower case exactly")],
    limits="Pattern mode accepts up to 200,000 characters of text and patterns up to 1,000 characters, and stops patterns that run too long.")
add("extract-column-from-text", "lines", "Extract Column from Text", "ទាញយកជួរឈរពីអក្សរ",
    "Pull one or more columns out of CSV, TSV or any delimited text. Quoted CSV values are handled correctly.",
    "ទាញយកជួរឈរមួយ ឬច្រើនពី CSV, TSV ឬអក្សរដែលបំបែកដោយសញ្ញា។ តម្លៃ CSV ដែលមានសញ្ញាសម្រង់ត្រូវបានគ្រប់គ្រងត្រឹមត្រូវ។",
    [INPUT("Table text", "Paste CSV, TSV or other columns here", "name,age,city\nSok,30,Phnom Penh\nDara,25,Siem Reap\nVisal,41,Battambang"),
     text("columns", "Column number(s)", required=True, placeholder="2 or 1,3 or 2-4 or last", example="1,3", help="Columns start at 1. Use last for the final column."),
     sel("delimiter", "Columns are separated by", "comma", [("comma", "Commas"), ("semicolon", "Semicolons"), ("tab", "Tabs"), ("pipe", "Pipes |"), ("space", "Single spaces"),
                                                           ("whitespace", "Any spaces or tabs"), ("custom", "My own text")]),
     text("custom", "My own separator", placeholder="For example ::", example="::"), boolean("skipHeader", "Skip the first line (header)"),
     sel("outputSeparator", "Separate several columns with", "same", [("same", "The same separator"), ("tab", "Tabs"), ("comma", "Commas"), ("semicolon", "Semicolons"), ("pipe", "Pipes"), ("space", "Spaces")])])
add("join-split-text", "lines", "Join or Split Text", "ភ្ជាប់ ឬបំបែកអក្សរ",
    "Join lines into one list (with optional quotes for SQL or code), or split a list into one item per line.",
    "ភ្ជាប់បន្ទាត់ជាបញ្ជីតែមួយ (មានជម្រើសសញ្ញាសម្រង់សម្រាប់ SQL ឬកូដ) ឬបំបែកបញ្ជីជាមួយធាតុក្នុងមួយបន្ទាត់។",
    [INPUT("Text", "Paste lines to join, or a list to split", "apple\nbanana\ncherry"),
     sel("action", "Action", "join", [("join", "Join lines into one list"), ("split", "Split a list into lines")]),
     sel("delimiter", "Separator", "comma", [("comma", "Comma ,"), ("semicolon", "Semicolon ;"), ("space", "Space"), ("tab", "Tab"), ("pipe", "Pipe |"), ("newline", "New line"), ("custom", "My own text")]),
     text("custom", "My own separator", placeholder="For example  |  ", example=" | "),
     sel("quote", "Wrap each item in (when joining)", "none", [("none", "Nothing"), ("single", "Single quotes 'a'"), ("double", "Double quotes \"a\""), ("backtick", "Backticks `a`")]),
     boolean("addSpace", "Add a space after the separator (when joining)"), boolean("trim", "Trim spaces around every item", True), boolean("skipEmpty", "Skip empty items", True)])
add("compare-lists", "lines", "Compare Two Lists", "ប្រៀបធៀបបញ្ជីពីរ",
    "See which items are only in list A, only in list B or in both, with a simple summary or any one part on its own.",
    "មើលថាធាតុមួយណាមានតែក្នុងបញ្ជី A មានតែក្នុងបញ្ជី B ឬមានក្នុងទាំងពីរ ជាមួយសេចក្តីសង្ខេបសាមញ្ញ ឬផ្នែកណាមួយដោយឡែក។",
    [area("input", "List A", "Paste the first list, one item on each line", "apple\nbanana\ncherry\ndurian", True, 7),
     area("listB", "List B", "Paste the second list, one item on each line", "Banana\ncherry\nelderberry\nfig", True, 7),
     sel("mode", "Show", "summary", [("summary", "Summary of all three groups"), ("only-a", "Only in list A"), ("only-b", "Only in list B"), ("common", "In both lists"),
                                      ("union", "Everything (A and B together)"), ("different", "In one list but not the other")]),
     boolean("caseSensitive", "Match upper and lower case exactly"), boolean("trim", "Ignore spaces around items", True), boolean("skipEmpty", "Ignore empty lines", True)],
    limits="Both lists together can have up to 1,000,000 characters. An item that appears many times is counted once.")

# ======================================================================================================== 3. extract & analyze (7)
add("extract-emails", "extract", "Extract Email Addresses", "ទាញយកអាសយដ្ឋានអ៊ីមែល",
    "Find every email address in any text, such as a web page, a document or a mailing list, and list them without duplicates.",
    "ស្វែងរកអាសយដ្ឋានអ៊ីមែលទាំងអស់ក្នុងអក្សរណាមួយ ដូចជាគេហទំព័រ ឯកសារ ឬបញ្ជីអ្នកទទួល ហើយរាយបញ្ជីដោយមិនស្ទួន។",
    [INPUT("Text", "Paste text that contains email addresses", "Contact sales@shadowtools.dev or Support <help@shadowtools.dev>.\nOld address: info@example.co.uk. Sales@shadowtools.dev wrote again."),
     UNIQUE(), SORT(), LISTFMT(), boolean("lowercase", "Make every address lowercase")],
    limits="Only complete addresses with a domain and an ending such as .com are listed.")
add("extract-urls", "extract", "Extract URLs", "ទាញយក URL",
    "Pull every web address (http, https, ftp and www) out of any text, without the trailing punctuation.",
    "ទាញយកអាសយដ្ឋានគេហទំព័រទាំងអស់ (http, https, ftp និង www) ពីអក្សរណាមួយ ដោយមិនមានសញ្ញាវណ្ណយុត្តិនៅចុង។",
    [INPUT("Text", "Paste text that contains links", "Read https://shadowtools.dev/tools?lang=en, then see (http://example.org/page_(1)) and www.example.com.\nFiles: ftp://files.example.com/a.zip!"),
     UNIQUE(), SORT(), LISTFMT(), boolean("includeWww", "Also list addresses that start with www. and have no http", True)],
    limits="Links are only read as text and are never opened.")
add("extract-phone-numbers", "extract", "Extract Phone Numbers", "ទាញយកលេខទូរស័ព្ទ",
    "Find phone numbers in any text, including international formats such as +855 and Khmer digits, and skip dates and prices.",
    "ស្វែងរកលេខទូរស័ព្ទក្នុងអក្សរណាមួយ រួមទាំងទម្រង់អន្តរជាតិដូចជា +855 និងលេខខ្មែរ ហើយរំលងកាលបរិច្ឆេទ និងតម្លៃ។",
    [INPUT("Text", "Paste text that contains phone numbers", "Call +855 12 345 678 or 012-345-678, office (023) 123 456.\nInvoice date 2024-01-15, price 3.14159265, order 12345."),
     UNIQUE(), SORT(), LISTFMT(), num("minDigits", "Smallest number of digits", 7, 6, 15),
     boolean("onlyInternational", "Only numbers that start with + or 00"), sel("normalize", "Write each number", "original", [("original", "As it was written"), ("digits", "Digits only (keeping the +)")])],
    limits="Numbers are recognised by their shape, so a long ID number can sometimes look like a phone number.")
add("extract-numbers", "extract", "Extract Numbers", "ទាញយកលេខ",
    "List every number in a text, with an optional sum, average, smallest and largest.",
    "រាយបញ្ជីលេខទាំងអស់ក្នុងអក្សរ ជាមួយជម្រើសផលបូក មធ្យមភាគ តូចបំផុត និងធំបំផុត។",
    [INPUT("Text", "Paste text that contains numbers", "Total: 1,234.50 dollars and -7 points, also 3.5% growth and 42 items."),
     sel("kind", "List", "all", [("all", "All numbers"), ("integers", "Whole numbers only"), ("decimals", "Decimal numbers only")]),
     boolean("thousands", "Read 1,234 as one number (comma as thousands separator)", True), boolean("stripCommas", "Remove the thousands commas in the result", True),
     boolean("stats", "Also show count, sum, average, smallest and largest"), UNIQUE(False), SORT(), LISTFMT()],
    limits="Only plain digits are read (no 1e5 style numbers). The sum uses every number found.")
add("extract-hashtags-mentions", "extract", "Extract Hashtags and Mentions", "ទាញយក Hashtag និង Mention",
    "Collect all #hashtags and @mentions from a post, a comment thread or any text, in any language.",
    "ប្រមូល #hashtag និង @mention ទាំងអស់ពីការផុសផ្សាយ ការបញ្ចេញមតិ ឬអក្សរណាមួយ ក្នុងភាសាណាក៏បាន។",
    [INPUT("Text", "Paste a post or comments here", "Loving #Cambodia and #ក្រុងភ្នំពេញ! Thanks @sok.dara and @shadow_tools\nPrice #123 is not a tag. #Cambodia again"),
     sel("kind", "List", "both", [("both", "Hashtags and mentions"), ("hashtags", "Hashtags only"), ("mentions", "Mentions only")]),
     boolean("keepSymbol", "Keep the # and @ sign", True), boolean("lowercase", "Make everything lowercase"), UNIQUE(), SORT(), LISTFMT()],
    limits="Tags made of digits only (such as #123), email addresses and web page anchors are not counted.")
add("word-frequency-counter", "extract", "Word Frequency Counter", "រាប់ប្រេកង់ពាក្យ",
    "Count how often each word appears and see the most used words with their share of the text.",
    "រាប់ចំនួនដងដែលពាក្យនីមួយៗបង្ហាញខ្លួន ហើយមើលពាក្យដែលប្រើច្រើនបំផុតជាមួយភាគរយក្នុងអក្សរ។",
    [INPUT("Text", "Paste your text here", "The quick brown fox jumps over the lazy dog. The dog barks, and the fox runs away. The end."),
     num("top", "Show the top", 50, 1, 1000), num("minLength", "Ignore words shorter than (letters)", 1, 1, 50), num("minCount", "Only words used at least (times)", 1, 1, 1000),
     boolean("caseSensitive", "Count The and the as different words"), boolean("ignoreCommon", "Skip common English words (the, and, of ...)"),
     sel("format", "Show the result as", "table", [("table", "Table"), ("csv", "CSV"), ("json", "JSON")])],
    limits="Words are separated by spaces and punctuation. Khmer is written without spaces, so a run of Khmer text counts as one word until a space or mark separates it.")
add("text-readability-analyzer", "extract", "Text Readability Analyzer", "វិភាគភាពងាយអាននៃអក្សរ",
    "Check how easy your English text is to read with Flesch, Flesch-Kincaid, Gunning Fog, SMOG and more, plus word counts and reading time.",
    "ពិនិត្យថាអក្សរអង់គ្លេសរបស់អ្នកងាយអានប៉ុណ្ណា ជាមួយ Flesch, Flesch-Kincaid, Gunning Fog, SMOG និងច្រើនទៀត រួមទាំងចំនួនពាក្យ និងរយៈពេលអាន។",
    [INPUT("Text", "Paste your English text here", "The cat sat on the mat. The dog barked at the cat. It was a sunny day, and everyone in the village felt happy."),
     num("readingSpeed", "Your reading speed (words per minute)", 200, 50, 600), sel("format", "Show the result as", "text", [("text", "Readable report"), ("json", "JSON")])],
    limits="The scores are estimates made for English. For other languages, such as Khmer, only the counts and reading time are shown.")

# ======================================================================================================== 4. transform, fun & generators (7)
add("text-repeater", "transform", "Text Repeater", "ម៉ាស៊ីនធ្វើអក្សរឲ្យច្រំដែល",
    "Repeat a word, a sentence or a block of text as many times as you need, with the separator you choose.",
    "ធ្វើពាក្យ ប្រយោគ ឬប្លុកអក្សរឡើងវិញច្រើនដងតាមត្រូវការ ជាមួយសញ្ញាបំបែកដែលអ្នកជ្រើស។",
    [INPUT("Text to repeat", "Type the text to repeat", "Hello!", rows=4), num("count", "How many times", 3, 1, 10000, required=True),
     sel("separator", "Put between each copy", "newline", [("newline", "A new line"), ("space", "A space"), ("comma", "A comma and a space"), ("none", "Nothing"), ("custom", "My own text")]),
     text("custom", "My own text", placeholder="For example  -  (use \\n for a new line)", example=" - ")],
    limits="Up to 10,000 repeats and 1,000,000 characters in the result, so a very large request is refused before it is built.")
add("fancy-unicode-text", "transform", "Fancy Unicode Text", "អក្សរ Unicode ស្អាតៗ",
    "Turn plain text into bold, italic, script, gothic, bubble, square and other fancy styles you can paste into bios and posts.",
    "ប្តូរអក្សរធម្មតាទៅជាបែបដិត ទ្រេត ដៃសរសេរ ហ្គោធិក ពពុះ ការេ និងបែបស្អាតៗផ្សេងទៀត ដែលអ្នកអាចបិទភ្ជាប់ក្នុងប្រូហ្វាល និងការផុសផ្សាយ។",
    [INPUT("Text", "Type your text here", "Shadow Tools 2024", rows=4),
     sel("style", "Style", "all", [("all", "Show every style"), ("bold", "Bold"), ("italic", "Italic"), ("bold-italic", "Bold italic"), ("script", "Script"), ("bold-script", "Bold script"),
                                   ("fraktur", "Fraktur (gothic)"), ("bold-fraktur", "Bold fraktur"), ("double-struck", "Double-struck"), ("monospace", "Monospace"), ("sans", "Sans-serif"),
                                   ("sans-bold", "Sans-serif bold"), ("sans-italic", "Sans-serif italic"), ("sans-bold-italic", "Sans-serif bold italic"), ("circled", "Circled"),
                                   ("negative-circled", "Black circled"), ("squared", "Squared"), ("negative-squared", "Black squared"), ("fullwidth", "Fullwidth"),
                                   ("small-caps", "Small caps"), ("strikethrough", "Strikethrough"), ("underline", "Underline")])],
    limits="Only English letters and digits change style. Khmer and other scripts stay as they are. Some apps and fonts cannot show every style.")
add("upside-down-text", "transform", "Upside Down Text", "អក្សរក្រឡាប់ក្បាល",
    "Flip text upside down and backwards so it reads correctly when you turn your screen around.",
    "ក្រឡាប់អក្សរពីលើចុះក្រោម និងពីក្រោយមកមុខ ដើម្បីឲ្យអានបានត្រឹមត្រូវពេលអ្នកបង្វិលអេក្រង់។",
    [INPUT("Text", "Type your text here", "Hello World! 123", rows=4), boolean("reverse", "Also reverse the order of the letters (reads correctly when turned)", True)],
    limits="Only English letters, digits and common punctuation can be flipped. Other characters stay as they are.")
add("morse-code-converter", "transform", "Morse Code Converter", "បំលែងកូដ Morse",
    "Turn text into Morse code, or Morse code back into text. The direction is detected automatically.",
    "បំលែងអក្សរទៅជាកូដ Morse ឬកូដ Morse ត្រឡប់ជាអក្សរ។ ទិសដៅត្រូវបានរកឃើញដោយស្វ័យប្រវត្តិ។",
    [INPUT("Text or Morse code", "Type text, or paste Morse code like ... --- ...", "SOS Help is on the way", rows=5),
     sel("direction", "Direction", "auto", [("auto", "Detect automatically"), ("encode", "Text to Morse"), ("decode", "Morse to text")]),
     sel("unknown", "If something cannot be converted", "skip", [("skip", "Skip it"), ("error", "Show an error")])],
    limits="Letters, digits and common punctuation are supported. Separate letters with a space and words with / or three spaces.")
add("rot13-caesar-cipher", "transform", "ROT13 and Caesar Cipher", "កូដសម្ងាត់ ROT13 និង Caesar",
    "Encode or decode text with ROT13, ROT5, ROT18, ROT47 or a Caesar shift of your choice, or try every shift at once.",
    "អ៊ិនកូដ ឬឌីកូដអក្សរជាមួយ ROT13, ROT5, ROT18, ROT47 ឬ Caesar ដែលអ្នកជ្រើស ឬសាកល្បងគ្រប់ការផ្លាស់ទីក្នុងពេលតែមួយ។",
    [INPUT("Text", "Type or paste text here", "Hello, World! The secret is 2024.", rows=5),
     sel("cipher", "Cipher", "rot13", [("rot13", "ROT13 (letters, same step to decode)"), ("caesar", "Caesar shift (choose the shift)"), ("rot5", "ROT5 (digits only)"),
                                       ("rot18", "ROT18 (letters and digits)"), ("rot47", "ROT47 (all visible characters)")]),
     num("shift", "Caesar shift (1 to 25)", 3, 1, 25), sel("direction", "Caesar direction", "encode", [("encode", "Encode"), ("decode", "Decode")]),
     boolean("bruteForce", "Caesar: show all 25 shifts (to decode an unknown message)")],
    limits="These ciphers are for fun and puzzles only. They are not secure encryption and must never protect real secrets.")
add("nato-phonetic-converter", "transform", "NATO Phonetic Alphabet Converter", "បំលែងអក្ខរក្រម NATO",
    "Spell any text with the NATO phonetic alphabet (Alpha, Bravo, Charlie...), or turn it back into letters.",
    "អក្ខរាវិរុទ្ធអក្សរណាមួយដោយប្រើអក្ខរក្រមសូរស័ព្ទ NATO (Alpha, Bravo, Charlie...) ឬបំលែងវាត្រឡប់ជាអក្សរ។",
    [INPUT("Text", "Type the text to spell", "Shadow 24", rows=4), sel("direction", "Direction", "encode", [("encode", "Text to NATO words"), ("decode", "NATO words to text")]),
     sel("spelling", "Spelling of the words", "common", [("common", "Common (Alpha, Juliet)"), ("icao", "Official ICAO (Alfa, Juliett, Niner)")]),
     sel("case", "Letter case", "capitalized", [("capitalized", "Capitalized"), ("upper", "UPPERCASE"), ("lower", "lowercase")]),
     sel("unknown", "If something cannot be converted", "skip", [("skip", "Skip it"), ("error", "Show an error")])],
    limits="Only English letters and digits are spelled. Words are separated by / in the result.")
add("random-text-picker", "transform", "Random Text Picker", "ជ្រើសរើសអក្សរចៃដន្យ",
    "Pick one or more random items from a list, for giveaways, decisions and teams. Choose whether items can repeat.",
    "ជ្រើសរើសធាតុចៃដន្យមួយ ឬច្រើនពីបញ្ជី សម្រាប់ការចាប់ឆ្នោត ការសម្រេចចិត្ត និងក្រុម។ ជ្រើសថាតើធាតុអាចស្ទួនបានឬអត់។",
    [INPUT("List of items", "Paste your list, one item on each line", "Sok\nDara\nSreyleak\nVisal\nMony\nChenda", rows=7), num("count", "How many to pick", 1, 1, 1000),
     boolean("unique", "No repeats (each item can be picked once)", True),
     text("seed", "Seed (optional)", placeholder="Any word or number", help="Use the same seed to get the same pick again. Leave it empty for a fresh random pick.")],
    limits="Empty lines are ignored. Picks are made with a secure random generator unless you type a seed.")

assert len(T) == 30 and len({t["slug"] for t in T}) == 30, len(T)

out = []
for i, t in enumerate(T, 1):
    out.append({
        "code": f"text_{i:03d}",
        "slug": t["slug"],
        "categoryCode": "cat_text",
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
        "definition": {"files": None, "options": t["options"], "output": "text"},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
