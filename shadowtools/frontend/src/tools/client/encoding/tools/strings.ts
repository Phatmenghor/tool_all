/* Programming string escapers: one tool per language with exact literal rules (escape and unescape modes). */
import { LANGS, type Lang } from "../core/escapes-lang";
import { DATA_LANGS } from "../core/escapes-data";
import { bool, sel, str, textOut, textTool, type EncOption, type EncTool, type Pair } from "../core/spec";

const MODE = sel("mode", ["escape", "unescape"], "escape");
const wrapOpt = (what: string, whatKh: string): EncOption =>
  bool("wrap", true, [`Wrap the result in ${what} when escaping.`, `ព័ទ្ធលទ្ធផលក្នុង ${whatKh} ពេល escape។`]);
const ascii = (def = false): EncOption =>
  bool("asciiOnly", def, [
    "Also escape every non-ASCII character so the output is pure ASCII.",
    "ក៏ escape តួអក្សរមិនមែន ASCII ទាំងអស់ ដើម្បីឱ្យលទ្ធផលជា ASCII សុទ្ធ។",
  ]);

interface Meta {
  nameKh: string;
  desc: Pair;
  use: Pair;
  options: EncOption[];
  samples: EncTool["samples"];
  limits: Pair;
  filename: string;
  ui?: EncTool["ui"];
}

function escTool(m: Meta, lang: Lang): EncTool {
  const { filename, options, ...rest } = m;
  return textTool({ ...rest, optional: true, options: [MODE, ...options] }, (text, o) => {
    const escaping = o.choice("mode", ["escape", "unescape"] as const, "escape") === "escape";
    const r = escaping ? lang.escape(text, o) : lang.unescape(text, o);
    return textOut(r.text, filename, {
      mode: escaping ? "escape" : "unescape",
      inputChars: Array.from(text).length,
      outputChars: Array.from(r.text).length,
      ...r.meta,
    });
  });
}

const strict = (def: boolean, en: string, kh: string): EncOption => bool("strict", def, [en, kh]);
const quoteSel = (values: string[], def: string, en: string, kh: string): EncOption => sel("quote", values, def, [en, kh]);

export const STRING_TOOLS: Record<string, EncTool> = {
  "json-string-escape-unescape": escTool(
    {
      nameKh: "JSON String Escape / Unescape",
      desc: [
        "Escapes text as a JSON string (RFC 8259: quote, backslash, control characters, optional \\/ and \\uXXXX with surrogate pairs) or reads a JSON string back.",
        "Escape អត្ថបទជាខ្សែ JSON (RFC 8259៖ quote, backslash, តួអក្សរបញ្ជា \\/ ស្រេចចិត្ត និង \\uXXXX) ឬអានខ្សែ JSON ត្រឡប់វិញ។",
      ],
      use: [
        "Use this to embed text in a JSON document; for source code in other languages use the matching language tool.",
        "ប្រើដើម្បីបង្កប់អត្ថបទក្នុងឯកសារ JSON។ សម្រាប់ភាសាផ្សេងប្រើឧបករណ៍ភាសានោះ។",
      ],
      options: [
        wrapOpt("double quotes", "សញ្ញាសម្រង់ទ្វេ"),
        bool("ensureAscii", false, [
          "Write every non-ASCII character as \\uXXXX (astral characters as surrogate pairs).",
          "សរសេរតួអក្សរមិនមែន ASCII ទាំងអស់ជា \\uXXXX។",
        ]),
        bool("escapeSlash", false, [
          "Escape / as \\/ (useful inside HTML script blocks).",
          "Escape / ជា \\/ (មានប្រយោជន៍ក្នុង script ក្នុង HTML)។",
        ]),
        strict(
          true,
          "When unescaping, reject raw control characters, unescaped quotes and unknown escapes like real JSON parsers do.",
          "ពេល unescape បដិសេធតួអក្សរបញ្ជាឆៅ និង escape មិនស្គាល់ដូចកម្មវិធីញែក JSON។",
        ),
      ],
      samples: [
        { input: 'He said "hi"\n\tpath C:\\tmp\u0001' },
        { input: "Café 😀 / ស្រូវ", options: { ensureAscii: true, escapeSlash: true, wrap: false } },
      ],
      limits: [
        "Lone surrogates are written as \\uD800-style escapes (valid JSON text, ill-formed Unicode) and flagged on the way back.",
        "lone surrogate ត្រូវបានសរសេរជា \\uD800 ហើយដាក់ទង់ពេលអានត្រឡប់។",
      ],
      filename: "json-string.txt",
    },
    LANGS.json,
  ),
  "javascript-string-escape-unescape": escTool(
    {
      nameKh: "JavaScript String Escape / Unescape",
      desc: [
        "Escapes text for a JavaScript single-quoted, double-quoted or template literal (\\n, \\x, \\u, \\u{...}, U+2028/2029, ${ in templates) with an optional script-safe mode, and reads literals back.",
        "Escape អត្ថបទសម្រាប់ JavaScript literal តែមួយ ទ្វេ ឬ template (\\n \\x \\u \\u{...} U+2028/2029 ${) ជាមួយរបៀប script-safe និងអានត្រឡប់។",
      ],
      use: [
        "Use this for JavaScript and TypeScript source; JSON has stricter rules and its own tool.",
        "ប្រើសម្រាប់កូដ JavaScript និង TypeScript។ JSON មានច្បាប់តឹងរឹងជាងនិងឧបករណ៍ផ្ទាល់ខ្លួន។",
      ],
      options: [
        quoteSel(
          ["single", "double", "template"],
          "single",
          "Which literal the text goes into; the matching quote (and ${ for templates) is escaped.",
          "literal ណាដែលអត្ថបទចូល ហើយ quote ដែលត្រូវគ្នាត្រូវបាន escape។",
        ),
        wrapOpt("the quotes", "សញ្ញាសម្រង់"),
        ascii(),
        bool("codePointEscapes", false, [
          "With ASCII-only output, write astral characters as \\u{1F600} instead of surrogate pairs.",
          "ជាមួយលទ្ធផល ASCII សរសេរតួអក្សរ astral ជា \\u{1F600}។",
        ]),
        bool("scriptSafe", false, [
          "Escape < > & as \\u003C \\u003E \\u0026 so the literal is safe inside an inline <script> (no </script> or <!-- breakout).",
          "Escape < > & ដើម្បីឱ្យ literal សុវត្ថិភាពក្នុង <script>។",
        ]),
        strict(false, "When unescaping, reject legacy octal escapes (\\1 ... \\377) like strict mode.", "ពេល unescape បដិសេធ legacy octal។"),
      ],
      samples: [
        { input: "It's a\ttab, \u2028 and ${x}\n" },
        {
          input: "<script>alert(1)</script> 😀 é",
          options: { quote: "template", scriptSafe: true, asciiOnly: true, codePointEscapes: true },
        },
      ],
      limits: [
        "Named identifiers inside templates are not interpreted: ${ is simply escaped.",
        "ឈ្មោះក្នុង template មិនត្រូវបានបកស្រាយទេ ${ គ្រាន់តែត្រូវបាន escape។",
      ],
      filename: "js-string.txt",
      ui: { outputLanguage: "typescript" },
    },
    LANGS.js,
  ),
  "java-string-escape-unescape": escTool(
    {
      nameKh: "Java String Escape / Unescape",
      desc: [
        "Escapes text for a Java string literal or text block (octal control escapes, \\uXXXX, \\s) without ever emitting \\u000a-style escapes that Java translates before parsing, and reads literals back.",
        "Escape អត្ថបទសម្រាប់ Java string literal ឬ text block (octal \\uXXXX \\s) ដោយមិនបង្កើត \\u000a ហើយអានត្រឡប់។",
      ],
      use: [
        "Use this for Java and Kotlin-adjacent JVM code; Kotlin has its own tool because of $ templates.",
        "ប្រើសម្រាប់ Java។ Kotlin មានឧបករណ៍ផ្ទាល់ខ្លួនដោយសារ $ template។",
      ],
      options: [
        wrapOpt("double quotes", "សញ្ញាសម្រង់ទ្វេ"),
        ascii(),
        bool("textBlock", false, [
          'Produce a text block (""" ... """) with protected leading and trailing spaces.',
          "បង្កើត text block ដែលការពារចន្លោះដើម និងចុង។",
        ]),
        bool("escapeSingleQuote", false, [
          "Also escape ' as \\' (needed for char literals).",
          "ក៏ escape ' ជា \\' (ចាំបាច់សម្រាប់ char literal)។",
        ]),
      ],
      samples: [
        { input: 'Line1\nLine2 "q" \\ \u0007' },
        { input: "  indented\ntrailing  \n😀", options: { textBlock: true, asciiOnly: true } },
      ],
      limits: [
        "Text blocks: leading Unicode whitespace other than space and tab (for example U+3000) is subject to Java's incidental-whitespace stripping.",
        "text block៖ whitespace Unicode ផ្សេងពីចន្លោះ និង tab នៅដើមបន្ទាត់អាចត្រូវបាន Java ដក។",
      ],
      filename: "java-string.txt",
      ui: { outputLanguage: "code" },
    },
    LANGS.java,
  ),
  "python-string-escape-unescape": escTool(
    {
      nameKh: "Python String Escape / Unescape",
      desc: [
        "Escapes text like Python's repr (smart quote choice, \\xhh, \\uxxxx, \\Uxxxxxxxx for non-printable characters) or like ascii(), and reads string literals back.",
        "Escape អត្ថបទដូច repr របស់ Python (ជ្រើស quote ឆ្លាត \\x \\u \\U) ឬដូច ascii() ហើយអាន literal ត្រឡប់។",
      ],
      use: [
        'Use this for Python source and repr() output; raw strings (r"...") need no escaping and are not produced.',
        "ប្រើសម្រាប់កូដ Python និងលទ្ធផល repr()។",
      ],
      options: [
        quoteSel(
          ["auto", "single", "double"],
          "auto",
          "Quote style. Auto uses double quotes only when the text has ' and no \".",
          "រចនាបថ quote។ Auto ប្រើ double តែពេលមាន ' ហើយគ្មាន \"។",
        ),
        wrapOpt("quotes", "សញ្ញាសម្រង់"),
        ascii(),
      ],
      samples: [{ input: "it's a\ttab\u0000 é\u200b" }, { input: "Café 😀 'q' \"d\"", options: { quote: "single", asciiOnly: true } }],
      limits: [
        '\\N{NAME} escapes are not decoded (no Unicode name database is bundled): use \\uXXXX. "Printable" follows this browser\'s Unicode tables, which can differ slightly from your Python version.',
        "មិនឌីកូដ \\N{NAME} ទេ។",
      ],
      filename: "python-string.txt",
      ui: { outputLanguage: "code" },
    },
    LANGS.python,
  ),
  "c-string-escape-unescape": escTool(
    {
      nameKh: "C String Escape / Unescape",
      desc: [
        'Escapes text for a C string literal with 3-digit octal (or \\x with automatic literal splitting), trigraph protection and UTF-8 bytes or universal character names, and reads literals back (including split "a" "b" pieces).',
        "Escape អត្ថបទសម្រាប់ C string literal ជាមួយ octal 3 ខ្ទង់ (ឬ \\x ជាមួយការបំបែក literal) ការពារ trigraph និង UTF-8 ហើយអានត្រឡប់។",
      ],
      use: [
        "Use this for C; C++ adds \\u{...} and raw strings in its own tool.",
        "ប្រើសម្រាប់ C។ C++ មាន \\u{...} និង raw string ក្នុងឧបករណ៍ផ្ទាល់ខ្លួន។",
      ],
      options: cOptions(),
      samples: [{ input: 'say "hi"\n??=pound\u0001' }, { input: "A\u0001B é", options: { hexEscapes: true, nonAscii: "ucn" } }],
      limits: [
        'A \\x escape swallows every following hex digit, so with hex style the literal is split ("\\x01" "A"); that needs the quotes, otherwise octal is used for the risky spots.',
        "\\x ស៊ីខ្ទង់ hex ទាំងអស់ដែលតាមក្រោយ ដូច្នេះ literal ត្រូវបំបែក។",
      ],
      filename: "c-string.txt",
      ui: { outputLanguage: "code" },
    },
    LANGS.c,
  ),
  "cpp-string-escape-unescape": escTool(
    {
      nameKh: "C++ String Escape / Unescape",
      desc: [
        'Escapes text for a C++ string literal (octal, \\x with literal splitting, \\u/\\U names) or as a raw string R"delim(...)delim" with an automatically chosen delimiter, and reads both back.',
        'Escape អត្ថបទសម្រាប់ C++ string literal ឬ raw string R"delim(...)delim" ហើយអានទាំងពីរត្រឡប់។',
      ],
      use: ["Use this for C++; plain C has the same escapes without raw strings.", "ប្រើសម្រាប់ C++។ C ធម្មតាមិនមាន raw string ទេ។"],
      options: [
        ...cOptions(),
        bool("rawString", false, [
          'Write a raw string literal R"delim(...)delim" instead of escaping.',
          "សរសេរ raw string literal ជំនួសឱ្យការ escape។",
        ]),
        str("rawDelimiter", "", [
          "Preferred raw string delimiter (up to 16 letters, digits, underscores). It is extended when the text contains it.",
          "delimiter raw string ដែលចូលចិត្ត។",
        ]),
      ],
      samples: [{ input: 'say "hi"\n\\path' }, { input: 'a)"b)x"c', options: { rawString: true, rawDelimiter: "x" } }],
      limits: [
        'Raw strings keep line breaks and quotes verbatim; a delimiter is searched so that )delim" never occurs inside the text.',
        "raw string រក្សា line break ដូចដើម។",
      ],
      filename: "cpp-string.txt",
      ui: { outputLanguage: "code" },
    },
    LANGS.cpp,
  ),
  "csharp-string-escape-unescape": escTool(
    {
      nameKh: "C# String Escape / Unescape",
      desc: [
        'Escapes text for a regular C# string (\\n, \\0, \\uXXXX, \\UXXXXXXXX) or a verbatim @"..." string with doubled quotes, with interpolated-string brace doubling, and reads literals back.',
        'Escape អត្ថបទសម្រាប់ C# string ធម្មតា ឬ verbatim @"..." ជាមួយ interpolated ហើយអានត្រឡប់។',
      ],
      use: ["Use this for C# source; the same ideas in Java or Kotlin have their own tools.", "ប្រើសម្រាប់កូដ C#។"],
      options: [
        wrapOpt("double quotes (with the @ and $ prefixes)", "សញ្ញាសម្រង់ទ្វេ"),
        ascii(),
        bool("verbatim", false, [
          'Write a verbatim string @"..." (only " is doubled; backslashes stay).',
          'សរសេរ verbatim string (ទ្វេរតែ ")។',
        ]),
        bool("interpolated", false, [
          "Interpolated string: { and } are doubled and the $ prefix is added.",
          "interpolated string៖ { និង } ត្រូវបានទ្វេរ។",
        ]),
      ],
      samples: [
        { input: 'C:\\temp\\"new"\n\u0000' },
        { input: 'a {b} "c" 😀', options: { verbatim: true, interpolated: true, asciiOnly: true } },
      ],
      limits: [
        'Raw string literals ("""...""", C# 11) are not produced. Lone surrogates are written as \\uD800.',
        "មិនបង្កើត raw string literal (C# 11)។",
      ],
      filename: "csharp-string.txt",
      ui: { outputLanguage: "code" },
    },
    LANGS.csharp,
  ),
  "kotlin-string-escape-unescape": escTool(
    {
      nameKh: "Kotlin String Escape / Unescape",
      desc: [
        "Escapes text for a Kotlin string literal, always escaping $ so it can never start a string template, and reads literals back.",
        "Escape អត្ថបទសម្រាប់ Kotlin string literal ដោយ escape $ ជានិច្ច ដើម្បីកុំឱ្យចាប់ផ្តើម string template ហើយអានត្រឡប់។",
      ],
      use: ["Use this for Kotlin; Java strings do not need the $ rule.", "ប្រើសម្រាប់ Kotlin។ Java មិនត្រូវការច្បាប់ $ ទេ។"],
      options: [
        wrapOpt("double quotes", "សញ្ញាសម្រង់ទ្វេ"),
        ascii(),
        bool("escapeSingleQuote", false, ["Also escape ' as \\'.", "ក៏ escape ' ជា \\'។"]),
      ],
      samples: [
        { input: 'price $5 and ${x} "q"\n' },
        { input: "Café ' 😀", options: { asciiOnly: true, escapeSingleQuote: true, wrap: false } },
      ],
      limits: [
        'Kotlin has no octal or \\x escapes; control characters become \\uXXXX. Raw """ strings are not produced.',
        "Kotlin គ្មាន octal ឬ \\x ទេ។",
      ],
      filename: "kotlin-string.txt",
      ui: { outputLanguage: "code" },
    },
    LANGS.kotlin,
  ),
  "go-string-escape-unescape": escTool(
    {
      nameKh: "Go String Escape / Unescape",
      desc: [
        "Escapes text for a Go interpreted string (\\a-\\v, \\xhh, \\uXXXX, \\UXXXXXXXX) or a raw backquote string, splitting with + around the characters raw strings cannot hold (backquote, CR, NUL), and reads both back.",
        "Escape អត្ថបទសម្រាប់ Go interpreted string ឬ raw backquote string ដោយបំបែកជាមួយ + ហើយអានទាំងពីរត្រឡប់។",
      ],
      use: [
        "Use this for Go source; Go source must be valid UTF-8, so lone surrogates are rejected.",
        "ប្រើសម្រាប់កូដ Go។ lone surrogate ត្រូវបានបដិសេធ។",
      ],
      options: [
        wrapOpt("double quotes", "សញ្ញាសម្រង់ទ្វេ"),
        ascii(),
        bool("rawString", false, [
          "Write a raw string with backquotes, concatenating interpreted pieces for ` \\r NUL and U+FEFF.",
          "សរសេរ raw string ជាមួយ backquote ។",
        ]),
      ],
      samples: [{ input: 'tab\there "q" \\ \u0007' }, { input: "a`b\r\nc é", options: { rawString: true } }],
      limits: [
        "Raw strings drop carriage returns and cannot contain a backquote, NUL or a BOM, so those are emitted as separate interpreted pieces.",
        "raw string លុប CR ហើយមិនអាចមាន backquote NUL ឬ BOM ទេ។",
      ],
      filename: "go-string.txt",
      ui: { outputLanguage: "code" },
    },
    LANGS.go,
  ),
  "php-string-escape-unescape": escTool(
    {
      nameKh: "PHP String Escape / Unescape",
      desc: [
        "Escapes text for a PHP single-quoted string (only \\\\ and \\') or a double-quoted one (\\n \\r \\t \\v \\e \\f \\\\ \\$ \\\" octal and \\u{...}), and reads literals back with PHP's own leniency.",
        "Escape អត្ថបទសម្រាប់ PHP single-quoted (មានតែ \\\\ និង \\') ឬ double-quoted ហើយអានត្រឡប់តាមច្បាប់ PHP។",
      ],
      use: [
        "Use this for PHP source; double quotes interpolate $variables, which is why $ is escaped.",
        "ប្រើសម្រាប់កូដ PHP។ double quote បកស្រាយ $variable ដូច្នេះ $ ត្រូវបាន escape។",
      ],
      options: [
        quoteSel(
          ["single", "double"],
          "double",
          "Quote style: single only knows \\\\ and \\', double knows many escapes and interpolates.",
          "រចនាបថ quote។",
        ),
        wrapOpt("quotes", "សញ្ញាសម្រង់"),
        ascii(),
      ],
      samples: [{ input: 'cost $5 {$x} "q" \\ \n' }, { input: "it's \\ ok", options: { quote: "single" } }],
      limits: [
        "Heredoc and nowdoc are not produced. In double-quoted unescaping an unknown escape keeps its backslash, exactly as PHP does.",
        "មិនបង្កើត heredoc និង nowdoc ទេ។",
      ],
      filename: "php-string.txt",
      ui: { outputLanguage: "code" },
    },
    LANGS.php,
  ),
  "ruby-string-escape-unescape": escTool(
    {
      nameKh: "Ruby String Escape / Unescape",
      desc: [
        "Escapes text for a Ruby single-quoted string (only \\\\ and \\') or double-quoted one (\\a-\\e, \\xhh, \\u{...}, \\#{ protection), and reads literals back.",
        "Escape អត្ថបទសម្រាប់ Ruby single-quoted ឬ double-quoted (ការពារ #{) ហើយអានត្រឡប់។",
      ],
      use: [
        "Use this for Ruby; the # before { $ or @ is escaped so a double-quoted string cannot interpolate.",
        "ប្រើសម្រាប់ Ruby។ # មុន { $ ឬ @ ត្រូវបាន escape។",
      ],
      options: [
        quoteSel(
          ["single", "double"],
          "double",
          "Quote style: single only knows \\\\ and \\', double knows many escapes and interpolates.",
          "រចនាបថ quote។",
        ),
        wrapOpt("quotes", "សញ្ញាសម្រង់"),
        ascii(),
      ],
      samples: [{ input: 'a #{x} #$y "q" \\ \u001b[0m' }, { input: "it's \\ ok é", options: { quote: "single" } }],
      limits: [
        "\\c, \\C- and \\M- control/meta escapes are rejected when unescaping. Heredocs and %q/%Q forms are not produced.",
        "ការ escape \\c \\C- \\M- ត្រូវបានបដិសេធ។",
      ],
      filename: "ruby-string.txt",
      ui: { outputLanguage: "code" },
    },
    LANGS.ruby,
  ),
  "sql-string-escape-unescape": escTool(
    {
      nameKh: "SQL String Escape / Unescape",
      desc: [
        "Escapes text as a SQL string literal for standard SQL, MySQL, PostgreSQL (E'...') or SQL Server (N'...'), with LIKE wildcard escaping, and reads literals back. Escaping is not a substitute for parameterised queries.",
        "Escape អត្ថបទជា SQL string literal សម្រាប់ SQL ស្តង់ដារ MySQL PostgreSQL ឬ SQL Server ហើយអានត្រឡប់។ ការ escape មិនជំនួស parameterised query ទេ។",
      ],
      use: [
        "Use this only when bind parameters are impossible (generated scripts, logs, documentation); otherwise use parameterised queries.",
        "ប្រើតែនៅពេល bind parameter មិនអាចប្រើបាន។ ជាធម្មតាប្រើ parameterised query។",
      ],
      options: [
        sel("dialect", ["standard", "mysql", "postgresql", "sqlserver"], "standard", [
          "SQL dialect: standard doubles quotes; MySQL also escapes backslashes; PostgreSQL writes E'...'; SQL Server adds N for Unicode.",
          "ស្ពានភាសា SQL៖ ស្តង់ដារ MySQL PostgreSQL ឬ SQL Server។",
        ]),
        wrapOpt("single quotes (E or N prefix where needed)", "សញ្ញាសម្រង់តែមួយ"),
        bool("likePattern", false, [
          "Also escape the LIKE wildcards % and _ so they match literally.",
          "ក៏ escape wildcard LIKE % និង _ ដើម្បីឱ្យត្រូវតាមព្យញ្ជនៈ។",
        ]),
        ascii(),
      ],
      samples: [
        { input: "O'Brien; DROP TABLE users;--" },
        { input: "50% off\\ _x\u0001\n'", options: { dialect: "postgresql", likePattern: true, asciiOnly: true } },
      ],
      limits: [
        "Quotes are always doubled (''), which is safe even when MySQL runs with NO_BACKSLASH_ESCAPES. NUL is rejected. Escaping depends on the connection character set (for example GBK in MySQL): use bind parameters.",
        "សញ្ញាសម្រង់ត្រូវបានទ្វេរជានិច្ច។ NUL ត្រូវបានបដិសេធ។ ប្រើ bind parameter។",
      ],
      filename: "sql-string.sql",
      ui: { outputLanguage: "sql" },
    },
    DATA_LANGS.sql,
  ),
  "csv-string-escape-unescape": escTool(
    {
      nameKh: "CSV String Escape / Unescape",
      desc: [
        "Turns tab-separated rows into RFC 4180 CSV (quotes doubled, delimiter and line-break protection, optional formula-injection guard) or parses CSV back into tab-separated rows with \\t \\n \\\\ escapes.",
        "បំប្លែងជួរដែលបំបែកដោយ tab ទៅជា CSV តាម RFC 4180 (ជាមួយការការពារ formula injection) ឬញែក CSV ត្រឡប់ជាជួរ tab។",
      ],
      use: [
        "Use this to quote fields for a spreadsheet or to inspect a CSV record; it works on records, not on a single string.",
        "ប្រើដើម្បី quote វាលសម្រាប់ spreadsheet ឬពិនិត្យ CSV។",
      ],
      options: [
        sel("delimiter", ["comma", "semicolon", "tab", "pipe"], "comma", [
          "CSV field delimiter (written when escaping, expected when unescaping).",
          "ឧបករណ៍បំបែកវាល CSV។",
        ]),
        sel("inputSeparator", ["tab", "comma", "semicolon", "pipe"], "tab", [
          "Escaping: how the input line separates its fields (a backslash n, t or r inside a field means a line break, tab or CR).",
          "ការ escape៖ របៀបដែលបន្ទាត់បំបែកវាល។",
        ]),
        sel("quoting", ["minimal", "all", "nonnumeric"], "minimal", [
          "When to quote a field: only if needed, always, or every non-numeric field.",
          "ពេលណាត្រូវ quote វាល។",
        ]),
        sel("lineEnding", ["crlf", "lf"], "crlf", [
          "Record separator when escaping: CRLF is what RFC 4180 specifies.",
          "ឧបករណ៍បំបែកកំណត់ត្រា៖ RFC 4180 កំណត់ CRLF។",
        ]),
        bool("formulaGuard", false, [
          "Prefix cells starting with = + - @ (or tab/CR) with an apostrophe so spreadsheets do not run them as formulas; plain numbers are left alone.",
          "បន្ថែម ' មុនក្រឡាដែលចាប់ផ្តើមដោយ = + - @ ដើម្បីកុំឱ្យ spreadsheet ដំណើរការជារូបមន្ត។",
        ]),
        strict(true, "When unescaping, reject stray quotes and text after a closing quote.", "ពេល unescape បដិសេធ quote ដែលវង្វេង។"),
      ],
      samples: [
        { input: 'name\tnote\nAnn\tsaid "hi", ok\nBob\tline1\\nline2' },
        { input: "=SUM(A1)\t-5\t@cmd", options: { formulaGuard: true, quoting: "all", delimiter: "semicolon" } },
      ],
      limits: [
        "The formula guard follows OWASP advice and changes the data (a leading apostrophe). It cannot make a spreadsheet safe on its own: also review the import settings.",
        "ការការពាររូបមន្តផ្លាស់ប្តូរទិន្នន័យ។",
      ],
      filename: "table.csv",
      ui: { outputLanguage: "csv" },
    },
    DATA_LANGS.csv,
  ),
  "yaml-string-escape-unescape": escTool(
    {
      nameKh: "YAML String Escape / Unescape",
      desc: [
        "Writes text as the safest YAML 1.2 scalar (plain when it cannot be mistaken for a number, boolean, null or syntax, otherwise single-quoted, literal block or double-quoted with YAML escapes) and reads a scalar back.",
        "សរសេរអត្ថបទជា YAML 1.2 scalar ដែលសុវត្ថិភាពបំផុត (plain, single-quoted, literal block ឬ double-quoted) ហើយអាន scalar ត្រឡប់។",
      ],
      use: [
        "Use this when a value must survive a YAML round trip unchanged; for JSON or code use the other escapers.",
        "ប្រើនៅពេលតម្លៃត្រូវតែនៅដដែលតាមរយៈ YAML។",
      ],
      options: [
        sel("style", ["auto", "plain", "single", "double", "literal"], "auto", [
          "Scalar style. Auto picks the safest one that is valid for the text.",
          "រចនាបថ scalar។ Auto ជ្រើសរចនាបថសុវត្ថិភាពបំផុត។",
        ]),
      ],
      samples: [{ input: "yes" }, { input: "line one\nline two\n", options: { style: "literal" } }],
      limits: [
        "Only scalars (not mappings or sequences). Folded block scalars (>) are read but never written; tags, anchors and comments are not interpreted.",
        "scalar តែប៉ុណ្ណោះ។ មិនបកស្រាយ tag anchor និង comment ទេ។",
      ],
      filename: "yaml-scalar.yaml",
      ui: { outputLanguage: "yaml" },
    },
    DATA_LANGS.yaml,
  ),
  "regex-escape-unescape": escTool(
    {
      nameKh: "Regex Escape / Unescape",
      desc: [
        "Escapes text so a regular expression matches it literally in JavaScript, PCRE/PHP (preg_quote), Python (re.escape) or Java (\\Q...\\E or per-character), and strips such escapes again.",
        "Escape អត្ថបទដើម្បីឱ្យ regex ត្រូវតាមព្យញ្ជនៈក្នុង JavaScript, PCRE/PHP, Python ឬ Java ហើយដកការ escape ត្រឡប់។",
      ],
      use: [
        "Use this to build a pattern from user text without regex injection; it escapes literals, it does not convert patterns between flavours.",
        "ប្រើដើម្បីបង្កើត pattern ពីអត្ថបទអ្នកប្រើដោយមិនមាន regex injection។",
      ],
      options: [
        sel("flavor", ["javascript", "pcre", "python", "java"], "javascript", [
          "Regex flavour whose escaping rules to follow.",
          "ប្រភេទ regex ដែលត្រូវធ្វើតាមច្បាប់។",
        ]),
        sel("context", ["pattern", "class"], "pattern", [
          "JavaScript: escape for the top level of a pattern, or for use inside a [character class] (also escapes -).",
          "JavaScript៖ ក្នុង pattern ឬក្នុង [ថ្នាក់តួអក្សរ]។",
        ]),
        bool("escapeSlash", true, ["JavaScript: escape / (needed in /regex/ literals).", "JavaScript៖ escape / (ចាំបាច់ក្នុង /regex/)។"]),
        bool("unicodeSets", false, [
          "JavaScript class context with the v flag: also escape reserved punctuators such as & ! # % , : ; < = > @ ` ~.",
          "ជាមួយ flag v៖ ក៏ escape សញ្ញាបម្រុង។",
        ]),
        str("delimiter", "/", [
          "PCRE: delimiter to escape along with the specials (as preg_quote does).",
          "PCRE៖ delimiter ដែលត្រូវ escape។",
        ]),
        sel("javaStyle", ["escape", "quote"], "escape", [
          "Java: escape characters one by one, or wrap in \\Q...\\E like Pattern.quote.",
          "Java៖ escape ម្តងមួយតួ ឬ \\Q...\\E។",
        ]),
        bool("lenient", false, [
          "When unescaping, keep escapes of letters and digits (such as \\d) instead of failing.",
          "ពេល unescape រក្សា escape នៃអក្សរ និងលេខ។",
        ]),
      ],
      samples: [{ input: "price (USD) [a-z]+ ? 1.5*2 / x" }, { input: "a-b&&c\\d", options: { context: "class", unicodeSets: true } }],
      limits: [
        "Escapes a literal string only. Inside a JavaScript character class pick the class context; with the u or v flag only the escapes valid there are produced.",
        "escape ខ្សែតាមព្យញ្ជនៈតែប៉ុណ្ណោះ។",
      ],
      filename: "regex.txt",
    },
    DATA_LANGS.regex,
  ),
  "shell-argument-escaper": escTool(
    {
      nameKh: "Shell Argument Escaper",
      desc: [
        "Quotes text as one POSIX sh argument ('...' with '\\'' for quotes), minimal quoting, or a bash $'...' string, so it reaches the program byte-for-byte; reads a quoted word back.",
        "Quote អត្ថបទជា argument POSIX sh មួយ ('...') ឬ bash $'...' ដើម្បីឱ្យវាទៅដល់កម្មវិធីបៃតាមបៃ ហើយអានពាក្យ quote ត្រឡប់។",
      ],
      use: [
        "Use this to build safe command lines from untrusted text; for Windows use the PowerShell escaper.",
        "ប្រើដើម្បីបង្កើតបន្ទាត់ពាក្យបញ្ជាសុវត្ថិភាពពីអត្ថបទមិនទុកចិត្ត។ សម្រាប់ Windows ប្រើ PowerShell។",
      ],
      options: [
        sel("style", ["single", "minimal", "ansi"], "single", [
          "single always uses '...'; minimal leaves plain safe words alone; ansi writes bash $'...'.",
          "single ប្រើ '...' ជានិច្ច។ minimal ទុកពាក្យសុវត្ថិភាព។ ansi សរសេរ $'...'។",
        ]),
        bool("perLine", false, [
          "Treat every input line as a separate argument and join them with spaces.",
          "ចាត់ទុកបន្ទាត់នីមួយៗជា argument ដាច់ដោយឡែក។",
        ]),
        ascii(),
      ],
      samples: [{ input: "it's $(rm -rf /); `id` | a\nb" }, { input: "-rf\nfile name\n", options: { perLine: true, style: "minimal" } }],
      limits: [
        "NUL cannot be passed in a command line and is rejected. An argument starting with - is quoted correctly but may still be read as an option: put -- before it. ansi style needs bash, zsh or ksh, not plain sh.",
        "NUL មិនអាចបញ្ជូនបាន ហើយត្រូវបានបដិសេធ។ argument ចាប់ផ្តើមដោយ - ត្រូវការ --។",
      ],
      filename: "shell-arg.sh",
      ui: { outputLanguage: "code" },
    },
    DATA_LANGS.shell,
  ),
  "powershell-argument-escaper": escTool(
    {
      nameKh: "PowerShell Argument Escaper",
      desc: [
        "Quotes text for PowerShell as a single-quoted literal (quotes doubled, including the curly quotes PowerShell treats as quotes) or a double-quoted string (backtick, $ and quote escapes), with an option for Windows PowerShell 5.1 native commands.",
        "Quote អត្ថបទសម្រាប់ PowerShell ជា single-quoted literal (រួមទាំង quote កោងដែល PowerShell ចាត់ទុកជា quote) ឬ double-quoted ជាមួយជម្រើសសម្រាប់ PowerShell 5.1។",
      ],
      use: [
        "Use this to pass untrusted text to PowerShell cmdlets or scripts; for POSIX shells use the shell escaper.",
        "ប្រើដើម្បីបញ្ជូនអត្ថបទមិនទុកចិត្តទៅ PowerShell។ សម្រាប់ POSIX ប្រើ shell escaper។",
      ],
      options: [
        sel("style", ["single", "double"], "single", [
          "Single-quoted literal (no expansion, safest) or double-quoted with backtick escapes.",
          "single-quoted literal (សុវត្ថិភាពបំផុត) ឬ double-quoted។",
        ]),
        bool("nativeLegacy", false, [
          "Pre-escape quotes and backslashes for Windows PowerShell 5.1 (and 7 in Legacy mode) when calling native .exe files, which re-quote arguments without escaping.",
          "escape ជាមុនសម្រាប់ PowerShell 5.1 ពេលហៅ .exe។",
        ]),
      ],
      samples: [{ input: "it's $x `n \u2019quoted\u2019" }, { input: 'say "hi" $env:PATH `', options: { style: "double" } }],
      limits: [
        "Checked against golden strings and the PowerShell tokenizer rules; not executed in CI (pwsh unavailable). In double-quoted style control characters other than \\0 \\a \\b \\f \\n \\r \\t \\v are rejected. The 5.1 native-argument option follows CommandLineToArgvW rules, which individual programs may parse differently.",
        "ត្រួតពិនិត្យជាមួយ string មាស និងច្បាប់ tokenizer មិនបានដំណើរការនៅ CI ទេ។",
      ],
      filename: "powershell-arg.ps1",
      ui: { outputLanguage: "code" },
    },
    DATA_LANGS.powershell,
  ),
  "css-escape-unescape": escTool(
    {
      nameKh: "CSS Escape / Unescape",
      desc: [
        "Escapes text as a CSS identifier exactly like CSS.escape() (leading digits, lone hyphen, control characters, NUL to U+FFFD) or as a quoted CSS string, and decodes hex escapes with 1-6 digits and one trailing space.",
        "Escape អត្ថបទជា CSS identifier ដូច CSS.escape() ឬជា CSS string ហើយឌីកូដ escape hex ១-៦ ខ្ទង់។",
      ],
      use: [
        "Use this for selectors, class names and CSS strings; HTML attribute escaping has its own tools.",
        "ប្រើសម្រាប់ selector ឈ្មោះ class និង CSS string។",
      ],
      options: [
        sel("context", ["identifier", "string"], "identifier", [
          'Identifier (CSS.escape rules) or quoted string (escapes " \\ and control characters).',
          "identifier ឬ string។",
        ]),
        wrapOpt("double quotes (string context)", "សញ្ញាសម្រង់ទ្វេ"),
      ],
      samples: [{ input: "1st item.#id[x]" }, { input: 'a "b" \\ \n', options: { context: "string" } }],
      limits: [
        "Follows the CSSOM CSS.escape() algorithm and CSS Syntax unescaping; an escape that names NUL, a surrogate or a value above U+10FFFF becomes U+FFFD.",
        "អនុវត្តតាមក្បួនដោះស្រាយ CSS.escape() របស់ CSSOM។",
      ],
      filename: "css-escape.txt",
      ui: { outputLanguage: "code" },
    },
    DATA_LANGS.css,
  ),
  "markdown-escape-unescape": escTool(
    {
      nameKh: "Markdown Escape / Unescape",
      desc: [
        "Escapes text so CommonMark shows it literally: backslash-escapes emphasis, code, links and HTML characters, plus line-start rules for #, -, +, 1. and > in block context, or character references instead of backslashes.",
        "Escape អត្ថបទដើម្បីឱ្យ CommonMark បង្ហាញតាមព្យញ្ជនៈ៖ backslash សម្រាប់ emphasis, code, link និង HTML ព្រមទាំងច្បាប់ដើមបន្ទាត់។",
      ],
      use: [
        "Use this to put arbitrary text into Markdown; HTML escaping alone does not protect Markdown syntax.",
        "ប្រើដើម្បីដាក់អត្ថបទចៃដន្យក្នុង Markdown។",
      ],
      options: [
        sel("context", ["block", "inline"], "block", [
          "Block: text may start lines, so line-start markers are escaped. Inline: text sits inside a line (cell, heading, link text).",
          "Block៖ អត្ថបទអាចចាប់ផ្តើមបន្ទាត់។ Inline៖ អត្ថបទនៅក្នុងបន្ទាត់។",
        ]),
        sel("style", ["backslash", "entity"], "backslash", [
          "Escape with backslashes or with numeric character references such as &#42;.",
          "escape ជាមួយ backslash ឬ character reference។",
        ]),
        bool("table", false, ["Also escape | for use inside GitHub-flavoured table cells.", "ក៏ escape | សម្រាប់ក្រឡាតារាង GFM។"]),
        bool("entities", true, [
          "When unescaping, also decode &amp; &lt; &gt; &quot; &apos; &nbsp; and numeric references.",
          "ពេល unescape ឌីកូដ entity ផងដែរ។",
        ]),
      ],
      samples: [
        { input: "# Title *bold* _x_ [link](u) <b>\n- item\n1. one\n> quote" },
        { input: "a | b *c* &amp; `d`", options: { context: "inline", style: "entity", table: true } },
      ],
      limits: [
        "Text with 4 or more leading spaces starts with a character reference (a backslash cannot escape a space). Two trailing spaces still create a hard line break. Extensions such as math ($) or footnotes are not escaped.",
        "អត្ថបទដែលមានចន្លោះ 4 ឬច្រើននៅដើមប្រើ character reference។",
      ],
      filename: "markdown-escape.md",
      ui: { outputLanguage: "markdown" },
    },
    DATA_LANGS.markdown,
  ),
};

function cOptions(): EncOption[] {
  return [
    wrapOpt("double quotes", "សញ្ញាសម្រង់ទ្វេ"),
    sel("nonAscii", ["utf8-octal", "ucn", "keep"], "utf8-octal", [
      "Non-ASCII characters: UTF-8 bytes as octal, universal character names (\\u \\U), or kept as they are.",
      "តួអក្សរមិនមែន ASCII៖ បៃ UTF-8 ជា octal, \\u \\U ឬរក្សា។",
    ]),
    bool("hexEscapes", false, [
      "Use \\xhh for control characters and bytes; the literal is split before a following hex digit.",
      "ប្រើ \\xhh ហើយបំបែក literal មុនខ្ទង់ hex។",
    ]),
    bool("trigraphSafe", true, ["Write ?\\? so a ?? sequence can never form a trigraph.", "សរសេរ ?\\? ដើម្បីកុំឱ្យ ?? ក្លាយជា trigraph។"]),
  ];
}
