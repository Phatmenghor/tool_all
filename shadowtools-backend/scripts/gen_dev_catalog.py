#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/developer-tools.json (68 tools, en + kh).

Every Developer Tool is a text tool: the form has an `input` textarea (or a few named fields) and the result is shown as text with
one-click Copy and Download. No uploaded file, no network, no AI."""
import json
import sys

EXAMPLE_CERT = """-----BEGIN CERTIFICATE-----
MIIB4TCCAYagAwIBAgIDWhflMAoGCCqGSM49BAMCME4xCzAJBgNVBAYTAktIMR0w
GwYDVQQKDBRTaGFkb3cgVG9vbHMgRXhhbXBsZTEgMB4GA1UEAwwXZXhhbXBsZS5z
aGFkb3d0b29scy5kZXYwIBcNMjQwMTAxMDAwMDAwWhgPMjEyNDAxMDEwMDAwMDBa
ME4xCzAJBgNVBAYTAktIMR0wGwYDVQQKDBRTaGFkb3cgVG9vbHMgRXhhbXBsZTEg
MB4GA1UEAwwXZXhhbXBsZS5zaGFkb3d0b29scy5kZXYwWTATBgcqhkjOPQIBBggq
hkjOPQMBBwNCAATemLIi7zaPJZznZiSKqIkE/2z0besmVQjDd3HXrfKYZ79Qq6tG
rn4GGfpdR65T++Yv9JZk8JalApSNHwg3upzuo1EwTzA/BgNVHREEODA2ghdleGFt
cGxlLnNoYWRvd3Rvb2xzLmRldoIbd3d3LmV4YW1wbGUuc2hhZG93dG9vbHMuZGV2
MAwGA1UdEwEB/wQCMAAwCgYIKoZIzj0EAwIDSQAwRgIhAKRFizILtg1atQ5oqvoG
PDEiQpNBwuWrSUtw5b9gnU96AiEA9JXSxFz8eqTSJO4zBe1PoV9rcEGRBZ0N+tYb
miet+y4=
-----END CERTIFICATE-----"""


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


def boolean(name, label, default=False):
    return {"name": name, "label": label, "type": "boolean", "default": default}


def color(name, label, default):
    return {"name": name, "label": label, "type": "color", "default": default}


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


def area(name, label, placeholder, example, required=True, rows=None):
    o = {"name": name, "label": label, "type": "textarea", "required": required, "placeholder": placeholder, "example": example}
    if rows:
        o["rows"] = rows
    return o


def secret(name, label, required=False, example=None, help=None):
    o = {"name": name, "label": label, "type": "password", "required": required}
    if example is not None:
        o["example"] = example
    if help:
        o["help"] = help
    return o


def INPUT(label, placeholder, example, required=True, rows=None):
    return area("input", label, placeholder, example, required, rows)


INDENT = lambda: sel("indent", "Indentation", "2", [("2", "2 spaces"), ("4", "4 spaces"), ("8", "8 spaces"), ("tab", "Tab")])
INDENT24 = lambda: sel("indent", "Indentation", "2", [("2", "2 spaces"), ("4", "4 spaces")])
INDENT_X = lambda: sel("indent", "Indentation", "2", [("2", "2 spaces"), ("4", "4 spaces"), ("tab", "Tab")])
SORT = lambda: boolean("sortKeys", "Sort keys alphabetically")
DIR = lambda a, b, la, lb: sel("direction", "Direction", a, [(a, la), (b, lb)])

LIM = {
    "data": "Text up to 1,000,000 characters per run. Results are shown as text that you can copy or download.",
    "encoding": "Text up to 1,000,000 characters per run. Everything is read as UTF-8 text.",
    "security": "Everything runs on the server without any outside services. Results are shown as text that you can copy or download.",
    "text": "Text up to 1,000,000 characters per run. Results are shown as text that you can copy or download.",
    "web": "Text up to 1,000,000 characters per run. HTML and SVG results are shown as plain text, never run in the page.",
    "net": "Short inputs only. Reference tables are built in, so nothing is looked up online.",
}

T = []


def add(slug, group, en, kh, den, dkh, options, output="text", limits=None):
    T.append(dict(slug=slug, group=group, en=en, kh=kh, den=den, dkh=dkh, options=options, output=output, limits=limits))


# ======================================================================================================== 1. data formats (16)
add("json-formatter", "data", "JSON Formatter", "រៀបចំ JSON",
    "Beautify messy JSON with clean indentation, optional sorted keys and a clear error message with the line and column.",
    "រៀបចំ JSON ដែលមិនទាន់ស្អាតឲ្យមានការចូលបន្ទាត់ត្រឹមត្រូវ អាចតម្រៀបគ្រាប់ចុច និងបង្ហាញកំហុសជាមួយបន្ទាត់ និងជួរឈរ។",
    [INPUT("JSON", "Paste your JSON here, for example {\"name\":\"Sok\",\"age\":30}", '{"name":"Sok","tags":["a","b"],"address":{"city":"Phnom Penh","zip":null}}'), INDENT(), SORT()])
add("json-minifier", "data", "JSON Minifier", "បង្រួម JSON",
    "Remove every space and line break so your JSON is as small as possible, and see how many bytes you saved.",
    "លុបចន្លោះ និងការចុះបន្ទាត់ទាំងអស់ ដើម្បីឲ្យ JSON តូចបំផុត ហើយមើលថាអ្នកសន្សំបានប៉ុន្មានបៃ។",
    [INPUT("JSON", "Paste your JSON here", '{\n  "name": "Sok",\n  "tags": ["a", "b"],\n  "active": true\n}'), SORT()])
add("json-schema-validator", "data", "JSON Schema Validator", "ផ្ទៀងផ្ទាត់ JSON Schema",
    "Check a JSON document against a JSON Schema and see every problem together with the path where it happens.",
    "ពិនិត្យឯកសារ JSON ជាមួយ JSON Schema ហើយមើលរាល់បញ្ហា រួមជាមួយផ្លូវដែលវាកើតឡើង។",
    [area("input", "JSON document to check", "Paste the JSON you want to validate", '{"name":"S","age":-1}'),
     area("schema", "JSON Schema", "Paste the JSON Schema", '{\n  "type": "object",\n  "required": ["name", "age"],\n  "properties": {\n    "name": {"type": "string", "minLength": 2},\n    "age": {"type": "integer", "minimum": 0}\n  }\n}')],
    limits="Only local references (starting with #) are supported - nothing is downloaded. Very complex patterns in the schema are refused for safety.")
add("json-to-yaml", "data", "JSON to YAML", "បំលែង JSON ទៅជា YAML",
    "Turn JSON into clean, readable YAML for config files, Kubernetes manifests and CI pipelines.",
    "បំលែង JSON ទៅជា YAML ដែលស្អាត និងងាយអាន សម្រាប់ឯកសារកំណត់រចនាសម្ព័ន្ធ Kubernetes និង CI។",
    [INPUT("JSON", "Paste your JSON here", '{"name":"web","replicas":3,"ports":[80,443],"env":{"DEBUG":false}}'), INDENT24(), SORT()])
add("yaml-to-json", "data", "YAML to JSON", "បំលែង YAML ទៅជា JSON",
    "Convert YAML (including several documents separated by ---) to JSON. Only safe YAML is read.",
    "បំលែង YAML (រួមទាំងឯកសារច្រើនដែលបំបែកដោយ ---) ទៅជា JSON។ ប្រព័ន្ធអាន YAML ដែលមានសុវត្ថិភាពតែប៉ុណ្ណោះ។",
    [INPUT("YAML", "Paste your YAML here", "name: web\nreplicas: 3\nports:\n  - 80\n  - 443\nenv:\n  DEBUG: false\n"), INDENT(), SORT()],
    limits="Safe YAML only: custom object tags (such as !!python/object) are refused. Documents that expand to a huge size are refused.")
add("json-to-csv", "data", "JSON to CSV", "បំលែង JSON ទៅជា CSV",
    "Turn a JSON array into a CSV table you can open in Excel. Nested objects become columns like address.city.",
    "បំលែងអារេ JSON ទៅជាតារាង CSV ដែលអ្នកអាចបើកក្នុង Excel។ Object ដែលនៅក្នុងគ្នាក្លាយជាជួរឈរដូចជា address.city។",
    [INPUT("JSON array", "Paste a JSON array, for example [{\"id\":1,\"name\":\"Sok\"}]", '[{"id":1,"name":"Sok","address":{"city":"Phnom Penh"}},{"id":2,"name":"Dara","address":{"city":"Siem Reap"}}]'),
     sel("delimiter", "Separator", "comma", [("comma", "Comma ( , )"), ("semicolon", "Semicolon ( ; )"), ("tab", "Tab"), ("pipe", "Pipe ( | )")]),
     boolean("flatten", "Flatten nested objects into columns", True), boolean("escapeFormulas", "Protect against spreadsheet formulas (adds ' before = + - @)")])
add("csv-to-json", "data", "CSV to JSON", "បំលែង CSV ទៅជា JSON",
    "Turn CSV rows into a JSON array. The separator is found automatically and numbers can be converted for you.",
    "បំលែងជួរ CSV ទៅជាអារេ JSON។ ប្រព័ន្ធរកឃើញសញ្ញាបំបែកដោយស្វ័យប្រវត្តិ ហើយអាចបំលែងលេខឲ្យអ្នកបាន។",
    [INPUT("CSV", "Paste your CSV here (first row = column names)", "id,name,city\n1,Sok,Phnom Penh\n2,Dara,Siem Reap\n"),
     sel("delimiter", "Separator", "auto", [("auto", "Detect automatically"), ("comma", "Comma ( , )"), ("semicolon", "Semicolon ( ; )"), ("tab", "Tab"), ("pipe", "Pipe ( | )")]),
     boolean("header", "First row contains column names", True), boolean("inferTypes", "Convert numbers, true/false and null"), INDENT()])
add("json-to-xml", "data", "JSON to XML", "បំលែង JSON ទៅជា XML",
    "Convert JSON to well-formed XML. Keys starting with @ become attributes and #text becomes the element text.",
    "បំលែង JSON ទៅជា XML ត្រឹមត្រូវ។ គ្រាប់ចុចដែលចាប់ផ្តើមដោយ @ ក្លាយជា attribute ហើយ #text ក្លាយជាអត្ថបទរបស់ element។",
    [INPUT("JSON", "Paste your JSON here", '{"user":{"@id":"7","name":"Sok","tags":["a","b"]}}'), text("rootName", "Root element name", default="root"), text("itemName", "Name for list items", default="item"),
     INDENT_X(), boolean("declaration", "Add the <?xml ...?> line", True)],
    limits="Names that are not valid in XML are cleaned automatically. Characters that XML cannot hold are removed.")
add("xml-to-json", "data", "XML to JSON", "បំលែង XML ទៅជា JSON",
    "Convert XML to JSON, keeping attributes as @name. Repeated elements become lists.",
    "បំលែង XML ទៅជា JSON ដោយរក្សា attribute ជា @name។ Element ដែលស្ទួនក្លាយជាបញ្ជី។",
    [INPUT("XML", "Paste your XML here", '<order id="7"><item sku="a">Pen</item><item sku="b">Book</item><total>12.5</total></order>'),
     boolean("keepAttributes", "Keep attributes (as @name)", True), boolean("parseValues", "Convert numbers and true/false"), INDENT()],
    limits="DOCTYPE and ENTITY declarations are refused for safety (they can be used to read files or exhaust memory).")
add("json-to-toml", "data", "JSON to TOML", "បំលែង JSON ទៅជា TOML",
    "Convert a JSON object to TOML, the format used by pyproject.toml, Cargo.toml and many config files.",
    "បំលែង Object JSON ទៅជា TOML ដែលប្រើក្នុង pyproject.toml, Cargo.toml និងឯកសារកំណត់រចនាសម្ព័ន្ធជាច្រើន។",
    [INPUT("JSON object", "Paste a JSON object here", '{"title":"My app","owner":{"name":"Sok","age":30},"ports":[80,443]}'),
     boolean("skipNulls", "Skip null values (TOML has no null)", True)], limits="The top level must be a JSON object. TOML cannot store null values.")
add("toml-to-json", "data", "TOML to JSON", "បំលែង TOML ទៅជា JSON",
    "Read TOML and get JSON back. Dates and times are written in ISO format.",
    "អាន TOML ហើយទទួលបាន JSON វិញ។ កាលបរិច្ឆេទ និងម៉ោងត្រូវបានសរសេរជាទម្រង់ ISO។",
    [INPUT("TOML", "Paste your TOML here", 'title = "My app"\nreleased = 2026-01-31T08:30:00Z\n\n[owner]\nname = "Sok"\nports = [80, 443]\n'), INDENT(), SORT()])
add("json-to-typescript", "data", "JSON to TypeScript", "បំលែង JSON ទៅជា TypeScript",
    "Generate TypeScript interfaces or types from a JSON sample, including nested objects, lists and optional fields.",
    "បង្កើត TypeScript interface ឬ type ពីគំរូ JSON រួមទាំង object ក្នុងគ្នា បញ្ជី និង field ជាជម្រើស។",
    [INPUT("JSON sample", "Paste a JSON sample here", '{"id":1,"name":"Sok","tags":["a"],"owner":{"email":"s@x.dev","verified":true},"items":[{"sku":"a","qty":1},{"sku":"b","price":2.5}]}'),
     text("rootName", "Name of the main type", default="Root"), sel("style", "Write as", "interface", [("interface", "interface"), ("type", "type")]),
     boolean("exportTypes", "Add the export keyword", True), boolean("readonly", "Make fields readonly")])
add("xml-formatter", "data", "XML Formatter", "រៀបចំ XML",
    "Indent XML so it is easy to read, or squeeze it into one line. Broken XML is reported with its line and column.",
    "រៀបចំ XML ឲ្យមានការចូលបន្ទាត់ងាយអាន ឬបង្រួមវាជាបន្ទាត់តែមួយ។ XML ខូចនឹងបង្ហាញជាមួយបន្ទាត់ និងជួរឈរ។",
    [INPUT("XML", "Paste your XML here", '<?xml version="1.0"?><catalog><book id="1"><title>Shadow</title><price>9.5</price></book><!-- more --></catalog>'),
     sel("mode", "Mode", "pretty", [("pretty", "Make it readable"), ("minify", "Make it one line")]), INDENT_X(), boolean("declaration", "Keep the <?xml ...?> line", True)],
    limits="DOCTYPE and ENTITY declarations are refused for safety.")
add("yaml-formatter", "data", "YAML Formatter", "រៀបចំ YAML",
    "Tidy up YAML with consistent indentation and optional sorted keys. Only safe YAML is accepted.",
    "រៀបចំ YAML ឲ្យមានការចូលបន្ទាត់ស្មើគ្នា និងអាចតម្រៀបគ្រាប់ចុច។ ទទួលតែ YAML ដែលមានសុវត្ថិភាព។",
    [INPUT("YAML", "Paste your YAML here", "b:   2\na:\n    - 1\n    -   2\nname:  \"Shadow\"\n"), INDENT24(), SORT()],
    limits="Comments are not kept when YAML is re-written. Custom object tags are refused for safety.")
add("sql-formatter", "data", "SQL Formatter", "រៀបចំ SQL",
    "Format SQL queries with line breaks and indentation, and choose how keywords are written.",
    "រៀបចំសំណួរ SQL ជាមួយការចុះបន្ទាត់ និងការចូលបន្ទាត់ ហើយជ្រើសរើសរបៀបសរសេរពាក្យគន្លឹះ។",
    [INPUT("SQL", "Paste your SQL here", "select id,name from users u join orders o on o.uid=u.id where u.age>18 and o.total>10 order by name"),
     sel("keywordCase", "Keywords", "upper", [("upper", "UPPERCASE"), ("lower", "lowercase"), ("capitalize", "Capitalized"), ("preserve", "Keep as written")]),
     sel("indent", "Indentation", "2", [("2", "2 spaces"), ("4", "4 spaces"), ("8", "8 spaces")]), boolean("stripComments", "Remove comments"), boolean("commaFirst", "Put commas at the start of lines")],
    limits="Only formats the text; the SQL is never run. Works with common SQL; vendor-specific syntax may be laid out simply.")
add("env-to-json", "data", ".env to JSON", "បំលែង .env ទៅជា JSON",
    "Turn a .env file into JSON. Quotes, export lines and comments are understood. Nothing is expanded or executed.",
    "បំលែងឯកសារ .env ទៅជា JSON។ ប្រព័ន្ធយល់ពីសញ្ញាសម្រង់ ខ្សែ export និងមតិយោបល់។ គ្មានអ្វីត្រូវបានពង្រីក ឬដំណើរការទេ។",
    [INPUT(".env contents", "Paste the contents of your .env file", '# database\nDB_HOST=localhost\nDB_PORT=5432\nexport DEBUG=true\nGREETING="hello world"\nSECRET=\'abc # not a comment\'\n'),
     boolean("parseTypes", "Convert numbers and true/false"), SORT(), INDENT()],
    limits="Variables like $HOME are kept as plain text (never expanded). Do not paste real secrets into any website you do not trust.")

# ======================================================================================================== 2. encoding (12)
add("base64-encoder", "encoding", "Base64 Encoder", "អ៊ិនកូដ Base64",
    "Encode any text to Base64, with URL-safe and no-padding options.",
    "អ៊ិនកូដអត្ថបទទៅជា Base64 ជាមួយជម្រើស URL-safe និងមិនមាន padding។",
    [INPUT("Text to encode", "Type or paste text here", "Hello, World! សួស្តី"), boolean("urlSafe", "URL-safe alphabet (- and _ instead of + and /)"), boolean("padding", "Add = padding", True),
     sel("lineWrap", "Line breaks", "none", [("none", "No line breaks"), ("64", "Every 64 characters"), ("76", "Every 76 characters (MIME)")])])
add("base64-decoder", "encoding", "Base64 Decoder", "ឌីកូដ Base64",
    "Decode Base64 (standard or URL-safe, with or without padding, or a data: link) back to text or hex.",
    "ឌីកូដ Base64 (ធម្មតា ឬ URL-safe មាន ឬគ្មាន padding ឬតំណ data:) ត្រឡប់ជាអត្ថបទ ឬ hex។",
    [INPUT("Base64", "Paste Base64 here", "SGVsbG8sIFdvcmxkISDhnpbhn5LhnpXhnrrhnpHhnrg="), sel("output", "Show result as", "text", [("text", "Text"), ("hex", "Hex bytes")]),
     sel("charset", "Text encoding", "utf-8", [("utf-8", "UTF-8"), ("latin-1", "Latin-1")])])
add("url-encoder", "encoding", "URL Encoder", "អ៊ិនកូដ URL",
    "Percent-encode text so it is safe inside a URL, query string or form.",
    "អ៊ិនកូដអត្ថបទជា percent-encoding ដើម្បីឲ្យមានសុវត្ថិភាពក្នុង URL, query string ឬ form។",
    [INPUT("Text to encode", "Type or paste text here", "name=សុខ & city=Phnom Penh/Cambodia?"),
     sel("mode", "Mode", "component", [("component", "Part of a URL (encodeURIComponent)"), ("uri", "Whole URL (encodeURI)"), ("form", "Form data (space becomes +)")])])
add("url-decoder", "encoding", "URL Decoder", "ឌីកូដ URL",
    "Decode percent-encoded text such as %20 and %E1%9E%80 back to readable text.",
    "ឌីកូដអត្ថបទ percent-encoding ដូចជា %20 និង %E1%9E%80 ត្រឡប់ជាអត្ថបទដែលអាចអានបាន។",
    [INPUT("Encoded text", "Paste encoded text here", "name%3D%E1%9E%9F%E1%9E%BB%E1%9E%81%20%26%20city%3DPhnom%20Penh"),
     sel("mode", "Mode", "component", [("component", "Normal (+ stays +)"), ("form", "Form data (+ becomes a space)")])])
add("html-entity-encoder", "encoding", "HTML Entity Encoder", "អ៊ិនកូដ HTML Entity",
    "Replace special characters with HTML entities such as &lt; and &amp; so text is safe to show inside HTML.",
    "ជំនួសតួអក្សរពិសេសដោយ HTML entity ដូចជា &lt; និង &amp; ដើម្បីឲ្យអត្ថបទមានសុវត្ថិភាពក្នុង HTML។",
    [INPUT("Text to encode", "Paste text or HTML here", '<a href="x">Café & "quotes"</a>'),
     sel("mode", "Encode", "special", [("special", "Only < > & \" '"), ("non-ascii", "Special characters and non-English letters"), ("all", "Every character")]),
     sel("format", "Style", "named", [("named", "Names where possible (&eacute;)"), ("decimal", "Numbers (&#233;)"), ("hex", "Hex numbers (&#xE9;)")])])
add("html-entity-decoder", "encoding", "HTML Entity Decoder", "ឌីកូដ HTML Entity",
    "Turn HTML entities like &amp;, &copy; and &#233; back into normal characters.",
    "បំលែង HTML entity ដូចជា &amp; &copy; និង &#233; ត្រឡប់ជាតួអក្សរធម្មតា។",
    [INPUT("Text with entities", "Paste text with HTML entities here", "&lt;b&gt;Caf&eacute; &amp; Bar&lt;/b&gt; &copy; 2026 &#x263A;")],
    limits="The result is shown as plain text and is never run as HTML.")
add("jwt-decoder", "encoding", "JWT Decoder", "ឌីកូដ JWT",
    "Read the header and payload of a JSON Web Token and see its expiry. The signature is only checked if you give a secret.",
    "អានផ្នែក header និង payload នៃ JSON Web Token ហើយមើលពេលផុតកំណត់។ ហត្ថលេខាត្រូវបានពិនិត្យតែនៅពេលអ្នកដាក់ secret ប៉ុណ្ណោះ។",
    [INPUT("JWT", "Paste a token like eyJhbGciOi...", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IlNvayIsImlhdCI6MTUxNjIzOTAyMn0.ydMIWPrCo2iz8bUt2u_Bq1fLZR7M63xg4zt4VFRB-HE"),
     secret("secret", "Secret (optional, to verify HS256 / HS384 / HS512)", help="Leave empty to only decode. Decoding alone does not prove a token is genuine."), boolean("checkTime", "Check exp and nbf against the current time", True)],
    limits="Decoding only reads the token - it does NOT verify it unless you enter a secret for HS256, HS384 or HS512. Other algorithms (RS256, ES256...) are decoded but not verified.")
add("jwt-generator", "encoding", "JWT Generator", "បង្កើត JWT",
    "Create a signed HS256, HS384 or HS512 JSON Web Token from your own payload and secret, for testing.",
    "បង្កើត JSON Web Token ដែលមានហត្ថលេខា HS256, HS384 ឬ HS512 ពី payload និង secret របស់អ្នក សម្រាប់សាកល្បង។",
    [area("payload", "Payload (JSON object)", "Paste the JSON payload", '{"sub":"1234567890","name":"Sok","role":"admin"}'),
     secret("secret", "Secret", required=True, example="change-this-to-a-long-random-secret-123456", help="Use at least 32 random characters."),
     sel("algorithm", "Algorithm", "HS256", [("HS256", "HS256"), ("HS384", "HS384"), ("HS512", "HS512")]),
     num("expiresInMinutes", "Expires in (minutes, optional)", None, 1, 5256000), boolean("issuedAt", "Add the issued-at time (iat)", True)],
    limits="Meant for testing and learning. Only HMAC algorithms are supported. Never reuse a secret from a real system on a website you do not control.")
add("unicode-escape-converter", "encoding", "Unicode Escape Converter", "បំលែង Unicode Escape",
    "Turn text into \\u escape sequences (JavaScript, Python, HTML...) and turn escape sequences back into text.",
    "បំលែងអត្ថបទទៅជា \\u escape sequence (JavaScript, Python, HTML...) និងបំលែង escape sequence ត្រឡប់ជាអត្ថបទ។",
    [INPUT("Text", "Type or paste text here", "Café ☕ សួស្តី 😀"), DIR("escape", "unescape", "Text to escape sequences", "Escape sequences to text"),
     sel("format", "Escape style", "js", [("js", "JavaScript / JSON  \\u00E9"), ("es6", "ES6  \\u{1F600}"), ("python", "Python  \\u00E9 \\U0001F600"), ("u+", "Code points  U+00E9"), ("html", "HTML  &#xE9;")]),
     boolean("onlyNonAscii", "Leave plain English letters and digits as they are", True)])
add("hex-text-converter", "encoding", "Hex and Text Converter", "បំលែង Hex និងអក្សរ",
    "Convert text to hexadecimal bytes and hex back to text (UTF-8).",
    "បំលែងអត្ថបទទៅជាបៃ hexadecimal និងបំលែង hex ត្រឡប់ជាអត្ថបទ (UTF-8)។",
    [INPUT("Text or hex", "Type text, or paste hex like 48 65 6c 6c 6f", "Hello, សួស្តី"), DIR("text-to-hex", "hex-to-text", "Text to hex", "Hex to text"),
     sel("separator", "Separator (text to hex)", "space", [("space", "Space"), ("none", "None"), ("colon", "Colon"), ("comma", "Comma"), ("0x", "0x prefix")]), boolean("uppercase", "Uppercase letters (A-F)")])
add("binary-text-converter", "encoding", "Binary and Text Converter", "បំលែង Binary និងអក្សរ",
    "Convert text to 8-bit binary and binary back to text (UTF-8).",
    "បំលែងអត្ថបទទៅជា binary 8-bit និងបំលែង binary ត្រឡប់ជាអត្ថបទ (UTF-8)។",
    [INPUT("Text or binary", "Type text, or paste binary like 01001000 01101001", "Hi សួស្តី"), DIR("text-to-binary", "binary-to-text", "Text to binary", "Binary to text"),
     sel("separator", "Separator (text to binary)", "space", [("space", "Space between bytes"), ("none", "No separator")])])
add("json-escape-unescape", "encoding", "JSON Escape / Unescape", "Escape និង Unescape JSON",
    "Escape text so it can sit inside a JSON string (quotes, new lines, tabs) or unescape it back.",
    "Escape អត្ថបទឲ្យអាចដាក់ក្នុងខ្សែ JSON (សញ្ញាសម្រង់ ការចុះបន្ទាត់ tab) ឬ unescape ត្រឡប់វិញ។",
    [INPUT("Text", "Type or paste text here", 'He said "hello"\nNew line and a tab:\tdone'), DIR("escape", "unescape", "Escape", "Unescape"),
     boolean("asciiOnly", "Write non-English letters as \\uXXXX (escape only)"), boolean("wrapQuotes", "Wrap the result in double quotes (escape only)")])

# ======================================================================================================== 3. security (10)
add("hash-generator", "security", "Hash Generator", "បង្កើត Hash",
    "Get MD5, SHA-1, SHA-2, SHA-3 and BLAKE2 hashes of your text, one at a time or all together.",
    "ទទួលបាន hash MD5, SHA-1, SHA-2, SHA-3 និង BLAKE2 នៃអត្ថបទរបស់អ្នក ម្តងមួយ ឬទាំងអស់គ្នា។",
    [INPUT("Text to hash", "Type or paste text here", "Hello, World!", required=False),
     sel("algorithm", "Algorithm", "sha256", [("sha256", "SHA-256"), ("all", "Show all"), ("md5", "MD5"), ("sha1", "SHA-1"), ("sha224", "SHA-224"), ("sha384", "SHA-384"), ("sha512", "SHA-512"),
                                               ("sha3-256", "SHA-3 256"), ("sha3-512", "SHA-3 512"), ("blake2b", "BLAKE2b"), ("blake2s", "BLAKE2s")]),
     sel("encoding", "Output", "hex", [("hex", "Hex"), ("base64", "Base64")]), boolean("uppercase", "Uppercase hex")],
    limits="MD5 and SHA-1 are fine for checksums but are not safe for passwords or signatures. Do not hash passwords here for storage.")
add("hmac-generator", "security", "HMAC Generator", "បង្កើត HMAC",
    "Create an HMAC signature of a message with your secret key, as used by webhooks and API signatures.",
    "បង្កើតហត្ថលេខា HMAC នៃសារជាមួយ secret key របស់អ្នក ដូចដែលប្រើក្នុង webhook និងហត្ថលេខា API។",
    [INPUT("Message", "Type or paste the message", "what do ya want for nothing?", required=False), secret("secret", "Secret key", required=True, example="Jefe"),
     sel("algorithm", "Algorithm", "sha256", [("sha256", "HMAC-SHA256"), ("sha1", "HMAC-SHA1"), ("sha384", "HMAC-SHA384"), ("sha512", "HMAC-SHA512"), ("md5", "HMAC-MD5")]),
     sel("encoding", "Output", "hex", [("hex", "Hex"), ("base64", "Base64")]), boolean("uppercase", "Uppercase hex")])
add("uuid-generator", "security", "UUID Generator", "បង្កើត UUID",
    "Generate random (v4), time-ordered (v7), time-based (v1) or name-based (v3, v5) UUIDs, up to 1,000 at once.",
    "បង្កើត UUID ចៃដន្យ (v4) តាមលំដាប់ពេល (v7) តាមម៉ោង (v1) ឬតាមឈ្មោះ (v3 v5) រហូតដល់ 1,000 ក្នុងពេលតែមួយ។",
    [sel("version", "Version", "v4", [("v4", "v4 - random"), ("v7", "v7 - time-ordered (good for databases)"), ("v1", "v1 - time-based"), ("v3", "v3 - name-based (MD5)"), ("v5", "v5 - name-based (SHA-1)"), ("nil", "Nil (all zeros)")]),
     num("count", "How many", 1, 1, 1000), boolean("hyphens", "Keep the hyphens", True), boolean("uppercase", "Uppercase"),
     sel("namespace", "Namespace (v3 and v5)", "dns", [("dns", "DNS"), ("url", "URL"), ("oid", "OID"), ("x500", "X.500")]), text("name", "Name (v3 and v5)", placeholder="python.org")],
    limits="Randomness comes from the secure random generator of the server. v1 never includes a real device address.")
add("ulid-generator", "security", "ULID Generator", "បង្កើត ULID",
    "Generate sortable ULIDs: 26 characters that start with the time they were created.",
    "បង្កើត ULID ដែលអាចតម្រៀបបាន៖ ២៦ តួអក្សរដែលចាប់ផ្តើមដោយពេលវេលាដែលវាត្រូវបានបង្កើត។",
    [num("count", "How many", 1, 1, 1000), boolean("lowercase", "Lowercase"), num("timestamp", "Fixed time in milliseconds (optional)", None, 0, 281474976710655, help="Leave empty to use the current time.")])
add("password-generator", "security", "Password Generator", "បង្កើតពាក្យសម្ងាត់",
    "Create strong random passwords with the length and characters you choose.",
    "បង្កើតពាក្យសម្ងាត់ចៃដន្យដ៏រឹងមាំ តាមប្រវែង និងតួអក្សរដែលអ្នកជ្រើសរើស។",
    [num("length", "Length", 16, 4, 256), num("count", "How many", 1, 1, 50), boolean("lowercase", "Lowercase letters (a-z)", True), boolean("uppercase", "Uppercase letters (A-Z)", True),
     boolean("digits", "Numbers (0-9)", True), boolean("symbols", "Symbols (!@#$...)", True), boolean("excludeAmbiguous", "Avoid look-alike characters (O 0 l 1 I)")],
    limits="Passwords are made with a secure random generator and are not stored. Copy them straight into a password manager.")
add("password-strength-analyzer", "security", "Password Strength Analyzer", "វិភាគភាពរឹងមាំនៃពាក្យសម្ងាត់",
    "See how strong a password is, how long it would take to guess and what to improve.",
    "មើលថាពាក្យសម្ងាត់រឹងមាំប៉ុណ្ណា ត្រូវការពេលប៉ុន្មានដើម្បីទាយ និងអ្វីដែលគួរកែលម្អ។",
    [secret("input", "Password to check", required=True, example="correct-horse-battery-staple-9!", help="The password is analysed and never stored or echoed back.")],
    limits="This is an estimate based on length, character mix and common patterns. Do not test a password you still use on any site you do not trust.")
add("basic-auth-header-generator", "security", "Basic Auth Header Generator", "បង្កើត Basic Auth Header",
    "Build the HTTP Authorization: Basic header for a username and password, ready for curl or fetch.",
    "បង្កើត HTTP header Authorization: Basic សម្រាប់ឈ្មោះអ្នកប្រើ និងពាក្យសម្ងាត់ រួចរាល់សម្រាប់ curl ឬ fetch។",
    [text("username", "Username", required=True, example="Aladdin"), secret("password", "Password", example="open sesame"),
     sel("format", "Output", "header", [("header", "Authorization header"), ("base64", "Base64 only"), ("curl", "curl command"), ("fetch", "fetch() snippet")])],
    limits="Basic Auth is only Base64, not encryption - always send it over HTTPS. A username cannot contain a colon.")
add("rsa-keypair-generator", "security", "RSA Key Pair Generator", "បង្កើតគូសោ RSA",
    "Generate an RSA public and private key in PEM format, with an optional passphrase to protect the private key.",
    "បង្កើតសោសាធារណៈ និងសោឯកជន RSA ជាទម្រង់ PEM ជាមួយ passphrase ជាជម្រើសដើម្បីការពារសោឯកជន។",
    [sel("keySize", "Key size", "2048", [("2048", "2048 bits"), ("3072", "3072 bits"), ("4096", "4096 bits (slower)")]),
     sel("privateFormat", "Private key format", "pkcs8", [("pkcs8", "PKCS#8 (BEGIN PRIVATE KEY)"), ("pkcs1", "PKCS#1 (BEGIN RSA PRIVATE KEY)")]),
     secret("passphrase", "Passphrase for the private key (optional)")],
    limits="The key is created on our server for convenience and is not stored. For production systems, generate keys on your own machine instead.")
add("x509-certificate-decoder", "security", "X.509 Certificate Decoder", "ឌីកូដវិញ្ញាបនបត្រ X.509",
    "Read a PEM certificate: who it was issued to and by, when it expires, the names it covers and its fingerprints.",
    "អានវិញ្ញាបនបត្រ PEM៖ ចេញឲ្យអ្នកណា និងដោយអ្នកណា ពេលផុតកំណត់ ឈ្មោះដែលវាគ្របដណ្តប់ និងស្នាមម្រាមដៃរបស់វា។",
    [INPUT("Certificate (PEM)", "Paste -----BEGIN CERTIFICATE----- ... -----END CERTIFICATE-----", EXAMPLE_CERT, rows=12)],
    limits="Paste certificates only. A private key is refused on purpose. Up to 10 certificates (a chain) per run.")
add("chmod-calculator", "security", "Chmod Calculator", "ម៉ាស៊ីនគិតលេខ Chmod",
    "Convert Unix file permissions between numbers (755) and letters (rwxr-xr-x) and see what each one allows.",
    "បំលែងការអនុញ្ញាតឯកសារ Unix រវាងលេខ (755) និងអក្សរ (rwxr-xr-x) ហើយមើលថាអ្វីដែលវាអនុញ្ញាត។",
    [text("input", "Permission", required=True, placeholder="755, rwxr-xr-x or u=rwx,g=rx,o=rx", example="755")],
    limits="Understands octal (755, 4755), symbolic (rwxr-xr-x, -rw-r--r--) and clauses such as u=rwx,g=rx,o=rx (applied from no permissions).")

# ======================================================================================================== 4. text / regex / code (12)
add("regex-tester", "text", "Regex Tester", "សាកល្បង Regex",
    "Test a regular expression on your text: see every match, groups and an optional replacement result.",
    "សាកល្បង regular expression លើអត្ថបទរបស់អ្នក៖ មើលរាល់ការត្រូវគ្នា group និងលទ្ធផលជំនួសជាជម្រើស។",
    [text("pattern", "Pattern", required=True, placeholder="(?P<user>\\w+)@(\\w+)\\.com", example="(?P<user>\\w+)@(\\w+)\\.com"),
     INPUT("Text to test", "Paste the text to search", "contact: sok@shadow.com, dara@tools.com; bad@example.org"),
     boolean("ignoreCase", "Ignore upper/lower case"), boolean("multiline", "^ and $ match at every line", True), boolean("dotAll", "Dot also matches new lines"),
     text("replacement", "Replace with (optional)", placeholder="\\g<user> at \\2"), num("maxMatches", "Show at most this many matches", 500, 1, 5000)],
    limits="Pattern up to 1,000 characters and text up to 200,000. A pattern that takes more than 2 seconds is stopped to protect against catastrophic backtracking.")
add("text-diff-checker", "text", "Text Diff Checker", "ប្រៀបធៀបអត្ថបទ",
    "Compare two texts line by line and get a clear list of what was added and removed.",
    "ប្រៀបធៀបអត្ថបទពីរតាមបន្ទាត់ ហើយទទួលបានបញ្ជីច្បាស់លាស់អំពីអ្វីដែលបានបន្ថែម និងលុបចេញ។",
    [area("original", "Original text", "Paste the original text", "apple\nbanana\ncherry\ndate\n"), area("modified", "Changed text", "Paste the changed text", "apple\nbanana split\ncherry\ndate\nelderberry\n"),
     boolean("ignoreWhitespace", "Ignore extra spaces"), boolean("ignoreCase", "Ignore upper/lower case"), num("contextLines", "Lines of context around changes", 3, 0, 50)],
    limits="Up to 10,000 lines per text.")
add("json-diff-checker", "text", "JSON Diff Checker", "ប្រៀបធៀប JSON",
    "Compare two JSON documents by meaning, not by spacing or key order, and list every added, removed or changed value.",
    "ប្រៀបធៀបឯកសារ JSON ពីរតាមអត្ថន័យ មិនមែនតាមចន្លោះ ឬលំដាប់គ្រាប់ចុចទេ ហើយរាយរាល់តម្លៃដែលបានបន្ថែម លុប ឬផ្លាស់ប្តូរ។",
    [area("original", "Original JSON", "Paste the original JSON", '{"name":"Sok","age":30,"tags":["a","b"],"address":{"city":"PP"}}'),
     area("modified", "Changed JSON", "Paste the changed JSON", '{"name":"Sok","age":31,"tags":["a","c"],"address":{"city":"SR"},"active":true}'),
     boolean("ignoreArrayOrder", "Ignore the order of items in lists")])
add("case-converter", "text", "Case Converter", "បំលែងទម្រង់អក្សរ",
    "Change text to camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, Title Case and more.",
    "ប្តូរអត្ថបទទៅជា camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, Title Case និងផ្សេងទៀត។",
    [INPUT("Text", "Type or paste text here, one name per line", "user first name\nparseHTTPResponse\nORDER_TOTAL_PRICE"),
     sel("case", "Convert to", "camel", [("camel", "camelCase"), ("pascal", "PascalCase"), ("snake", "snake_case"), ("kebab", "kebab-case"), ("constant", "CONSTANT_CASE"), ("dot", "dot.case"), ("path", "path/case"),
                                        ("title", "Title Case"), ("sentence", "Sentence case"), ("train", "Train-Case"), ("upper", "UPPERCASE"), ("lower", "lowercase")]),
     boolean("perLine", "Convert each line separately", True)])
add("slug-generator", "text", "Slug Generator", "បង្កើត Slug",
    "Turn titles into clean URL slugs. Accents are removed and spaces become hyphens.",
    "បំលែងចំណងជើងទៅជា URL slug ស្អាត។ ស្រៈចុះឡើងត្រូវបានដកចេញ ហើយចន្លោះក្លាយជាសញ្ញាដក។",
    [INPUT("Text", "Type or paste titles here, one per line", "Hello, World! Ça va très bien?\nMy First Blog Post"), sel("separator", "Separator", "-", [("-", "Hyphen ( - )"), ("_", "Underscore ( _ )")]),
     boolean("lowercase", "Lowercase", True), boolean("transliterate", "Replace accents (é becomes e)", True), boolean("keepUnicode", "Keep letters from other scripts (such as Khmer)"),
     num("maxLength", "Maximum length (0 = no limit)", 0, 0, 500), boolean("perLine", "One slug per line", True)])
add("lorem-ipsum-generator", "text", "Lorem Ipsum Generator", "បង្កើត Lorem Ipsum",
    "Create placeholder text for designs and demos: paragraphs, sentences or words.",
    "បង្កើតអត្ថបទគំរូសម្រាប់ការរចនា និងការបង្ហាញ៖ កថាខណ្ឌ ប្រយោគ ឬពាក្យ។",
    [sel("unit", "Create", "paragraphs", [("paragraphs", "Paragraphs"), ("sentences", "Sentences"), ("words", "Words")]), num("count", "How many", 3, 1, 5000),
     boolean("startWithLorem", "Start with \"Lorem ipsum dolor sit amet\"", True), num("seed", "Variation number (same number = same text)", 1, 0, 2147483647)])
add("line-sorter-deduplicator", "text", "Line Sorter and Deduplicator", "តម្រៀប និងលុបបន្ទាត់ស្ទួន",
    "Sort lines, remove duplicates and empty lines, and trim spaces in one go.",
    "តម្រៀបបន្ទាត់ លុបបន្ទាត់ស្ទួន និងបន្ទាត់ទទេ ហើយកាត់ចន្លោះក្នុងពេលតែមួយ។",
    [INPUT("Lines", "Paste one item per line", "banana\napple\nCherry\napple\n\nbanana\nfile10\nfile2"),
     sel("sort", "Sort", "asc", [("asc", "A to Z"), ("desc", "Z to A"), ("natural", "Natural (file2 before file10)"), ("length", "By length"), ("reverse", "Reverse the order"), ("none", "Keep the order")]),
     boolean("dedupe", "Remove duplicate lines", True), boolean("caseSensitive", "Treat upper and lower case as different", True), boolean("trim", "Trim spaces at the start and end"), boolean("removeEmpty", "Remove empty lines")])
add("word-char-byte-counter", "text", "Word, Character and Byte Counter", "រាប់ពាក្យ តួអក្សរ និងបៃ",
    "Count words, characters, lines, sentences and the bytes your text uses in UTF-8 and UTF-16.",
    "រាប់ពាក្យ តួអក្សរ បន្ទាត់ ប្រយោគ និងបៃដែលអត្ថបទរបស់អ្នកប្រើក្នុង UTF-8 និង UTF-16។",
    [INPUT("Text", "Type or paste text here", "Hello world. This is a short example.\n\nSecond paragraph: សួស្តី!")],
    limits="Words are counted between spaces. Khmer, Thai and Chinese are written without spaces, so use the character counts for them.")
add("curl-to-fetch-converter", "text", "cURL to Fetch Converter", "បំលែង cURL ទៅជា Fetch",
    "Paste a curl command and get the same request as JavaScript fetch() code.",
    "បិទភ្ជាប់ពាក្យបញ្ជា curl ហើយទទួលបានសំណើដូចគ្នាជាកូដ JavaScript fetch()។",
    [INPUT("curl command", "Paste a curl command here", "curl -X POST 'https://api.example.com/v1/users' \\\n  -H 'Content-Type: application/json' \\\n  -H 'Authorization: Bearer TOKEN' \\\n  -d '{\"name\":\"Sok\",\"role\":\"admin\"}'"),
     sel("style", "Code style", "async", [("async", "async / await"), ("promise", ".then() chain")])],
    limits="The command is only read as text - it is never run. Browsers ignore some headers (such as Cookie and User-Agent) in fetch().")
add("cron-expression-parser", "text", "Cron Expression Parser", "វិភាគ Cron Expression",
    "Explain a cron expression in plain English and list the next times it will run (in UTC).",
    "ពន្យល់ cron expression ជាភាសាអង់គ្លេសងាយយល់ ហើយរាយបញ្ជីពេលវេលាបន្ទាប់ដែលវានឹងដំណើរការ (ជាម៉ោង UTC)។",
    [text("input", "Cron expression", required=True, placeholder="*/15 9-17 * * 1-5", example="*/15 9-17 * * 1-5"), boolean("withSeconds", "The expression starts with a seconds field (6 fields)"),
     num("count", "Show this many next runs", 5, 1, 50), text("startFrom", "Start from (UTC, optional)", placeholder="2026-12-04 08:00", help="Leave empty to start from now.")],
    limits="Standard 5-field cron, optional seconds, month and day names, ranges, lists and steps, and macros such as @daily. All times are UTC.")
add("semver-comparator", "text", "SemVer Comparator", "ប្រៀបធៀប SemVer",
    "Compare two semantic versions, check them against a range like ^1.2.0 and see the next version.",
    "ប្រៀបធៀប semantic version ពីរ ពិនិត្យជាមួយជួរដូចជា ^1.2.0 ហើយមើលកំណែបន្ទាប់។",
    [text("versionA", "Version A", required=True, placeholder="1.2.3", example="1.2.3"), text("versionB", "Version B (optional)", placeholder="1.10.0", example="1.10.0"),
     text("range", "Range to test (optional)", placeholder="^1.0.0 || >=3.0.0", example="^1.0.0"),
     sel("bump", "Next version of A", "none", [("none", "Do not calculate"), ("major", "Major"), ("minor", "Minor"), ("patch", "Patch"), ("prerelease", "Pre-release")]),
     text("prereleaseId", "Pre-release label (optional)", placeholder="beta")])
add("ascii-table-generator", "text", "ASCII Table Generator", "បង្កើតតារាង ASCII",
    "Create an ASCII table with decimal, hex, octal and binary values, as text, Markdown, CSV or JSON.",
    "បង្កើតតារាង ASCII ជាមួយតម្លៃ decimal, hex, octal និង binary ជាអត្ថបទ Markdown CSV ឬ JSON។",
    [num("start", "From (0-255)", 0, 0, 255), num("end", "To (0-255)", 127, 0, 255), sel("format", "Format", "table", [("table", "Plain text table"), ("markdown", "Markdown"), ("csv", "CSV"), ("json", "JSON")])])

# ======================================================================================================== 5. web (10)
add("markdown-to-html", "web", "Markdown to HTML", "បំលែង Markdown ទៅជា HTML",
    "Turn Markdown into HTML. Tables and strikethrough are supported, and raw HTML inside the Markdown is made harmless.",
    "បំលែង Markdown ទៅជា HTML។ គាំទ្រតារាង និងអក្សរគូសបន្ទាត់កណ្តាល ហើយ HTML ដើមក្នុង Markdown ត្រូវបានធ្វើឲ្យគ្មានគ្រោះថ្នាក់។",
    [INPUT("Markdown", "Paste your Markdown here", "# Hello\n\nSome **bold** text, a [link](https://example.com) and `code`.\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n"),
     boolean("gfm", "Tables and ~~strikethrough~~", True), boolean("lineBreaks", "Turn single line breaks into <br>"), boolean("fullDocument", "Wrap in a full HTML page"), text("title", "Page title (full page only)", default="Document")],
    limits="Raw HTML in the Markdown is shown as text, and javascript: links are removed. The result is shown as text and never run in the page.")
add("html-to-markdown", "web", "HTML to Markdown", "បំលែង HTML ទៅជា Markdown",
    "Turn HTML into clean Markdown: headings, lists, links, images, code blocks and tables.",
    "បំលែង HTML ទៅជា Markdown ស្អាត៖ ក្បាលអត្ថបទ បញ្ជី តំណ រូបភាព code block និងតារាង។",
    [INPUT("HTML", "Paste your HTML here", "<h1>Title</h1><p>Hello <strong>bold</strong> and <a href=\"https://example.com\">a link</a>.</p><ul><li>one</li><li>two</li></ul>")],
    limits="Scripts, styles, iframes and javascript: links are dropped.")
add("html-minifier", "web", "HTML Minifier", "បង្រួម HTML",
    "Make HTML smaller by removing comments and extra spaces, and minify inline CSS and JavaScript.",
    "ធ្វើឲ្យ HTML តូចជាងមុនដោយលុបមតិយោបល់ និងចន្លោះលើស ហើយបង្រួម CSS និង JavaScript ក្នុងទំព័រ។",
    [INPUT("HTML", "Paste your HTML here", "<!DOCTYPE html>\n<html>\n  <head>\n    <!-- comment -->\n    <style>\n      body  { margin: 0; }\n    </style>\n  </head>\n  <body>\n    <p>Hello    <b>world</b></p>\n  </body>\n</html>"),
     boolean("keepComments", "Keep comments"), boolean("minifyInline", "Minify inline <style> and <script>", True)],
    limits="Spaces inside <pre> and <textarea> are kept. The result is shown as text and never run in the page.")
add("css-minifier", "web", "CSS Minifier", "បង្រួម CSS",
    "Remove comments and whitespace from CSS to make your stylesheet smaller.",
    "លុបមតិយោបល់ និងចន្លោះចេញពី CSS ដើម្បីធ្វើឲ្យ stylesheet របស់អ្នកតូចជាងមុន។",
    [INPUT("CSS", "Paste your CSS here", "/* header */\nbody {\n  margin: 0;\n  color: #ffffff;\n}\n\n.a , .b { padding : 0px 10px ; }\n"), boolean("keepBangComments", "Keep /*! important */ comments")])
add("js-minifier", "web", "JavaScript Minifier", "បង្រួម JavaScript",
    "Remove comments and extra whitespace from JavaScript. Strings, template literals and regular expressions are left untouched.",
    "លុបមតិយោបល់ និងចន្លោះលើសចេញពី JavaScript។ string, template literal និង regular expression មិនត្រូវបានប៉ះពាល់ទេ។",
    [INPUT("JavaScript", "Paste your JavaScript here", "// add two numbers\nfunction add ( a , b ) {\n  /* sum */\n  return a + b ;\n}\nconsole.log( add( 1 , 2 ) ) ;\n"), boolean("keepBangComments", "Keep /*! license */ comments")],
    limits="Removes comments and whitespace only - variable names are not shortened. Unbalanced brackets are reported.")
add("color-converter", "web", "Color Converter", "បំលែងពណ៌",
    "Convert a colour between HEX, RGB, HSL, HSV and CMYK, and find the closest CSS colour name.",
    "បំលែងពណ៌រវាង HEX, RGB, HSL, HSV និង CMYK ហើយរកឈ្មោះពណ៌ CSS ដែលជិតបំផុត។",
    [text("input", "Colour", required=True, placeholder="#3366ff, rgb(51,102,255), hsl(225,100%,60%) or tomato", example="#3366ff")])
add("wcag-contrast-checker", "web", "WCAG Contrast Checker", "ពិនិត្យកម្រិតពណ៌ WCAG",
    "Check whether text and background colours are easy enough to read, with WCAG AA and AAA results.",
    "ពិនិត្យថាតើពណ៌អក្សរ និងផ្ទៃខាងក្រោយងាយអានគ្រប់គ្រាន់ឬអត់ ជាមួយលទ្ធផល WCAG AA និង AAA។",
    [text("foreground", "Text colour", required=True, default="#777777", placeholder="#000000 or rgb(0,0,0) or black"), text("background", "Background colour", required=True, default="#ffffff", placeholder="#ffffff")])
add("meta-tag-generator", "web", "Meta Tag Generator", "បង្កើត Meta Tag",
    "Create SEO, Open Graph and Twitter card meta tags for your page, safely escaped and ready to paste into <head>.",
    "បង្កើត meta tag សម្រាប់ SEO, Open Graph និង Twitter card សម្រាប់ទំព័ររបស់អ្នក ដោយមានសុវត្ថិភាព រួចរាល់សម្រាប់បិទភ្ជាប់ក្នុង <head>។",
    [text("title", "Page title", required=True, placeholder="Shadow Tools - free online tools", example="Shadow Tools - free online tools"),
     {"name": "description", "label": "Description", "type": "textarea", "required": False, "placeholder": "A short summary of the page (about 150 characters)", "example": "Free tools for PDFs, images and developers. No sign-up needed."},
     text("url", "Page address", placeholder="https://example.com/page", example="https://shadowtools.example/"), text("image", "Share image address", placeholder="https://example.com/og.png"),
     text("siteName", "Site name"), text("author", "Author"), text("keywords", "Keywords (comma separated)"), text("twitterHandle", "Twitter / X handle", placeholder="@yourname"),
     text("themeColor", "Theme colour", placeholder="#336699"), text("locale", "Language and country", placeholder="en_US"),
     sel("robots", "Search engines", "index, follow", [("index, follow", "Index and follow links"), ("noindex, follow", "Do not index, follow links"), ("index, nofollow", "Index, do not follow links"), ("noindex, nofollow", "Do not index or follow")]),
     sel("type", "Content type", "website", [("website", "Website"), ("article", "Article"), ("profile", "Profile"), ("product", "Product")]),
     sel("twitterCard", "Twitter / X card", "summary_large_image", [("summary_large_image", "Large image"), ("summary", "Small summary")]), boolean("canonical", "Add a canonical link", True)],
    limits="Addresses must start with http:// or https://. Everything is escaped so it is safe to paste. The result is shown as text.")
add("svg-optimizer", "web", "SVG Optimizer", "បង្រួម SVG",
    "Make SVG files smaller: remove editor data, comments and metadata, round numbers and strip anything unsafe.",
    "ធ្វើឲ្យឯកសារ SVG តូចជាងមុន៖ ដកទិន្នន័យកម្មវិធីកែសម្រួល មតិយោបល់ និង metadata បង្គត់លេខ ហើយដកអ្វីៗដែលមិនមានសុវត្ថិភាព។",
    [INPUT("SVG code", "Paste your SVG code here", '<svg xmlns="http://www.w3.org/2000/svg" width="100.000" height="50.5000" viewBox="0 0 100 50.5">\n  <!-- icon -->\n  <title>Logo</title>\n  <path d="M 10.123456,20.000 L 30.5,40.987654 z" fill="#ff0000"/>\n  <circle cx="50.00001" cy="25" r="10.5"/>\n</svg>'),
     num("precision", "Decimal places to keep", 3, 0, 8), boolean("removeMetadata", "Remove title, description and metadata", True), boolean("removeEmptyGroups", "Remove empty groups", True),
     boolean("removeScripts", "Remove scripts, event handlers and external links (recommended)", True)],
    limits="DOCTYPE and ENTITY declarations are refused. The result is shown as text and downloaded as a file - it is never drawn into the page.")
add("qr-code-generator", "web", "QR Code Generator", "បង្កើត QR Code",
    "Create a QR code for a link, text, Wi-Fi details or anything else, as PNG or SVG with your colours.",
    "បង្កើត QR code សម្រាប់តំណ អត្ថបទ ព័ត៌មាន Wi-Fi ឬអ្វីផ្សេងទៀត ជា PNG ឬ SVG ជាមួយពណ៌របស់អ្នក។",
    [INPUT("Text or link", "Type a link or any text", "https://shadowtools.example/", rows=4),
     sel("errorCorrection", "Error correction", "M", [("L", "Low (7%)"), ("M", "Medium (15%)"), ("Q", "Quartile (25%)"), ("H", "High (30%)")]), sel("format", "File type", "png", [("png", "PNG image"), ("svg", "SVG image")]),
     num("scale", "Size of each square (pixels)", 8, 1, 40), num("border", "Quiet border (squares)", 4, 0, 20), color("dark", "Square colour", "#000000"), color("light", "Background colour", "#ffffff")],
    output="png|svg", limits="Up to about 2,000 characters. Keep strong contrast between the two colours so phones can scan it.")

# ======================================================================================================== 6. time / network / numbers / reference (8)
add("unix-timestamp-converter", "net", "Unix Timestamp Converter", "បំលែង Unix Timestamp",
    "Convert a Unix timestamp (seconds, milliseconds, microseconds) to a date, or a date to a timestamp.",
    "បំលែង Unix timestamp (វិនាទី មីលីវិនាទី មីក្រូវិនាទី) ទៅជាកាលបរិច្ឆេទ ឬកាលបរិច្ឆេទទៅជា timestamp។",
    [text("input", "Timestamp or date", required=True, placeholder="1700000000, 2026-01-31T08:30:00Z or now", example="1700000000"),
     sel("unit", "Timestamp unit", "auto", [("auto", "Detect automatically"), ("s", "Seconds"), ("ms", "Milliseconds"), ("us", "Microseconds"), ("ns", "Nanoseconds")]),
     text("timezone", "Also show time in (UTC offset)", default="UTC", placeholder="UTC, +07:00 or -05:30")],
    limits="Years 1 to 9999. A date without a time zone is read in the offset you choose (UTC by default).")
add("url-parser", "net", "URL Parser", "វិភាគ URL",
    "Split a URL into scheme, host, port, path, query parameters and fragment.",
    "បំបែក URL ជា scheme, host, port, path, query parameter និង fragment។",
    [INPUT("URL", "Paste a URL here", "https://user:pw@sub.example.com:8443/a/b%20c/?q=1&q=2&lang=km#section", rows=3)],
    limits="The URL is only read as text - it is never opened. Passwords inside URLs are hidden in the result.")
add("query-string-to-json", "net", "Query String to JSON", "បំលែង Query String ទៅជា JSON",
    "Turn a query string or URL into JSON, or turn JSON back into a query string.",
    "បំលែង query string ឬ URL ទៅជា JSON ឬបំលែង JSON ត្រឡប់ជា query string។",
    [INPUT("Query string, URL or JSON", "Paste ?a=1&b=2 or a full URL", "https://example.com/search?q=shadow+tools&tag=a&tag=b&page=2&user[name]=sok"),
     DIR("qs-to-json", "json-to-qs", "Query string to JSON", "JSON to query string"), sel("duplicates", "Repeated keys", "array", [("array", "Make a list"), ("last", "Keep the last"), ("first", "Keep the first")]),
     boolean("parseValues", "Convert numbers and true/false"), boolean("nested", "Understand user[name]=x as nested objects"), INDENT(),
     sel("arrayStyle", "Lists in a query string", "repeat", [("repeat", "a=1&a=2"), ("brackets", "a[]=1&a[]=2")])])
add("subnet-cidr-calculator", "net", "Subnet and CIDR Calculator", "ម៉ាស៊ីនគិតលេខ Subnet និង CIDR",
    "Work out the network, mask, broadcast, first and last host and host count of an IPv4 or IPv6 block, and split it into smaller subnets.",
    "គណនា network, mask, broadcast, host ដំបូង និងចុងក្រោយ និងចំនួន host នៃប្លុក IPv4 ឬ IPv6 ហើយបំបែកវាជា subnet តូចៗ។",
    [text("input", "IP address with prefix", required=True, placeholder="192.168.1.10/24, 10.0.0.5 255.255.0.0 or 2001:db8::/32", example="192.168.1.10/24"),
     num("splitPrefix", "Split into subnets of this prefix (optional)", None, 1, 128, help="For example 26 splits a /24 into four /26 subnets (up to 1,024).")])
add("number-base-converter", "net", "Number Base Converter", "បំលែងប្រព័ន្ធលេខ",
    "Convert whole numbers between binary, octal, decimal, hexadecimal and any base up to 36, including very large numbers.",
    "បំលែងចំនួនគត់រវាង binary, octal, decimal, hexadecimal និងមូលដ្ឋានណាក៏បានរហូតដល់ 36 រួមទាំងចំនួនធំខ្លាំង។",
    [text("input", "Number", required=True, placeholder="255, 0xFF, 0b1010 or -42", example="255"),
     sel("fromBase", "Number is written in", "auto", [("auto", "Detect (0x, 0b, 0o or decimal)"), ("2", "Binary (2)"), ("8", "Octal (8)"), ("10", "Decimal (10)"), ("16", "Hexadecimal (16)"), ("32", "Base 32"), ("36", "Base 36")]),
     num("customBase", "Also show in base (2-36, optional)", None, 2, 36)], limits="Whole numbers only, up to 2,000 digits.")
add("http-status-code-lookup", "net", "HTTP Status Code Lookup", "ស្វែងរកកូដស្ថានភាព HTTP",
    "Look up what an HTTP status code means, list a whole class like 4xx, or search by word such as redirect.",
    "ស្វែងរកអត្ថន័យនៃកូដស្ថានភាព HTTP រាយបញ្ជីថ្នាក់ទាំងមូលដូចជា 4xx ឬស្វែងរកតាមពាក្យដូចជា redirect។",
    [text("input", "Code, class or word", required=False, placeholder="404, 4xx or redirect (empty = all codes)", example="404"), sel("format", "Show as", "json", [("json", "JSON"), ("table", "Markdown table")])],
    limits="A built-in reference table, so no internet is needed.")
add("mime-type-lookup", "net", "MIME Type Lookup", "ស្វែងរក MIME Type",
    "Find the MIME type for a file extension, or the extensions for a MIME type.",
    "ស្វែងរក MIME type សម្រាប់ផ្នែកបន្តឯកសារ ឬផ្នែកបន្តសម្រាប់ MIME type។",
    [text("input", "Extension, MIME type or word", required=False, placeholder=".png, image/png or video (empty = all)", example=".png"), sel("format", "Show as", "json", [("json", "JSON"), ("table", "Markdown table")])],
    limits="A built-in table of common types, so no internet is needed.")
add("user-agent-parser", "net", "User-Agent Parser", "វិភាគ User-Agent",
    "Read a browser User-Agent string and see the browser, engine, operating system, device type and whether it is a bot.",
    "អាន User-Agent របស់ browser ហើយមើល browser, engine, ប្រព័ន្ធប្រតិបត្តិការ ប្រភេទឧបករណ៍ និងថាតើវាជា bot ឬអត់។",
    [INPUT("User-Agent", "Paste a User-Agent string here", "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.43 Mobile Safari/537.36", rows=4)],
    limits="Detection is based on common patterns, so unusual or spoofed User-Agents may not be recognised.")

assert len(T) == 68 and len({t["slug"] for t in T}) == 68, len(T)

out = []
for i, t in enumerate(T, 1):
    out.append({
        "code": f"devt_{i:03d}",
        "slug": t["slug"],
        "categoryCode": "cat_dev",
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
        "definition": {"files": None, "options": t["options"], "output": t["output"]},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
