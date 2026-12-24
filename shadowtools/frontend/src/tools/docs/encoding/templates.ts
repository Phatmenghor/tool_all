/* Per-group documentation templates (EN + KH) shared by the generated Encoding & Decoding tool docs. */
import type { DocLink, DocText } from "../types";

const p = (en: string, kh: string): DocText => ({ en, kh });
const link = (en: string, kh: string, url: string): DocLink => ({ label: p(en, kh), url });

export interface GroupTemplate {
  purpose: DocText;
  step: DocText;
  bestPractice: DocText;
  security: DocText;
  errorProblem: DocText;
  errorCause: DocText;
  errorFix: DocText;
  verifyLabel: DocText;
  verifyCommand: string;
  links: DocLink[];
  related: string;
}

export const BROWSER_COMPAT: DocText = p("Runs fully in the browser", "ដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករក");

export const GROUP_TEMPLATES: Record<string, GroupTemplate> = {
  "base-encoding-and-decoding": {
    purpose: p(
      "Converts bytes to and from a text-safe alphabet exactly as the standard defines it, so binary data can travel through text-only channels.",
      "បម្លែងបៃទៅជាអក្សរសុវត្ថិភាពតាមស្តង់ដារពិតប្រាកដ ដើម្បីឱ្យទិន្នន័យគោលពីរធ្វើដំណើរតាមបណ្តាញអត្ថបទបាន។",
    ),
    step: p(
      "Choose the mode, paste the text or bytes, adjust the options and press Run; copy or download the result.",
      "ជ្រើសរបៀប បិទភ្ជាប់អត្ថបទ ឬបៃ កែជម្រើស ហើយចុចដំណើរការ រួចចម្លង ឬទាញយកលទ្ធផល។",
    ),
    bestPractice: p(
      "Use strict mode when validating untrusted input and remember that encoding is not encryption.",
      "ប្រើរបៀប strict ពេលផ្ទៀងផ្ទាត់ទិន្នន័យមិនទុកចិត្ត ហើយចាំថាការអ៊ិនកូដមិនមែនជាការអ៊ិនគ្រីបទេ។",
    ),
    security: p(
      "Everything runs in your browser and nothing is uploaded. Encoded text hides nothing: never treat Base-N output as protection for secrets.",
      "ទាំងអស់ដំណើរការក្នុងកម្មវិធីរុករក ហើយគ្មានអ្វីត្រូវបានបញ្ជូនឡើងទេ។ អត្ថបទអ៊ិនកូដមិនលាក់អ្វីទេ៖ កុំចាត់ទុក Base-N ជាការការពារសម្ងាត់។",
    ),
    errorProblem: p("Decoding fails with an invalid character or length error.", "ការឌីកូដបរាជ័យដោយសារតួអក្សរ ឬប្រវែងមិនត្រឹមត្រូវ។"),
    errorCause: p(
      "The text uses another alphabet, lost its padding, or contains stray characters.",
      "អត្ថបទប្រើអក្សរក្រមផ្សេង បាត់ padding ឬមានតួអក្សរលើស។",
    ),
    errorFix: p(
      "Pick the matching variant, turn strict mode off to tolerate whitespace, or run the Base Encoding Detector.",
      "ជ្រើសទម្រង់ដែលត្រូវគ្នា បិទ strict ដើម្បីអនុញ្ញាតចន្លោះ ឬប្រើឧបករណ៍ស្វែងរកទម្រង់ Base។",
    ),
    verifyLabel: p("Cross-check with the system base64 tool", "ផ្ទៀងផ្ទាត់ជាមួយឧបករណ៍ base64 របស់ប្រព័ន្ធ"),
    verifyCommand: "printf '%s' 'foobar' | base64",
    links: [
      link("RFC 4648 - Base16, Base32, Base64", "RFC 4648 - Base16, Base32, Base64", "https://www.rfc-editor.org/rfc/rfc4648"),
      link("RFC 9285 - Base45", "RFC 9285 - Base45", "https://www.rfc-editor.org/rfc/rfc9285"),
    ],
    related: "base-encoding-detector",
  },
  "url-and-uri-encoding": {
    purpose: p(
      "Percent-encodes and decodes URL parts following RFC 3986 and the WHATWG URL rules for the exact context you pick.",
      "អ៊ិនកូដ និងឌីកូដផ្នែកនៃ URL តាម RFC 3986 និងច្បាប់ WHATWG ស្របតាមបរិបទដែលអ្នកជ្រើស។",
    ),
    step: p(
      "Select the mode and context (whole URL, component, path, query or form), paste the value and press Run.",
      "ជ្រើសរបៀប និងបរិបទ (URL ទាំងមូល សមាសភាគ path query ឬ form) បិទភ្ជាប់តម្លៃ ហើយចុចដំណើរការ។",
    ),
    bestPractice: p(
      "Encode each URL part once, in its own context; encoding a whole URL as a component breaks the separators.",
      "អ៊ិនកូដផ្នែក URL នីមួយៗតែម្តងក្នុងបរិបទរបស់វា។ ការអ៊ិនកូដ URL ទាំងមូលជាសមាសភាគនឹងបំបែកសញ្ញាបំបែក។",
    ),
    security: p(
      "Decoded URLs may hide traversal (..%2f), double encoding or look-alike hosts; validate after decoding, never before.",
      "URL ដែលឌីកូដអាចលាក់ traversal (..%2f) ការអ៊ិនកូដពីរដង ឬ host ស្រដៀងគ្នា។ ផ្ទៀងផ្ទាត់ក្រោយឌីកូដ មិនមែនមុនទេ។",
    ),
    errorProblem: p("A decode error mentions a malformed percent sequence.", "កំហុសឌីកូដនិយាយអំពីលំដាប់ % មិនត្រឹមត្រូវ។"),
    errorCause: p("A lone % or invalid UTF-8 bytes appear after the percent sign.", "មាន % តែឯង ឬបៃ UTF-8 មិនត្រឹមត្រូវនៅពីក្រោយសញ្ញា %។"),
    errorFix: p(
      "Encode the literal % as %25 or choose the charset that produced the bytes.",
      "អ៊ិនកូដ % ជា %25 ឬជ្រើសសំណុំតួអក្សរដែលបង្កើតបៃទាំងនោះ។",
    ),
    verifyLabel: p("Compare with the JavaScript built-ins", "ប្រៀបធៀបជាមួយអនុគមន៍ JavaScript"),
    verifyCommand: "node -e \"console.log(encodeURIComponent('a b&c=ü'))\"",
    links: [
      link("RFC 3986 - URI Generic Syntax", "RFC 3986 - វាក្យសម្ពន្ធ URI", "https://www.rfc-editor.org/rfc/rfc3986"),
      link("WHATWG URL Standard", "ស្តង់ដារ WHATWG URL", "https://url.spec.whatwg.org/"),
    ],
    related: "url-encoding-reference",
  },
  "html-and-xml-encoding": {
    purpose: p(
      "Escapes and unescapes markup-significant characters and entities for HTML, XML, attributes and data URIs.",
      "Escape និង unescape តួអក្សរសំខាន់ក្នុង markup និង entity សម្រាប់ HTML XML attribute និង data URI។",
    ),
    step: p(
      "Paste the text or markup, choose the context and options, press Run and copy the result.",
      "បិទភ្ជាប់អត្ថបទ ឬ markup ជ្រើសបរិបទ និងជម្រើស ចុចដំណើរការ រួចចម្លងលទ្ធផល។",
    ),
    bestPractice: p(
      "Escape for the exact output context (text, attribute, script, URL); one escape does not fit all.",
      "Escape តាមបរិបទលទ្ធផលពិតប្រាកដ (អត្ថបទ attribute script URL)។ ការ escape មួយមិនសមនឹងគ្រប់បរិបទទេ។",
    ),
    security: p(
      "Escaping prevents markup injection only in its own context. Decoded or extracted markup is shown as text and never rendered.",
      "ការ escape ការពារការបញ្ចូល markup តែក្នុងបរិបទរបស់វា។ markup ដែលឌីកូដត្រូវបានបង្ហាញជាអត្ថបទ មិនត្រូវបាន render ទេ។",
    ),
    errorProblem: p("Entities come out double escaped (&amp;amp;).", "Entity ត្រូវបាន escape ពីរដង (&amp;amp;)។"),
    errorCause: p("The input was already escaped before this step.", "ទិន្នន័យបញ្ចូលត្រូវបាន escape រួចហើយមុនជំហាននេះ។"),
    errorFix: p("Unescape once first, then escape again for the target context.", "Unescape មួយដងសិន រួច escape ម្តងទៀតសម្រាប់បរិបទគោលដៅ។"),
    verifyLabel: p("Check with Python's html module", "ពិនិត្យជាមួយ html module របស់ Python"),
    verifyCommand: 'python3 -c "import html; print(html.escape(\'<a href=\\"x\\">&</a>\'))"',
    links: [
      link(
        "HTML Living Standard - named character references",
        "HTML Living Standard - named character references",
        "https://html.spec.whatwg.org/multipage/named-characters.html",
      ),
      link(
        "XML 1.0 - Character and entity references",
        "XML 1.0 - Character និង entity references",
        "https://www.w3.org/TR/xml/#sec-references",
      ),
    ],
    related: "html-entity-reference",
  },
  "unicode-and-character-encoding": {
    purpose: p(
      "Inspects, converts and validates text at the code point and byte level across Unicode encodings and legacy character sets.",
      "ពិនិត្យ បម្លែង និងផ្ទៀងផ្ទាត់អត្ថបទកម្រិត code point និងបៃ ក្នុង Unicode និងសំណុំតួអក្សរចាស់។",
    ),
    step: p(
      "Paste text (or bytes as hex), pick the charset or mode, press Run and read the table or converted output.",
      "បិទភ្ជាប់អត្ថបទ (ឬបៃជា hex) ជ្រើសសំណុំតួអក្សរ ឬរបៀប ចុចដំណើរការ ហើយអានតារាង ឬលទ្ធផលបម្លែង។",
    ),
    bestPractice: p(
      "Decide the character set at the boundaries of your system and keep everything inside as UTF-8.",
      "កំណត់សំណុំតួអក្សរនៅព្រំដែនប្រព័ន្ធ ហើយរក្សាខាងក្នុងទាំងអស់ជា UTF-8។",
    ),
    security: p(
      "Invisible, bidirectional and look-alike characters can spoof names and code; normalise and inspect untrusted text before comparing it.",
      "តួអក្សរមើលមិនឃើញ bidirectional និងស្រដៀងគ្នាអាចក្លែងឈ្មោះ និងកូដ។ ធ្វើ normalise និងពិនិត្យអត្ថបទមិនទុកចិត្តមុនប្រៀបធៀប។",
    ),
    errorProblem: p("Characters turn into question marks or U+FFFD.", "តួអក្សរក្លាយជាសញ្ញាសួរ ឬ U+FFFD។"),
    errorCause: p("The bytes were decoded with a different charset than they were written in.", "បៃត្រូវបានឌីកូដដោយសំណុំតួអក្សរខុសពីពេលសរសេរ។"),
    errorFix: p("Detect the charset first, then convert from that source charset.", "រកសំណុំតួអក្សរជាមុន រួចបម្លែងពីសំណុំប្រភពនោះ។"),
    verifyLabel: p("Print the UTF-8 bytes of a character", "បង្ហាញបៃ UTF-8 នៃតួអក្សរ"),
    verifyCommand: "python3 -c \"print('é€😀'.encode('utf-8').hex(' '))\"",
    links: [
      link("The Unicode Standard", "ស្តង់ដារ Unicode", "https://www.unicode.org/versions/latest/"),
      link("WHATWG Encoding Standard", "ស្តង់ដារ WHATWG Encoding", "https://encoding.spec.whatwg.org/"),
    ],
    related: "unicode-reference",
  },
  "binary-hexadecimal-and-number-conversion": {
    purpose: p(
      "Converts numbers and bytes between binary, octal, decimal and hexadecimal views with exact BigInt arithmetic.",
      "បម្លែងលេខ និងបៃរវាងទម្រង់គោលពីរ គោលប្រាំបី គោលដប់ និង hexadecimal ដោយប្រើ BigInt ត្រឹមត្រូវ។",
    ),
    step: p(
      "Enter the value, choose the formats and options, press Run and copy the converted result.",
      "បញ្ចូលតម្លៃ ជ្រើសទម្រង់ និងជម្រើស ចុចដំណើរការ រួចចម្លងលទ្ធផល។",
    ),
    bestPractice: p("Fix the byte order and width explicitly when data crosses systems.", "កំណត់លំដាប់បៃ និងទទឹងឱ្យច្បាស់ពេលទិន្នន័យឆ្លងប្រព័ន្ធ។"),
    security: p(
      "Input is parsed strictly and size-capped; no value is evaluated as code.",
      "ទិន្នន័យបញ្ចូលត្រូវបានវិភាគយ៉ាងតឹងរ៉ឹង និងកំណត់ទំហំ ហើយមិនត្រូវបានប្រតិបត្តិជាកូដទេ។",
    ),
    errorProblem: p("A digit or byte is reported as invalid.", "ខ្ទង់ ឬបៃមួយត្រូវបានរាយការណ៍ថាមិនត្រឹមត្រូវ។"),
    errorCause: p(
      "The input contains characters outside the chosen base or a value above 255 for a byte.",
      "ទិន្នន័យមានតួអក្សរក្រៅគោលដែលបានជ្រើស ឬតម្លៃលើស 255 សម្រាប់បៃ។",
    ),
    errorFix: p(
      "Select the right input format or remove the separators and prefixes the tool does not expect.",
      "ជ្រើសទម្រង់បញ្ចូលត្រឹមត្រូវ ឬលុបសញ្ញាបំបែក និង prefix ដែលឧបករណ៍មិនរំពឹង។",
    ),
    verifyLabel: p("Verify with printf", "ផ្ទៀងផ្ទាត់ដោយ printf"),
    verifyCommand: "printf '%x %o\\n' 255 255",
    links: [
      link("IEEE 754 standard", "ស្តង់ដារ IEEE 754", "https://standards.ieee.org/ieee/754/6210/"),
      link("MDN BigInt", "MDN BigInt", "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/BigInt"),
    ],
    related: "number-base-conversion-reference",
  },
  "programming-string-encoding": {
    purpose: p(
      "Escapes and unescapes text with the exact literal rules of one language or format so it can be embedded safely.",
      "Escape និង unescape អត្ថបទតាមច្បាប់ literal ពិតប្រាកដនៃភាសា ឬទម្រង់មួយ ដើម្បីបង្កប់បានសុវត្ថិភាព។",
    ),
    step: p(
      "Pick escape or unescape, paste the text, set the quote style and press Run.",
      "ជ្រើស escape ឬ unescape បិទភ្ជាប់អត្ថបទ កំណត់រចនាប័ទ្មសញ្ញាសម្រង់ ហើយចុចដំណើរការ។",
    ),
    bestPractice: p(
      "Prefer parameterised APIs over string building; use escaping only where no safe API exists.",
      "ចូលចិត្ត API ដែលមាន parameter ជាជាងបង្កើតខ្សែអក្សរ។ ប្រើ escape តែពេលគ្មាន API សុវត្ថិភាព។",
    ),
    security: p(
      "Escaping is context specific: SQL, shell and PowerShell results are not interchangeable and SQL escaping does not replace prepared statements.",
      "Escape ពឹងលើបរិបទ៖ លទ្ធផល SQL shell និង PowerShell មិនអាចប្តូរគ្នាបានទេ ហើយ escape SQL មិនជំនួស prepared statement ទេ។",
    ),
    errorProblem: p("The unescape step reports an invalid escape sequence.", "ជំហាន unescape រាយការណ៍លំដាប់ escape មិនត្រឹមត្រូវ។"),
    errorCause: p("The text was written for another language's escape rules.", "អត្ថបទត្រូវបានសរសេរតាមច្បាប់ escape នៃភាសាផ្សេង។"),
    errorFix: p("Use the tool for the language that produced the text.", "ប្រើឧបករណ៍សម្រាប់ភាសាដែលបង្កើតអត្ថបទនោះ។"),
    verifyLabel: p("Check with JSON.stringify", "ពិនិត្យដោយ JSON.stringify"),
    verifyCommand: 'node -e "console.log(JSON.stringify(\'line1\\nq\\"uote\'))"',
    links: [
      link("RFC 8259 - JSON", "RFC 8259 - JSON", "https://www.rfc-editor.org/rfc/rfc8259"),
      link("CSSOM - CSS.escape()", "CSSOM - CSS.escape()", "https://drafts.csswg.org/cssom/#the-css.escape()-method"),
    ],
    related: "encoding-security-best-practices",
  },
  "file-and-media-encoding": {
    purpose: p(
      "Turns files into Base64, hex, binary or data URIs (and back) and identifies file types from their magic bytes, all inside the tab.",
      "បម្លែងឯកសារទៅជា Base64 hex binary ឬ data URI (និងត្រឡប់មកវិញ) ហើយស្គាល់ប្រភេទឯកសារតាម magic bytes ទាំងអស់ក្នុងផ្ទាំងរុករក។",
    ),
    step: p(
      "Choose or drop the file (or paste the encoded text), set the options and press Run, then download the result.",
      "ជ្រើស ឬទម្លាក់ឯកសារ (ឬបិទភ្ជាប់អត្ថបទអ៊ិនកូដ) កំណត់ជម្រើស ចុចដំណើរការ រួចទាញយកលទ្ធផល។",
    ),
    bestPractice: p(
      "Keep files small: Base64 inflates data by one third, so avoid it for large media.",
      "រក្សាឯកសារឱ្យតូច៖ Base64 បង្កើនទំហំមួយភាគបី ដូច្នេះចៀសវាងសម្រាប់មេឌៀធំ។",
    ),
    security: p(
      "Files never leave your device. Decoded files are offered as downloads, never executed or rendered, and the real type is checked against the claimed one.",
      "ឯកសារមិនចាកចេញពីឧបករណ៍អ្នកទេ។ ឯកសារដែលឌីកូដត្រូវបានផ្តល់ជាការទាញយក មិនត្រូវបានប្រតិបត្តិ ឬ render ទេ ហើយប្រភេទពិតត្រូវបានពិនិត្យ។",
    ),
    errorProblem: p("The file is rejected as too large.", "ឯកសារត្រូវបានបដិសេធថាធំពេក។"),
    errorCause: p("Files above 16 MiB are refused to keep the tab responsive.", "ឯកសារលើស 16 MiB ត្រូវបានបដិសេធ ដើម្បីរក្សាផ្ទាំងឱ្យដំណើរការ។"),
    errorFix: p(
      "Split or compress the file first, or use a command line tool for very large data.",
      "បំបែក ឬបង្ហាប់ឯកសារជាមុន ឬប្រើឧបករណ៍ command line សម្រាប់ទិន្នន័យធំណាស់។",
    ),
    verifyLabel: p("Identify a file with the file command", "កំណត់អត្តសញ្ញាណឯកសារដោយ file command"),
    verifyCommand: "file --mime-type sample.bin",
    links: [
      link("RFC 2397 - The data URL scheme", "RFC 2397 - data URL scheme", "https://www.rfc-editor.org/rfc/rfc2397"),
      link("MDN data URLs", "MDN data URLs", "https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/data"),
    ],
    related: "data-uri-reference",
  },
  "compression-and-decompression": {
    purpose: p(
      "Compresses and decompresses data with real algorithms in the browser, with bomb guards that cap output size and expansion ratio.",
      "បង្ហាប់ និងពន្លាតទិន្នន័យដោយ algorithm ពិតក្នុងកម្មវិធីរុករក ជាមួយការការពារ bomb ដែលកំណត់ទំហំលទ្ធផល និងសមាមាត្រ។",
    ),
    step: p(
      "Select the algorithm and mode, paste text or Base64 (or choose a file) and press Run.",
      "ជ្រើស algorithm និងរបៀប បិទភ្ជាប់អត្ថបទ ឬ Base64 (ឬជ្រើសឯកសារ) ហើយចុចដំណើរការ។",
    ),
    bestPractice: p(
      "Compress before encrypting, never after, and never compress secrets mixed with attacker-controlled data.",
      "បង្ហាប់មុនអ៊ិនគ្រីប មិនមែនក្រោយទេ ហើយកុំបង្ហាប់សម្ងាត់លាយជាមួយទិន្នន័យដែលអ្នកវាយប្រហារគ្រប់គ្រង។",
    ),
    security: p(
      "Decompression is capped at 32 MiB and a 1000x ratio to stop zip bombs; truncated or corrupt input fails with a clear error.",
      "ការពន្លាតត្រូវបានកំណត់ត្រឹម 32 MiB និងសមាមាត្រ 1000 ដង ដើម្បីបញ្ឈប់ zip bomb ហើយទិន្នន័យខូចបរាជ័យដោយមានកំហុសច្បាស់លាស់។",
    ),
    errorProblem: p("Decompression stops with a bomb or format error.", "ការពន្លាតឈប់ដោយកំហុស bomb ឬទម្រង់។"),
    errorCause: p(
      "The data is not in the selected format or expands beyond the safe limit.",
      "ទិន្នន័យមិនមែនជាទម្រង់ដែលបានជ្រើស ឬពន្លាតលើសដែនកំណត់សុវត្ថិភាព។",
    ),
    errorFix: p(
      "Run the Compression Format Detector, then pick the matching algorithm.",
      "ប្រើឧបករណ៍ស្គាល់ទម្រង់បង្ហាប់ រួចជ្រើស algorithm ដែលត្រូវគ្នា។",
    ),
    verifyLabel: p("Compress with gzip and view the bytes", "បង្ហាប់ដោយ gzip ហើយមើលបៃ"),
    verifyCommand: "printf 'hello hello hello' | gzip -n | xxd",
    links: [
      link("RFC 1952 - GZIP", "RFC 1952 - GZIP", "https://www.rfc-editor.org/rfc/rfc1952"),
      link("RFC 1951 - DEFLATE", "RFC 1951 - DEFLATE", "https://www.rfc-editor.org/rfc/rfc1951"),
    ],
    related: "compression-reference",
  },
  "api-network-and-protocol-encoding": {
    purpose: p(
      "Encodes, decodes and inspects wire formats used by HTTP, MIME, binary serialisation and X.509 without sending anything to a server.",
      "អ៊ិនកូដ ឌីកូដ និងពិនិត្យទម្រង់ wire ដែលប្រើក្នុង HTTP MIME binary serialisation និង X.509 ដោយមិនបញ្ជូនអ្វីទៅ server ទេ។",
    ),
    step: p(
      "Paste the header, body or encoded bytes, choose the mode and press Run to see the parsed structure.",
      "បិទភ្ជាប់ header body ឬបៃអ៊ិនកូដ ជ្រើសរបៀប ហើយចុចដំណើរការ ដើម្បីមើលរចនាសម្ព័ន្ធ។",
    ),
    bestPractice: p(
      "Treat decoded values as untrusted and validate them against the specification of the protocol.",
      "ចាត់ទុកតម្លៃដែលឌីកូដថាមិនទុកចិត្ត ហើយផ្ទៀងផ្ទាត់តាមលក្ខណៈបច្ចេកទេសនៃ protocol។",
    ),
    security: p(
      "Decoding shows content only; it does not verify signatures or authenticity. Never paste production secrets or private keys into any web page.",
      "ការឌីកូដបង្ហាញតែមាតិកា មិនផ្ទៀងផ្ទាត់ signature ឬភាពពិតទេ។ កុំបិទភ្ជាប់សម្ងាត់ production ឬ private key ក្នុងគេហទំព័រណាមួយ។",
    ),
    errorProblem: p("Parsing stops with an unexpected end or tag error.", "ការវិភាគឈប់ដោយកំហុសចុងមិនរំពឹង ឬ tag។"),
    errorCause: p(
      "The data is truncated, uses another encoding, or has a wrong input format.",
      "ទិន្នន័យត្រូវបានកាត់ ប្រើការអ៊ិនកូដផ្សេង ឬទម្រង់បញ្ចូលខុស។",
    ),
    errorFix: p(
      "Check the input format (hex, Base64, text) and that the whole message was copied.",
      "ពិនិត្យទម្រង់បញ្ចូល (hex Base64 អត្ថបទ) និងថាបានចម្លងសារទាំងមូល។",
    ),
    verifyLabel: p("Parse a PEM file with OpenSSL", "វិភាគឯកសារ PEM ដោយ OpenSSL"),
    verifyCommand: "openssl asn1parse -in sample.pem",
    links: [
      link("RFC 9110 - HTTP Semantics", "RFC 9110 - HTTP Semantics", "https://www.rfc-editor.org/rfc/rfc9110"),
      link("RFC 7468 - PEM textual encodings", "RFC 7468 - PEM", "https://www.rfc-editor.org/rfc/rfc7468"),
    ],
    related: "mime-encoding-reference",
  },
  "text-and-alternative-encoding": {
    purpose: p(
      "Applies classic text encodings and simple ciphers such as Morse, ROT13 and Braille with their documented tables.",
      "ប្រើការអ៊ិនកូដអត្ថបទបុរាណ និង cipher សាមញ្ញដូចជា Morse ROT13 និង Braille តាមតារាងដែលបានកត់ត្រា។",
    ),
    step: p(
      "Choose encode or decode, paste the text, adjust the options and press Run.",
      "ជ្រើសអ៊ិនកូដ ឬឌីកូដ បិទភ្ជាប់អត្ថបទ កែជម្រើស ហើយចុចដំណើរការ។",
    ),
    bestPractice: p("Use these for puzzles, teaching and legacy formats only.", "ប្រើសម្រាប់ល្បែងផ្គុំ ការបង្រៀន និងទម្រង់ចាស់ប៉ុណ្ណោះ។"),
    security: p(
      "These ciphers offer no real secrecy and can be broken instantly; never use them to protect data.",
      "cipher ទាំងនេះមិនផ្តល់ការសម្ងាត់ពិតទេ ហើយអាចបំបែកបានភ្លាមៗ។ កុំប្រើដើម្បីការពារទិន្នន័យ។",
    ),
    errorProblem: p("Some characters are skipped or reported as unknown.", "តួអក្សរមួយចំនួនត្រូវបានរំលង ឬរាយការណ៍ថាមិនស្គាល់។"),
    errorCause: p("The alphabet of the scheme does not contain them.", "អក្ខរក្រមនៃគម្រោងមិនមានតួអក្សរទាំងនោះទេ។"),
    errorFix: p("Remove unsupported characters or choose the variant that includes them.", "លុបតួអក្សរដែលមិនគាំទ្រ ឬជ្រើសទម្រង់ដែលមាន។"),
    verifyLabel: p("Cross-check ROT13 with tr", "ផ្ទៀងផ្ទាត់ ROT13 ដោយ tr"),
    verifyCommand: "echo 'Hello' | tr 'A-Za-z' 'N-ZA-Mn-za-m'",
    links: [
      link(
        "ITU-R M.1677-1 International Morse code",
        "ITU-R M.1677-1 កូដ Morse អន្តរជាតិ",
        "https://www.itu.int/rec/R-REC-M.1677-1-200910-I/en",
      ),
      link("uuencode (POSIX)", "uuencode (POSIX)", "https://pubs.opengroup.org/onlinepubs/9699919799/utilities/uuencode.html"),
    ],
    related: "encoding-vs-encryption-vs-hashing",
  },
  "detection-validation-and-analysis": {
    purpose: p(
      "Detects, validates and measures encoded data with deterministic, explainable rules and shows why each verdict was reached.",
      "រក ផ្ទៀងផ្ទាត់ និងវាស់ទិន្នន័យអ៊ិនកូដដោយច្បាប់កំណត់ និងពន្យល់បាន ហើយបង្ហាញហេតុផលនៃសេចក្តីសន្និដ្ឋាននីមួយៗ។",
    ),
    step: p(
      "Paste the sample, set the options and press Run to read the ranked findings.",
      "បិទភ្ជាប់គំរូ កំណត់ជម្រើស ហើយចុចដំណើរការ ដើម្បីអានលទ្ធផលតាមលំដាប់។",
    ),
    bestPractice: p(
      "Treat detection as a hint: short inputs match several encodings, so confirm with the source system.",
      "ចាត់ទុកការរកឃើញជាគន្លឹះ៖ ទិន្នន័យខ្លីត្រូវនឹងការអ៊ិនកូដច្រើន ដូច្នេះផ្ទៀងផ្ទាត់ជាមួយប្រព័ន្ធប្រភព។",
    ),
    security: p(
      "Analysis only reads the data; nothing is executed or fetched, and layered decoding is depth and size limited.",
      "ការវិភាគអានទិន្នន័យតែប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានប្រតិបត្តិ ឬទាញយកទេ ហើយការឌីកូដច្រើនស្រទាប់ត្រូវកំណត់ជម្រៅ និងទំហំ។",
    ),
    errorProblem: p("The detector returns several equally likely encodings.", "ឧបករណ៍រកឃើញការអ៊ិនកូដច្រើនដែលអាចទៅរួចស្មើគ្នា។"),
    errorCause: p("The sample is too short or uses only characters shared by many alphabets.", "គំរូខ្លីពេក ឬប្រើតែតួអក្សរដែលអក្ខរក្រមច្រើនចែករំលែក។"),
    errorFix: p(
      "Paste a longer sample or validate against the one encoding you expect.",
      "បិទភ្ជាប់គំរូវែងជាងនេះ ឬផ្ទៀងផ្ទាត់ជាមួយការអ៊ិនកូដតែមួយដែលរំពឹង។",
    ),
    verifyLabel: p("Count bytes of a text", "រាប់បៃនៃអត្ថបទ"),
    verifyCommand: "printf '%s' 'héllo' | wc -c",
    links: [
      link("RFC 4648 - validation rules", "RFC 4648 - ច្បាប់ផ្ទៀងផ្ទាត់", "https://www.rfc-editor.org/rfc/rfc4648"),
      link("Unicode Technical Report 36 - Security", "Unicode Technical Report 36 - សុវត្ថិភាព", "https://www.unicode.org/reports/tr36/"),
    ],
    related: "automatic-encoding-detector",
  },
  "learning-and-references": {
    purpose: p(
      "Offline, searchable reference tables with worked examples in English and Khmer.",
      "តារាងយោងដែលអាចស្វែងរកបានគ្មានអ៊ីនធឺណិត ជាមួយឧទាហរណ៍ជាអង់គ្លេស និងខ្មែរ។",
    ),
    step: p(
      "Type a search term, optionally filter by section or language, and read the matching entries.",
      "វាយពាក្យស្វែងរក ជាជម្រើសត្រងតាមផ្នែក ឬភាសា ហើយអានធាតុដែលត្រូវគ្នា។",
    ),
    bestPractice: p(
      "Confirm normative details against the linked standard before relying on them in production.",
      "ផ្ទៀងផ្ទាត់ព័ត៌មានលម្អិតតាមស្តង់ដារដែលភ្ជាប់ មុនពឹងផ្អែកក្នុង production។",
    ),
    security: p(
      "Reference data is bundled with the page; no request is made when you search.",
      "ទិន្នន័យយោងត្រូវបានភ្ជាប់ជាមួយទំព័រ ហើយគ្មានសំណើត្រូវបានបញ្ជូនពេលស្វែងរកទេ។",
    ),
    errorProblem: p("A search returns no entries.", "ការស្វែងរកមិនឃើញធាតុទេ។"),
    errorCause: p("The term is spelled differently or the section filter hides it.", "ពាក្យសរសេរខុស ឬតម្រងផ្នែកលាក់វា។"),
    errorFix: p("Clear the filter or search with a shorter term such as a code or name.", "សម្អាតតម្រង ឬស្វែងរកដោយពាក្យខ្លីជាងដូចជាកូដ ឬឈ្មោះ។"),
    verifyLabel: p("Print the ASCII table on Unix", "បង្ហាញតារាង ASCII លើ Unix"),
    verifyCommand: "man ascii",
    links: [
      link(
        "IANA character sets registry",
        "IANA character sets registry",
        "https://www.iana.org/assignments/character-sets/character-sets.xhtml",
      ),
      link("Unicode code charts", "តារាងកូដ Unicode", "https://www.unicode.org/charts/"),
    ],
    related: "encoding-and-decoding-reference",
  },
};
