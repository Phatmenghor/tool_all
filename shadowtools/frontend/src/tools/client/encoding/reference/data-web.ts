/* Reference data: URL, HTML, XML, MIME, data URI, JWT, compression and security. */
import { CODEPOINT2NAME } from "../../shared/html";
import TABLES from "../../shared/html-entities.json";
import { encodeBase } from "../core/base-codecs";
import { cpHex, e, sec, table, type Entry, type Section } from "./data";

const enc = new TextEncoder();
const b64 = (s: string): string => encodeBase("base64", enc.encode(s));
const b64u = (s: string): string => encodeBase("base64url", enc.encode(s));
const HTML5 = (TABLES as unknown as { html5: Record<string, string> }).html5;

// ---- URL ------------------------------------------------------------------------------------------------------------
const formEnc = (ch: string): string => new URLSearchParams({ a: ch }).toString().slice(2);
const SHOWN = " !\"#$%&'()*+,/:;<=>?@[\\]^`{|}~";

function urlBehaviour(): Entry[] {
  return Array.from(SHOWN, (ch) => {
    const comp = encodeURIComponent(ch);
    const uri = encodeURI(ch);
    const kind = ch === " " ? "space" : ch;
    const row = `encodeURIComponent: ${comp}   encodeURI: ${uri === ch ? "(unchanged)" : uri}   form (URLSearchParams): ${formEnc(ch)}`;
    return e(kind, row, row, ch === " " ? "" : ch, `UTF-8 byte 0x${ch.charCodeAt(0).toString(16).toUpperCase()}`);
  });
}

function urlUnicode(): Entry[] {
  return ["\u00e9", "\u20ac", "\u1780", "\u1781\u17d2\u1798\u17c2\u179a", "\ud83d\ude00", "\u4e2d"].map((s) => {
    const c = encodeURIComponent(s);
    return e(
      s,
      `encodeURIComponent: ${c} (each UTF-8 byte becomes %XX)`,
      `encodeURIComponent៖ ${c} (បៃ UTF-8 នីមួយៗក្លាយជា %XX)`,
      s,
      `${enc.encode(s).length} bytes`,
    );
  });
}

export const urlSections: Section[] = [
  sec(
    "rfc3986",
    "RFC 3986 character classes",
    "ថ្នាក់តួអក្សរតាម RFC 3986",
    table(`
Unreserved|ALPHA, DIGIT and - . _ ~ : never need encoding, and encoding them is allowed but should be normalised away.|ALPHA, DIGIT និង - . _ ~ ៖ មិនត្រូវការអ៊ិនកូដទេ ហើយការអ៊ិនកូដវាត្រូវបានអនុញ្ញាតតែគួរត្រូវបានធ្វើឲ្យធម្មតា។|A-Za-z0-9-._~|
gen-delims|: / ? # [ ] @ separate the main URL components (scheme, authority, path, query, fragment).|: / ? # [ ] @ បំបែកផ្នែកសំខាន់ៗនៃ URL (scheme, authority, path, query, fragment)។|https://user@host:80/p?q#f|
sub-delims|! $ & ' ( ) * + , ; = are delimiters inside a component; encode them when they are data, not syntax.|! $ & ' ( ) * + , ; = ជាឧបករណ៍ញែកក្នុងផ្នែកមួយ អ៊ិនកូដវាពេលវាជាទិន្នន័យ មិនមែនវាក្យសម្ពន្ធ។|a=1&b=2|
Percent-encoding|A byte is written as % and two hex digits (upper case preferred): space = %20.|បៃមួយត្រូវបានសរសេរជា % និងពីរខ្ទង់ hex (ចូលចិត្តអក្សរធំ)៖ ចន្លោះ = %20។|%20|
Non-ASCII|Text is first converted to UTF-8 bytes, then every byte is percent-encoded: é = %C3%A9.|អត្ថបទត្រូវបានបម្លែងជាបៃ UTF-8 មុន បន្ទាប់មកបៃនីមួយៗត្រូវបាន percent-encode៖ é = %C3%A9។|é -> %C3%A9|
Encode per component|Encode each value separately (encodeURIComponent) before joining with ? & = /; never encode a whole assembled URL with it.|អ៊ិនកូដតម្លៃនីមួយៗដាច់ដោយឡែក (encodeURIComponent) មុនភ្ជាប់ជាមួយ ? & = /៖ កុំអ៊ិនកូដ URL ដែលផ្គុំរួចទាំងមូលដោយវា។||
encodeURI|Leaves A-Za-z0-9 ; , / ? : @ & = + $ - _ . ! ~ * ' ( ) # unescaped; use it only to fix up a complete URL.|ទុក A-Za-z0-9 ; , / ? : @ & = + $ - _ . ! ~ * ' ( ) # មិនអ៊ិនកូដ ប្រើវាតែដើម្បីកែ URL ពេញលេញ។||
encodeURIComponent|Leaves A-Za-z0-9 - _ . ! ~ * ' ( ) unescaped; encodes everything else including / ? # & = + :.|ទុក A-Za-z0-9 - _ . ! ~ * ' ( ) មិនអ៊ិនកូដ អ៊ិនកូដអ្វីផ្សេងទៀតរួមទាំង / ? # & = + :។||
Form encoding|application/x-www-form-urlencoded writes space as + and encodes everything except A-Za-z0-9 * - . _ ; decode + as space only here, not in paths.|application/x-www-form-urlencoded សរសេរចន្លោះជា + ហើយអ៊ិនកូដអ្វីៗទាំងអស់លើកលែង A-Za-z0-9 * - . _ ៖ ឌីកូដ + ជាចន្លោះតែនៅទីនេះ មិនមែនក្នុង path ទេ។|a+b%26c|
Query strings|? starts the query; & separates pairs; = splits name and value; each name and value is encoded separately (URLSearchParams does this).|? ចាប់ផ្ដើម query; & បំបែកគូ; = បំបែកឈ្មោះ និងតម្លៃ ឈ្មោះ និងតម្លៃនីមួយៗត្រូវបានអ៊ិនកូដដាច់ដោយឡែក (URLSearchParams ធ្វើដូច្នេះ)។||
Paths|Encode / inside a segment as %2F; do not encode the separating slashes.|អ៊ិនកូដ / ក្នុងចំណែកមួយជា %2F ហើយមិនអ៊ិនកូដសញ្ញាស្លាសដែលបំបែក។||
Fragments|Everything after # stays in the browser and is never sent to the server.|អ្វីៗទាំងអស់បន្ទាប់ពី # នៅក្នុងកម្មវិធីរុករក ហើយមិនត្រូវបានផ្ញើទៅម៉ាស៊ីនមេទេ។||
Double encoding|Encoding twice turns % into %25 (%2520 for a space). Decode exactly as many times as you encoded.|ការអ៊ិនកូដពីរដងប្ដូរ % ទៅ %25 (%2520 សម្រាប់ចន្លោះ)។ ឌីកូដចំនួនដងស្មើនឹងចំនួនដងដែលអ៊ិនកូដ។|%2520|
Invalid UTF-8|decodeURIComponent throws URIError on malformed input such as %E0%A4%A.|decodeURIComponent បោះ URIError លើទិន្នន័យមិនត្រឹមត្រូវដូច %E0%A4%A។||
Length|Browsers and servers limit URL length (commonly 2,000 to 8,000 characters); do not put large data in URLs.|កម្មវិធីរុករក និងម៉ាស៊ីនមេកំណត់ប្រវែង URL (ជាទូទៅ 2,000 ដល់ 8,000 តួអក្សរ) កុំដាក់ទិន្នន័យធំក្នុង URL។||
Internationalised domains|Host names use Punycode (xn--) not percent-encoding: ខ្មែរ.kh -> xn--... .|ឈ្មោះ host ប្រើ Punycode (xn--) មិនមែន percent-encoding ទេ៖ ខ្មែរ.kh -> xn--...។||
`),
  ),
  sec(
    "behaviour",
    "How the encoders treat each special character (computed by this browser)",
    "របៀបដែល encoder ចាត់ទុកតួអក្សរពិសេសនីមួយៗ (គណនាដោយកម្មវិធីរុករកនេះ)",
    urlBehaviour(),
  ),
  sec("unicode", "Non-ASCII examples", "ឧទាហរណ៍មិនមែន ASCII", urlUnicode()),
];

// ---- HTML -----------------------------------------------------------------------------------------------------------
const ACCENT: Record<string, [string, string]> = {
  grave: ["grave", "grave"],
  acute: ["acute", "acute"],
  circ: ["circumflex", "circumflex"],
  tilde: ["tilde", "tilde"],
  uml: ["diaeresis", "diaeresis"],
  ring: ["ring above", "រង្វង់ខាងលើ"],
  cedil: ["cedilla", "cedilla"],
  slash: ["stroke", "ឆូតទ្រេត"],
};
const GREEK =
  "Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau Upsilon Phi Chi Psi Omega".split(" ");

// name|English|Khmer
const SYMBOLS = `
nbsp|No-break space|ចន្លោះមិនបំបែក
iexcl|Inverted exclamation mark|សញ្ញាឧទានបញ្ច្រាស
cent|Cent sign|សញ្ញា cent
pound|Pound sign|សញ្ញាផោន
curren|Currency sign|សញ្ញារូបិយប័ណ្ណ
yen|Yen sign|សញ្ញាយ៉េន
brvbar|Broken bar|បន្ទាត់បញ្ឈរដាច់
sect|Section sign|សញ្ញាផ្នែក
uml|Diaeresis|សញ្ញា diaeresis
copy|Copyright sign|សញ្ញាសិទ្ធិអ្នកនិពន្ធ
ordf|Feminine ordinal indicator|សញ្ញាលំដាប់ស្រី
laquo|Left-pointing double angle quotation mark|សញ្ញាសម្រង់ជ្រុងទ្វេឆ្វេង
not|Not sign|សញ្ញា not
shy|Soft hyphen|សញ្ញាដកទន់
reg|Registered sign|សញ្ញាចុះបញ្ជី
macr|Macron|សញ្ញា macron
deg|Degree sign|សញ្ញាដឺក្រេ
plusmn|Plus-minus sign|សញ្ញាបូក-ដក
sup2|Superscript two|លេខ 2 ខាងលើ
sup3|Superscript three|លេខ 3 ខាងលើ
acute|Acute accent|សញ្ញា acute
micro|Micro sign|សញ្ញាមីក្រូ
para|Pilcrow sign|សញ្ញាកថាខណ្ឌ
middot|Middle dot|ចុចកណ្ដាល
cedil|Cedilla|សញ្ញា cedilla
sup1|Superscript one|លេខ 1 ខាងលើ
ordm|Masculine ordinal indicator|សញ្ញាលំដាប់ប្រុស
raquo|Right-pointing double angle quotation mark|សញ្ញាសម្រង់ជ្រុងទ្វេស្ដាំ
frac14|Vulgar fraction one quarter|ប្រភាគមួយភាគបួន
frac12|Vulgar fraction one half|ប្រភាគមួយភាគពីរ
frac34|Vulgar fraction three quarters|ប្រភាគបីភាគបួន
iquest|Inverted question mark|សញ្ញាសួរបញ្ច្រាស
times|Multiplication sign|សញ្ញាគុណ
divide|Division sign|សញ្ញាចែក
quot|Quotation mark|សញ្ញាសម្រង់
amp|Ampersand|សញ្ញា &
lt|Less-than sign|សញ្ញាតូចជាង
gt|Greater-than sign|សញ្ញាធំជាង
circ|Modifier letter circumflex accent|អក្សរកែប្រែ circumflex
tilde|Small tilde|tilde តូច
ensp|En space|ចន្លោះ en
emsp|Em space|ចន្លោះ em
thinsp|Thin space|ចន្លោះស្តើង
zwnj|Zero width non-joiner|zero width non-joiner
zwj|Zero width joiner|zero width joiner
lrm|Left-to-right mark|សញ្ញាឆ្វេងទៅស្ដាំ
rlm|Right-to-left mark|សញ្ញាស្ដាំទៅឆ្វេង
ndash|En dash|សញ្ញាដក en
mdash|Em dash|សញ្ញាដក em
lsquo|Left single quotation mark|សញ្ញាសម្រង់ទោលឆ្វេង
rsquo|Right single quotation mark|សញ្ញាសម្រង់ទោលស្ដាំ
sbquo|Single low-9 quotation mark|សញ្ញាសម្រង់ទោលទាប
ldquo|Left double quotation mark|សញ្ញាសម្រង់ទ្វេឆ្វេង
rdquo|Right double quotation mark|សញ្ញាសម្រង់ទ្វេស្ដាំ
bdquo|Double low-9 quotation mark|សញ្ញាសម្រង់ទ្វេទាប
dagger|Dagger|សញ្ញា dagger
Dagger|Double dagger|សញ្ញា dagger ទ្វេ
permil|Per mille sign|សញ្ញាក្នុងមួយពាន់
lsaquo|Single left-pointing angle quotation mark|សញ្ញាសម្រង់ជ្រុងទោលឆ្វេង
rsaquo|Single right-pointing angle quotation mark|សញ្ញាសម្រង់ជ្រុងទោលស្ដាំ
euro|Euro sign|សញ្ញាអឺរ៉ូ
fnof|Latin small letter f with hook (function)|អក្សរឡាតាំងតូច f មានទំពក់ (អនុគមន៍)
bull|Bullet|ចុចធំ
hellip|Horizontal ellipsis|ចុចបីផ្ដេក
prime|Prime (minutes, feet)|សញ្ញា prime (នាទី ហ្វីត)
Prime|Double prime (seconds, inches)|សញ្ញា prime ទ្វេ (វិនាទី អ៊ីញ)
oline|Overline|បន្ទាត់ខាងលើ
frasl|Fraction slash|ស្លាសប្រភាគ
weierp|Script capital P (Weierstrass p)|P ខ្មៅដៃធំ
image|Black-letter capital I (imaginary part)|I ធំ (ផ្នែកស្រមោល)
real|Black-letter capital R (real part)|R ធំ (ផ្នែកពិត)
trade|Trade mark sign|សញ្ញាម៉ាកពាណិជ្ជកម្ម
alefsym|Alef symbol|និមិត្តសញ្ញា alef
larr|Leftwards arrow|ព្រួញទៅឆ្វេង
uarr|Upwards arrow|ព្រួញឡើងលើ
rarr|Rightwards arrow|ព្រួញទៅស្ដាំ
darr|Downwards arrow|ព្រួញចុះក្រោម
harr|Left right arrow|ព្រួញឆ្វេងស្ដាំ
crarr|Downwards arrow with corner leftwards (carriage return)|ព្រួញចុះក្រោមមានជ្រុងទៅឆ្វេង (carriage return)
lArr|Leftwards double arrow|ព្រួញទ្វេទៅឆ្វេង
uArr|Upwards double arrow|ព្រួញទ្វេឡើងលើ
rArr|Rightwards double arrow (implies)|ព្រួញទ្វេទៅស្ដាំ (បញ្ជាក់ន័យ)
dArr|Downwards double arrow|ព្រួញទ្វេចុះក្រោម
hArr|Left right double arrow (if and only if)|ព្រួញទ្វេឆ្វេងស្ដាំ (លុះត្រាតែ)
forall|For all|សម្រាប់ទាំងអស់
part|Partial differential|ដេរីវេដោយផ្នែក
exist|There exists|មាន
empty|Empty set|សំណុំទទេ
nabla|Nabla|nabla
isin|Element of|ជាធាតុនៃ
notin|Not an element of|មិនមែនជាធាតុនៃ
ni|Contains as member|មានជាសមាជិក
prod|N-ary product|ផលគុណ n-ary
sum|N-ary summation|ផលបូក n-ary
minus|Minus sign|សញ្ញាដក
lowast|Asterisk operator|ប្រមាណវិធីផ្កាយ
radic|Square root|ឫសការេ
prop|Proportional to|សមាមាត្រនឹង
infin|Infinity|អនន្ត
ang|Angle|មុំ
and|Logical and|និងតាមតក្កវិជ្ជា
or|Logical or|ឬតាមតក្កវិជ្ជា
cap|Intersection|ប្រសព្វ
cup|Union|ប្រជុំ
int|Integral|អាំងតេក្រាល
there4|Therefore|ដូច្នេះ
sim|Tilde operator|ប្រមាណវិធី tilde
cong|Approximately equal to|ស្មើប្រហែល
asymp|Almost equal to|ស្ទើរតែស្មើ
ne|Not equal to|មិនស្មើ
equiv|Identical to|ដូចគ្នាទាំងស្រុងនឹង
le|Less-than or equal to|តូចជាង ឬស្មើ
ge|Greater-than or equal to|ធំជាង ឬស្មើ
sub|Subset of|សំណុំរងនៃ
sup|Superset of|សំណុំលើនៃ
nsub|Not a subset of|មិនមែនជាសំណុំរងនៃ
sube|Subset of or equal to|សំណុំរង ឬស្មើនៃ
supe|Superset of or equal to|សំណុំលើ ឬស្មើនៃ
oplus|Circled plus|បូកក្នុងរង្វង់
otimes|Circled times|គុណក្នុងរង្វង់
perp|Up tack (perpendicular)|កាត់កែង
sdot|Dot operator|ប្រមាណវិធីចុច
lceil|Left ceiling|ជ្រុងលើឆ្វេង
rceil|Right ceiling|ជ្រុងលើស្ដាំ
lfloor|Left floor|ជ្រុងក្រោមឆ្វេង
rfloor|Right floor|ជ្រុងក្រោមស្ដាំ
lang|Left-pointing angle bracket|ដង្កៀបជ្រុងឆ្វេង
rang|Right-pointing angle bracket|ដង្កៀបជ្រុងស្ដាំ
loz|Lozenge|រាងពេជ្រ
spades|Black spade suit|ស្លឹកគួរខ្មៅ
clubs|Black club suit|ផ្កាកុលាបខ្មៅ
hearts|Black heart suit|បេះដូងខ្មៅ
diams|Black diamond suit|ពេជ្រខ្មៅ
upsih|Greek upsilon with hook symbol|និមិត្តសញ្ញា upsilon ក្រិកមានទំពក់
thetasym|Greek theta symbol|និមិត្តសញ្ញា theta ក្រិក
piv|Greek pi symbol|និមិត្តសញ្ញា pi ក្រិក
sigmaf|Greek small letter final sigma|អក្សរក្រិកតូច sigma ចុង
szlig|Latin small letter sharp s|អក្សរឡាតាំងតូច sharp s
ETH|Latin capital letter ETH|អក្សរឡាតាំងធំ ETH
eth|Latin small letter eth|អក្សរឡាតាំងតូច eth
THORN|Latin capital letter THORN|អក្សរឡាតាំងធំ THORN
thorn|Latin small letter thorn|អក្សរឡាតាំងតូច thorn
AElig|Latin capital letter AE (ligature)|អក្សរឡាតាំងធំ AE (ligature)
aelig|Latin small letter ae (ligature)|អក្សរឡាតាំងតូច ae (ligature)
OElig|Latin capital ligature OE|ligature ឡាតាំងធំ OE
oelig|Latin small ligature oe|ligature ឡាតាំងតូច oe
Scaron|Latin capital letter S with caron|អក្សរឡាតាំងធំ S មាន caron
scaron|Latin small letter s with caron|អក្សរឡាតាំងតូច s មាន caron
Yuml|Latin capital letter Y with diaeresis|អក្សរឡាតាំងធំ Y មាន diaeresis
yuml|Latin small letter y with diaeresis|អក្សរឡាតាំងតូច y មាន diaeresis`;

const SYM = new Map(
  SYMBOLS.split("\n")
    .filter(Boolean)
    .map((l) => l.split("|"))
    .map(([n, en, kh]) => [n, [en, kh] as [string, string]]),
);

function describeName(name: string): [string, string] {
  const hand = SYM.get(name);
  if (hand) return hand;
  const m = /^([A-Za-z])(grave|acute|circ|tilde|uml|ring|cedil|slash)$/.exec(name);
  if (m) {
    const [en, kh] = ACCENT[m[2]];
    const up = m[1] === m[1].toUpperCase();
    return [`Latin ${up ? "capital" : "small"} letter ${m[1]} with ${en}`, `អក្សរឡាតាំង${up ? "ធំ" : "តូច"} ${m[1]} មាន ${kh}`];
  }
  const g = GREEK.find((x) => x === name || x.toLowerCase() === name);
  if (g) {
    const up = name === g;
    return [
      `Greek ${up ? "capital" : "small"} letter ${up ? g : g.toLowerCase()}`,
      `អក្សរក្រិក${up ? "ធំ" : "តូច"} ${up ? g : g.toLowerCase()}`,
    ];
  }
  return [name, name];
}

const invisible = (ch: string): boolean => /[\s\p{Cf}\p{Z}]/u.test(ch);

function htmlLegacy(): Entry[] {
  return Object.entries(CODEPOINT2NAME)
    .map(([cp, name]) => [Number(cp), name] as const)
    .sort((a, c) => a[0] - c[0])
    .map(([cp, name]) => {
      const ch = String.fromCodePoint(cp);
      const [en, kh] = describeName(name);
      return e(
        `&${name};`,
        `${en} (${cpHex(cp)})`,
        `${kh} (${cpHex(cp)})`,
        invisible(ch) ? "" : ch,
        `&#${cp}; &#x${cp.toString(16).toUpperCase()};`,
      );
    });
}

const HTML5_EXTRA = `
apos|Apostrophe (HTML5; also valid in XML)|អក្សរ apostrophe (HTML5 ក៏ត្រឹមត្រូវក្នុង XML)
excl|Exclamation mark|សញ្ញាឧទាន
num|Number sign|សញ្ញា #
dollar|Dollar sign|សញ្ញាដុល្លារ
percnt|Percent sign|សញ្ញាភាគរយ
lpar|Left parenthesis|វង់ក្រចកបើក
rpar|Right parenthesis|វង់ក្រចកបិទ
ast|Asterisk|ផ្កាយ
plus|Plus sign|សញ្ញាបូក
comma|Comma|ក្បៀស
period|Full stop|ចុច
sol|Solidus (slash)|ស្លាស
colon|Colon|ចុចពីរ
semi|Semicolon|ចុចក្បៀស
equals|Equals sign|សញ្ញាស្មើ
quest|Question mark|សញ្ញាសួរ
commat|Commercial at|សញ្ញា @
lsqb|Left square bracket|ដង្កៀបបួនជ្រុងបើក
bsol|Reverse solidus (backslash)|ស្លាសថយក្រោយ
rsqb|Right square bracket|ដង្កៀបបួនជ្រុងបិទ
lowbar|Low line (underscore)|បន្ទាត់ក្រោម
grave|Grave accent (backtick)|សញ្ញា backtick
lcub|Left curly bracket|ដង្កៀបអង្កាញ់បើក
verbar|Vertical line|បន្ទាត់បញ្ឈរ
rcub|Right curly bracket|ដង្កៀបអង្កាញ់បិទ
Tab|Character tabulation|tab
NewLine|Line feed|ចុះបន្ទាត់
check|Check mark|សញ្ញាធីក
cross|Ballot X (cross mark)|សញ្ញាកាកបាទ
star|White star|ផ្កាយស
starf|Black star|ផ្កាយខ្មៅ
phone|Black telephone|ទូរស័ព្ទខ្មៅ
female|Female sign|សញ្ញាស្ត្រី
male|Male sign|សញ្ញាបុរស
hbar|Planck constant over two pi|ថេរ Planck ចែកពីរ pi
angst|Angstrom sign|សញ្ញា Angstrom
half|Vulgar fraction one half|ប្រភាគមួយភាគពីរ
flat|Music flat sign|សញ្ញា flat តន្ត្រី
sharp|Music sharp sign|សញ្ញា sharp តន្ត្រី
natural|Music natural sign|សញ្ញា natural តន្ត្រី
copysr|Sound recording copyright|សិទ្ធិអ្នកនិពន្ធសំឡេងថត
ohm|Ohm sign|សញ្ញា ohm
nbsp|No-break space|ចន្លោះមិនបំបែក
NonBreakingSpace|No-break space (long name)|ចន្លោះមិនបំបែក (ឈ្មោះវែង)
hyphen|Hyphen|សញ្ញាដក (hyphen)
dash|Hyphen (U+2010)|សញ្ញាដក (U+2010)
rightarrow|Rightwards arrow|ព្រួញទៅស្ដាំ
leftarrow|Leftwards arrow|ព្រួញទៅឆ្វេង
uparrow|Upwards arrow|ព្រួញឡើងលើ
downarrow|Downwards arrow|ព្រួញចុះក្រោម
infintie|Infinity with tie|អនន្តមានចំណង`;

function htmlExtras(): Entry[] {
  return HTML5_EXTRA.split("\n")
    .filter(Boolean)
    .map((l) => l.split("|"))
    .flatMap(([name, en, kh]) => {
      const ch = HTML5[`${name};`];
      if (!ch) return [];
      const cps = Array.from(ch, (c) => c.codePointAt(0)!);
      return [
        e(
          `&${name};`,
          `${en} (${cps.map(cpHex).join(" ")})`,
          `${kh} (${cps.map(cpHex).join(" ")})`,
          invisible(ch) ? "" : ch,
          "HTML5 named reference",
        ),
      ];
    });
}

export const htmlSections: Section[] = [
  sec(
    "syntax",
    "Syntax and rules",
    "វាក្យសម្ពន្ធ និងច្បាប់",
    table(`
Named reference|&name; for example &amp; &lt; &copy;. HTML5 defines 2,231 names (some without the semicolon for legacy compatibility).|&name; ឧទាហរណ៍ &amp; &lt; &copy;។ HTML5 កំណត់ឈ្មោះ 2,231 (ខ្លះដោយគ្មានចុចក្បៀសសម្រាប់ភាពឆបគ្នាចាស់)។|&copy; = ©|
Decimal reference|&#N; with the code point in decimal: &#169;.|&#N; ជាមួយ code point ជាទសភាគ៖ &#169;។|&#169; = ©|
Hex reference|&#xH; or &#XH; with the code point in hexadecimal: &#xA9;.|&#xH; ឬ &#XH; ជាមួយ code point ជា hexadecimal៖ &#xA9;។|&#xA9; = ©|
The five that matter|Escape & < > " ' in the right context: & and < always in text; " or ' inside attribute values of the same quote type; > for safety.|escape & < > " ' តាមបរិបទត្រឹមត្រូវ៖ & និង < ជានិច្ចក្នុងអត្ថបទ " ឬ ' ក្នុងតម្លៃ attribute នៃសញ្ញាសម្រង់ប្រភេទដូចគ្នា > ដើម្បីសុវត្ថិភាព។||
Escape output, not input|Encode at the point of output for the exact context (HTML text, attribute, JavaScript, URL, CSS); one escaping does not fit all.|អ៊ិនកូដនៅចំណុចបង្ហាញសម្រាប់បរិបទជាក់លាក់ (អត្ថបទ HTML attribute JavaScript URL CSS) escape មួយមិនសមនឹងទាំងអស់ទេ។||
Missing semicolon|Browsers accept a few legacy names without ; (&amp, &lt, &copy), but &ampfoo; style ambiguity is a known parsing trap; always write the semicolon.|កម្មវិធីរុករកទទួលឈ្មោះចាស់ខ្លះដោយគ្មាន ; (&amp, &lt, &copy) ប៉ុន្តែភាពស្រពិចស្រពិលរបៀប &ampfoo; ជាអន្ទាក់ parsing ដែលស្គាល់ ដូច្នេះសរសេរ ; ជានិច្ច។||
Invalid references|&#0; becomes U+FFFD; &#x80;-&#x9F; are remapped as Windows-1252 (&#150; -> en dash); values above 10FFFF and surrogates become U+FFFD.|&#0; ក្លាយជា U+FFFD; &#x80;-&#x9F; ត្រូវបានផ្គូផ្គងឡើងវិញជា Windows-1252 (&#150; -> សញ្ញាដក en) តម្លៃលើស 10FFFF និង surrogate ក្លាយជា U+FFFD។||
nbsp|&nbsp; is U+00A0 NO-BREAK SPACE: it does not collapse, does not break lines, and is not matched by a normal space in searches.|&nbsp; គឺ U+00A0 NO-BREAK SPACE៖ វាមិនបង្រួម មិនបំបែកបន្ទាត់ ហើយមិនត្រូវគ្នានឹងចន្លោះធម្មតាក្នុងការស្វែងរក។||
UTF-8 pages|With UTF-8 you rarely need entities for text: write é, ក, © directly; keep entities for markup characters and invisible characters.|ជាមួយ UTF-8 អ្នកកម្រត្រូវការ entity សម្រាប់អត្ថបទ៖ សរសេរ é ក © ដោយផ្ទាល់ រក្សា entity សម្រាប់តួអក្សរ markup និងតួអក្សរមើលមិនឃើញ។||
Decoding in JavaScript|Parse with DOMParser or a textarea element (never innerHTML of live content) to decode entities safely.|ញែកដោយ DOMParser ឬធាតុ textarea (កុំប្រើ innerHTML នៃមាតិកាផ្ទាល់) ដើម្បីឌីកូដ entity ដោយសុវត្ថិភាព។||
Double escaping|&amp;lt; means the text was escaped twice and shows as &lt; on the page.|&amp;lt; មានន័យថាអត្ថបទត្រូវបាន escape ពីរដង ហើយបង្ហាញជា &lt; លើទំព័រ។||
`),
  ),
  sec("core", "The five predefined entities", "Entity ដែលបានកំណត់ជាមុនទាំងប្រាំ", [
    e(
      "&amp;",
      "Ampersand & (U+0026), always escape in text and attributes",
      "សញ្ញា & (U+0026) escape ជានិច្ចក្នុងអត្ថបទ និង attribute",
      "&",
      "&#38; &#x26;",
    ),
    e("&lt;", "Less-than < (U+003C), escape to avoid opening a tag", "សញ្ញាតូចជាង < (U+003C) escape ដើម្បីកុំបើកស្លាក", "<", "&#60; &#x3C;"),
    e(
      "&gt;",
      "Greater-than > (U+003E), escape for safety and in XML after ]]",
      "សញ្ញាធំជាង > (U+003E) escape ដើម្បីសុវត្ថិភាព និងក្នុង XML បន្ទាប់ពី ]]",
      ">",
      "&#62; &#x3E;",
    ),
    e(
      "&quot;",
      'Double quote " (U+0022), escape inside "double-quoted" attributes',
      'សញ្ញាសម្រង់ទ្វេ " (U+0022) escape ក្នុង attribute ដែលមានសញ្ញាសម្រង់ទ្វេ',
      '"',
      "&#34; &#x22;",
    ),
    e(
      "&apos;",
      "Apostrophe ' (U+0027); defined in XML and HTML5 but not HTML 4, so &#39; is the portable form",
      "អក្សរ apostrophe ' (U+0027) កំណត់ក្នុង XML និង HTML5 ប៉ុន្តែមិនមែន HTML 4 ដូច្នេះ &#39; ជាទម្រង់ដែលចល័តបាន",
      "'",
      "&#39; &#x27;",
    ),
  ]),
  sec("html4", "HTML 4 named entities (252)", "Entity មានឈ្មោះ HTML 4 (252)", htmlLegacy()),
  sec("html5", "Common HTML5 additions", "របស់បន្ថែម HTML5 ទូទៅ", htmlExtras()),
];

// ---- XML ------------------------------------------------------------------------------------------------------------
export const xmlSections: Section[] = [
  sec("predefined", "Predefined entities", "Entity ដែលបានកំណត់ជាមុន", [
    e("&lt;", "Less-than < : required in text and attribute values", "សញ្ញាតូចជាង < ៖ ចាំបាច់ក្នុងអត្ថបទ និងតម្លៃ attribute", "<", "&#60;"),
    e("&amp;", "Ampersand & : required in text and attribute values", "សញ្ញា & ៖ ចាំបាច់ក្នុងអត្ថបទ និងតម្លៃ attribute", "&", "&#38;"),
    e(
      "&gt;",
      "Greater-than > : optional, but required in the sequence ]]> inside text",
      "សញ្ញាធំជាង > ៖ ស្រេចចិត្ត ប៉ុន្តែចាំបាច់ក្នុងលំដាប់ ]]> ក្នុងអត្ថបទ",
      ">",
      "&#62;",
    ),
    e(
      "&quot;",
      'Double quote " : required inside double-quoted attribute values',
      'សញ្ញាសម្រង់ទ្វេ " ៖ ចាំបាច់ក្នុងតម្លៃ attribute ដែលមានសញ្ញាសម្រង់ទ្វេ',
      '"',
      "&#34;",
    ),
    e(
      "&apos;",
      "Apostrophe ' : required inside single-quoted attribute values",
      "អក្សរ apostrophe ' ៖ ចាំបាច់ក្នុងតម្លៃ attribute ដែលមានសញ្ញាសម្រង់ទោល",
      "'",
      "&#39;",
    ),
  ]),
  sec(
    "rules",
    "Rules",
    "ច្បាប់",
    table(`
Only five names|XML has no &nbsp;, &copy; or &eacute;: any other named entity must be declared in a DTD, so use numeric references (&#160; &#169;) or write the character in UTF-8.|XML មិនមាន &nbsp; &copy; ឬ &eacute; ទេ៖ entity មានឈ្មោះផ្សេងទៀតត្រូវប្រកាសក្នុង DTD ដូច្នេះប្រើយោងលេខ (&#160; &#169;) ឬសរសេរតួអក្សរក្នុង UTF-8។||HTML entity names in XML are a very common well-formedness error
Numeric references|&#N; (decimal) and &#xH; (hex, lower-case x only in XML) must name a legal XML character.|&#N; (ទសភាគ) និង &#xH; (hex x តូចតែប៉ុណ្ណោះក្នុង XML) ត្រូវតែដាក់ឈ្មោះតួអក្សរ XML ត្រឹមត្រូវ។|&#x1F600;|
Legal characters XML 1.0|#x9, #xA, #xD, #x20-#xD7FF, #xE000-#xFFFD, #x10000-#x10FFFF. Everything else (most control codes, surrogates, U+FFFE, U+FFFF) is illegal even as a reference.|#x9, #xA, #xD, #x20-#xD7FF, #xE000-#xFFFD, #x10000-#x10FFFF។ អ្វីផ្សេងទៀត (កូដ control ភាគច្រើន surrogate U+FFFE U+FFFF) មិនត្រឹមត្រូវ សូម្បីជាយោង។||XML 1.0 cannot carry U+0000 at all
Legal characters XML 1.1|Allows &#x1; to &#x1F; as references (not raw) but not U+0000; rarely used.|អនុញ្ញាត &#x1; ដល់ &#x1F; ជាយោង (មិនមែនឆៅ) ប៉ុន្តែមិនមែន U+0000 ប្រើកម្រ។||
Text content|Escape & and < (and > after ]]). Quotes need no escaping in text.|escape & និង < (និង > បន្ទាប់ពី ]])។ សញ្ញាសម្រង់មិនត្រូវការ escape ក្នុងអត្ថបទទេ។||
Attribute values|Escape & and < and the quote character in use; also escape tab, LF and CR as &#9; &#10; &#13; or the parser normalises them to spaces.|escape & និង < និងសញ្ញាសម្រង់ដែលកំពុងប្រើ ព្រមទាំង escape tab, LF និង CR ជា &#9; &#10; &#13; បើមិនដូច្នេះ parser ធ្វើឲ្យវាជាចន្លោះ។||Attribute-value normalisation
Comments|Comments cannot contain -- and cannot end with -; they have no escaping at all.|មតិយោបល់មិនអាចមាន -- និងមិនអាចបញ្ចប់ដោយ - ទេ ពួកវាគ្មាន escape ទាល់តែសោះ។|<!-- a - b -->|
CDATA sections|<![CDATA[ ... ]]> holds raw text without escaping; it cannot contain ]]> (split it: ]]]]><![CDATA[>).|<![CDATA[ ... ]]> ផ្ទុកអត្ថបទឆៅដោយគ្មាន escape វាមិនអាចមាន ]]> ទេ (បំបែកវា៖ ]]]]><![CDATA[>)។||Only valid in XML text, not in attributes
Processing instructions|<?target data?> cannot contain ?> inside the data.|<?target data?> មិនអាចមាន ?> ក្នុងទិន្នន័យ។||
Encoding declaration|<?xml version="1.0" encoding="UTF-8"?> defaults to UTF-8 or UTF-16 (detected by BOM or by the first bytes); a wrong declaration causes mojibake or a parse error.|<?xml version="1.0" encoding="UTF-8"?> លំនាំដើមជា UTF-8 ឬ UTF-16 (រកឃើញដោយ BOM ឬបៃដំបូង) ការប្រកាសខុសបណ្ដាលឲ្យមាន mojibake ឬកំហុស parse។||
Names|Element and attribute names follow NameStartChar/NameChar (letters, digits, - . _ : and many Unicode letters, so Khmer letters are allowed); they cannot start with a digit or xml.|ឈ្មោះ element និង attribute អនុវត្តតាម NameStartChar/NameChar (អក្សរ ខ្ទង់ - . _ : និងអក្សរ Unicode ជាច្រើន ដូច្នេះអក្សរខ្មែរត្រូវបានអនុញ្ញាត) ពួកវាមិនអាចចាប់ផ្ដើមដោយខ្ទង់ ឬ xml ទេ។||
DTD entities|<!ENTITY name "value"> defines custom entities; external ones (SYSTEM) read files or URLs and enable XXE attacks; nested ones enable the billion laughs attack.|<!ENTITY name "value"> កំណត់ entity ផ្ទាល់ខ្លួន ហើយ entity ខាងក្រៅ (SYSTEM) អានឯកសារ ឬ URL ហើយអនុញ្ញាតការវាយប្រហារ XXE entity ដាក់ក្នុងគ្នាអនុញ្ញាតការវាយប្រហារ billion laughs។||Disable DTD and external entities when parsing untrusted XML
Whitespace|Inside text, whitespace is kept by the parser; xml:space="preserve" is a hint for applications only.|ក្នុងអត្ថបទ parser រក្សាចន្លោះ ហើយ xml:space="preserve" ជាតម្រុយសម្រាប់កម្មវិធីតែប៉ុណ្ណោះ។||
Line endings|Parsers normalise CRLF and lone CR to LF before anything else; use &#13; to keep a CR.|parser ធ្វើឲ្យ CRLF និង CR តែឯងទៅជា LF មុនអ្វីៗទាំងអស់ ប្រើ &#13; ដើម្បីរក្សា CR។||
`),
  ),
];

// ---- MIME -----------------------------------------------------------------------------------------------------------
const qpCafe = "caf=C3=A9";
const encodedWord = (s: string, kind: "B" | "Q"): string => `=?UTF-8?${kind}?${kind === "B" ? b64(s) : s}?=`;

export const mimeSections: Section[] = [
  sec(
    "cte",
    "Content-Transfer-Encoding values (RFC 2045)",
    "តម្លៃ Content-Transfer-Encoding (RFC 2045)",
    table(`
7bit|Only US-ASCII, lines at most 998 characters, no bare CR or LF. The default.|តែ US-ASCII បន្ទាត់យូរបំផុត 998 តួអក្សរ គ្មាន CR ឬ LF តែឯង។ លំនាំដើម។|Content-Transfer-Encoding: 7bit|
8bit|Lines of 8-bit data (for example UTF-8) with the same line limits; needs an 8BITMIME-capable path (RFC 6152).|បន្ទាត់ទិន្នន័យ 8 ប៊ីត (ឧទាហរណ៍ UTF-8) ដែលមានដែនកំណត់បន្ទាត់ដូចគ្នា ត្រូវការផ្លូវដែលគាំទ្រ 8BITMIME (RFC 6152)។|Content-Transfer-Encoding: 8bit|
binary|Arbitrary bytes with no line structure; not allowed over classic SMTP (only HTTP, IMAP BINARY).|បៃណាមួយដោយគ្មានរចនាសម្ព័ន្ធបន្ទាត់ មិនអនុញ្ញាតលើ SMTP បុរាណ (មានតែ HTTP, IMAP BINARY)។|Content-Transfer-Encoding: binary|
quoted-printable|Mostly-ASCII text: printable ASCII stays as is, other bytes become =XX, lines at most 76 characters with soft line breaks (= at the end).|អត្ថបទភាគច្រើនជា ASCII៖ ASCII ដែលបោះពុម្ពបានរក្សាដដែល បៃផ្សេងទៀតក្លាយជា =XX បន្ទាត់យូរបំផុត 76 តួអក្សរជាមួយការបំបែកបន្ទាត់ទន់ (= នៅចុង)។|café -> ${qpCafe}|Good for mostly-ASCII text
base64|Any bytes: 3 bytes -> 4 characters, lines at most 76 characters with CRLF.|បៃណាមួយ៖ 3 បៃ -> 4 តួអក្សរ បន្ទាត់យូរបំផុត 76 តួអក្សរជាមួយ CRLF។|Content-Transfer-Encoding: base64|Best for attachments and mostly non-ASCII text
`),
  ),
  sec("headers", "Header encodings", "ការអ៊ិនកូដ header", [
    e(
      "RFC 2047 encoded-word",
      "=?charset?encoding?text?= puts non-ASCII text into headers; encoding B is Base64, Q is a Quoted-Printable variant (space is _); at most 75 characters per word.",
      "=?charset?encoding?text?= ដាក់អត្ថបទមិនមែន ASCII ក្នុង header ការអ៊ិនកូដ B ជា Base64 ហើយ Q ជាទម្រង់ Quoted-Printable (ចន្លោះជា _) យូរបំផុត 75 តួអក្សរក្នុងមួយពាក្យ។",
      encodedWord("café", "B"),
      `Q form: ${encodedWord("caf=C3=A9", "Q")}`,
    ),
    e(
      "Encoded-word for Khmer",
      "A Khmer subject in UTF-8 B encoding.",
      "ប្រធានបទខ្មែរក្នុងការអ៊ិនកូដ UTF-8 B។",
      encodedWord("\u1781\u17d2\u1798\u17c2\u179a", "B"),
      "Long values are split into several words separated by whitespace",
    ),
    e(
      "RFC 2231 / RFC 5987",
      "Parameter value encoding: name*=charset'language'percent-encoded, used for filenames in Content-Disposition.",
      "ការអ៊ិនកូដតម្លៃប៉ារ៉ាម៉ែត្រ៖ name*=charset'language'percent-encoded ប្រើសម្រាប់ឈ្មោះឯកសារក្នុង Content-Disposition។",
      `filename*=UTF-8''${encodeURIComponent("café.txt")}`,
      "RFC 6266 for Content-Disposition; send both filename= (ASCII fallback) and filename*=",
    ),
    e(
      "Content-Type charset",
      "Text parts declare the charset: Content-Type: text/plain; charset=utf-8.",
      "ផ្នែកអត្ថបទប្រកាស charset៖ Content-Type: text/plain; charset=utf-8។",
      "text/plain; charset=utf-8",
      "",
    ),
    e(
      "SMTPUTF8",
      "RFC 6531 lets headers and addresses carry raw UTF-8 when both servers support it.",
      "RFC 6531 អនុញ្ញាតឲ្យ header និងអាសយដ្ឋានផ្ទុក UTF-8 ឆៅពេលម៉ាស៊ីនមេទាំងពីរគាំទ្រ។",
      "",
      "",
    ),
    e(
      "Header folding",
      "Long headers are folded with CRLF followed by a space or tab; lines should stay under 78 characters (998 maximum).",
      "header វែងត្រូវបានបត់ដោយ CRLF តាមដោយចន្លោះ ឬ tab បន្ទាត់គួរតូចជាង 78 តួអក្សរ (អតិបរមា 998)។",
      "",
      "",
    ),
  ]),
  sec(
    "structure",
    "Structure",
    "រចនាសម្ព័ន្ធ",
    table(`
MIME-Version|Every MIME message starts with MIME-Version: 1.0 (RFC 2045).|សារ MIME ទាំងអស់ចាប់ផ្ដើមដោយ MIME-Version: 1.0 (RFC 2045)។|MIME-Version: 1.0|
Content-Type|type/subtype plus parameters (RFC 2045): text/html; charset=utf-8, image/png, application/json.|type/subtype បូកប៉ារ៉ាម៉ែត្រ (RFC 2045)៖ text/html; charset=utf-8, image/png, application/json។|image/png|
multipart/mixed|Several independent parts, for example text plus attachments (RFC 2046).|ផ្នែកឯករាជ្យច្រើន ឧទាហរណ៍អត្ថបទបូកឯកសារភ្ជាប់ (RFC 2046)។||
multipart/alternative|The same content in several forms (plain and HTML); the last is preferred.|មាតិកាដូចគ្នាក្នុងទម្រង់ច្រើន (ធម្មតា និង HTML) ចុងក្រោយគឺត្រូវបានចូលចិត្ត។||
multipart/form-data|HTML form uploads (RFC 7578); each part has Content-Disposition: form-data; name="...".|ការផ្ទុកឡើងពីទម្រង់ HTML (RFC 7578) ផ្នែកនីមួយៗមាន Content-Disposition: form-data; name="..."។||
Boundary|A string that never appears in the parts, preceded by -- ; the closing boundary ends with -- too.|ខ្សែដែលមិនដែលលេចក្នុងផ្នែក ហើយមាន -- នៅខាងមុខ ហើយ boundary បិទក៏បញ្ចប់ដោយ -- ដែរ។|--boundary42--|
Content-Disposition|inline or attachment, with filename.|inline ឬ attachment ជាមួយ filename។|attachment; filename="a.pdf"|
Content-ID|Identifier used by cid: URLs to embed images in HTML mail.|ឧបករណ៍កំណត់អត្តសញ្ញាណដែលប្រើដោយ URL cid: ដើម្បីបង្កប់រូបភាពក្នុងអ៊ីមែល HTML។|<img src="cid:logo">|
Line endings|MIME and SMTP use CRLF; a lone LF or CR can break signatures or enable smuggling.|MIME និង SMTP ប្រើ CRLF LF ឬ CR តែឯងអាចបំបែកហត្ថលេខា ឬអនុញ្ញាត smuggling។||
Header injection|Never put user input with CR or LF into headers; it lets attackers add headers or recipients.|កុំដាក់ទិន្នន័យអ្នកប្រើមាន CR ឬ LF ក្នុង header វាអនុញ្ញាតឲ្យអ្នកវាយប្រហារបន្ថែម header ឬអ្នកទទួល។||
`),
  ),
];

// ---- Data URI -------------------------------------------------------------------------------------------------------
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>';
export const dataUriSections: Section[] = [
  sec("syntax", "Syntax (RFC 2397)", "វាក្យសម្ពន្ធ (RFC 2397)", [
    e(
      "Form",
      "data:[<mediatype>][;base64],<data> where mediatype is type/subtype plus optional ;parameter=value (such as ;charset=utf-8).",
      "data:[<mediatype>][;base64],<data> ដែល mediatype ជា type/subtype បូក ;parameter=value ស្រេចចិត្ត (ដូច ;charset=utf-8)។",
      "data:text/plain;charset=utf-8,Hello",
      "",
    ),
    e(
      "Default",
      "Without a media type the default is text/plain;charset=US-ASCII.",
      "បើគ្មាន media type លំនាំដើមគឺ text/plain;charset=US-ASCII។",
      "data:,Hello%20World",
      "",
    ),
    e(
      "Plain data",
      "Without ;base64 the data is percent-encoded text.",
      "បើគ្មាន ;base64 ទិន្នន័យជាអត្ថបទ percent-encoded។",
      `data:text/plain;charset=utf-8,${encodeURIComponent("Hello World")}`,
      "",
    ),
    e(
      "Base64",
      "With ;base64 the data is Base64 (33% bigger, any bytes).",
      "ជាមួយ ;base64 ទិន្នន័យជា Base64 (ធំជាង 33% បៃណាមួយ)។",
      `data:text/plain;base64,${b64("Hello")}`,
      "Decodes to Hello",
    ),
    e(
      "Khmer text",
      "Percent-encoded UTF-8 versus Base64 of the same text.",
      "UTF-8 ដែល percent-encode ធៀបនឹង Base64 នៃអត្ថបទដូចគ្នា។",
      `data:text/plain;charset=utf-8,${encodeURIComponent("\u1781\u17d2\u1798\u17c2\u179a")}`,
      `or data:text/plain;base64,${b64("\u1781\u17d2\u1798\u17c2\u179a")}`,
    ),
    e(
      "SVG",
      "SVG is text, so percent-encode only the needed characters (< > # quotes) instead of Base64: usually smaller.",
      "SVG ជាអត្ថបទ ដូច្នេះ percent-encode តែតួអក្សរដែលចាំបាច់ (< > # សញ្ញាសម្រង់) ជំនួស Base64៖ ជាទូទៅតូចជាង។",
      `data:image/svg+xml,${encodeURIComponent(SVG)}`,
      `Base64 form: data:image/svg+xml;base64,${b64(SVG).slice(0, 24)}...`,
    ),
    e(
      "Tiny GIF",
      "The smallest transparent 1x1 GIF as a data URI.",
      "GIF ថ្លា 1x1 តូចបំផុតជា data URI។",
      "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
      "",
    ),
    e(
      "Fragment",
      "A # ends the data and starts a fragment, so encode # as %23 in plain data.",
      "# បញ្ចប់ទិន្នន័យ ហើយចាប់ផ្ដើមបំណែក ដូច្នេះអ៊ិនកូដ # ជា %23 ក្នុងទិន្នន័យធម្មតា។",
      "data:text/plain,a%23b",
      "",
    ),
  ]),
  sec(
    "usage",
    "Use, limits and security",
    "ការប្រើ ដែនកំណត់ និងសុវត្ថិភាព",
    table(`
Good uses|Small inline assets (icons under a few kilobytes), CSS backgrounds, test fixtures, canvas export (toDataURL), embedded images in single-file HTML or email.|ធនធានបង្កប់តូចៗ (រូបតំណាងតូចជាងពីរបីគីឡូបៃ) ផ្ទៃខាងក្រោយ CSS test fixture ការនាំចេញ canvas (toDataURL) រូបភាពបង្កប់ក្នុង HTML ឯកសារតែមួយ ឬអ៊ីមែល។||
Bad uses|Large images or fonts: they are 33% bigger, cannot be cached separately, block parsing and bloat HTML/CSS. Use real files.|រូបភាព ឬពុម្ពអក្សរធំ៖ ពួកវាធំជាង 33% មិនអាច cache ដាច់ដោយឡែក រារាំងការ parse និងធ្វើឲ្យ HTML/CSS ហើម។ ប្រើឯកសារពិត។||
Size limits|Limits depend on the browser and place: address-bar and link lengths are limited (some browsers cap at about 2 MB), while embedding in img/CSS tolerates much more; keep them small.|ដែនកំណត់ពឹងលើកម្មវិធីរុករក និងទីកន្លែង៖ ប្រវែងរបារអាសយដ្ឋាន និងតំណមានកំណត់ (កម្មវិធីរុករកខ្លះកំណត់ប្រហែល 2 MB) ខណៈការបង្កប់ក្នុង img/CSS អត់ធ្មត់ច្រើនជាង រក្សាវាឲ្យតូច។||
Top-level navigation|Modern browsers block navigating the top window to data: URLs (phishing defence); they still work for images, iframes (sandboxed) and downloads from links with download.|កម្មវិធីរុករកទំនើបរារាំងការរុករកបង្អួចកំពូលទៅ data: URL (ការពារ phishing) ពួកវានៅតែដំណើរការសម្រាប់រូបភាព iframe (sandbox) និងការទាញយកពីតំណមាន download។||
Content-Security-Policy|data: must be allowed explicitly (img-src data:); never allow data: in script-src or default-src, it enables script injection.|data: ត្រូវតែអនុញ្ញាតយ៉ាងច្បាស់ (img-src data:) កុំអនុញ្ញាត data: ក្នុង script-src ឬ default-src ព្រោះវាអនុញ្ញាត script injection។||
SVG danger|An SVG data URI used as an image cannot run scripts, but the same SVG opened as a document or inline can; sanitise untrusted SVG.|SVG data URI ដែលប្រើជារូបភាពមិនអាចដំណើរការ script ទេ ប៉ុន្តែ SVG ដូចគ្នាដែលបើកជាឯកសារ ឬ inline អាច សូមសម្អាត SVG ដែលមិនទុកចិត្ត។||
Decoding|Split at the first comma; check for ;base64 at the end of the header; percent-decode or Base64-decode the rest; apply the charset to text.|បំបែកនៅក្បៀសដំបូង ពិនិត្យ ;base64 នៅចុង header ឌីកូដ percent ឬ Base64 ចំណែកដែលនៅសល់ ប្រើ charset លើអត្ថបទ។||
MIME sniffing|Do not trust the declared type for untrusted data: validate the real bytes and avoid rendering unknown types.|កុំជឿប្រភេទដែលប្រកាសសម្រាប់ទិន្នន័យដែលមិនទុកចិត្ត៖ ផ្ទៀងផ្ទាត់បៃពិត ហើយចៀសវាងការបង្ហាញប្រភេទមិនស្គាល់។||
Blob URLs|URL.createObjectURL(blob) gives a short blob: URL without copying the data into the string; prefer it for large generated files.|URL.createObjectURL(blob) ផ្ដល់ blob: URL ខ្លីដោយមិនចម្លងទិន្នន័យចូលក្នុងខ្សែ ចូលចិត្តវាសម្រាប់ឯកសារដែលបង្កើតធំ។||
`),
  ),
];

// ---- JWT ------------------------------------------------------------------------------------------------------------
const JWT_HEADER = '{"alg":"HS256","typ":"JWT"}';
const JWT_PAYLOAD = '{"sub":"1234567890","name":"John Doe","iat":1516239022}';
export const jwtSections: Section[] = [
  sec("structure", "Structure", "រចនាសម្ព័ន្ធ", [
    e(
      "Compact JWS",
      "header.payload.signature: three Base64URL parts separated by dots (RFC 7515, RFC 7519).",
      "header.payload.signature៖ បីផ្នែក Base64URL បំបែកដោយចុច (RFC 7515, RFC 7519)។",
      `${b64u(JWT_HEADER)}.${b64u(JWT_PAYLOAD)}.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c`,
      "Signed with HS256 and the secret your-256-bit-secret",
    ),
    e(
      "Header",
      "JSON with the algorithm and type; encoded as Base64URL.",
      "JSON ជាមួយក្បួនដោះស្រាយ និងប្រភេទ អ៊ិនកូដជា Base64URL។",
      JWT_HEADER,
      b64u(JWT_HEADER),
    ),
    e(
      "Payload",
      "JSON claims; encoded as Base64URL. It is readable by anyone: do not put secrets in it.",
      "claim JSON អ៊ិនកូដជា Base64URL។ អ្នកណាក៏អានបាន៖ កុំដាក់អាថ៌កំបាំងក្នុងវា។",
      JWT_PAYLOAD,
      b64u(JWT_PAYLOAD),
    ),
    e(
      "Signature",
      "Computed over base64url(header) + '.' + base64url(payload) with the key; verifying it proves integrity and origin.",
      "គណនាលើ base64url(header) + '.' + base64url(payload) ជាមួយកូនសោ ការផ្ទៀងផ្ទាត់វាបញ្ជាក់ភាពត្រឹមត្រូវ និងប្រភព។",
      "HMACSHA256(base64url(header) + '.' + base64url(payload), secret)",
      "",
    ),
    e(
      "Base64URL",
      "No +, / or = in any part, so a JWT is safe in URLs, headers and cookies.",
      "គ្មាន + / ឬ = ក្នុងផ្នែកណាមួយ ដូច្នេះ JWT សុវត្ថិភាពក្នុង URL header និង cookie។",
      "",
      "Padding is omitted",
    ),
    e(
      "JWE (compact)",
      "Five parts: protected header, encrypted key, IV, ciphertext, authentication tag (RFC 7516). The payload is encrypted.",
      "ប្រាំផ្នែក៖ protected header, encrypted key, IV, ciphertext, authentication tag (RFC 7516)។ payload ត្រូវបានអ៊ិនគ្រីប។",
      "a.b.c.d.e",
      "Five dot-separated parts",
    ),
    e(
      "Decode is not verify",
      "Decoding only reads the Base64URL; it says nothing about validity. Always verify the signature on the server with the right key and algorithm.",
      "ការឌីកូដគ្រាន់តែអាន Base64URL មិនប្រាប់អ្វីអំពីសុពលភាពទេ។ ផ្ទៀងផ្ទាត់ហត្ថលេខាជានិច្ចនៅលើម៉ាស៊ីនមេជាមួយកូនសោ និងក្បួនត្រឹមត្រូវ។",
      "",
      "",
    ),
  ]),
  sec(
    "claims",
    "Registered claims (RFC 7519 section 4.1)",
    "Claim ដែលបានចុះបញ្ជី (RFC 7519 ផ្នែក 4.1)",
    table(`
iss|Issuer: who created and signed the token.|អ្នកចេញ៖ អ្នកដែលបង្កើត និងចុះហត្ថលេខាលើ token។|"https://auth.example.com"|
sub|Subject: who the token is about (usually a user ID).|ប្រធានបទ៖ អ្នកដែល token និយាយអំពី (ជាទូទៅ ID អ្នកប្រើ)។|"1234567890"|
aud|Audience: who may accept the token; the recipient must check it.|ទស្សនិកជន៖ អ្នកដែលអាចទទួល token អ្នកទទួលត្រូវតែពិនិត្យវា។|"api.example.com"|
exp|Expiration time as seconds since 1970-01-01 UTC (NumericDate); reject tokens at or after it.|ពេលវេលាផុតកំណត់ជាវិនាទីចាប់ពី 1970-01-01 UTC (NumericDate) បដិសេធ token នៅ ឬបន្ទាប់ពីវា។|1516242622|
nbf|Not before: do not accept the token before this time.|មិនមុន៖ កុំទទួល token មុនពេលនេះ។|1516239022|
iat|Issued at: when the token was created.|ចេញនៅ៖ ពេលដែល token ត្រូវបានបង្កើត។|1516239022|
jti|JWT ID: a unique identifier, useful to prevent replay.|JWT ID៖ ឧបករណ៍កំណត់អត្តសញ្ញាណតែមួយគត់ មានប្រយោជន៍ដើម្បីការពារ replay។|"a1b2c3"|
Header: alg|The signature algorithm (required), for example HS256.|ក្បួនដោះស្រាយហត្ថលេខា (ចាំបាច់) ឧទាហរណ៍ HS256។|"HS256"|
Header: typ|Media type of the token, usually JWT; "at+jwt" for OAuth access tokens (RFC 9068).|ប្រភេទមេឌៀនៃ token ជាទូទៅ JWT; "at+jwt" សម្រាប់ OAuth access token (RFC 9068)។|"JWT"|
Header: kid|Key ID: which key to use when the issuer has several.|Key ID៖ កូនសោណាដែលត្រូវប្រើពេលអ្នកចេញមានច្រើន។|"2024-key-1"|
Header: cty|Content type of a nested JWT.|ប្រភេទមាតិកានៃ JWT ដាក់ក្នុងគ្នា។|"JWT"|
Header: jku / jwk / x5u / x5c|Where to find or embed the verification key; never trust a key supplied by the token itself.|កន្លែងរក ឬបង្កប់កូនសោផ្ទៀងផ្ទាត់ កុំទុកចិត្តកូនសោដែលផ្ដល់ដោយ token ខ្លួនឯង។||
Time leeway|Allow a small clock skew (a few seconds to a minute) when checking exp and nbf.|អនុញ្ញាតភាពលំអៀងនាឡិកាតិចតួច (ពីរបីវិនាទីដល់មួយនាទី) ពេលពិនិត្យ exp និង nbf។||
`),
  ),
  sec(
    "algorithms",
    "Algorithms (RFC 7518, RFC 8037)",
    "ក្បួនដោះស្រាយ (RFC 7518, RFC 8037)",
    table(`
HS256 / HS384 / HS512|HMAC with SHA-256, SHA-384 or SHA-512; one shared secret (use at least 256 bits of key).|HMAC ជាមួយ SHA-256, SHA-384 ឬ SHA-512 សម្ងាត់ចែករំលែកមួយ (ប្រើកូនសោយ៉ាងហោចណាស់ 256 ប៊ីត)។|symmetric|
RS256 / RS384 / RS512|RSASSA-PKCS1-v1_5 with SHA-2; private key signs, public key verifies; RSA keys of 2048 bits or more.|RSASSA-PKCS1-v1_5 ជាមួយ SHA-2 កូនសោឯកជនចុះហត្ថលេខា កូនសោសាធារណៈផ្ទៀងផ្ទាត់ កូនសោ RSA 2048 ប៊ីត ឬច្រើនជាង។|asymmetric|
PS256 / PS384 / PS512|RSASSA-PSS with SHA-2; the modern RSA signature.|RSASSA-PSS ជាមួយ SHA-2 ហត្ថលេខា RSA ទំនើប។|asymmetric|
ES256 / ES384 / ES512|ECDSA with P-256, P-384 or P-521 and SHA-256/384/512 (note: ES512 uses curve P-521).|ECDSA ជាមួយ P-256, P-384 ឬ P-521 និង SHA-256/384/512 (ចំណាំ៖ ES512 ប្រើខ្សែកោង P-521)។|asymmetric, small signatures|
EdDSA|Ed25519 or Ed448 signatures (RFC 8037).|ហត្ថលេខា Ed25519 ឬ Ed448 (RFC 8037)។|asymmetric|
none|Unsecured JWT with no signature (RFC 7519 section 6). Reject it unless you explicitly expect it.|JWT គ្មានសុវត្ថិភាពដោយគ្មានហត្ថលេខា (RFC 7519 ផ្នែក 6)។ បដិសេធវាលុះត្រាតែអ្នករំពឹងវាយ៉ាងច្បាស់។|"alg":"none"|Classic attack: attacker strips the signature
RSA-OAEP / A128KW / dir / ECDH-ES|Common JWE key management algorithms (RFC 7518 section 4).|ក្បួនគ្រប់គ្រងកូនសោ JWE ទូទៅ (RFC 7518 ផ្នែក 4)។||
A128GCM / A256GCM / A128CBC-HS256|Common JWE content encryption algorithms (enc).|ក្បួនអ៊ិនគ្រីបមាតិកា JWE ទូទៅ (enc)។||
`),
  ),
  sec(
    "pitfalls",
    "Pitfalls",
    "កំហុសទូទៅ",
    table(`
alg none|Pin the accepted algorithms on the server; never let the token choose.|កំណត់ក្បួនដោះស្រាយដែលទទួលនៅលើម៉ាស៊ីនមេ កុំឲ្យ token ជ្រើសរើស។||
Key confusion|An RS256 public key accepted as an HS256 secret lets attackers forge tokens; bind each key to one algorithm.|កូនសោសាធារណៈ RS256 ដែលទទួលជាសម្ងាត់ HS256 អនុញ្ញាតឲ្យអ្នកវាយប្រហារក្លែង token ភ្ជាប់កូនសោនីមួយៗនឹងក្បួនតែមួយ។||
Secrets in payload|The payload is only Base64URL: no passwords, no personal data you would not show the user.|payload គ្រាន់តែជា Base64URL៖ គ្មានពាក្យសម្ងាត់ គ្មានទិន្នន័យផ្ទាល់ខ្លួនដែលអ្នកមិនបង្ហាញអ្នកប្រើ។||
Weak HMAC secret|Short or guessable HS256 secrets can be brute-forced offline from one token.|សម្ងាត់ HS256 ខ្លី ឬអាចទាយបានអាចត្រូវបាន brute-force ក្រៅបណ្ដាញពី token តែមួយ។||
Check the claims|After the signature, check exp, nbf, iss and aud; a valid signature on an expired or foreign token is still a rejection.|បន្ទាប់ពីហត្ថលេខា ពិនិត្យ exp, nbf, iss និង aud៖ ហត្ថលេខាត្រឹមត្រូវលើ token ផុតកំណត់ ឬបរទេសនៅតែត្រូវបដិសេធ។||
Revocation|JWTs are valid until exp; keep lifetimes short and use refresh tokens or a deny-list when you must revoke.|JWT ត្រឹមត្រូវរហូតដល់ exp រក្សាអាយុកាលខ្លី ហើយប្រើ refresh token ឬបញ្ជីបដិសេធពេលអ្នកត្រូវដកហូត។||
Storage|Storing tokens in localStorage exposes them to XSS; HttpOnly SameSite cookies are safer for browser sessions.|ការរក្សាទុក token ក្នុង localStorage ធ្វើឲ្យវាប្រឈមនឹង XSS cookie HttpOnly SameSite មានសុវត្ថិភាពជាងសម្រាប់ session កម្មវិធីរុករក។||
Size|Every claim makes every request bigger; do not pack large data into a JWT.|claim នីមួយៗធ្វើឲ្យគ្រប់សំណើធំជាង កុំវេចទិន្នន័យធំក្នុង JWT។||
`),
  ),
];

// ---- Compression ----------------------------------------------------------------------------------------------------
export const compressionSections: Section[] = [
  sec(
    "formats",
    "Formats",
    "ទម្រង់",
    table(`
deflate|RFC 1951 raw compressed stream (LZ77 + Huffman), no header or checksum. The base of gzip, zlib, ZIP and PNG.|ស្ទ្រីមបង្ហាប់ឆៅ RFC 1951 (LZ77 + Huffman) គ្មាន header ឬ checksum។ មូលដ្ឋាននៃ gzip, zlib, ZIP និង PNG។|no magic|CompressionStream format "deflate-raw"
zlib|RFC 1950: 2-byte header (78 01, 78 5E, 78 9C or 78 DA) + deflate data + Adler-32 checksum.|RFC 1950៖ header 2 បៃ (78 01, 78 5E, 78 9C ឬ 78 DA) + ទិន្នន័យ deflate + checksum Adler-32។|78 9C|HTTP "Content-Encoding: deflate" actually means zlib; CompressionStream format "deflate"
gzip|RFC 1952: 10-byte header, deflate data, CRC-32 and size trailer; the web and Unix standard.|RFC 1952៖ header 10 បៃ ទិន្នន័យ deflate CRC-32 និងកន្ទុយទំហំ ស្តង់ដារវ៉ិប និង Unix។|1F 8B 08|Supported everywhere; CompressionStream "gzip"
Brotli|RFC 7932: LZ77 + Huffman + context modelling + a built-in static dictionary of about 120 KB tuned for web text; 5-25% smaller than gzip on HTML, CSS and JS.|RFC 7932៖ LZ77 + Huffman + context modelling + វចនានុក្រមថេរក្នុងប្រហែល 120 KB សម្រាប់អត្ថបទវ៉ិប តូចជាង gzip 5-25% លើ HTML, CSS និង JS។|no magic|Content-Encoding: br (HTTPS only in browsers)
Zstandard|RFC 8878: very fast, good ratios, optional trained dictionaries, levels -7 to 22.|RFC 8878៖ លឿនខ្លាំង សមាមាត្រល្អ វចនានុក្រមហ្វឹកហាត់ស្រេចចិត្ត កម្រិត -7 ដល់ 22។|28 B5 2F FD|Content-Encoding: zstd in recent Chrome and Firefox
LZ4|Extremely fast, modest ratio; frame format magic 04 22 4D 18. For databases, logs and RPC.|លឿនបំផុត សមាមាត្រមធ្យម magic នៃទម្រង់ frame 04 22 4D 18។ សម្រាប់មូលដ្ឋានទិន្នន័យ log និង RPC។|04 22 4D 18|
LZMA / XZ|Best ratios, slow to compress, fast to decompress; xz container.|សមាមាត្រល្អបំផុត បង្ហាប់យឺត ពន្លាលឿន container xz។|FD 37 7A 58 5A 00|Legacy .lzma starts with 5D 00 00
bzip2|Burrows-Wheeler transform; better than gzip on text but slow; "BZh" header.|Burrows-Wheeler transform ល្អជាង gzip លើអត្ថបទ ប៉ុន្តែយឺត header "BZh"។|42 5A 68|
Snappy|Very fast, low ratio (Google). The raw format has no magic; the framing format starts ff 06 00 00 73 4e 61 50 70 59 ("sNaPpY").|លឿនខ្លាំង សមាមាត្រទាប (Google)។ ទម្រង់ឆៅគ្មាន magic ទម្រង់ framing ចាប់ផ្ដើម ff 06 00 00 73 4e 61 50 70 59 ("sNaPpY")។|ff 06 00 00 73 4e 61 50 70 59|
ZIP|Archive of many files, each usually deflated, with a central directory.|បណ្ណសារនៃឯកសារច្រើន ឯកសារនីមួយៗតែងត្រូវបាន deflate ជាមួយថតកណ្ដាល។|50 4B 03 04|
7z|7-Zip archive, usually LZMA/LZMA2.|បណ្ណសារ 7-Zip ជាទូទៅ LZMA/LZMA2។|37 7A BC AF 27 1C|
`),
  ),
  sec(
    "web",
    "Compression on the web platform",
    "ការបង្ហាប់លើវេទិកាវ៉ិប",
    table(`
CompressionStream|new CompressionStream() with "gzip", "deflate" or "deflate-raw" and DecompressionStream work in current browsers; Brotli and Zstandard are not available through them in most browsers, so use a library.|new CompressionStream() ជាមួយ "gzip", "deflate" ឬ "deflate-raw" និង DecompressionStream ដំណើរការក្នុងកម្មវិធីរុករកបច្ចុប្បន្ន ចំណែក Brotli និង Zstandard មិនមានតាមវាក្នុងកម្មវិធីរុករកភាគច្រើន ដូច្នេះប្រើបណ្ណាល័យ។||
Content-Encoding|The server chooses from the client's Accept-Encoding (gzip, deflate, br, zstd); the browser decompresses transparently.|ម៉ាស៊ីនមេជ្រើសពី Accept-Encoding របស់ម៉ាស៊ីនភ្ញៀវ (gzip, deflate, br, zstd) កម្មវិធីរុករកពន្លាដោយស្វ័យប្រវត្តិ។||
Content-Encoding vs Transfer-Encoding|Content-Encoding is a property of the representation (the file); Transfer-Encoding (chunked) applies to one hop.|Content-Encoding ជាលក្ខណៈនៃតំណាង (ឯកសារ) ហើយ Transfer-Encoding (chunked) អនុវត្តលើមួយ hop។||
Level trade-off|Higher level = smaller output but slower and more memory; for on-the-fly compression use moderate levels (gzip 6, Brotli 4-5, zstd 3).|កម្រិតខ្ពស់ = លទ្ធផលតូចជាង ប៉ុន្តែយឺតជាង និងប្រើអង្គចងចាំច្រើន សម្រាប់ការបង្ហាប់ភ្លាមៗប្រើកម្រិតមធ្យម (gzip 6, Brotli 4-5, zstd 3)។||
Pre-compression|Compress static files once at build time at the maximum level (Brotli 11) and serve the .br file.|បង្ហាប់ឯកសារស្ថិតិម្ដងពេល build នៅកម្រិតអតិបរមា (Brotli 11) ហើយបម្រើឯកសារ .br។||
Already compressed|JPEG, PNG, MP4, ZIP and encrypted data barely shrink; compressing them wastes CPU.|JPEG, PNG, MP4, ZIP និងទិន្នន័យអ៊ិនគ្រីបស្ទើរតែមិនតូចទេ ការបង្ហាប់វាខ្ជះខ្ជាយ CPU។||
Order|Compress first, then encrypt, then encode (Base64): encrypted or encoded data does not compress.|បង្ហាប់មុន បន្ទាប់មកអ៊ិនគ្រីប បន្ទាប់មកអ៊ិនកូដ (Base64)៖ ទិន្នន័យអ៊ិនគ្រីប ឬអ៊ិនកូដមិនអាចបង្ហាប់បានទេ។||
Base64 of gzip|gzip then Base64 makes data about 33% larger than the gzip alone but can still be smaller than the original text.|gzip បន្ទាប់មក Base64 ធ្វើឲ្យទិន្នន័យធំជាង gzip តែម្នាក់ឯងប្រហែល 33% ប៉ុន្តែអាចនៅតែតូចជាងអត្ថបទដើម។||
Compression bombs|A tiny file can expand to gigabytes (zip bombs, gzip of zeros reaches about 1000:1). Always cap output size and ratio, and stream.|ឯកសារតូចអាចពង្រីកដល់ជីហ្គាបៃ (zip bomb gzip នៃសូន្យឈានដល់ប្រហែល 1000:1)។ កំណត់ទំហំលទ្ធផល និងសមាមាត្រជានិច្ច ហើយប្រើស្ទ្រីម។||
Side channels|Compressing secrets together with attacker-controlled text leaks them (CRIME, BREACH); do not compress secrets with user input in one response.|ការបង្ហាប់សម្ងាត់ជាមួយអត្ថបទដែលអ្នកវាយប្រហារគ្រប់គ្រងធ្វើឲ្យលេចធ្លាយ (CRIME, BREACH) កុំបង្ហាប់សម្ងាត់ជាមួយទិន្នន័យអ្នកប្រើក្នុង response តែមួយ។||
Detecting|Read the first bytes (magic numbers above); raw deflate and Brotli have no magic and need the declared format.|អានបៃដំបូង (magic number ខាងលើ) deflate ឆៅ និង Brotli គ្មាន magic ហើយត្រូវការទម្រង់ដែលបានប្រកាស។||
`),
  ),
];

// ---- Security -------------------------------------------------------------------------------------------------------
export const securitySections: Section[] = [
  sec(
    "output",
    "Output encoding per context",
    "ការអ៊ិនកូដលទ្ធផលតាមបរិបទ",
    table(`
HTML text|Escape & < > (and quotes) as entities; use textContent instead of innerHTML.|escape & < > (និងសញ្ញាសម្រង់) ជា entity ប្រើ textContent ជំនួស innerHTML។|&lt;script&gt;|
HTML attribute|Always quote attributes and escape the quote character, & and <; never put untrusted data in event handler attributes (onclick) or style.|ដាក់សញ្ញាសម្រង់ attribute ជានិច្ច ហើយ escape សញ្ញាសម្រង់ & និង <; កុំដាក់ទិន្នន័យមិនទុកចិត្តក្នុង attribute event handler (onclick) ឬ style។||
JavaScript|Do not build code from strings; if data must enter a script, use JSON.stringify and escape < as \\u003c so </script> cannot close the tag.|កុំសាងសង់កូដពីខ្សែ បើទិន្នន័យត្រូវចូល script ប្រើ JSON.stringify ហើយ escape < ជា \\u003c ដើម្បីកុំឲ្យ </script> បិទស្លាក។||
URL component|encodeURIComponent for each value; validate the scheme (allow http, https, mailto only) to stop javascript: URLs.|encodeURIComponent សម្រាប់តម្លៃនីមួយៗ ផ្ទៀងផ្ទាត់ scheme (អនុញ្ញាត http https mailto ប៉ុណ្ណោះ) ដើម្បីបញ្ឈប់ URL javascript:។||
CSS|Escape with \\HH hex escapes; never put untrusted data in selectors or url() unquoted.|escape ដោយ \\HH hex escape កុំដាក់ទិន្នន័យមិនទុកចិត្តក្នុង selector ឬ url() ដែលគ្មានសញ្ញាសម្រង់។||
SQL|Use parameterised queries; escaping is a last resort and is dialect specific.|ប្រើ query មានប៉ារ៉ាម៉ែត្រ ការ escape ជាជម្រើសចុងក្រោយ ហើយអាស្រ័យលើ dialect។||
Shell|Avoid the shell: pass an argument array to exec; if unavoidable, quote with the shell's own rules and never concatenate input.|ចៀសវាងសែល៖ ផ្ញើអារេអាគុយម៉ង់ទៅ exec បើមិនអាចចៀសបាន ដាក់សញ្ញាសម្រង់តាមច្បាប់សែលខ្លួនឯង និងកុំភ្ជាប់ទិន្នន័យចូល។||
JSON|Serialise with the library, never with string concatenation; escape U+2028/U+2029 when embedding in older JavaScript.|serialise ដោយបណ្ណាល័យ មិនមែនដោយការភ្ជាប់ខ្សែទេ escape U+2028/U+2029 ពេលបង្កប់ក្នុង JavaScript ចាស់។||
XML|Escape & < >, use a real XML writer, and disable DTD and external entities when parsing.|escape & < > ប្រើ XML writer ពិត ហើយបិទ DTD និង entity ខាងក្រៅពេល parse។||
Log lines|Strip or escape CR and LF in user input to prevent log forging; escape ANSI escape codes.|លុប ឬ escape CR និង LF ក្នុងទិន្នន័យអ្នកប្រើដើម្បីការពារការក្លែង log escape កូដ ANSI។||
CSV cells|Prefix cells that start with = + - @ with a single quote to prevent formula injection in spreadsheets.|ដាក់ prefix សញ្ញាសម្រង់ទោលលើក្រឡាដែលចាប់ផ្ដើមដោយ = + - @ ដើម្បីការពារ formula injection ក្នុងសៀវភៅបញ្ជី។||
HTTP headers|Reject CR/LF in any value that reaches a header (response splitting, email header injection).|បដិសេធ CR/LF ក្នុងតម្លៃណាដែលទៅដល់ header (response splitting, email header injection)។||
`),
  ),
  sec(
    "decoding",
    "Decoding and canonicalisation",
    "ការឌីកូដ និងការធ្វើឲ្យស្តង់ដារ",
    table(`
Decode once|Decode exactly once, then validate the decoded value; decoding after validation (or twice) lets %252e%252e%252f bypass checks.|ឌីកូដតែម្ដង បន្ទាប់មកផ្ទៀងផ្ទាត់តម្លៃដែលបានឌីកូដ ការឌីកូដបន្ទាប់ពីការផ្ទៀងផ្ទាត់ (ឬពីរដង) អនុញ្ញាតឲ្យ %252e%252e%252f ជៀសការត្រួតពិនិត្យ។|%252e%252e%252f|
Canonicalise first|Order: decode, normalise (Unicode NFC/NFKC, path, case), validate, then use. Validate the form you will actually use.|លំដាប់៖ ឌីកូដ ធ្វើឲ្យធម្មតា (Unicode NFC/NFKC path អក្សរធំតូច) ផ្ទៀងផ្ទាត់ រួចប្រើ។ ផ្ទៀងផ្ទាត់ទម្រង់ដែលអ្នកនឹងប្រើពិតប្រាកដ។||
Path traversal|../ appears as %2e%2e%2f, %2e%2e/, ..%2f, double-encoded %252e and as overlong UTF-8 (%c0%ae); resolve the path and compare against the allowed root.|../ លេចជា %2e%2e%2f, %2e%2e/, ..%2f, %252e ដែលអ៊ិនកូដពីរដង និង UTF-8 overlong (%c0%ae) ដោះស្រាយផ្លូវ ហើយប្រៀបធៀបនឹងឫសដែលអនុញ្ញាត។||
Null bytes|%00 or \\0 can truncate strings in C-based layers (file.php%00.png); reject NUL in file names and identifiers.|%00 ឬ \\0 អាចកាត់ខ្សែក្នុងស្រទាប់ផ្អែកលើ C (file.php%00.png) បដិសេធ NUL ក្នុងឈ្មោះឯកសារ និងអត្តសញ្ញាណ។||
Overlong UTF-8|C0 AE for '.' is not valid UTF-8; strict decoders reject it, lenient ones create bypasses.|C0 AE សម្រាប់ '.' មិនមែន UTF-8 ត្រឹមត្រូវ decoder តឹងរឹងបដិសេធ ហើយ decoder ទន់ភ្លន់បង្កើតការជៀស។||
Invalid UTF-8|Fail closed on invalid input instead of replacing silently with U+FFFD in security checks.|បរាជ័យដោយបិទលើទិន្នន័យមិនត្រឹមត្រូវ ជំនួសឲ្យការជំនួសដោយស្ងាត់ជាមួយ U+FFFD ក្នុងការត្រួតពិនិត្យសុវត្ថិភាព។||
Charset declaration|Always send charset=utf-8 and X-Content-Type-Options: nosniff; undeclared charsets enabled UTF-7 XSS in old browsers.|ផ្ញើ charset=utf-8 និង X-Content-Type-Options: nosniff ជានិច្ច charset ដែលមិនបានប្រកាសបានអនុញ្ញាត UTF-7 XSS ក្នុងកម្មវិធីរុករកចាស់។||
Open redirects|Check redirect targets after decoding and parsing: //evil.com, /\\evil.com, %2f%2fevil.com and https:%2f%2f variants; allow-list hosts.|ពិនិត្យគោលដៅ redirect បន្ទាប់ពីឌីកូដ និង parse៖ //evil.com, /\\evil.com, %2f%2fevil.com និង https:%2f%2f ដោយ allow-list host។||
Base64 is not protection|Base64, hex and percent-encoding are reversible by anyone; they hide nothing from users or attackers.|Base64 hex និង percent-encoding អាចបញ្ច្រាសដោយអ្នកណាក៏បាន ពួកវាមិនលាក់អ្វីពីអ្នកប្រើ ឬអ្នកវាយប្រហារទេ។||
Do not roll your own|Use vetted libraries for encoding, HTML sanitising (DOMPurify) and URL parsing; ad-hoc regexes miss edge cases.|ប្រើបណ្ណាល័យដែលបានត្រួតពិនិត្យសម្រាប់ការអ៊ិនកូដ ការសម្អាត HTML (DOMPurify) និងការ parse URL regex ប្រើតែម្ដងខកខានករណីពិសេស។||
`),
  ),
  sec(
    "unicode",
    "Unicode attacks",
    "ការវាយប្រហារតាម Unicode",
    table(`
Homoglyphs|Cyrillic а (U+0430) looks like Latin a (U+0061); this enables spoofed domains, user names and code identifiers.|ស៊ីរីលីក а (U+0430) មើលទៅដូចឡាតាំង a (U+0061) វាអនុញ្ញាតឲ្យមានដែន ឈ្មោះអ្នកប្រើ និងអត្តសញ្ញាណកូដក្លែងក្លាយ។|paypal vs раураl|Use the confusable detector; restrict scripts per identifier
IDN spoofing|Display Punycode (xn--) when a label mixes scripts; browsers apply such rules, applications often do not.|បង្ហាញ Punycode (xn--) ពេល label លាយអក្សរ កម្មវិធីរុករកអនុវត្តច្បាប់ដូច្នេះ កម្មវិធីតែងមិនធ្វើទេ។||
Bidi overrides|U+202E RIGHT-TO-LEFT OVERRIDE and the isolates reorder displayed text: filename spoofing (gpj.exe shown as exe.jpg) and Trojan Source in code (CVE-2021-42574).|U+202E RIGHT-TO-LEFT OVERRIDE និង isolate តម្រៀបអត្ថបទបង្ហាញឡើងវិញ៖ ការក្លែងឈ្មោះឯកសារ (gpj.exe បង្ហាញជា exe.jpg) និង Trojan Source ក្នុងកូដ (CVE-2021-42574)។||Strip or flag bidi controls in identifiers, file names and source code
Zero-width characters|ZWSP, ZWNJ, ZWJ, WJ and BOM make two strings look equal while comparing different, and can hide text or fingerprint users.|ZWSP, ZWNJ, ZWJ, WJ និង BOM ធ្វើឲ្យខ្សែពីរមើលទៅស្មើគ្នាខណៈប្រៀបធៀបខុសគ្នា ហើយអាចលាក់អត្ថបទ ឬចុះស្នាមម្រាមដៃអ្នកប្រើ។||Khmer and Indic text legitimately uses ZWSP/ZWNJ/ZWJ
Normalisation|NFKC folds forms (ﬁ -> fi, full-width < -> <): a WAF that checks before normalisation can be bypassed; normalise first (NFKC for identifiers) then check.|NFKC បត់ទម្រង់ (ﬁ -> fi, < ទទឹងពេញ -> <)៖ WAF ដែលពិនិត្យមុនធ្វើឲ្យធម្មតាអាចត្រូវជៀស ធ្វើឲ្យធម្មតាមុន (NFKC សម្រាប់អត្តសញ្ញាណ) បន្ទាប់មកពិនិត្យ។||
Case mapping|Case-insensitive checks break on special mappings (ß -> SS, Turkish İ and ı, Kelvin sign K -> k); compare after case folding with NFKC.|ការពិនិត្យមិនប្រកាន់អក្សរធំតូចខូចលើការផ្គូផ្គងពិសេស (ß -> SS ទួរគី İ និង ı សញ្ញា Kelvin K -> k) ប្រៀបធៀបបន្ទាប់ពី case folding ជាមួយ NFKC។||
Length limits|Truncating by UTF-16 units or bytes can cut a character or surrogate pair in half; truncate on grapheme boundaries and re-validate.|ការកាត់តាមឯកតា UTF-16 ឬបៃអាចកាត់តួអក្សរ ឬគូ surrogate ពាក់កណ្ដាល កាត់នៅព្រំដែន grapheme ហើយផ្ទៀងផ្ទាត់ម្ដងទៀត។||
Visual equivalence|Combining marks and different code point sequences can render identically (é as one or two code points); compare normalised forms.|សញ្ញាបន្សំ និងលំដាប់ code point ផ្សេងគ្នាអាចបង្ហាញដូចគ្នា (é ជាមួយ ឬពីរ code point) ប្រៀបធៀបទម្រង់ដែលធ្វើឲ្យធម្មតា។||
Replacement character|U+FFFD in stored data means information was lost; never use it to repair identifiers or keys.|U+FFFD ក្នុងទិន្នន័យដែលរក្សាទុកមានន័យថាព័ត៌មានបាត់ កុំប្រើវាជួសជុលអត្តសញ្ញាណ ឬកូនសោ។||
`),
  ),
  sec(
    "resources",
    "Resource limits",
    "ដែនកំណត់ធនធាន",
    table(`
Size limits|Cap input size, output size and decoding depth before decoding anything (Base64 of 1 GB becomes 750 MB in memory).|កំណត់ទំហំទិន្នន័យចូល ទំហំលទ្ធផល និងជម្រៅឌីកូដមុនឌីកូដអ្វីមួយ (Base64 1 GB ក្លាយជា 750 MB ក្នុងអង្គចងចាំ)។||
Decompression bombs|Limit both absolute output and compression ratio; stream and abort early (zip bombs, gzip of zeros, nested archives).|កំណត់ទាំងលទ្ធផលដាច់ខាត និងសមាមាត្របង្ហាប់ ស្ទ្រីម ហើយបោះបង់ឲ្យឆាប់ (zip bomb gzip នៃសូន្យ បណ្ណសារដាក់ក្នុងគ្នា)។||
Billion laughs|Nested XML entities expand exponentially; disable DTDs or limit entity expansion.|entity XML ដាក់ក្នុងគ្នាពង្រីកជាស្វ័យគុណ បិទ DTD ឬកំណត់ការពង្រីក entity។||
Layered encodings|Attackers nest encodings (Base64 inside percent inside HTML) to dodge filters; decode a fixed small number of layers, then reject.|អ្នកវាយប្រហារដាក់ការអ៊ិនកូដក្នុងគ្នា (Base64 ក្នុង percent ក្នុង HTML) ដើម្បីជៀសតម្រង ឌីកូដចំនួនស្រទាប់តូចមានកំណត់ រួចបដិសេធ។||
Regex cost|Nested quantifiers on untrusted text cause catastrophic backtracking (ReDoS); use bounded patterns or linear-time engines.|ក្វានទីហ្វាយអ៊ែដាក់ក្នុងគ្នាលើអត្ថបទមិនទុកចិត្តបណ្ដាលឲ្យ backtracking មហន្តរាយ (ReDoS) ប្រើលំនាំមានព្រំដែន ឬម៉ាស៊ីនពេលវេលាលីនេអ៊ែ។||
Secrets|Never put tokens, passwords or keys in URLs (they land in logs, history and referrers); decode secrets only in memory and never log them.|កុំដាក់ token ពាក្យសម្ងាត់ ឬកូនសោក្នុង URL (ពួកវាចូល log ប្រវត្តិ និង referrer) ឌីកូដអាថ៌កំបាំងតែក្នុងអង្គចងចាំ ហើយកុំកត់ត្រាវា។||
Client-side tools|Tools that run in your browser tab (like this one) never upload your data, but still treat pasted content as untrusted: do not execute or render decoded results.|ឧបករណ៍ដែលដំណើរការក្នុងផ្ទាំងកម្មវិធីរុករករបស់អ្នក (ដូចឧបករណ៍នេះ) មិនផ្ទុកទិន្នន័យឡើងទេ ប៉ុន្តែនៅតែចាត់មាតិកាដែលបិទភ្ជាប់ជាមិនទុកចិត្ត៖ កុំប្រតិបត្តិ ឬបង្ហាញលទ្ធផលដែលបានឌីកូដ។||
`),
  ),
];
