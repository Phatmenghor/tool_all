#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/data-csv-tools.json (24 tools, en + kh).

Data & CSV Tools clean, reshape, join, profile, compare, anonymize and convert CSV / NDJSON / JSON data. Everything runs on the server with the Python
standard library: no network, no AI. `generate-mock-csv-data` takes no upload (files: null). Usage: python3 gen_data_catalog.py <destination.json>"""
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




CSV = [".csv", ".tsv", ".txt"]
ND = [".ndjson", ".jsonl", ".json", ".txt"]
JS = [".json", ".txt"]
DELIMS = [("comma", "Comma ( , )"), ("semicolon", "Semicolon ( ; )"), ("tab", "Tab"), ("pipe", "Pipe ( | )")]
ENC = lambda: sel("encoding", "Text encoding of the file", "auto", [("auto", "Detect automatically"), ("utf-8", "UTF-8"), ("windows-1252", "Windows-1252"), ("iso-8859-1", "ISO-8859-1 (Latin-1)"), ("utf-16", "UTF-16")])
DELIM_IN = lambda: sel("delimiter", "Delimiter in the file", "auto", [("auto", "Detect automatically")] + DELIMS)
HEADER = lambda: boolean("header", "The first row is a header", True)
IN = lambda: [HEADER(), DELIM_IN(), ENC()]
OUT = lambda: [sel("outDelimiter", "Delimiter in the result", "same", [("same", "Same as the file")] + DELIMS),
               boolean("protect", "Make formula-like text safe (adds ' before = + - @)", True), boolean("bom", "Add a BOM so Excel shows Khmer and accents correctly", True)]
COL = lambda name, label, ph="Name, or A, or 2", help=None, required=False: text(name, label, required=required, placeholder=ph, help=help)
COLS_HELP = "Use header names, column letters (A, B) or numbers (1, 2). Separate several with commas."
OPS = [("equals", "equals"), ("notEquals", "does not equal"), ("contains", "contains"), ("notContains", "does not contain"), ("startsWith", "starts with"), ("endsWith", "ends with"),
       ("regex", "matches the pattern (regular expression)"), ("empty", "is empty"), ("notEmpty", "is not empty"), ("gt", "is greater than"), ("gte", "is at least"),
       ("lt", "is less than"), ("lte", "is at most"), ("between", "is between")]
FUNCS = [("sum", "Sum"), ("count", "Count"), ("avg", "Average"), ("min", "Smallest"), ("max", "Largest"), ("median", "Median"), ("distinct", "Count of different values"), ("first", "First value"), ("last", "Last value")]

LIM = {
    "clean": "Up to 1,000,000 rows and 5,000 columns. Everything stays as text, so IDs like 007 and long numbers are never changed. Results are protected against spreadsheet formula injection unless you turn that off.",
    "reshape": "Up to 1,000,000 rows and 5,000 columns. Tables that would grow too large are refused with a clear message.",
    "analyze": "Reports describe your data only. Nothing is changed and nothing is run. Up to 1,000,000 rows.",
    "convert": "Output is always escaped (HTML, SQL, Markdown), and you download it as a file. It is never shown as live HTML in the page.",
    "mock": "Makes up to 100,000 rows and 50 columns of made-up data. Emails use example.com and phone numbers are fictional. The same seed always gives the same data.",
}

T = []


def add(slug, group, en, kh, den, dkh, files, options, output, limits=None):
    T.append(dict(slug=slug, group=group, en=en, kh=kh, den=den, dkh=dkh, files=files, options=options, output=output, limits=limits))


# ===================================================================================================== 1. cleaning and preparation (7)
add("clean-csv-data", "clean", "Clean CSV Data", "សម្អាតទិន្នន័យ CSV",
    "Trim spaces, remove invisible characters, turn N/A into empty cells and drop empty rows or columns, without touching your IDs.",
    "កាត់ចន្លោះ លុបតួអក្សរមើលមិនឃើញ ប្តូរ N/A ទៅជាក្រឡាទទេ និងលុបជួរ ឬជួរឈរទទេ ដោយមិនប៉ះពាល់លេខសម្គាល់របស់អ្នក។",
    ("CSV file", CSV, 1, 1), IN() + [boolean("trim", "Trim spaces at the start and end", True), boolean("collapse", "Turn runs of spaces into one space", True), boolean("removeInvisible", "Remove invisible and control characters", True),
                                     boolean("removeEmptyRows", "Remove empty rows", True), boolean("removeEmptyColumns", "Remove empty columns"),
                                     text("nullTokens", "Treat these as empty", placeholder="N/A, null, -", help="Separate with commas. The match ignores capital letters.")] + OUT(), "csv")
add("deduplicate-csv-rows", "clean", "Remove Duplicate CSV Rows", "លុបជួរ CSV ស្ទួន",
    "Remove rows that repeat. Compare whole rows or only the columns you choose, and keep the first or the last of each group.",
    "លុបជួរដែលស្ទួន។ ប្រៀបធៀបជួរទាំងមូល ឬតែជួរឈរដែលអ្នកជ្រើស ហើយរក្សាជួរដំបូង ឬចុងក្រោយនៃក្រុមនីមួយៗ។",
    ("CSV file", CSV, 1, 1), IN() + [COL("columns", "Compare only these columns (optional)", "email or A, C", COLS_HELP + " Leave empty to compare whole rows."),
                                     sel("keep", "Keep", "first", [("first", "The first of each group"), ("last", "The last of each group")]), boolean("caseSensitive", "Treat A and a as different"),
                                     boolean("trimSpaces", "Ignore spaces at the start and end", True)] + OUT(), "csv")
add("fill-missing-csv-values", "clean", "Fill Missing CSV Values", "បំពេញតម្លៃដែលបាត់ក្នុង CSV",
    "Fill empty cells with a value, the previous or next value, the average, the median or the most common value.",
    "បំពេញក្រឡាទទេដោយតម្លៃមួយ តម្លៃមុន ឬបន្ទាប់ មធ្យម មធ្យមភាគកណ្តាល ឬតម្លៃដែលកើតឡើងញឹកញាប់បំផុត។",
    ("CSV file", CSV, 1, 1), IN() + [COL("columns", "Columns to fill (optional)", "amount or C", COLS_HELP + " Leave empty to fill every column."),
                                     sel("method", "Fill with", "value", [("value", "A value I type"), ("previous", "The value above"), ("next", "The value below"), ("mean", "The average (numbers)"),
                                                                           ("median", "The median (numbers)"), ("mode", "The most common value"), ("zero", "Zero")]),
                                     text("fillValue", "Value to use", placeholder="Unknown", help="Only used when you choose 'A value I type'."),
                                     text("missingTokens", "Also treat these as missing", placeholder="N/A, null, -", help="Separate with commas.")] + OUT(), "csv")
add("filter-csv-rows", "clean", "Filter CSV Rows", "ត្រងជួរ CSV",
    "Keep or remove rows by a condition: text, numbers, empty cells or a regular expression. Add a second condition if you need one.",
    "រក្សា ឬលុបជួរតាមលក្ខខណ្ឌ៖ អត្ថបទ លេខ ក្រឡាទទេ ឬ regular expression។ បន្ថែមលក្ខខណ្ឌទីពីរប្រសិនបើត្រូវការ។",
    ("CSV file", CSV, 1, 1), IN() + [sel("action", "Rows that match", "keep", [("keep", "Keep them"), ("remove", "Remove them")]), COL("column", "Column", required=True),
                                     sel("operator", "Condition", "equals", OPS), text("value", "Value", placeholder="Phnom Penh"), text("valueTo", "and up to (only for 'is between')", placeholder="100"),
                                     COL("column2", "Second condition: column (optional)"), sel("operator2", "Second condition", "equals", OPS), text("value2", "Second value"), text("valueTo2", "Second 'and up to'"),
                                     sel("match", "When there are two conditions", "all", [("all", "Both must match"), ("any", "Either can match")]), boolean("caseSensitive", "Treat A and a as different")] + OUT(), "csv",
    "Regular expressions are checked for safety and stopped if they take too long. Number comparisons only match cells that really are numbers.")
add("sort-csv-rows", "clean", "Sort CSV Rows", "តម្រៀបជួរ CSV",
    "Sort a CSV by one or two columns, as text, numbers or dates. Empty cells always go last.",
    "តម្រៀប CSV តាមជួរឈរមួយ ឬពីរ ជាអត្ថបទ លេខ ឬកាលបរិច្ឆេទ។ ក្រឡាទទេតែងតែនៅចុងក្រោយ។",
    ("CSV file", CSV, 1, 1), IN() + [COL("column", "Sort by", required=True), sel("order", "Order", "asc", [("asc", "A to Z, smallest first"), ("desc", "Z to A, largest first")]),
                                     sel("type", "Treat values as", "auto", [("auto", "Detect automatically"), ("text", "Text"), ("number", "Numbers"), ("date", "Dates")]),
                                     COL("column2", "Then sort by (optional)"), sel("order2", "Order of the second column", "asc", [("asc", "A to Z, smallest first"), ("desc", "Z to A, largest first")]),
                                     sel("type2", "Second column values", "auto", [("auto", "Detect automatically"), ("text", "Text"), ("number", "Numbers"), ("date", "Dates")]),
                                     boolean("caseSensitive", "Treat A and a as different")] + OUT(), "csv")
add("select-reorder-csv-columns", "clean", "Select and Reorder CSV Columns", "ជ្រើស និងតម្រៀបជួរឈរ CSV ឡើងវិញ",
    "Keep only the columns you want, in the order you want, or remove columns you do not need. You can rename columns too.",
    "រក្សាតែជួរឈរដែលអ្នកចង់បាន តាមលំដាប់ដែលអ្នកចង់បាន ឬលុបជួរឈរដែលមិនត្រូវការ។ អ្នកក៏អាចប្តូរឈ្មោះជួរឈរបានដែរ។",
    ("CSV file", CSV, 1, 1), IN() + [COL("columns", "Columns", "name, email, city", COLS_HELP, required=True), sel("mode", "What to do", "keep", [("keep", "Keep these columns, in this order"), ("remove", "Remove these columns")]),
                                     boolean("appendRest", "Put the other columns after them (keep mode)"), text("rename", "Rename (optional)", placeholder="old=New name, amount=Total", help="Write old=new, separated by commas.")] + OUT(), "csv")
add("split-csv-file", "clean", "Split CSV File", "បំបែកឯកសារ CSV",
    "Cut a big CSV into smaller files by number of rows, into equal parts, or one file for each value in a column. You get a ZIP.",
    "កាត់ CSV ធំជាឯកសារតូចៗតាមចំនួនជួរ ជាផ្នែកស្មើគ្នា ឬមួយឯកសារសម្រាប់តម្លៃនីមួយៗក្នុងជួរឈរ។ អ្នកទទួលបាន ZIP។",
    ("CSV file", CSV, 1, 1), IN() + [sel("mode", "Split by", "rows", [("rows", "Number of rows per file"), ("parts", "Number of equal parts"), ("column", "Each value in a column")]),
                                     num("rowsPerFile", "Rows per file", 1000, 1, 1000000), num("parts", "Number of parts", 4, 2, 200), COL("column", "Column (for 'each value')"),
                                     boolean("repeatHeader", "Repeat the header in every file", True), boolean("protect", "Make formula-like text safe (adds ' before = + - @)", True),
                                     boolean("bom", "Add a BOM so Excel shows Khmer and accents correctly", True)], "zip",
    "Makes at most 200 files. A column with more than 200 different values is refused.")

# ===================================================================================================== 2. reshaping, joins, aggregation (5)
add("transpose-csv", "reshape", "Transpose CSV", "បង្វិល CSV (ជួរ ↔ ជួរឈរ)",
    "Swap rows and columns: the first row becomes the first column, and so on.",
    "ប្តូរជួរ និងជួរឈរ៖ ជួរដំបូងក្លាយជាជួរឈរដំបូង ហើយបន្តបែបនេះ។",
    ("CSV file", CSV, 1, 1), [DELIM_IN(), ENC()] + OUT(), "csv", "A spreadsheet holds at most 16,384 columns, so a file with more rows than that cannot be transposed.")
add("pivot-csv-table", "reshape", "Pivot CSV Table", "បង្កើតតារាង Pivot ពី CSV",
    "Turn long data into a summary table: values of one column become the new column headings, and numbers are added up, counted or averaged.",
    "បំលែងទិន្នន័យវែងទៅជាតារាងសង្ខេប៖ តម្លៃនៃជួរឈរមួយក្លាយជាក្បាលជួរឈរថ្មី ហើយលេខត្រូវបានបូក រាប់ ឬគណនាមធ្យម។",
    ("CSV file", CSV, 1, 1), IN() + [COL("rows", "Row column(s)", "region", COLS_HELP, required=True), COL("pivotColumn", "Column to spread across the top", "quarter", required=True),
                                     COL("valueColumn", "Value column", "amount", "Not needed when you only count rows."), sel("aggregate", "Combine values with", "sum", FUNCS),
                                     boolean("sortColumns", "Sort the new columns A to Z"), text("fillValue", "Show this where there is no data", placeholder="0")] + OUT(), "csv",
    "Up to 500 new columns, and up to 1,000,000 rows in the file. A pivot that would be wider than that is refused with a clear message.")
add("unpivot-csv-table", "reshape", "Unpivot CSV Table", "បំលែងតារាង CSV ពី Wide ទៅ Long",
    "Turn many columns (such as one per month) into two: the old column name and its value. The opposite of a pivot table.",
    "បំលែងជួរឈរច្រើន (ដូចជាមួយក្នុងមួយខែ) ទៅជាពីរ៖ ឈ្មោះជួរឈរចាស់ និងតម្លៃរបស់វា។ ផ្ទុយពីតារាង pivot។",
    ("CSV file", CSV, 1, 1), IN() + [COL("idColumns", "Columns to keep as they are", "id, name", COLS_HELP), COL("valueColumns", "Columns to unpivot (optional)", "jan, feb, mar", "Leave empty to use every other column."),
                                     text("variableName", "Name for the column names column", default="variable", placeholder="variable"), text("valueName", "Name for the values column", default="value", placeholder="value"),
                                     boolean("skipEmpty", "Skip empty values", True)] + OUT(), "csv")
add("join-csv-files", "reshape", "Join CSV Files", "ភ្ជាប់ឯកសារ CSV តាមគន្លឹះ",
    "Combine two CSV files by a shared key column, like a database join: inner, left, right or full. Add the main file first.",
    "ផ្សំឯកសារ CSV ពីរតាមជួរឈរគន្លឹះរួម ដូចការភ្ជាប់មូលដ្ឋានទិន្នន័យ៖ inner, left, right ឬ full។ ដាក់ឯកសារមេមុន។",
    ("Two CSV files (main file first)", CSV, 2, 2), IN() + [COL("leftKey", "Key column in file 1", "id", COLS_HELP, required=True), COL("rightKey", "Key column in file 2 (if different)", "customer_id"),
                                                            sel("joinType", "Keep", "inner", [("inner", "Only rows found in both files (inner)"), ("left", "Every row of file 1 (left)"), ("right", "Every row of file 2 (right)"), ("full", "Every row of both (full)")]),
                                                            boolean("caseSensitive", "Treat A and a as different", True), boolean("trimSpaces", "Ignore spaces at the start and end", True),
                                                            text("suffix", "Add this to repeated column names from file 2", default="_2", placeholder="_2")] + OUT(), "csv",
    "Both files use the same delimiter and encoding settings. A join that would make more than 1,000,000 rows is refused.")
add("group-aggregate-csv", "reshape", "Group and Aggregate CSV", "ដាក់ជាក្រុម និងគណនាសរុប CSV",
    "Group rows by one or more columns and calculate counts, sums, averages, smallest, largest and more for each group.",
    "ដាក់ជួរជាក្រុមតាមជួរឈរមួយ ឬច្រើន ហើយគណនាចំនួន ផលបូក មធ្យម តូចបំផុត ធំបំផុត និងច្រើនទៀតសម្រាប់ក្រុមនីមួយៗ។",
    ("CSV file", CSV, 1, 1), IN() + [COL("groupBy", "Group by (optional)", "city", COLS_HELP + " Leave empty to summarize the whole file."),
                                     text("aggregations", "What to calculate", default="count", placeholder="count, amount:sum, amount:avg", help="Write column:function, separated by commas. Functions: count, sum, avg, min, max, median, distinct, first, last."),
                                     boolean("sortGroups", "Sort the groups A to Z", True)] + OUT(), "csv")

# ===================================================================================================== 3. profiling, validation, diff, privacy (4)
add("csv-profiler-summary", "analyze", "CSV Profiler and Summary", "វិភាគ និងសង្ខេបទិន្នន័យ CSV",
    "Get a quick health report of a CSV: row and column counts, each column's type, empty cells, different values, number statistics and the most common values.",
    "ទទួលបានរបាយការណ៍សុខភាពរហ័សនៃ CSV៖ ចំនួនជួរ និងជួរឈរ ប្រភេទជួរឈរនីមួយៗ ក្រឡាទទេ តម្លៃផ្សេងគ្នា ស្ថិតិលេខ និងតម្លៃដែលកើតឡើងញឹកញាប់បំផុត។",
    ("CSV file", CSV, 1, 1), IN() + [num("topValues", "Most common values to show per column", 5, 0, 20)], "json", LIM["analyze"])
add("validate-csv-structure", "analyze", "Validate CSV Structure", "ពិនិត្យរចនាសម្ព័ន្ធ CSV",
    "Check a CSV for broken rows, missing or duplicate headings, blank lines, bad quotes and values of the wrong type, with line numbers.",
    "ពិនិត្យ CSV រកជួរខូច ក្បាលជួរឈរបាត់ ឬស្ទួន បន្ទាត់ទទេ សញ្ញាសម្រង់ខុស និងតម្លៃប្រភេទខុស ជាមួយលេខបន្ទាត់។",
    ("CSV file", CSV, 1, 1), [DELIM_IN(), ENC(), num("expectedColumns", "Expected number of columns (optional)", 0, 0, 5000, help="0 means do not check."),
                              text("requiredColumns", "Columns that must exist (optional)", placeholder="id, email"),
                              text("columnTypes", "Type rules (optional)", placeholder="age:integer, joined:date", help="Types: integer, number, date, boolean, email, text."),
                              boolean("checkDuplicates", "Report repeated rows"), num("maxIssues", "Most problems to list", 100, 1, 1000)], "json", LIM["analyze"])
add("compare-csv-files", "analyze", "Compare CSV Files", "ប្រៀបធៀបឯកសារ CSV",
    "Find what changed between two CSV files: rows added, removed and changed, matched by a key column or as whole rows.",
    "រកមើលអ្វីដែលផ្លាស់ប្តូររវាងឯកសារ CSV ពីរ៖ ជួរដែលបានបន្ថែម លុប និងកែប្រែ ដោយផ្គូផ្គងតាមជួរឈរគន្លឹះ ឬជាជួរទាំងមូល។",
    ("Two CSV files (old first, new second)", CSV, 2, 2), IN() + [COL("key", "Key column (optional)", "id", "With a key you also see changed cells. Without one, whole rows are compared."),
                                                                 boolean("ignoreCase", "Ignore capital letters"), boolean("trimSpaces", "Ignore spaces at the start and end", True), num("maxExamples", "Most examples to list", 200, 10, 1000)], "json",
    "Columns are matched by name. Columns that only one file has are listed but not compared.")
add("anonymize-csv-columns", "analyze", "Anonymize CSV Columns", "លាក់អត្តសញ្ញាណក្នុងជួរឈរ CSV",
    "Hide personal data in chosen columns by hashing, masking, replacing with a fake ID, redacting or removing the column.",
    "លាក់ទិន្នន័យផ្ទាល់ខ្លួនក្នុងជួរឈរដែលបានជ្រើស ដោយ hash បិទបាំង ជំនួសដោយលេខសម្គាល់ក្លែងក្លាយ លុបមាតិកា ឬលុបជួរឈរ។",
    ("CSV file", CSV, 1, 1), IN() + [COL("columns", "Columns to anonymize", "name, email, phone", COLS_HELP, required=True),
                                     sel("method", "Method", "hash", [("hash", "Hash (same value gives the same code)"), ("mask", "Mask with * (keep a few characters)"), ("maskEmail", "Mask emails (keep the domain)"),
                                                                       ("pseudonym", "Replace with an ID (ID-0001, ID-0002 ...)"), ("redact", "Replace with [REDACTED]"), ("remove", "Remove the column")]),
                                     text("salt", "Secret salt (hash only)", placeholder="a long secret phrase", help="A secret makes hashes much harder to guess."), num("hashLength", "Hash length", 12, 6, 64),
                                     num("keepStart", "Characters to keep at the start (mask)", 1, 0, 10), num("keepEnd", "Characters to keep at the end (mask)", 0, 0, 10),
                                     text("maskChar", "Mask character", default="*", placeholder="*"), text("prefix", "ID prefix (replace with an ID)", default="ID-", placeholder="ID-"),
                                     text("redactText", "Replacement text (redact)", default="[REDACTED]", placeholder="[REDACTED]")] + OUT(), "csv",
    "Hashing is not encryption: short or guessable values can be found by trying every possibility unless you use a secret salt.")

# ===================================================================================================== 4. SQL, NDJSON, Markdown, HTML, mock data (8)
add("csv-to-sql-inserts", "convert", "CSV to SQL INSERT", "បំលែង CSV ទៅ SQL INSERT",
    "Turn a CSV into an SQL script with CREATE TABLE and INSERT statements for PostgreSQL, MySQL, SQLite, SQL Server or standard SQL.",
    "បំលែង CSV ទៅជាស្គ្រីប SQL ដែលមាន CREATE TABLE និង INSERT សម្រាប់ PostgreSQL, MySQL, SQLite, SQL Server ឬ SQL ស្តង់ដារ។",
    ("CSV file", CSV, 1, 1), IN() + [text("tableName", "Table name", placeholder="customers or public.customers"), sel("dialect", "Database", "standard", [("standard", "Standard SQL"), ("postgres", "PostgreSQL"), ("mysql", "MySQL / MariaDB"), ("sqlite", "SQLite"), ("sqlserver", "SQL Server")]),
                                     boolean("createTable", "Include CREATE TABLE", True), boolean("nullEmpty", "Write empty cells as NULL", True), num("batchSize", "Rows in each INSERT", 100, 1, 1000)], "sql",
    "Names and values are escaped. Review any script before you run it on a real database. Up to 500,000 rows.")
add("csv-to-markdown-table", "convert", "CSV to Markdown Table", "បំលែង CSV ទៅតារាង Markdown",
    "Turn a CSV into a Markdown table for GitHub, wikis and documents. Special characters are escaped.",
    "បំលែង CSV ទៅជាតារាង Markdown សម្រាប់ GitHub វិគី និងឯកសារ។ តួអក្សរពិសេសត្រូវបានការពារ។",
    ("CSV file", CSV, 1, 1), IN() + [sel("align", "Alignment", "auto", [("auto", "Numbers right, text left"), ("left", "Left"), ("center", "Center"), ("right", "Right")]), boolean("pretty", "Line up the columns in the source")], "md",
    "Up to 50,000 rows, so the table stays easy to paste into a page or a document. Special characters are escaped.")
add("csv-to-html-table", "convert", "CSV to HTML Table", "បំលែង CSV ទៅតារាង HTML",
    "Turn a CSV into an HTML table. Every cell is escaped, so the page is safe, and you download it as a file.",
    "បំលែង CSV ទៅជាតារាង HTML។ ក្រឡានីមួយៗត្រូវបានការពារ ដូច្នេះទំព័រមានសុវត្ថិភាព ហើយអ្នកទាញយកវាជាឯកសារ។",
    ("CSV file", CSV, 1, 1), IN() + [boolean("fullPage", "Make a complete web page (not just the table)", True), text("caption", "Table caption (optional)", placeholder="Sales in 2024"), boolean("zebra", "Shade every other row", True)], "html",
    "Up to 100,000 rows. The result is a download and is never shown as live HTML in the page.")
add("csv-to-ndjson", "convert", "CSV to NDJSON", "បំលែង CSV ទៅ NDJSON",
    "Turn each CSV row into one JSON object per line (NDJSON / JSON Lines), ready for logs, streams and data tools.",
    "បំលែងជួរ CSV នីមួយៗទៅជាវត្ថុ JSON មួយក្នុងមួយបន្ទាត់ (NDJSON / JSON Lines) រួចរាល់សម្រាប់កំណត់ហេតុ ស្ទ្រីម និងឧបករណ៍ទិន្នន័យ។",
    ("CSV file", CSV, 1, 1), IN() + [sel("types", "Values", "auto", [("auto", "Numbers and true/false become JSON types"), ("text", "Keep everything as text")]), boolean("emptyAsNull", "Write empty cells as null")], "ndjson",
    "Numbers with leading zeros or more than 15 digits stay text so IDs are never changed.")
add("ndjson-to-csv", "convert", "NDJSON to CSV", "បំលែង NDJSON ទៅ CSV",
    "Turn an NDJSON / JSON Lines file into a CSV. Nested objects become columns like user.name. A bad line is reported with its number.",
    "បំលែងឯកសារ NDJSON / JSON Lines ទៅជា CSV។ វត្ថុជ្រៀតក្លាយជាជួរឈរដូចជា user.name។ បន្ទាត់ខូចត្រូវបានរាយការណ៍ជាមួយលេខរបស់វា។",
    ("NDJSON file", ND, 1, 1), [boolean("flatten", "Turn nested objects into separate columns", True), sel("outDelimiter", "Delimiter in the result", "comma", DELIMS), boolean("protect", "Make formula-like text safe (adds ' before = + - @)", True),
                                boolean("bom", "Add a BOM so Excel shows Khmer and accents correctly", True)], "csv", "Every line must be a JSON object. Up to 2,000 different fields.")
add("json-to-ndjson", "convert", "JSON to NDJSON", "បំលែង JSON ទៅ NDJSON",
    "Turn a JSON list into NDJSON: one record per line.",
    "បំលែងបញ្ជី JSON ទៅជា NDJSON៖ មួយកំណត់ត្រាក្នុងមួយបន្ទាត់។",
    ("JSON file", JS, 1, 1), [text("arrayKey", "Key that holds the list (optional)", placeholder="items", help="Only needed when the file is an object with more than one list.")], "ndjson",
    "The file must be a list of records, or an object with one list in it.")
add("ndjson-to-json", "convert", "NDJSON to JSON", "បំលែង NDJSON ទៅ JSON",
    "Turn an NDJSON / JSON Lines file into one JSON list. A bad line is reported with its number.",
    "បំលែងឯកសារ NDJSON / JSON Lines ទៅជាបញ្ជី JSON មួយ។ បន្ទាត់ខូចត្រូវបានរាយការណ៍ជាមួយលេខរបស់វា។",
    ("NDJSON file", ND, 1, 1), [boolean("pretty", "Indent the JSON so it is easy to read", True)], "json", "Up to 1,000,000 records. A line that is not valid JSON stops the conversion and is reported with its line number.")
add("generate-mock-csv-data", "mock", "Generate Mock CSV Data", "បង្កើតទិន្នន័យ CSV សាកល្បង",
    "Make realistic fake data for testing: names (English or Khmer-style), emails, phones, dates, numbers and more. The same seed gives the same file.",
    "បង្កើតទិន្នន័យក្លែងក្លាយដូចពិតសម្រាប់សាកល្បង៖ ឈ្មោះ (អង់គ្លេស ឬបែបខ្មែរ) អ៊ីមែល ទូរស័ព្ទ កាលបរិច្ឆេទ លេខ និងច្រើនទៀត។ គ្រាប់ពូជដូចគ្នាផ្តល់ឯកសារដូចគ្នា។",
    None, [num("rows", "Number of rows", 100, 1, 100000),
           area("columns", "Columns", "id:sequence, firstName, email, age:int(18-65)", "id:sequence, firstName, lastName, email, phone, city, country, age:int(18-65), joined:date, active:bool, balance:decimal(0-5000)", required=False, rows=5,
                help="Write name:type, separated by commas. Types: sequence, uuid, int(a-b), decimal(a-b), bool, date(2020-01-01..2024-12-31), datetime, firstName, lastName, fullName, email, phone, city, country, company, word, sentence, choice(a|b|c)."),
           sel("nameStyle", "Names and places", "english", [("english", "English"), ("khmer", "Khmer-style (Latin letters, Cambodian cities and phone numbers)")]),
           num("seed", "Seed", 1, 0, 2147483647, help="The same seed always gives the same data."), sel("outDelimiter", "Delimiter", "comma", DELIMS),
           boolean("bom", "Add a BOM so Excel shows Khmer and accents correctly", True)], "csv", LIM["mock"])

assert len(T) == 24 and len({t["slug"] for t in T}) == 24, len(T)

out = []
for i, t in enumerate(T, 1):
    files = None if t["files"] is None else {"label": t["files"][0], "accept": t["files"][1], "min": t["files"][2], "max": t["files"][3]}
    out.append({
        "code": f"data_{i:03d}",
        "slug": t["slug"],
        "categoryCode": "cat_data",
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
