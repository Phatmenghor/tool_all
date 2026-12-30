/* Round-trip tester, compatibility checker and the deterministic encoding error troubleshooter. */
import { BASE_NAMES } from "../core/base-codecs";
import { equalBytes, utf8 } from "../core/bytes";
import { fail, pick, type Pair } from "../core/errors";
import { num, str, textTool, type EncTool } from "../core/spec";
import { CHARSETS, charBytes, encodeLegacy, findCharset } from "./analysis-charsets";
import { STEPS, round } from "./analysis-lib";
import { classify } from "./analysis-text";

const D = (en: string, kh: string): Pair => [en, kh];
const hexCp = (c: number): string => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`;
const ui = { outputLanguage: "json" as const };

// ---- round-trip ----------------------------------------------------------------------------------------------------
const utf16 = (be: boolean) => ({
  enc: (b: Uint8Array): Uint8Array => {
    const s = new TextDecoder("utf-8", { fatal: true }).decode(b);
    const out = new Uint8Array(s.length * 2);
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      out[2 * i + (be ? 0 : 1)] = c >> 8;
      out[2 * i + (be ? 1 : 0)] = c & 255;
    }
    return out;
  },
  dec: (b: Uint8Array): Uint8Array => utf8(new TextDecoder(be ? "utf-16be" : "utf-16le", { fatal: true }).decode(b)),
});
const utf32le = {
  enc: (b: Uint8Array): Uint8Array => {
    const cps = Array.from(new TextDecoder("utf-8", { fatal: true }).decode(b), (c) => c.codePointAt(0)!);
    const out = new Uint8Array(cps.length * 4);
    cps.forEach((c, i) => new DataView(out.buffer).setUint32(i * 4, c, true));
    return out;
  },
  dec: (b: Uint8Array): Uint8Array => {
    if (b.length % 4) throw new Error("length is not a multiple of 4");
    const v = new DataView(b.buffer, b.byteOffset, b.length);
    const cps: number[] = [];
    for (let i = 0; i < b.length; i += 4) cps.push(v.getUint32(i, true));
    return utf8(String.fromCodePoint(...cps));
  },
};
const CODECS: Record<string, { enc: (b: Uint8Array) => Uint8Array; dec: (b: Uint8Array) => Uint8Array }> = {
  ...Object.fromEntries([...BASE_NAMES, "hex", "percent", "html-entities", "unicode-escape", "utf16le"].map((n) => [n, STEPS[n]])),
  utf16be: utf16(true),
  utf32le,
};
const CODEC_IDS = Object.keys(CODECS);

// ---- compatibility -------------------------------------------------------------------------------------------------
const WIN_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

function contexts(text: string): Record<string, unknown>[] {
  const cps = Array.from(text, (c) => c.codePointAt(0)!);
  const count = (f: (c: number) => boolean) => cps.filter(f).length;
  const rows: Record<string, unknown>[] = [];
  const rawUrl = count(
    (c) => !((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || "-._~".includes(String.fromCharCode(c))),
  );
  rows.push({
    context: "URL component (unreserved only)",
    compatible: rawUrl === 0,
    issues: rawUrl,
    note: pick(D(`${rawUrl} character(s) must be percent-encoded.`, `តួអក្សរ ${rawUrl} ត្រូវតែ percent-encode។`)),
  });
  const lone = count((c) => c >= 0xd800 && c <= 0xdfff);
  const jsonCtl = count((c) => c < 32 || c === 0x22 || c === 0x5c);
  rows.push({
    context: "JSON string",
    compatible: lone === 0,
    issues: lone,
    note: pick(
      lone
        ? D("Lone surrogates are not valid in I-JSON / UTF-8.", "surrogate ដាច់តែឯងមិនត្រឹមត្រូវក្នុង I-JSON / UTF-8 ទេ។")
        : D(
            `Valid; ${jsonCtl} character(s) (controls, quote, backslash) need escaping.`,
            `ត្រឹមត្រូវ៖ តួអក្សរ ${jsonCtl} (control, សញ្ញាសម្រង់, backslash) ត្រូវ escape។`,
          ),
    ),
  });
  const xmlBad = count((c) => (c < 32 && c !== 9 && c !== 10 && c !== 13) || (c >= 0xd800 && c <= 0xdfff) || c === 0xfffe || c === 0xffff);
  rows.push({
    context: "XML 1.0 text",
    compatible: xmlBad === 0,
    issues: xmlBad,
    note: pick(
      xmlBad
        ? D(
            "Contains characters outside the XML 1.0 Char production (most control codes, lone surrogates, U+FFFE/FFFF).",
            "មានតួអក្សរក្រៅ Char production របស់ XML 1.0 (កូដ control ភាគច្រើន surrogate ដាច់ U+FFFE/FFFF)។",
          )
        : D("Every character is legal in XML 1.0.", "តួអក្សរទាំងអស់ត្រឹមត្រូវក្នុង XML 1.0។"),
    ),
  });
  const htmlEsc = count((c) => "&<>\"'".includes(String.fromCharCode(c)));
  const htmlNul = count((c) => c === 0);
  rows.push({
    context: "HTML text",
    compatible: htmlNul === 0,
    issues: htmlNul,
    note: pick(
      D(
        `${htmlEsc} character(s) (& < > " ') must be escaped${htmlNul ? "; NUL characters are replaced by U+FFFD" : ""}.`,
        `តួអក្សរ ${htmlEsc} (& < > " ') ត្រូវ escape${htmlNul ? " ហើយ NUL ត្រូវបានជំនួសដោយ U+FFFD" : ""}។`,
      ),
    ),
  });
  const nameBad = count((c) => c < 32 || '<>:"/\\|?*'.includes(String.fromCharCode(c)));
  const reasons: string[] = [];
  if (nameBad) reasons.push('reserved or control characters < > : " / \\ | ? *');
  if (WIN_RESERVED.test(text.trim())) reasons.push("reserved Windows device name");
  if (/[. ]$/.test(text)) reasons.push("trailing dot or space");
  if (utf8(text).length > 255) reasons.push("longer than 255 UTF-8 bytes");
  rows.push({
    context: "File name (Windows, macOS, Linux)",
    compatible: reasons.length === 0 && text !== "",
    issues: reasons.length,
    note: reasons.length ? reasons.join("; ") : pick(D("Safe on common file systems.", "សុវត្ថិភាពលើប្រព័ន្ធឯកសារទូទៅ។")),
  });
  const nonAscii = count((c) => c > 127);
  rows.push({
    context: "Email header (plain)",
    compatible: nonAscii === 0,
    issues: nonAscii,
    note: pick(
      nonAscii
        ? D("Non-ASCII needs RFC 2047 encoded-words or SMTPUTF8.", "មិនមែន ASCII ត្រូវការ encoded-word RFC 2047 ឬ SMTPUTF8។")
        : D("Plain ASCII.", "ASCII ធម្មតា។"),
    ),
  });
  return rows;
}

// ---- troubleshooter ------------------------------------------------------------------------------------------------
interface Diagnosis {
  id: string;
  likelihood: number;
  cause: string;
  evidence: string;
  fixSteps: string[];
}

const BASE_SOURCES = ["windows-1252", "iso-8859-1", "windows-1251"] as const;

/** Reverses UTF-8 text that was decoded as a single-byte charset (mojibake): returns the repaired text and the charset used. */
export function repairMojibake(text: string): { text: string; charset: string; passes: number } | null {
  let cur = text;
  let used = "";
  let passes = 0;
  for (; passes < 3; passes++) {
    let next: string | null = null;
    for (const id of BASE_SOURCES) {
      const cs = findCharset(id)!;
      const b =
        cs.id === "iso-8859-1"
          ? Array.from(cur).every((c) => c.codePointAt(0)! < 256)
            ? Uint8Array.from(Array.from(cur, (c) => c.codePointAt(0)!))
            : null
          : encodeLegacy(cs, cur);
      if (!b || b.every((x) => x < 128)) continue;
      try {
        const t = new TextDecoder("utf-8", { fatal: true }).decode(b);
        if (t !== cur) {
          next = t;
          used = used || id;
          break;
        }
      } catch {
        /* try the next source charset */
      }
    }
    if (next === null) break;
    cur = next;
  }
  return passes ? { text: cur, charset: used, passes } : null;
}

function diagnose(text: string, symptom: string): Diagnosis[] {
  const out: Diagnosis[] = [];
  const add = (id: string, likelihood: number, cause: Pair, evidence: string, fixes: Pair[]) =>
    out.push({ id, likelihood: round(likelihood, 2), cause: pick(cause), evidence, fixSteps: fixes.map(pick) });
  const sample = (re: RegExp) => (text.match(re) ?? []).slice(0, 4).join(" ");
  const repaired = repairMojibake(text);
  if (repaired) {
    add(
      repaired.passes > 1 ? "double-encoded" : "mojibake",
      repaired.passes > 1 ? 0.88 : 0.92,
      repaired.passes > 1
        ? D(
            "Text was UTF-8 encoded and wrongly decoded as a single-byte charset more than once (double or triple encoding).",
            "អត្ថបទត្រូវបានអ៊ិនកូដ UTF-8 ហើយឌីកូដខុសជា charset មួយបៃច្រើនដង (អ៊ិនកូដពីរ ឬបីដង)។",
          )
        : D(
            `UTF-8 text was decoded as ${repaired.charset} (classic mojibake).`,
            `អត្ថបទ UTF-8 ត្រូវបានឌីកូដជា ${repaired.charset} (mojibake បុរាណ)។`,
          ),
      `${sample(/[\u00c2\u00c3\u00e2\u00d0\u00d1\u0420\u0421][^\s]?/g)} -> ${repaired.text.slice(0, 60)}`,
      [
        D(`Re-decode the original bytes as UTF-8 instead of ${repaired.charset}.`, `ឌីកូដបៃដើមជា UTF-8 ជំនួស ${repaired.charset}។`),
        D(
          'Fix the charset at the source: HTTP Content-Type charset, <meta charset="utf-8">, database or file encoding.',
          'កែ charset នៅប្រភព៖ charset ក្នុង Content-Type, <meta charset="utf-8">, ការអ៊ិនកូដមូលដ្ឋានទិន្នន័យ ឬឯកសារ។',
        ),
        D("Use the Mojibake Repair Tool for a one-off fix.", "ប្រើឧបករណ៍ជួសជុល Mojibake សម្រាប់ការកែម្ដងតែមួយ។"),
      ],
    );
  } else if (/\u00c3[\u0080-\u00bf]|\u00e2\u20ac|\u00c2[\u00a0-\u00bf]/.test(text)) {
    add(
      "mojibake-partial",
      0.55,
      D(
        "Looks like UTF-8 read as Latin-1/Windows-1252, but some bytes are missing so it cannot be reversed automatically.",
        "មើលទៅដូចជា UTF-8 អានជា Latin-1/Windows-1252 ប៉ុន្តែបាត់បៃខ្លះ ដូច្នេះមិនអាចបញ្ច្រាសដោយស្វ័យប្រវត្តិទេ។",
      ),
      sample(/[\u00c2\u00c3\u00e2][^\s]{0,2}/g),
      [D("Find the original file or response and decode it as UTF-8.", "រកឯកសារ ឬ response ដើម ហើយឌីកូដជា UTF-8។")],
    );
  }
  if (/\ufffd/.test(text)) {
    const end = /\ufffd$/.test(text.trimEnd());
    add(
      end ? "truncated-utf8" : "replacement-char",
      end ? 0.8 : 0.75,
      end
        ? D(
            "The text ends with U+FFFD: a UTF-8 sequence was cut in the middle (truncated read or byte-limit cut).",
            "អត្ថបទបញ្ចប់ដោយ U+FFFD៖ លំដាប់ UTF-8 ត្រូវបានកាត់ពាក់កណ្ដាល (អានមិនគ្រប់ ឬកាត់តាមដែនកំណត់បៃ)។",
          )
        : D(
            "U+FFFD replacement characters mean the bytes were not valid in the charset used to decode; the original data is already lost.",
            "តួអក្សរជំនួស U+FFFD មានន័យថាបៃមិនត្រឹមត្រូវក្នុង charset ដែលប្រើឌីកូដ ទិន្នន័យដើមបាត់ហើយ។",
          ),
      `${(text.match(/\ufffd/g) ?? []).length} x U+FFFD`,
      [
        D(
          "Go back to the original bytes and decode with the right charset; U+FFFD cannot be turned back.",
          "ត្រឡប់ទៅបៃដើម ហើយឌីកូដដោយ charset ត្រឹមត្រូវ U+FFFD មិនអាចប្ដូរត្រឡប់វិញបានទេ។",
        ),
        D("When cutting by byte length, cut at a character boundary.", "ពេលកាត់តាមប្រវែងបៃ សូមកាត់នៅព្រំដែនតួអក្សរ។"),
      ],
    );
  }
  if (/\u0000/.test(text) && /^(?:[^\u0000]\u0000){2,}/.test(text))
    add(
      "utf16-as-8bit",
      0.85,
      D(
        "NUL bytes between letters: UTF-16LE text was read as a single-byte or UTF-8 stream.",
        "បៃ NUL រវាងអក្សរ៖ អត្ថបទ UTF-16LE ត្រូវបានអានជាស្ទ្រីមមួយបៃ ឬ UTF-8។",
      ),
      JSON.stringify(text.slice(0, 12)),
      [D("Decode the bytes as UTF-16LE (check for a FF FE BOM).", "ឌីកូដបៃជា UTF-16LE (ពិនិត្យ BOM FF FE)។")],
    );
  else if (/\u0000/.test(text))
    add(
      "nul",
      0.5,
      D(
        "The text contains NUL characters, which many tools treat as the end of a string.",
        "អត្ថបទមានតួអក្សរ NUL ដែលឧបករណ៍ជាច្រើនចាត់ជាចុងបញ្ចប់នៃខ្សែ។",
      ),
      `${(text.match(/\u0000/g) ?? []).length} x NUL`,
      [D("Strip NUL characters or treat the data as binary.", "លុប NUL ឬចាត់ទិន្នន័យជា binary។")],
    );
  if (/^\ufeff/.test(text) || /^\u00ef\u00bb\u00bf/.test(text) || /^(\u00ff\u00fe|\u00fe\u00ff)/.test(text)) {
    add(
      "bom",
      0.85,
      D(
        "A byte order mark is at the start (U+FEFF, or its bytes shown as text such as \u00ef\u00bb\u00bf). Parsers can fail on it or show an odd first character.",
        "មាន byte order mark នៅដើម (U+FEFF ឬបៃរបស់វាបង្ហាញជាអត្ថបទដូច \u00ef\u00bb\u00bf)។ parser អាចបរាជ័យ ឬបង្ហាញតួអក្សរដំបូងចម្លែក។",
      ),
      JSON.stringify(text.slice(0, 4)),
      [
        D(
          "Strip the BOM (Byte Order Mark Remover) or save as UTF-8 without BOM.",
          "លុប BOM (Byte Order Mark Remover) ឬរក្សាទុកជា UTF-8 ដោយគ្មាន BOM។",
        ),
        D(
          "If it shows as \u00ef\u00bb\u00bf the file is UTF-8 read as Latin-1.",
          "បើបង្ហាញជា \u00ef\u00bb\u00bf ឯកសារជា UTF-8 ដែលអានជា Latin-1។",
        ),
      ],
    );
  }
  if (/%25[0-9a-fA-F]{2}/.test(text))
    add(
      "double-percent",
      0.82,
      D(
        "%25XX means a percent sign was percent-encoded again: double encoding.",
        "%25XX មានន័យថាសញ្ញាភាគរយត្រូវបាន percent-encode ម្ដងទៀត៖ អ៊ិនកូដពីរដង។",
      ),
      sample(/%25[0-9a-fA-F]{2}/g),
      [
        D(
          "Decode once more (URL Double Encoding Detector shows the layers), then find which layer encodes twice.",
          "ឌីកូដម្ដងទៀត (URL Double Encoding Detector បង្ហាញស្រទាប់) រួចរកថាស្រទាប់ណាអ៊ិនកូដពីរដង។",
        ),
        D("Encode exactly once, at the last moment before the value goes into the URL.", "អ៊ិនកូដតែម្ដង នៅពេលចុងក្រោយមុនតម្លៃចូល URL។"),
      ],
    );
  else if (/%[0-9a-fA-F]{2}/.test(text) && symptom !== "base64")
    add(
      "still-percent",
      0.5,
      D("The text is still percent-encoded and needs one decode.", "អត្ថបទនៅតែជា percent-encoded ហើយត្រូវការឌីកូដមួយដង។"),
      sample(/%[0-9a-fA-F]{2}/g),
      [
        D(
          "Decode it with the Percent Decoder; use + as space only for form data.",
          "ឌីកូដដោយ Percent Decoder ប្រើ + ជាចន្លោះសម្រាប់ទិន្នន័យ form ប៉ុណ្ណោះ។",
        ),
      ],
    );
  if (/&amp;(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+|[A-Za-z]+);/.test(text))
    add(
      "double-escaped-html",
      0.85,
      D("&amp;amp; or &amp;lt; means the text was HTML-escaped twice.", "&amp;amp; ឬ &amp;lt; មានន័យថាអត្ថបទត្រូវបាន escape HTML ពីរដង។"),
      sample(/&amp;[#\w]+;/g),
      [
        D("Unescape once (or stop escaping in one of the two layers).", "Unescape មួយដង (ឬឈប់ escape ក្នុងស្រទាប់ណាមួយ)។"),
        D("Escape at output time only, once.", "Escape តែពេលបង្ហាញ ហើយតែម្ដង។"),
      ],
    );
  const c = text.replace(/\s+/g, "");
  if (
    c.length >= 12 &&
    !/ /.test(text.trim()) &&
    /^[A-Za-z0-9+/_-]+={0,2}$/.test(c) &&
    (/[0-9+/_=-]/.test(c) || (/[a-z]/.test(c) && /[A-Z]/.test(c)))
  ) {
    if (/[-_]/.test(c) && /[+/]/.test(c))
      add(
        "base64-mixed",
        0.7,
        D(
          "Both URL-safe (- _) and standard (+ /) characters appear: two Base64 variants were mixed or concatenated.",
          "មានទាំងតួអក្សរ URL-safe (- _) និងស្តង់ដារ (+ /)៖ Base64 ពីរ variant ត្រូវបានលាយ ឬបន្ត។",
        ),
        sample(/[-_+/]/g),
        [D("Convert everything to one alphabet (swap -/_ and +/).", "បម្លែងទាំងអស់ទៅអក្សរតែមួយ (ប្ដូរ -/_ និង +/)។")],
      );
    else if (/[-_]/.test(c) && !/=/.test(c))
      add(
        "base64url-vs-standard",
        0.65,
        D(
          "The - and _ characters mean Base64URL; a standard Base64 decoder rejects them.",
          "តួអក្សរ - និង _ មានន័យថា Base64URL ឧបករណ៍ឌីកូដ Base64 ស្តង់ដារបដិសេធវា។",
        ),
        sample(/[-_]/g),
        [D("Use a Base64URL decoder, or replace - with + and _ with /.", "ប្រើឧបករណ៍ឌីកូដ Base64URL ឬជំនួស - ដោយ + និង _ ដោយ /។")],
      );
    else if (/[+/]/.test(c) && /%2[bBfF]/.test(text))
      add(
        "base64-percent",
        0.6,
        D("Base64 characters + and / were percent-escaped in transit.", "តួអក្សរ Base64 + និង / ត្រូវបាន percent-escape ពេលដឹកជញ្ជូន។"),
        sample(/%2[bBfF]/g),
        [D("Percent-decode first, then Base64-decode.", "Percent-decode មុន រួច Base64-decode។")],
      );
    const body = c.replace(/=+$/, "");
    if (!/=/.test(c) && body.length % 4 !== 0 && /^[A-Za-z0-9+/_-]+$/.test(body)) {
      const m = body.length % 4;
      if (m === 1)
        add(
          "base64-truncated",
          0.7,
          D(
            "The length is 4n+1: a character was lost or added; Base64 can never end like this.",
            "ប្រវែងជា 4n+1៖ តួអក្សរមួយបាត់ ឬលើស Base64 មិនអាចបញ្ចប់បែបនេះបានទេ។",
          ),
          `length ${body.length}`,
          [D("Re-copy the full value; check for truncation by a column or URL limit.", "ចម្លងតម្លៃពេញម្ដងទៀត ពិនិត្យការកាត់ដោយដែនកំណត់ជួរ ឬ URL។")],
        );
      else
        add(
          "base64-no-padding",
          0.78,
          D(
            "The = padding is missing (length is not a multiple of 4). Strict decoders reject this.",
            "ខ្វះ padding = (ប្រវែងមិនមែនពហុគុណនៃ 4)។ ឧបករណ៍ឌីកូដតឹងរឹងបដិសេធ។",
          ),
          `length ${body.length}, needs ${4 - m} x =`,
          [
            D(
              `Append ${4 - m} "=" character(s), or use a decoder that accepts unpadded input (Base64URL commonly omits it).`,
              `បន្ថែម "=" ចំនួន ${4 - m} ឬប្រើឧបករណ៍ឌីកូដដែលទទួលទិន្នន័យគ្មាន padding (Base64URL តែងលុបវា)។`,
            ),
          ],
        );
    }
  }
  if (/\r\n/.test(text) && /(?<!\r)\n/.test(text))
    add(
      "mixed-eol",
      0.65,
      D("Mixed line endings (CRLF and LF) in one text.", "ចុងបន្ទាត់ចម្រុះ (CRLF និង LF) ក្នុងអត្ថបទតែមួយ។"),
      `${(text.match(/\r\n/g) ?? []).length} x CRLF, ${(text.match(/(?<!\r)\n/g) ?? []).length} x LF`,
      [
        D(
          "Normalise all to LF (or CRLF for Windows tools) before comparing or hashing.",
          "ធ្វើឲ្យទាំងអស់ជា LF (ឬ CRLF សម្រាប់ឧបករណ៍ Windows) មុនប្រៀបធៀប ឬ hash។",
        ),
      ],
    );
  else if (/\r(?!\n)/.test(text))
    add(
      "lone-cr",
      0.55,
      D("A lone carriage return (old Mac line ending) is present.", "មាន carriage return ដាច់តែឯង (ចុងបន្ទាត់ Mac ចាស់)។"),
      `${(text.match(/\r(?!\n)/g) ?? []).length} x CR`,
      [D("Convert CR to LF.", "បម្លែង CR ទៅ LF។")],
    );
  else if (/\r\n/.test(text) && symptom === "line-endings")
    add(
      "crlf",
      0.5,
      D(
        "Windows line endings (CRLF) are present; Unix tools show them as ^M or an extra character.",
        "មានចុងបន្ទាត់ Windows (CRLF) ឧបករណ៍ Unix បង្ហាញជា ^M ឬតួអក្សរបន្ថែម។",
      ),
      "CRLF",
      [D("Convert CRLF to LF (dos2unix) or configure the tool to accept CRLF.", "បម្លែង CRLF ទៅ LF (dos2unix) ឬកំណត់ឧបករណ៍ឲ្យទទួល CRLF។")],
    );
  if (/[\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u00a0]/.test(text))
    add(
      "smart-quotes",
      0.5,
      D(
        "Typographic characters (smart quotes, dashes, ellipsis, no-break space) are present; they break code, JSON and ASCII-only systems.",
        "មានតួអក្សរ typographic (សញ្ញាសម្រង់ឆ្លាត សញ្ញាដាច់ ចំណុចបី ចន្លោះមិនបំបែក) ដែលបំបែកកូដ JSON និងប្រព័ន្ធ ASCII តែប៉ុណ្ណោះ។",
      ),
      sample(/[\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u00a0]/g),
      [
        D(
          "Replace them with straight quotes and plain hyphens/spaces, or make the receiving system UTF-8.",
          "ជំនួសដោយសញ្ញាសម្រង់ត្រង់ និងសញ្ញាដាច់/ចន្លោះធម្មតា ឬធ្វើឲ្យប្រព័ន្ធទទួលជា UTF-8។",
        ),
      ],
    );
  if (/[\u0080-\u009f]/.test(text))
    add(
      "c1-controls",
      0.6,
      D(
        "C1 control characters (U+0080-U+009F) usually mean Windows-1252 bytes (curly quotes, euro) were decoded as ISO-8859-1.",
        "តួអក្សរ control C1 (U+0080-U+009F) ជាទូទៅមានន័យថាបៃ Windows-1252 (សញ្ញាសម្រង់កោង អឺរ៉ូ) ត្រូវបានឌីកូដជា ISO-8859-1។",
      ),
      sample(/[\u0080-\u009f]/g).replace(/[\u0080-\u009f]/g, (m) => hexCp(m.charCodeAt(0))),
      [
        D(
          "Decode the bytes as windows-1252 (the browser's 'latin1' label already does).",
          "ឌីកូដបៃជា windows-1252 (ស្លាក 'latin1' របស់កម្មវិធីរុករកធ្វើរួចហើយ)។",
        ),
      ],
    );
  if (/\\u[0-9a-fA-F]{4}|\\x[0-9a-fA-F]{2}|\\[nrt]/.test(text))
    add(
      "literal-escapes",
      0.55,
      D(
        "Escape sequences such as \\uXXXX or \\n appear literally: the text was escaped and never unescaped.",
        "លំដាប់ escape ដូច \\uXXXX ឬ \\n លេចជាអក្សរ៖ អត្ថបទត្រូវបាន escape តែមិនបាន unescape។",
      ),
      sample(/\\u[0-9a-fA-F]{4}|\\x[0-9a-fA-F]{2}|\\[nrt]/g),
      [
        D(
          "Run it through the Unicode Escape / Unescape (or the language's unescape) once.",
          "បញ្ជូនវាតាម Unicode Escape / Unescape (ឬ unescape របស់ភាសា) មួយដង។",
        ),
      ],
    );
  if (/(?:[^\x00-\x7f]\?|\?[A-Za-z])/.test(text) && /\?{2,}|[A-Za-z]\?[A-Za-z]/.test(text))
    add(
      "lossy-question-marks",
      0.4,
      D(
        "Question marks inside words or runs of ??? usually replace characters the target charset could not represent. The loss is permanent.",
        "សញ្ញាសួរក្នុងពាក្យ ឬ ??? ជាទូទៅជំនួសតួអក្សរដែល charset គោលដៅមិនអាចតំណាង។ ការបាត់បង់នេះអចិន្ត្រៃយ៍។",
      ),
      sample(/\?{2,}|[A-Za-z]\?[A-Za-z]/g),
      [
        D(
          "Re-export from the source using UTF-8; the original characters are gone from this copy.",
          "នាំចេញម្ដងទៀតពីប្រភពដោយប្រើ UTF-8 ព្រោះតួអក្សរដើមបាត់ពីច្បាប់ចម្លងនេះ។",
        ),
      ],
    );
  if (/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069]/.test(text))
    add(
      "invisible",
      0.45,
      D(
        "Invisible zero-width or bidi characters are present; they break comparisons, parsing and can hide text.",
        "មានតួអក្សរ zero-width ឬ bidi មើលមិនឃើញ ដែលបំបែកការប្រៀបធៀប parsing និងអាចលាក់អត្ថបទ។",
      ),
      sample(/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069]/g).replace(/./gu, (m) => hexCp(m.codePointAt(0)!) + " "),
      [
        D(
          "Detect with the Unicode Invisible Character Detector and strip them with the Non-Printable Character Remover.",
          "រកដោយឧបករណ៍រកតួអក្សរមើលមិនឃើញ ហើយលុបដោយឧបករណ៍លុបតួអក្សរមិនអាចបោះពុម្ព។",
        ),
      ],
    );
  if (/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(text))
    add(
      "lone-surrogate",
      0.8,
      D(
        "A lone UTF-16 surrogate: a string was split inside an emoji or other astral character.",
        "surrogate UTF-16 ដាច់តែឯង៖ ខ្សែត្រូវបានបំបែកក្នុង emoji ឬតួអក្សរ astral។",
      ),
      "lone surrogate",
      [D("Split by code point or grapheme, not by UTF-16 unit.", "បំបែកតាម code point ឬ grapheme មិនមែនតាមឯកតា UTF-16 ទេ។")],
    );
  if (!out.length)
    add(
      "none",
      0.1,
      D("No known problem pattern matched. The text looks like valid, normal text.", "គ្មានលំនាំបញ្ហាស្គាល់ត្រូវគ្នាទេ។ អត្ថបទមើលទៅត្រឹមត្រូវ និងធម្មតា។"),
      "-",
      [
        D(
          "Describe the symptom (where it breaks) or paste the bytes in hex into the UTF-8 Validator.",
          "ពិពណ៌នាបញ្ហា (ខូចត្រង់ណា) ឬបិទភ្ជាប់បៃជា hex ទៅឧបករណ៍ផ្ទៀងផ្ទាត់ UTF-8។",
        ),
      ],
    );
  return out.sort((a, b) => b.likelihood - a.likelihood);
}

export const checkTools: Record<string, EncTool> = {
  "encoding-round-trip-tester": textTool(
    {
      nameKh: "ឧបករណ៍សាកល្បង Round-Trip នៃការអ៊ិនកូដ",
      desc: D(
        "Encodes the input with each chosen codec, decodes it again and compares the bytes, reporting the first mismatch (all 14 Base encodings, hex, percent, HTML entities, \\u escapes, UTF-16/32).",
        "អ៊ិនកូដទិន្នន័យដោយ codec នីមួយៗដែលបានជ្រើស ឌីកូដម្ដងទៀត ហើយប្រៀបធៀបបៃ ដោយរាយការណ៍ភាពមិនត្រូវគ្នាដំបូង (Base 14 ប្រភេទ hex percent HTML entity \\u escape UTF-16/32)។",
      ),
      use: D(
        "Use it to prove a codec pair is lossless for your data (leading zero bytes, odd lengths, NUL, emoji). To see the encoded outputs use the Encoding Comparison Tool.",
        "ប្រើដើម្បីបញ្ជាក់ថាគូ codec មិនបាត់បង់ទិន្នន័យរបស់អ្នក (បៃសូន្យខាងមុខ ប្រវែងសេស NUL emoji)។ ដើម្បីមើលលទ្ធផលអ៊ិនកូដ សូមប្រើឧបករណ៍ប្រៀបធៀបការអ៊ិនកូដ។",
      ),
      options: [
        {
          ...str("codecs", "all"),
          desc: D(`Comma list of codecs or "all": ${CODEC_IDS.join(", ")}.`, `បញ្ជី codec បំបែកដោយក្បៀស ឬ "all"៖ ${CODEC_IDS.join(", ")}។`),
        },
      ],
      samples: [
        { input: "Hello, World! \u1781\u17d2\u1798\u17c2\u179a \ud83d\ude00" },
        { input: "\u0000\u0000abc", options: { codecs: "base58, base64, hex, utf16be" } },
      ],
      limits: D(
        "Input is capped at 64 KiB because Base36/58/62 use big-number arithmetic. Text-level codecs (percent excepted) need valid UTF-8 input. A mismatch can be a real limitation of the codec, such as Base36/62 dropping leading zero bytes.",
        "ទិន្នន័យកំណត់ត្រឹម 64 KiB ព្រោះ Base36/58/62 ប្រើលេខធំ។ codec កម្រិតអត្ថបទ (លើកលែង percent) ត្រូវការ UTF-8 ត្រឹមត្រូវ។ ភាពមិនត្រូវគ្នាអាចជាដែនកំណត់ពិតរបស់ codec ដូច Base36/62 ដែលបាត់បៃសូន្យខាងមុខ។",
      ),
      ui,
    },
    (text, o) => {
      const b = utf8(text);
      if (b.length > 64 * 1024)
        fail("INPUT_TOO_LARGE", D("The round-trip tester accepts at most 64 KiB.", "ឧបករណ៍សាកល្បង round-trip ទទួលអតិបរមា 64 KiB។"));
      const want = (o.str("codecs", "all") ?? "all").toLowerCase();
      const ids =
        want === "all" || want.trim() === ""
          ? CODEC_IDS
          : want
              .split(/[\s,]+/)
              .filter(Boolean)
              .map((x) => (x === "utf16" ? "utf16le" : x));
      const bad = ids.find((i) => !CODECS[i]);
      if (bad)
        fail("UNKNOWN_CODEC", D('Unknown codec "{c}". Supported: {l}.', 'មិនស្គាល់ codec "{c}"។ ដែលគាំទ្រ៖ {l}។'), {
          c: bad.slice(0, 30),
          l: CODEC_IDS.join(", "),
        });
      const rows = ids.map((id) => {
        try {
          const enc = CODECS[id].enc(b);
          const back = CODECS[id].dec(enc);
          if (equalBytes(back, b)) return { codec: id, status: "ok", encodedBytes: enc.length, firstMismatch: null, note: null };
          let at = 0;
          while (at < b.length && at < back.length && b[at] === back[at]) at++;
          return {
            codec: id,
            status: "mismatch",
            encodedBytes: enc.length,
            firstMismatch: at + 1,
            note: pick(D(`${b.length} bytes in, ${back.length} bytes back`, `បញ្ចូល ${b.length} បៃ ទទួលបានមកវិញ ${back.length} បៃ`)),
          };
        } catch (e) {
          if (id === "z85" && b.length % 4)
            return {
              codec: id,
              status: "skipped",
              encodedBytes: null,
              firstMismatch: null,
              note: pick(
                D(
                  "Z85 only encodes whole 4-byte groups (input is not a multiple of 4)",
                  "Z85 អាចអ៊ិនកូដតែក្រុមដែលមាន 4 បៃពេញប៉ុណ្ណោះ (ចំនួនបៃបញ្ចូលមិនមែនជាពហុគុណនៃ 4 ទេ)។",
                ),
              ),
            };
          return { codec: id, status: "error", encodedBytes: null, firstMismatch: null, note: e instanceof Error ? e.message : String(e) };
        }
      });
      return {
        inputBytes: b.length,
        tested: rows.length,
        passed: rows.filter((r) => r.status === "ok").length,
        failed: rows.filter((r) => r.status === "mismatch" || r.status === "error").length,
        skipped: rows.filter((r) => r.status === "skipped").length,
        results: rows,
      };
    },
  ),

  "encoding-compatibility-checker": textTool(
    {
      nameKh: "ឧបករណ៍ពិនិត្យភាពឆបគ្នានៃការអ៊ិនកូដ",
      desc: D(
        "Checks whether a text can be written in ASCII, Latin-1, Windows-1252, UTF-8/16/32, Shift_JIS, GBK and other charsets, lists the characters that cannot, and tests URL, JSON, XML, HTML, file-name and email-header safety.",
        "ពិនិត្យថាអត្ថបទអាចសរសេរក្នុង ASCII, Latin-1, Windows-1252, UTF-8/16/32, Shift_JIS, GBK និង charset ផ្សេងបានឬអត់ រាយតួអក្សរដែលមិនបាន និងសាកល្បងសុវត្ថិភាព URL JSON XML HTML ឈ្មោះឯកសារ និង header អ៊ីមែល។",
      ),
      use: D(
        "Use it before converting a text to a legacy charset or sending it through a restrictive channel. For byte counts use the Byte Length Calculator.",
        "ប្រើមុនបម្លែងអត្ថបទទៅ charset ចាស់ ឬផ្ញើតាមបណ្ដាញដែលមានកំហិត។ សម្រាប់ចំនួនបៃ សូមប្រើឧបករណ៍គណនាប្រវែងបៃ។",
      ),
      options: [
        { ...num("maxExamples", 8, 1, 50), desc: D("Unencodable characters listed per charset.", "តួអក្សរមិនអាចអ៊ិនកូដដែលរាយក្នុងមួយ charset។") },
      ],
      samples: [{ input: "Caf\u00e9 \u00bd \u20ac \u65e5\u672c" }, { input: "report<2024>.txt \ud83d\ude00", options: { maxExamples: 2 } }],
      limits: D(
        "Legacy charsets are checked through the browser's own TextDecoder tables (reverse lookup), so results match what that browser decodes. EUC-JP three-byte JIS X 0212 characters are not found.",
        "charset ចាស់ត្រូវបានពិនិត្យតាមតារាង TextDecoder របស់កម្មវិធីរុករក (រកបញ្ច្រាស) ដូច្នេះលទ្ធផលត្រូវនឹងអ្វីដែលកម្មវិធីរុករកឌីកូដ។ តួអក្សរ JIS X 0212 បីបៃរបស់ EUC-JP រកមិនឃើញទេ។",
      ),
      ui,
    },
    (text, o) => {
      const cps = Array.from(text, (c) => c.codePointAt(0)!);
      const max = o.int("maxExamples", 8, 1, 50);
      const rows = CHARSETS.map((cs) => {
        const bad: { position: number; character: string; codePoint: string }[] = [];
        let n = 0;
        cps.forEach((cp, i) => {
          if (charBytes(cs, cp)) return;
          n++;
          if (bad.length < max)
            bad.push({
              position: i + 1,
              character: classify(cp) === "printable" || classify(cp) === "printable-ascii" ? String.fromCodePoint(cp) : "",
              codePoint: hexCp(cp),
            });
        });
        return { charset: pick(cs.title), compatible: n === 0, unencodableCharacters: n, examples: bad };
      });
      return {
        characters: cps.length,
        compatibleWith: rows.filter((r) => r.compatible).map((r) => r.charset),
        incompatibleWith: rows.filter((r) => !r.compatible).map((r) => r.charset),
        charsets: rows,
        contexts: contexts(text),
      };
    },
  ),

  "encoding-error-troubleshooter": textTool(
    {
      nameKh: "ឧបករណ៍ដោះស្រាយកំហុសការអ៊ិនកូដ",
      desc: D(
        "Diagnoses a garbled or failing text by fixed rules (mojibake, double encoding, lost Base64 padding, URL-safe Base64, smart quotes, BOM, CRLF, entity double escaping, truncated UTF-8) and gives ranked causes with fix steps.",
        "វិនិច្ឆ័យអត្ថបទខូច ឬបរាជ័យតាមច្បាប់ថេរ (mojibake អ៊ិនកូដពីរដង បាត់ padding Base64 Base64 URL-safe សញ្ញាសម្រង់ឆ្លាត BOM CRLF entity escape ពីរដង UTF-8 ត្រូវកាត់) ហើយផ្ដល់មូលហេតុតាមលំដាប់ជាមួយជំហានកែ។",
      ),
      use: D(
        "Use it when you only know the symptom and have a sample of the bad output. For repairing mojibake text directly use the Mojibake Repair Tool.",
        "ប្រើពេលអ្នកដឹងតែរោគសញ្ញា ហើយមានគំរូលទ្ធផលខុស។ សម្រាប់ជួសជុលអត្ថបទ mojibake ដោយផ្ទាល់ សូមប្រើឧបករណ៍ជួសជុល Mojibake។",
      ),
      options: [
        {
          ...str(
            "symptom",
            "",
            D("Optional hint such as base64, line-endings or garbled.", "ព័ត៌មានជំនួយស្រេចចិត្ត ដូច base64, line-endings ឬ garbled។"),
          ),
        },
      ],
      samples: [{ input: "CafÃ© â€“ naÃ¯ve" }, { input: "SGVsbG8gV29ybGQ", options: { symptom: "base64" } }],
      limits: D(
        "Deterministic rules on the sample you paste, no AI and no server. It cannot see the original bytes, so a repair is a strong hint, not a guarantee.",
        "ច្បាប់ថេរលើគំរូដែលអ្នកបិទភ្ជាប់ គ្មាន AI និងគ្មានម៉ាស៊ីនមេ។ វាមើលមិនឃើញបៃដើម ដូច្នេះការជួសជុលគ្រាន់តែជាតម្រុយខ្លាំង មិនមែនការធានាទេ។",
      ),
      ui,
    },
    (text, o) => {
      const list = diagnose(text, (o.str("symptom", "") ?? "").toLowerCase());
      const fix = repairMojibake(text);
      return {
        topCause: list[0].id,
        likelihood: list[0].likelihood,
        suggestedRepair: fix ? fix.text.slice(0, 2000) : null,
        inputLength: text.length,
        diagnoses: list,
      };
    },
  ),
};
