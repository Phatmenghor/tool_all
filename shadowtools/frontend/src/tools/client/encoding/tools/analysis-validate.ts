/* Strict format validators with first-error position, normalised value and near-miss suggestions. */
import { ALPHABETS, decodeBase, encodeBase, parseBase58Check } from "../core/base-codecs";
import { toHex } from "../core/bytes";
import { fmt, pick, type Pair } from "../core/errors";
import { bool, sel, textTool, type EncOption, type EncTool } from "../core/spec";
import { inputFormatOpt, percentDecodeBytes, readBytes } from "./analysis-lib";

const D = (en: string, kh: string): Pair => [en, kh];
const say = (p: Pair, vars?: Record<string, string | number>): string => fmt(pick(p), vars);
const shown = (ch: string): string => {
  const c = ch.codePointAt(0)!;
  return c < 32 || c === 127 || c > 126 ? `U+${c.toString(16).toUpperCase().padStart(4, "0")}` : JSON.stringify(ch);
};

interface Verdict {
  valid: boolean;
  pos?: number;
  char?: string;
  reason?: string;
  normalized?: string | null;
  decodedBytes?: number | null;
  suggestions: string[];
  extra?: Record<string, unknown>;
}

/** Common report shape: verdict first, then the details. */
function report(v: Verdict, input: string): Record<string, unknown> {
  return {
    valid: v.valid,
    verdict: v.valid ? say(D("Valid.", "ត្រឹមត្រូវ។")) : say(D("Not valid.", "មិនត្រឹមត្រូវ។")),
    firstErrorPosition: v.pos ?? null,
    firstErrorCharacter: v.char ?? null,
    reason: v.reason ?? null,
    inputLength: input.length,
    normalized: v.normalized ?? null,
    decodedBytes: v.decodedBytes ?? null,
    ...v.extra,
    suggestions: v.suggestions,
  };
}

const firstOutside = (s: string, set: string): number => {
  for (let i = 0; i < s.length; i++) if (!set.includes(s[i])) return i;
  return -1;
};
const wsAt = (s: string): number => s.search(/\s/);
const validatorMeta = (
  nameKh: string,
  desc: Pair,
  use: Pair,
  limits: Pair,
  options: readonly EncOption[],
  samples: EncTool["samples"],
) => ({
  nameKh,
  desc,
  use,
  limits,
  options,
  samples,
  ui: { outputLanguage: "json" as const },
});
const wsOpt = {
  ...bool("allowWhitespace", true),
  desc: D("Ignore spaces and line breaks (typical for MIME or PEM wrapped data).", "មិនគិតចន្លោះ និងការចុះបន្ទាត់ (ទូទៅសម្រាប់ទិន្នន័យ MIME ឬ PEM)។"),
};

export const validateTools: Record<string, EncTool> = {
  "base64-validator": textTool(
    validatorMeta(
      "ឧបករណ៍ផ្ទៀងផ្ទាត់ Base64",
      D(
        "Checks a Base64 or Base64URL string against RFC 4648: alphabet, padding, length and canonical trailing bits.",
        "ពិនិត្យខ្សែ Base64 ឬ Base64URL តាម RFC 4648៖ អក្សរ padding ប្រវែង និងប៊ីតចុងក្រោយ។",
      ),
      D(
        "Use it to find out exactly why a Base64 string is rejected. To get the decoded data use the Base64 Encoder / Decoder.",
        "ប្រើដើម្បីដឹងច្បាស់ពីមូលហេតុដែលខ្សែ Base64 ត្រូវបានបដិសេធ។ ដើម្បីបានទិន្នន័យឌីកូដ សូមប្រើ Base64 អ៊ិនកូដ / ឌីកូដ។",
      ),
      D(
        "Reports the first problem only; trailing-bit canonicality is checked as RFC 4648 section 3.5 recommends.",
        "រាយការណ៍តែបញ្ហាដំបូង។ ភាពស្តង់ដារនៃប៊ីតចុងក្រោយត្រូវបានពិនិត្យតាម RFC 4648 ផ្នែក 3.5។",
      ),
      [
        {
          ...sel("variant", ["standard", "url"], "standard"),
          desc: D("standard uses + and /, url uses - and _.", "standard ប្រើ + និង / ហើយ url ប្រើ - និង _។"),
        },
        {
          ...bool("requirePadding", true),
          desc: D("Require = padding to a multiple of 4 characters.", "តម្រូវឲ្យ padding = ដល់ពហុគុណនៃ ៤ តួអក្សរ។"),
        },
        wsOpt,
      ],
      [{ input: "SGVsbG8sIFdvcmxkIQ==" }, { input: "SGVsbG8sIFdvcmxkIQ", options: { variant: "url", requirePadding: false } }],
    ),
    (text, o) => {
      const url = o.choice("variant", ["standard", "url"], "standard") === "url";
      const needPad = o.bool("requirePadding", true);
      const sug: string[] = [];
      let s = text;
      if (/\s/.test(s)) {
        if (!o.bool("allowWhitespace", true))
          return report(
            {
              valid: false,
              pos: wsAt(s) + 1,
              char: shown(s[wsAt(s)]),
              reason: say(D("Whitespace is not allowed.", "មិនអនុញ្ញាតចន្លោះទេ។")),
              suggestions: [say(D("Remove spaces and line breaks.", "លុបចន្លោះ និងការចុះបន្ទាត់។"))],
            },
            text,
          );
        sug.push(say(D("Whitespace was ignored; remove it for a compact value.", "ចន្លោះត្រូវបានមិនគិត សូមលុបវាដើម្បីឲ្យខ្លី។")));
        s = s.replace(/\s+/g, "");
      }
      const alpha = (url ? ALPHABETS.base64url : ALPHABETS.base64) + "=";
      const bad = firstOutside(s, alpha);
      if (bad >= 0) {
        const c = s[bad];
        const other = url ? /[+/]/.test(c) : /[-_]/.test(c);
        return report(
          {
            valid: false,
            pos: bad + 1,
            char: shown(c),
            reason: say(D("{c} is not in the {v} alphabet.", "{c} មិនស្ថិតក្នុងអក្សរ {v} ទេ។"), { c: shown(c), v: url ? "Base64URL" : "Base64" }),
            suggestions: other
              ? [
                  say(D("This looks like {o}: switch the variant or convert - _ and + /.", "នេះដូចជា {o}៖ ប្ដូរ variant ឬបម្លែង - _ និង + /។"), {
                    o: url ? "standard Base64" : "Base64URL",
                  }),
                ]
              : [],
            decodedBytes: null,
          },
          text,
        );
      }
      const eq = s.indexOf("=");
      const body = eq < 0 ? s : s.slice(0, eq);
      const pad = eq < 0 ? "" : s.slice(eq);
      if (/[^=]/.test(pad))
        return report(
          {
            valid: false,
            pos: eq + 1 + pad.search(/[^=]/),
            char: shown(pad[pad.search(/[^=]/)]),
            reason: say(D("Data after the = padding.", "មានទិន្នន័យបន្ទាប់ពី padding =។")),
            suggestions: [],
          },
          text,
        );
      if (body.length % 4 === 1)
        return report(
          {
            valid: false,
            pos: s.length,
            reason: say(
              D(
                "A length of 4n+1 characters cannot be Base64 (one character carries only 6 bits).",
                "ប្រវែង 4n+1 តួអក្សរមិនអាចជា Base64 បានទេ (តួអក្សរមួយមានតែ ៦ ប៊ីត)។",
              ),
            ),
            suggestions: [say(D("A character was probably lost or added.", "ប្រហែលជាមានតួអក្សរបាត់ ឬលើស។"))],
          },
          text,
        );
      const want = (4 - (body.length % 4)) % 4;
      if (pad.length > want)
        return report(
          {
            valid: false,
            pos: eq + 1,
            reason: say(D("Too many = characters (expected {n}).", "មាន = ច្រើនពេក (រំពឹង {n})។"), { n: want }),
            suggestions: [],
          },
          text,
        );
      if (needPad && pad.length < want) {
        return report(
          {
            valid: false,
            pos: s.length + 1,
            reason: say(D("Missing padding: add {n} = character(s).", "ខ្វះ padding៖ បន្ថែម = ចំនួន {n}។"), { n: want - pad.length }),
            normalized: body + "=".repeat(want),
            suggestions: [
              say(D("Append {n} = or allow unpadded input.", "បន្ថែម {n} = ឬអនុញ្ញាតទិន្នន័យគ្មាន padding។"), { n: want - pad.length }),
            ],
          },
          text,
        );
      }
      const name = url ? "base64url" : "base64";
      const canon = encodeBase(name, decodeBase(name, body, { strict: false, padding: false }), { padding: needPad });
      const bytes = decodeBase(name, body, { strict: false, padding: false }).length;
      if (canon.replace(/=+$/, "") !== body) {
        return report(
          {
            valid: false,
            pos: body.length,
            char: shown(body[body.length - 1]),
            reason: say(
              D("The unused trailing bits are not zero (non-canonical encoding).", "ប៊ីតចុងក្រោយដែលមិនប្រើមិនមែនសូន្យទេ (ការអ៊ិនកូដមិនមែនស្តង់ដារ)។"),
            ),
            normalized: canon,
            decodedBytes: bytes,
            suggestions: [say(D("The canonical form is shown in 'normalized'.", "ទម្រង់ស្តង់ដារបង្ហាញក្នុង 'normalized'។"))],
          },
          text,
        );
      }
      if (!url && /^[0-9a-fA-F]+$/.test(body) && body.length % 2 === 0 && body.length >= 8)
        sug.push(say(D("Every character is also a hex digit: this may really be hex.", "តួអក្សរទាំងអស់ក៏ជាខ្ទង់ hex ដែរ៖ នេះប្រហែលជា hex។")));
      return report(
        {
          valid: true,
          normalized: canon,
          decodedBytes: bytes,
          suggestions: sug,
          extra: { variant: url ? "base64url" : "base64", padded: pad.length > 0 },
        },
        text,
      );
    },
  ),

  "base32-validator": textTool(
    validatorMeta(
      "ឧបករណ៍ផ្ទៀងផ្ទាត់ Base32",
      D(
        "Checks a Base32 or Base32hex string (RFC 4648): alphabet, case, padding and length.",
        "ពិនិត្យខ្សែ Base32 ឬ Base32hex (RFC 4648)៖ អក្សរ ប្រភេទអក្សរ padding និងប្រវែង។",
      ),
      D(
        "Use it when a Base32 value (TOTP secret, onion address, hash) is rejected and you need to know why. For conversion use the Base32 Encoder / Decoder.",
        "ប្រើពេលតម្លៃ Base32 (សម្ងាត់ TOTP អាសយដ្ឋាន onion ហាស) ត្រូវបានបដិសេធ ហើយចង់ដឹងមូលហេតុ។ សម្រាប់បម្លែង សូមប្រើ Base32 អ៊ិនកូដ / ឌីកូដ។",
      ),
      D(
        "RFC 4648 requires upper-case letters; lower case is reported as a near miss.",
        "RFC 4648 តម្រូវអក្សរធំ អក្សរតូចត្រូវបានរាយការណ៍ជាកំហុសជិតត្រូវ។",
      ),
      [
        {
          ...sel("variant", ["base32", "base32hex"], "base32"),
          desc: D("base32 uses A-Z 2-7, base32hex uses 0-9 A-V.", "base32 ប្រើ A-Z 2-7 ហើយ base32hex ប្រើ 0-9 A-V។"),
        },
        {
          ...bool("requirePadding", true),
          desc: D("Require = padding to a multiple of 8 characters.", "តម្រូវឲ្យ padding = ដល់ពហុគុណនៃ ៨ តួអក្សរ។"),
        },
        { ...bool("strictCase", true), desc: D("Reject lower-case letters.", "បដិសេធអក្សរតូច។") },
        wsOpt,
      ],
      [{ input: "JBSWY3DPEBLW64TMMQ======" }, { input: "91IMOR3F41BMUSJCCG======", options: { variant: "base32hex" } }],
    ),
    (text, o) => {
      const v = o.choice("variant", ["base32", "base32hex"], "base32");
      const needPad = o.bool("requirePadding", true);
      const sug: string[] = [];
      let s = text;
      if (/\s/.test(s)) {
        if (!o.bool("allowWhitespace", true))
          return report(
            {
              valid: false,
              pos: wsAt(s) + 1,
              char: shown(s[wsAt(s)]),
              reason: say(D("Whitespace is not allowed.", "មិនអនុញ្ញាតចន្លោះទេ។")),
              suggestions: [],
            },
            text,
          );
        s = s.replace(/\s+/g, "");
        sug.push(say(D("Whitespace was ignored.", "ចន្លោះត្រូវបានមិនគិត។")));
      }
      if (o.bool("strictCase", true) && /[a-z]/.test(s)) {
        const i = s.search(/[a-z]/);
        return report(
          {
            valid: false,
            pos: i + 1,
            char: shown(s[i]),
            reason: say(D("Lower-case letter: RFC 4648 Base32 uses upper case.", "អក្សរតូច៖ Base32 តាម RFC 4648 ប្រើអក្សរធំ។")),
            normalized: s.toUpperCase(),
            suggestions: [say(D("Convert to upper case (shown in 'normalized').", "បម្លែងទៅអក្សរធំ (បង្ហាញក្នុង 'normalized')។"))],
          },
          text,
        );
      }
      s = s.toUpperCase();
      const alpha = ALPHABETS[v] + "=";
      const bad = firstOutside(s, alpha);
      if (bad >= 0) {
        const c = s[bad];
        const hint =
          v === "base32" && "0189".includes(c)
            ? [say(D("0, 1, 8 and 9 are not used in Base32 (O, I/L and B are not interchangeable).", "0, 1, 8 និង 9 មិនប្រើក្នុង Base32 ទេ។"))]
            : [];
        if (v === "base32" && /[0-9A-V]/.test(c) && ALPHABETS.base32hex.includes(c))
          hint.push(say(D("Could this be Base32hex?", "តើនេះអាចជា Base32hex ទេ?")));
        return report(
          {
            valid: false,
            pos: bad + 1,
            char: shown(c),
            reason: say(D("{c} is not in the {v} alphabet.", "{c} មិនស្ថិតក្នុងអក្សរ {v} ទេ។"), { c: shown(c), v }),
            suggestions: hint,
          },
          text,
        );
      }
      const eq = s.indexOf("=");
      const body = eq < 0 ? s : s.slice(0, eq);
      const pad = eq < 0 ? "" : s.slice(eq);
      if (/[^=]/.test(pad))
        return report(
          { valid: false, pos: eq + 1, reason: say(D("Data after the = padding.", "មានទិន្នន័យបន្ទាប់ពី padding =។")), suggestions: [] },
          text,
        );
      if (![0, 2, 4, 5, 7].includes(body.length % 8))
        return report(
          {
            valid: false,
            pos: s.length,
            reason: say(
              D(
                "Impossible length: Base32 data ends after 0, 2, 4, 5 or 7 characters of the last group of 8.",
                "ប្រវែងមិនអាចទៅរួច៖ ទិន្នន័យ Base32 បញ្ចប់បន្ទាប់ពី 0, 2, 4, 5 ឬ 7 តួអក្សរនៃក្រុមចុងក្រោយ។",
              ),
            ),
            suggestions: [say(D("A character was probably lost.", "ប្រហែលជាមានតួអក្សរបាត់។"))],
          },
          text,
        );
      const want = (8 - (body.length % 8)) % 8;
      if (pad.length > want || (needPad && pad.length < want)) {
        return report(
          {
            valid: false,
            pos: pad.length > want ? eq + 1 : s.length + 1,
            reason: say(D("Wrong padding: expected {n} = character(s).", "padding មិនត្រឹមត្រូវ៖ រំពឹង = ចំនួន {n}។"), { n: want }),
            normalized: body + "=".repeat(want),
            suggestions: [say(D("Use the padded form in 'normalized'.", "ប្រើទម្រង់មាន padding ក្នុង 'normalized'។"))],
          },
          text,
        );
      }
      const bytes = decodeBase(v, body, { strict: false, padding: false });
      const canon = encodeBase(v, bytes, { padding: needPad });
      if (canon.replace(/=+$/, "") !== body)
        return report(
          {
            valid: false,
            pos: body.length,
            char: shown(body[body.length - 1]),
            reason: say(D("The unused trailing bits are not zero.", "ប៊ីតចុងក្រោយដែលមិនប្រើមិនមែនសូន្យទេ។")),
            normalized: canon,
            decodedBytes: bytes.length,
            suggestions: [],
          },
          text,
        );
      return report({ valid: true, normalized: canon, decodedBytes: bytes.length, suggestions: sug, extra: { variant: v } }, text);
    },
  ),

  "base58-validator": textTool(
    validatorMeta(
      "ឧបករណ៍ផ្ទៀងផ្ទាត់ Base58",
      D(
        "Checks a Base58 string against the Bitcoin, Flickr or Ripple alphabet and can verify a Base58Check checksum.",
        "ពិនិត្យខ្សែ Base58 តាមអក្សរ Bitcoin, Flickr ឬ Ripple ហើយអាចផ្ទៀងផ្ទាត់ checksum Base58Check។",
      ),
      D(
        "Use it to validate wallet addresses or IDs. It checks format and checksum only; it does not know whether an address exists.",
        "ប្រើដើម្បីផ្ទៀងផ្ទាត់អាសយដ្ឋានកាបូប ឬ ID។ វាពិនិត្យតែទម្រង់ និង checksum ប៉ុណ្ណោះ មិនដឹងថាអាសយដ្ឋានមានពិតទេ។",
      ),
      D(
        "The checksum check is the 4-byte double-SHA-256 of Base58Check; other checksum schemes (Bech32, EIP-55) are not covered.",
        "ការពិនិត្យ checksum គឺ double-SHA-256 ៤ បៃរបស់ Base58Check។ ទម្រង់ checksum ផ្សេង (Bech32, EIP-55) មិនគ្របដណ្ដប់ទេ។",
      ),
      [
        {
          ...sel("alphabet", ["bitcoin", "flickr", "ripple"], "bitcoin"),
          desc: D("Which Base58 alphabet to use.", "ជ្រើសអក្សរ Base58 ដែលត្រូវប្រើ។"),
        },
        { ...bool("checksum", false), desc: D("Also verify the Base58Check checksum.", "ផ្ទៀងផ្ទាត់ checksum Base58Check ផងដែរ។") },
      ],
      [{ input: "StV1DL6CwTryKyV" }, { input: "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", options: { checksum: true } }],
    ),
    (text, o) => {
      const al = o.choice("alphabet", ["bitcoin", "flickr", "ripple"], "bitcoin");
      const set = ALPHABETS.base58[al];
      const s = text.trim();
      const bad = firstOutside(s, set);
      if (bad >= 0) {
        const c = s[bad];
        return report(
          {
            valid: false,
            pos: bad + 1,
            char: shown(c),
            reason: say(
              "0OIl".includes(c)
                ? D("{c} is excluded from Base58 because it looks like another character.", "{c} ត្រូវបានដកចេញពី Base58 ព្រោះស្រដៀងតួអក្សរផ្សេង។")
                : D("{c} is not in the {a} alphabet.", "{c} មិនស្ថិតក្នុងអក្សរ {a} ទេ។"),
              { c: shown(c), a: al },
            ),
            suggestions: /\s/.test(c) ? [say(D("Remove spaces inside the value.", "លុបចន្លោះក្នុងតម្លៃ។"))] : [],
          },
          text,
        );
      }
      const bytes = decodeBase("base58", s, { alphabet: al, strict: false });
      const extra: Record<string, unknown> = { alphabet: al };
      if (o.bool("checksum", false)) {
        const r = parseBase58Check(s, { alphabet: al });
        Object.assign(extra, { checksumValid: r.checksumValid, version: r.version, payloadBytes: r.payload.length });
        if (!r.checksumValid)
          return report(
            {
              valid: false,
              reason: say(
                D(
                  "The Base58Check checksum does not match: a character is wrong or missing.",
                  "checksum Base58Check មិនត្រូវគ្នា៖ តួអក្សរមួយខុស ឬបាត់។",
                ),
              ),
              decodedBytes: bytes.length,
              suggestions: [say(D("Re-copy the value; one typo breaks the checksum.", "ចម្លងតម្លៃម្ដងទៀត ព្រោះកំហុសមួយតួបំបាក់ checksum។"))],
              extra,
            },
            text,
          );
      }
      return report({ valid: true, normalized: s, decodedBytes: bytes.length, suggestions: [], extra }, text);
    },
  ),

  "hexadecimal-validator": textTool(
    validatorMeta(
      "ឧបករណ៍ផ្ទៀងផ្ទាត់ Hexadecimal",
      D(
        "Checks that text is valid hexadecimal bytes: digits, even length, optional 0x or \\x prefixes and separators.",
        "ពិនិត្យថាអត្ថបទជាបៃ hexadecimal ត្រឹមត្រូវ៖ ខ្ទង់ ប្រវែងគូ និង prefix 0x ឬ \\x ជាជម្រើស ព្រមទាំងសញ្ញាបំបែក។",
      ),
      D(
        "Use it for hex dumps, hashes and colour codes. For number conversion use the Hexadecimal to Decimal tools.",
        "ប្រើសម្រាប់ hex dump ហាស និងកូដពណ៌។ សម្រាប់បម្លែងលេខ សូមប្រើឧបករណ៍ Hexadecimal to Decimal។",
      ),
      D("Checks the form of the digits only; it does not know what the bytes mean.", "ពិនិត្យតែទម្រង់នៃខ្ទង់ មិនដឹងអត្ថន័យនៃបៃទេ។"),
      [
        {
          ...bool("allowSeparators", true),
          desc: D("Allow spaces, commas, colons, 0x and \\x between bytes.", "អនុញ្ញាតចន្លោះ ក្បៀស ចុចពីរ 0x និង \\x រវាងបៃ។"),
        },
        { ...sel("case", ["any", "lower", "upper"], "any"), desc: D("Required letter case of A-F.", "ប្រភេទអក្សរ A-F ដែលតម្រូវ។") },
      ],
      [{ input: "48 65 6c 6c 6f" }, { input: "DEADBEEF", options: { case: "upper", allowSeparators: false } }],
    ),
    (text, o) => {
      const sep = o.bool("allowSeparators", true);
      const cs = o.choice("case", ["any", "lower", "upper"], "any");
      let s = text.trim();
      const sug: string[] = [];
      if (sep) {
        const t = s.replace(/0x|\\x|[\s,:;_-]/gi, "");
        if (t !== s) sug.push(say(D("Separators or prefixes were ignored.", "សញ្ញាបំបែក ឬ prefix ត្រូវបានមិនគិត។")));
        s = t;
      }
      const bad = s.search(/[^0-9a-fA-F]/);
      if (bad >= 0)
        return report(
          {
            valid: false,
            pos: bad + 1,
            char: shown(s[bad]),
            reason: say(D("{c} is not a hexadecimal digit (0-9, A-F).", "{c} មិនមែនជាខ្ទង់ hexadecimal ទេ (0-9, A-F)។"), { c: shown(s[bad]) }),
            suggestions:
              !sep && /[\s,:]|0x/.test(text)
                ? [say(D("Enable separators to allow spaces, commas and 0x.", "បើក separators ដើម្បីអនុញ្ញាតចន្លោះ ក្បៀស និង 0x។"))]
                : [],
          },
          text,
        );
      if (cs === "lower" && /[A-F]/.test(s))
        return report(
          {
            valid: false,
            pos: s.search(/[A-F]/) + 1,
            reason: say(D("Upper-case digit where lower case is required.", "ខ្ទង់អក្សរធំ ខណៈតម្រូវអក្សរតូច។")),
            normalized: s.toLowerCase(),
            suggestions: [],
          },
          text,
        );
      if (cs === "upper" && /[a-f]/.test(s))
        return report(
          {
            valid: false,
            pos: s.search(/[a-f]/) + 1,
            reason: say(D("Lower-case digit where upper case is required.", "ខ្ទង់អក្សរតូច ខណៈតម្រូវអក្សរធំ។")),
            normalized: s.toUpperCase(),
            suggestions: [],
          },
          text,
        );
      if (s.length % 2)
        return report(
          {
            valid: false,
            pos: s.length,
            reason: say(D("Odd number of digits ({n}): bytes need two digits each.", "ចំនួនខ្ទង់ជាសេស ({n})៖ បៃនីមួយៗត្រូវការពីរខ្ទង់។"), {
              n: s.length,
            }),
            normalized: "0" + s.toLowerCase(),
            suggestions: [say(D("Add a leading 0 (shown in 'normalized').", "បន្ថែម 0 ខាងមុខ (បង្ហាញក្នុង 'normalized')។"))],
          },
          text,
        );
      return report(
        { valid: true, normalized: cs === "upper" ? s.toUpperCase() : s.toLowerCase(), decodedBytes: s.length / 2, suggestions: sug },
        text,
      );
    },
  ),

  "binary-validator": textTool(
    validatorMeta(
      "ឧបករណ៍ផ្ទៀងផ្ទាត់ Binary",
      D(
        "Checks that text is binary: only 0 and 1, optional byte groups, and a length that is a multiple of 8 bits.",
        "ពិនិត្យថាអត្ថបទជា binary៖ មានតែ 0 និង 1 ក្រុមបៃជាជម្រើស និងប្រវែងជាពហុគុណនៃ ៨ ប៊ីត។",
      ),
      D(
        "Use it before converting binary to text. For the conversion itself use Binary to Text.",
        "ប្រើមុនបម្លែង binary ទៅអត្ថបទ។ សម្រាប់ការបម្លែង សូមប្រើ Binary to Text។",
      ),
      D(
        "Reads the bits as bytes (MSB first); a number that is not byte-aligned is reported, not padded silently.",
        "អានប៊ីតជាបៃ (MSB មុន)។ លេខដែលមិនតម្រឹមបៃត្រូវបានរាយការណ៍ មិនបំពេញដោយស្ងាត់ទេ។",
      ),
      [
        { ...bool("requireBytes", true), desc: D("Require a multiple of 8 bits.", "តម្រូវឲ្យជាពហុគុណនៃ ៨ ប៊ីត។") },
        { ...bool("allowSeparators", true), desc: D("Allow spaces, commas and 0b prefixes.", "អនុញ្ញាតចន្លោះ ក្បៀស និង prefix 0b។") },
      ],
      [{ input: "01001000 01101001" }, { input: "1001000 1101001", options: { requireBytes: false } }],
    ),
    (text, o) => {
      let s = text.trim();
      if (o.bool("allowSeparators", true)) s = s.replace(/0b|[\s,_]/gi, "");
      const bad = s.search(/[^01]/);
      if (bad >= 0)
        return report(
          {
            valid: false,
            pos: bad + 1,
            char: shown(s[bad]),
            reason: say(D("{c} is not a binary digit (only 0 and 1).", "{c} មិនមែនជាខ្ទង់ binary ទេ (មានតែ 0 និង 1)។"), { c: shown(s[bad]) }),
            suggestions: [],
          },
          text,
        );
      const need = o.bool("requireBytes", true);
      if (need && s.length % 8) {
        const padded = s.padStart(Math.ceil(s.length / 8) * 8, "0");
        return report(
          {
            valid: false,
            pos: s.length,
            reason: say(D("{n} bits is not a multiple of 8.", "{n} ប៊ីតមិនមែនជាពហុគុណនៃ ៨ ទេ។"), { n: s.length }),
            normalized: padded,
            suggestions: [
              say(D("Pad with leading zeros to a full byte (shown in 'normalized').", "បំពេញសូន្យខាងមុខរហូតដល់បៃពេញ (បង្ហាញក្នុង 'normalized')។")),
            ],
          },
          text,
        );
      }
      const bytes = s.length % 8 === 0 ? s.length / 8 : null;
      return report(
        {
          valid: true,
          normalized: bytes ? (s.match(/.{8}/g) ?? []).join(" ") : s,
          decodedBytes: bytes,
          suggestions: [],
          extra: { bits: s.length },
        },
        text,
      );
    },
  ),

  "ascii-validator": textTool(
    validatorMeta(
      "ឧបករណ៍ផ្ទៀងផ្ទាត់ ASCII",
      D(
        "Checks that text uses only 7-bit ASCII (U+0000-U+007F) and optionally only printable ASCII.",
        "ពិនិត្យថាអត្ថបទប្រើតែ ASCII ៧ ប៊ីត (U+0000-U+007F) ហើយជាជម្រើសប្រើតែ ASCII ដែលបោះពុម្ពបាន។",
      ),
      D(
        "Use it before sending text through an ASCII-only channel. To see every non-ASCII character and its alternatives use the Encoding Compatibility Checker.",
        "ប្រើមុនផ្ញើអត្ថបទតាមបណ្ដាញ ASCII ប៉ុណ្ណោះ។ ដើម្បីមើលតួអក្សរមិនមែន ASCII ទាំងអស់ និងជម្រើសជំនួស សូមប្រើឧបករណ៍ពិនិត្យភាពឆបគ្នា។",
      ),
      D("The position is counted in Unicode code points, not UTF-16 units.", "ទីតាំងរាប់តាម code point របស់ Unicode មិនមែនឯកតា UTF-16 ទេ។"),
      [
        {
          ...bool("printableOnly", false),
          desc: D("Also reject control characters (except tab and line breaks).", "បដិសេធតួអក្សរគ្រប់គ្រងផងដែរ (លើកលែងតែ tab និងការចុះបន្ទាត់)។"),
        },
      ],
      [{ input: "Hello, World!" }, { input: "Caf\u00e9 menu", options: { printableOnly: true } }],
    ),
    (text, o) => {
      const cps = Array.from(text);
      const printOnly = o.bool("printableOnly", false);
      let nonAscii = 0;
      let ctl = 0;
      let first = -1;
      let firstWhy = "";
      cps.forEach((ch, i) => {
        const c = ch.codePointAt(0)!;
        const isCtl = (c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 127;
        if (c > 127) nonAscii++;
        else if (isCtl) ctl++;
        if (first < 0 && (c > 127 || (printOnly && isCtl))) {
          first = i;
          firstWhy =
            c > 127
              ? say(D("{c} is outside ASCII (above U+007F).", "{c} នៅក្រៅ ASCII (លើស U+007F)។"), { c: shown(ch) })
              : say(D("{c} is a control character.", "{c} ជាតួអក្សរគ្រប់គ្រង។"), { c: shown(ch) });
        }
      });
      const extra = { characters: cps.length, nonAsciiCharacters: nonAscii, controlCharacters: ctl };
      if (first >= 0) {
        const ch = cps[first];
        return report(
          {
            valid: false,
            pos: first + 1,
            char: shown(ch),
            reason: firstWhy,
            suggestions: nonAscii
              ? [say(D("Use UTF-8, or escape the character (\\uXXXX, &#N; or %XX).", "ប្រើ UTF-8 ឬ escape តួអក្សរ (\\uXXXX, &#N; ឬ %XX)។"))]
              : [say(D("Remove or visualise the control characters.", "លុប ឬបង្ហាញតួអក្សរគ្រប់គ្រង។"))],
            extra,
          },
          text,
        );
      }
      return report({ valid: true, normalized: text, decodedBytes: cps.length, suggestions: [], extra }, text);
    },
  ),

  "utf-8-validator": textTool(
    validatorMeta(
      "ឧបករណ៍ផ្ទៀងផ្ទាត់ UTF-8",
      D(
        "Validates UTF-8 at byte level (Unicode Table 3-7): overlong forms, surrogates, values above U+10FFFF, truncated or stray continuation bytes. Input as hex, Base64 or text.",
        "ផ្ទៀងផ្ទាត់ UTF-8 នៅកម្រិតបៃ (Unicode Table 3-7)៖ ទម្រង់ overlong surrogate តម្លៃលើស U+10FFFF និងបៃបន្តដែលដាច់ ឬលើស។ ទិន្នន័យជា hex, Base64 ឬអត្ថបទ។",
      ),
      D(
        "Use it for raw bytes from a file or network capture. The Unicode Validator is for text already decoded into a string.",
        "ប្រើសម្រាប់បៃឆៅពីឯកសារ ឬការចាប់បណ្ដាញ។ ឧបករណ៍ផ្ទៀងផ្ទាត់ Unicode សម្រាប់អត្ថបទដែលបានឌីកូដជាខ្សែរួច។",
      ),
      D(
        "In text mode only lone UTF-16 surrogates can be wrong, because a string is always re-encoded as valid UTF-8.",
        "ក្នុងរបៀបអត្ថបទ មានតែ surrogate UTF-16 ដាច់តែឯងប៉ុណ្ណោះដែលអាចខុស ព្រោះខ្សែតែងត្រូវបានអ៊ិនកូដជា UTF-8 ត្រឹមត្រូវ។",
      ),
      [inputFormatOpt("hex")],
      [
        { input: "48 65 6c 6c 6f 20 e1 9e 81 e1 9e 98 e1 9f 82 e1 9e 9a", options: { inputFormat: "hex" } },
        { input: "c3 28", options: { inputFormat: "hex" } },
      ],
    ),
    (text, o) => {
      const fmtName = o.choice("inputFormat", ["text", "hex", "base64", "binary", "decimal"], "hex");
      if (fmtName === "text") {
        const lone = text.search(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/);
        const bytes = new TextEncoder().encode(text).length;
        if (lone >= 0)
          return report(
            {
              valid: false,
              pos: lone + 1,
              char: shown(text[lone]),
              reason: say(
                D(
                  "Lone UTF-16 surrogate: it cannot be written as UTF-8 (it becomes U+FFFD).",
                  "surrogate UTF-16 ដាច់តែឯង៖ មិនអាចសរសេរជា UTF-8 បានទេ (វាក្លាយជា U+FFFD)។",
                ),
              ),
              suggestions: [],
              extra: { mode: "text" },
            },
            text,
          );
        return report({ valid: true, decodedBytes: bytes, suggestions: [], extra: { mode: "text", utf8Bytes: bytes } }, text);
      }
      const b = readBytes(text, fmtName);
      const r = checkUtf8(b);
      const extra = { bytes: b.length, codePoints: r.cps, asciiBytes: r.ascii, hasBom: b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf };
      if (r.err)
        return report(
          {
            valid: false,
            pos: r.err.at + 1,
            char: `0x${b[r.err.at].toString(16).padStart(2, "0")}`,
            reason: r.err.why,
            suggestions: r.err.fix ? [r.err.fix] : [],
            extra: {
              ...extra,
              byteOffsetHex: `0x${r.err.at.toString(16)}`,
              around: toHex(b.subarray(Math.max(0, r.err.at - 4), r.err.at + 5), " "),
            },
          },
          text,
        );
      return report(
        {
          valid: true,
          decodedBytes: b.length,
          normalized: toHex(b, " "),
          suggestions: extra.hasBom
            ? [say(D("A UTF-8 BOM (EF BB BF) is present; most tools do not need it.", "មាន BOM UTF-8 (EF BB BF) ឧបករណ៍ភាគច្រើនមិនត្រូវការទេ។"))]
            : [],
          extra,
        },
        text,
      );
    },
  ),

  "unicode-validator": textTool(
    validatorMeta(
      "ឧបករណ៍ផ្ទៀងផ្ទាត់ Unicode",
      D(
        "Checks that text is well-formed Unicode (UTF-16): lone surrogates, noncharacters, private-use and unassigned code points.",
        "ពិនិត្យថាអត្ថបទជា Unicode (UTF-16) ត្រឹមត្រូវ៖ surrogate ដាច់តែឯង noncharacter private-use និង code point ដែលមិនទាន់កំណត់។",
      ),
      D(
        "Use it on text that is already a string. For raw bytes use the UTF-8 Validator; for a per-character look use the Unicode Character Inspector.",
        "ប្រើលើអត្ថបទដែលជាខ្សែរួចហើយ។ សម្រាប់បៃឆៅ សូមប្រើឧបករណ៍ផ្ទៀងផ្ទាត់ UTF-8 ហើយចង់មើលតួអក្សរម្ដងមួយៗ សូមប្រើអ្នកត្រួតពិនិត្យតួអក្សរ Unicode។",
      ),
      D(
        "Unassigned means unassigned in the Unicode version of this browser; newer characters may show as unassigned in old browsers.",
        "មិនទាន់កំណត់ មានន័យថាមិនទាន់កំណត់ក្នុងកំណែ Unicode របស់កម្មវិធីរុករកនេះ តួអក្សរថ្មីអាចបង្ហាញជាមិនទាន់កំណត់ក្នុងកម្មវិធីរុករកចាស់។",
      ),
      [
        {
          ...bool("flagNoncharacters", true),
          desc: D(
            "Treat noncharacters (U+FDD0-U+FDEF, U+xFFFE/U+xFFFF) as errors.",
            "ចាត់ noncharacter (U+FDD0-U+FDEF, U+xFFFE/U+xFFFF) ជាកំហុស។",
          ),
        },
        { ...bool("flagPrivateUse", true), desc: D("List private-use code points as warnings.", "រាយ code point private-use ជាការព្រមាន។") },
        { ...bool("flagUnassigned", true), desc: D("List unassigned code points as warnings.", "រាយ code point ដែលមិនទាន់កំណត់ជាការព្រមាន។") },
      ],
      [
        { input: "Hello, \u1781\u17d2\u1798\u17c2\u179a" },
        { input: "A\ue000B\ufdd0", options: { flagNoncharacters: true, flagPrivateUse: true } },
      ],
    ),
    (text, o) => {
      const rows: { index: number; codePoint: string; kind: string }[] = [];
      let lone = 0;
      let nonchar = 0;
      let priv = 0;
      let unassigned = 0;
      let count = 0;
      let firstErr = -1;
      let firstErrWhy = "";
      let firstCh = "";
      for (let i = 0; i < text.length;) {
        const cp = text.codePointAt(i)!;
        const len = cp > 0xffff ? 2 : 1;
        const ch = text.slice(i, i + len);
        count++;
        const hex = `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
        let kind = "";
        if (cp >= 0xd800 && cp <= 0xdfff) {
          lone++;
          kind = "lone-surrogate";
        } else if ((cp >= 0xfdd0 && cp <= 0xfdef) || (cp & 0xfffe) === 0xfffe) {
          nonchar++;
          kind = "noncharacter";
        } else if (/\p{Co}/u.test(ch)) {
          priv++;
          kind = "private-use";
        } else if (/\p{Cn}/u.test(ch)) {
          unassigned++;
          kind = "unassigned";
        }
        const isErr = kind === "lone-surrogate" || (kind === "noncharacter" && o.bool("flagNoncharacters", true));
        const listed =
          isErr || (kind === "private-use" && o.bool("flagPrivateUse", true)) || (kind === "unassigned" && o.bool("flagUnassigned", true));
        if (kind && listed && rows.length < 50) rows.push({ index: i, codePoint: hex, kind });
        if (isErr && firstErr < 0) {
          firstErr = count;
          firstCh = hex;
          firstErrWhy =
            kind === "lone-surrogate"
              ? say(D("Lone surrogate: not well-formed UTF-16.", "surrogate ដាច់តែឯង៖ មិនមែន UTF-16 ត្រឹមត្រូវ។"))
              : say(
                  D(
                    "Noncharacter: reserved for internal use, not for interchange.",
                    "Noncharacter៖ បម្រុងទុកសម្រាប់ប្រើខាងក្នុង មិនសម្រាប់ផ្លាស់ប្ដូរទេ។",
                  ),
                );
        }
        i += len;
      }
      const sug: string[] = [];
      if (lone)
        sug.push(
          say(
            D(
              "Remove lone surrogates or replace them with U+FFFD; they come from cutting a string between the two halves of an emoji or other astral character.",
              "លុប surrogate ដាច់តែឯង ឬជំនួសដោយ U+FFFD ពួកវាកើតពីការកាត់ខ្សែរវាងពាក់កណ្ដាលទាំងពីរនៃ emoji ឬតួអក្សរ astral។",
            ),
          ),
        );
      if (priv)
        sug.push(
          say(
            D(
              "Private-use characters have no standard meaning; make sure the font and receiver agree.",
              "តួអក្សរ private-use គ្មានអត្ថន័យស្តង់ដារ ត្រូវប្រាកដថាពុម្ពអក្សរ និងអ្នកទទួលយល់ព្រមគ្នា។",
            ),
          ),
        );
      return report(
        {
          valid: firstErr < 0,
          pos: firstErr < 0 ? undefined : firstErr,
          char: firstErr < 0 ? undefined : firstCh,
          reason: firstErr < 0 ? undefined : firstErrWhy,
          normalized: lone ? text.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "\ufffd") : text,
          decodedBytes: new TextEncoder().encode(text).length,
          suggestions: sug,
          extra: { codePoints: count, loneSurrogates: lone, noncharacters: nonchar, privateUse: priv, unassigned, findings: rows },
        },
        text,
      );
    },
  ),

  "percent-encoding-validator": textTool(
    validatorMeta(
      "ឧបករណ៍ផ្ទៀងផ្ទាត់ Percent Encoding",
      D(
        "Checks percent-encoding (RFC 3986): malformed %XX, characters that should be encoded, lower-case hex digits and whether the decoded bytes are valid UTF-8.",
        "ពិនិត្យ percent-encoding (RFC 3986)៖ %XX មិនត្រឹមត្រូវ តួអក្សរដែលគួរអ៊ិនកូដ ខ្ទង់ hex អក្សរតូច និងថាបៃដែលឌីកូដជា UTF-8 ត្រឹមត្រូវឬអត់។",
      ),
      D(
        "Use it to debug a URL or query value that fails to decode. To encode or decode use the Percent Encoder / Decoder.",
        "ប្រើដើម្បីដោះស្រាយ URL ឬតម្លៃ query ដែលឌីកូដមិនបាន។ ដើម្បីអ៊ិនកូដ ឬឌីកូដ សូមប្រើ Percent Encoder / Decoder។",
      ),
      D(
        "It validates the percent syntax, not the URL structure (scheme, host ...).",
        "វាផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ percent មិនមែនរចនាសម្ព័ន្ធ URL ទេ (scheme, host ...)។",
      ),
      [
        {
          ...bool("plusAsSpace", false),
          desc: D("Treat + as an encoded space (form encoding).", "ចាត់ + ជាចន្លោះដែលបានអ៊ិនកូដ (form encoding)។"),
        },
        {
          ...bool("strictUnreserved", false),
          desc: D(
            "Report raw characters outside the RFC 3986 unreserved/reserved sets.",
            "រាយការណ៍តួអក្សរឆៅក្រៅសំណុំ unreserved/reserved របស់ RFC 3986។",
          ),
        },
      ],
      [
        { input: "Hello%20World%21%20%E1%9E%81%E1%9F%92%E1%9E%98%E1%9F%82%E1%9E%9A" },
        { input: "a%2fb%ZZ c", options: { strictUnreserved: true } },
      ],
    ),
    (text, o) => {
      const strict = o.bool("strictUnreserved", false);
      const warnings: string[] = [];
      let n = 0;
      let lower = 0;
      for (let i = 0; i < text.length; i++) {
        if (text[i] !== "%") continue;
        const h = text.slice(i + 1, i + 3);
        if (!/^[0-9a-fA-F]{2}$/.test(h)) {
          return report(
            {
              valid: false,
              pos: i + 1,
              char: "%",
              reason: say(D("% must be followed by two hex digits, found {f}.", "% ត្រូវតាមដោយខ្ទង់ hex ពីរ ប៉ុន្តែឃើញ {f}។"), {
                f: JSON.stringify(text.slice(i + 1, i + 3)),
              }),
              suggestions: [say(D("If the % is a literal percent sign, encode it as %25.", "បើ % ជាសញ្ញាភាគរយពិត សូមអ៊ិនកូដជា %25។"))],
              extra: { encodedBytes: n },
            },
            text,
          );
        }
        if (/[a-f]/.test(h)) lower++;
        n++;
        i += 2;
      }
      const raw = text.replace(/%[0-9a-fA-F]{2}/g, "");
      const need = strict ? raw.search(/[^A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=]/) : raw.search(/[\s"<>\\^`{|}]|[^\x00-\x7f]/);
      if (need >= 0)
        warnings.push(
          say(D("Contains the raw character {c} which should be percent-encoded.", "មានតួអក្សរឆៅ {c} ដែលគួរ percent-encode។"), {
            c: shown(raw[need]),
          }),
        );
      if (lower)
        warnings.push(
          say(
            D(
              "{n} lower-case hex escape(s): RFC 3986 section 2.1 recommends upper case.",
              "escape hex អក្សរតូច {n}៖ RFC 3986 ផ្នែក 2.1 ណែនាំអក្សរធំ។",
            ),
            { n: lower },
          ),
        );
      if (!o.bool("plusAsSpace", false) && text.includes("+"))
        warnings.push(
          say(D("A + stays a plus sign here; in form data it means a space.", "+ នៅតែជាសញ្ញាបូកនៅទីនេះ ក្នុងទិន្នន័យ form វាមានន័យថាចន្លោះ។")),
        );
      const bytes = percentDecodeBytes(text, o.bool("plusAsSpace", false));
      let utf8ok = true;
      try {
        new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        utf8ok = false;
      }
      if (!utf8ok)
        warnings.push(
          say(
            D(
              "The decoded bytes are not valid UTF-8: the source charset may be Latin-1 or the data was cut.",
              "បៃដែលឌីកូដមិនមែន UTF-8 ត្រឹមត្រូវទេ៖ សំណុំតួអក្សរប្រភពប្រហែលជា Latin-1 ឬទិន្នន័យត្រូវបានកាត់។",
            ),
          ),
        );
      if (/%25[0-9a-fA-F]{2}/.test(text))
        warnings.push(say(D("Contains %25XX: this may be double-encoded.", "មាន %25XX៖ ប្រហែលជាត្រូវបានអ៊ិនកូដពីរដង។")));
      return report(
        {
          valid: true,
          normalized: text.replace(/%[0-9a-f]{2}/g, (m) => m.toUpperCase()),
          decodedBytes: bytes.length,
          suggestions: warnings,
          extra: { encodedBytes: n, decodedIsUtf8: utf8ok },
        },
        text,
      );
    },
  ),
};

interface Utf8Err {
  at: number;
  why: string;
  fix?: string;
}

/** Byte-level UTF-8 check per Unicode Table 3-7 (exported for tests). */
export function checkUtf8(b: Uint8Array): { cps: number; ascii: number; err?: Utf8Err } {
  let i = 0;
  let cps = 0;
  let ascii = 0;
  const bad = (at: number, why: Pair, fix?: Pair, v?: Record<string, string | number>): { cps: number; ascii: number; err: Utf8Err } => ({
    cps,
    ascii,
    err: { at, why: say(why, v), fix: fix ? say(fix) : undefined },
  });
  const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");
  while (i < b.length) {
    const c = b[i];
    if (c < 0x80) {
      ascii++;
      cps++;
      i++;
      continue;
    }
    if (c < 0xc2) {
      return c < 0xc0
        ? bad(
            i,
            D("Stray continuation byte 0x{b} without a lead byte.", "បៃបន្ត 0x{b} ដោយគ្មានបៃនាំមុខ។"),
            D(
              "Check the byte before it: the sequence was cut or a different charset was used.",
              "ពិនិត្យបៃមុននេះ៖ លំដាប់ត្រូវបានកាត់ ឬប្រើសំណុំតួអក្សរផ្សេង។",
            ),
            { b: hex(c) },
          )
        : bad(
            i,
            D(
              "0x{b} is an overlong 2-byte lead (it would encode U+0000-U+007F).",
              "0x{b} ជាបៃនាំមុខ 2 បៃ overlong (វានឹងអ៊ិនកូដ U+0000-U+007F)។",
            ),
            D("Overlong forms are rejected for security reasons.", "ទម្រង់ overlong ត្រូវបានបដិសេធដើម្បីសុវត្ថិភាព។"),
            { b: hex(c) },
          );
    }
    if (c > 0xf4)
      return bad(
        i,
        D("0x{b} can never appear in UTF-8 (lead bytes stop at 0xF4).", "0x{b} មិនអាចលេចក្នុង UTF-8 ទេ (បៃនាំមុខឈប់នៅ 0xF4)។"),
        D("The data is probably not UTF-8 (try Latin-1 or Windows-1252).", "ទិន្នន័យប្រហែលជាមិនមែន UTF-8 ទេ (សាកល្បង Latin-1 ឬ Windows-1252)។"),
        { b: hex(c) },
      );
    const need = c < 0xe0 ? 1 : c < 0xf0 ? 2 : 3;
    let lo = 0x80;
    let hi = 0xbf;
    if (c === 0xe0) lo = 0xa0;
    else if (c === 0xed) hi = 0x9f;
    else if (c === 0xf0) lo = 0x90;
    else if (c === 0xf4) hi = 0x8f;
    for (let k = 1; k <= need; k++) {
      const x = b[i + k];
      if (x === undefined)
        return bad(
          i,
          D(
            "The sequence starting with 0x{b} is truncated: {n} more byte(s) expected.",
            "លំដាប់ដែលចាប់ផ្ដើមដោយ 0x{b} ត្រូវបានកាត់៖ រំពឹងបៃបន្ថែម {n}។",
          ),
          D("The data was cut in the middle of a character.", "ទិន្នន័យត្រូវបានកាត់ពាក់កណ្ដាលតួអក្សរ។"),
          { b: hex(c), n: need - k + 1 },
        );
      const l = k === 1 ? lo : 0x80;
      const h = k === 1 ? hi : 0xbf;
      if (x < l || x > h) {
        const why: Pair =
          k === 1 && c === 0xe0 && x < 0xa0
            ? D("Overlong 3-byte form.", "ទម្រង់ 3 បៃ overlong។")
            : k === 1 && c === 0xf0 && x < 0x90
              ? D("Overlong 4-byte form.", "ទម្រង់ 4 បៃ overlong។")
              : k === 1 && c === 0xed
                ? D(
                    "Encoded UTF-16 surrogate (U+D800-U+DFFF), which is not allowed in UTF-8.",
                    "surrogate UTF-16 ដែលបានអ៊ិនកូដ (U+D800-U+DFFF) មិនអនុញ្ញាតក្នុង UTF-8 ទេ។",
                  )
                : k === 1 && c === 0xf4
                  ? D("Code point above U+10FFFF.", "code point លើស U+10FFFF។")
                  : D(
                      "Byte 0x{x} is not a valid continuation byte (0x80-0xBF) after 0x{b}.",
                      "បៃ 0x{x} មិនមែនជាបៃបន្តត្រឹមត្រូវ (0x80-0xBF) បន្ទាប់ពី 0x{b} ទេ។",
                    );
        return bad(i + k, why, D("Re-check the source encoding.", "ពិនិត្យការអ៊ិនកូដប្រភពម្ដងទៀត។"), { x: hex(x), b: hex(c) });
      }
    }
    cps++;
    i += need + 1;
  }
  return { cps, ascii };
}
