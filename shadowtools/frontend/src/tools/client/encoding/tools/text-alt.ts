/* Text and alternative encodings: Morse, ROT13/47, Caesar, Atbash, Braille, NATO, leetspeak, Bacon, tap code, uuencode, xxencode. */
import type { Opts } from "../../shared/opts";
import { ERR, fail } from "../core/errors";
import { bool, num, sel, str, textOut, textTool, type EncTool } from "../core/spec";
import { clip, modeOpt } from "./enc-common";
import { BRAILLE_TOOLS } from "./text-braille";
import { CODE_TOOLS } from "./text-codes";
import { UU_TOOLS } from "./text-uu";
import { MODES, UNKNOWN, stats, unknownChar, unknownOpt } from "./text-common";

// ---- Morse -------------------------------------------------------------------------------------------------------------------
const MORSE: Record<string, string> = {
  A: ".-",
  B: "-...",
  C: "-.-.",
  D: "-..",
  E: ".",
  F: "..-.",
  G: "--.",
  H: "....",
  I: "..",
  J: ".---",
  K: "-.-",
  L: ".-..",
  M: "--",
  N: "-.",
  O: "---",
  P: ".--.",
  Q: "--.-",
  R: ".-.",
  S: "...",
  T: "-",
  U: "..-",
  V: "...-",
  W: ".--",
  X: "-..-",
  Y: "-.--",
  Z: "--..",
  "0": "-----",
  "1": ".----",
  "2": "..---",
  "3": "...--",
  "4": "....-",
  "5": ".....",
  "6": "-....",
  "7": "--...",
  "8": "---..",
  "9": "----.",
  ".": ".-.-.-",
  ",": "--..--",
  ":": "---...",
  "?": "..--..",
  "'": ".----.",
  "-": "-....-",
  "/": "-..-.",
  "(": "-.--.",
  ")": "-.--.-",
  '"': ".-..-.",
  "=": "-...-",
  "+": ".-.-.",
  "@": ".--.-.",
  "!": "-.-.--",
  "&": ".-...",
  ";": "-.-.-.",
  _: "..--.-",
  $: "...-..-",
  Ä: ".-.-",
  Ö: "---.",
  Ü: "..--",
  Å: ".--.-",
  Ç: "-.-..",
  É: "..-..",
  Ñ: "--.--",
  È: ".-..-",
  Ð: "..--.",
  Þ: ".--..",
};
const PROSIGNS: Record<string, string> = {
  AR: ".-.-.",
  SK: "...-.-",
  KA: "-.-.-",
  BT: "-...-",
  AS: ".-...",
  KN: "-.--.",
  HH: "........",
  SOS: "...---...",
  VE: "...-.",
  CL: "-.-..-..",
};
const MORSE_REV = new Map<string, string>(Object.entries(MORSE).map(([c, code]) => [code, c]));
const PROSIGN_REV = new Map<string, string>(Object.entries(PROSIGNS).map(([n, code]) => [code, n]));
const TYPO: Record<string, string> = {
  "\u2019": "'",
  "\u2018": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u2212": "-",
};

function morseEncode(text: string, o: Opts): { out: string; chars: number } {
  const dot = o.str("dot", ".") ?? ".";
  const dash = o.str("dash", "-") ?? "-";
  const unknown = o.choice("unknown", UNKNOWN, "error");
  const prosigns = o.bool("prosigns", false);
  const wordSep = o.choice("wordSeparator", ["slash", "spaces"], "slash") === "slash" ? " / " : "   ";
  const skin = (code: string): string => code.replace(/\./g, dot).replace(/-/g, dash);
  let chars = 0;
  let pos = 0;
  const lines = text.split(/\r\n|\r|\n/).map((line) => {
    const words = line
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => {
        const letters: string[] = [];
        for (let i = 0; i < word.length;) {
          const rest = word.slice(i);
          const pm = prosigns ? /^<([A-Za-z]{2,3})>/.exec(rest) : null;
          if (pm && PROSIGNS[pm[1].toUpperCase()]) {
            letters.push(skin(PROSIGNS[pm[1].toUpperCase()]));
            i += pm[0].length;
            pos += pm[0].length;
            chars++;
            continue;
          }
          const cp = word.codePointAt(i)!;
          const ch = String.fromCodePoint(cp);
          i += ch.length;
          pos += ch.length;
          const norm = (TYPO[ch] ?? ch).toUpperCase();
          if (MORSE[norm]) {
            letters.push(skin(MORSE[norm]));
            chars++;
          } else if (unknown === "error") unknownChar("Morse", ch, pos);
          else if (unknown === "keep") letters.push(ch);
        }
        return letters.join(" ");
      });
    pos++;
    return words.filter(Boolean).join(wordSep);
  });
  return { out: lines.join("\n"), chars };
}

function morseDecode(text: string, o: Opts): { out: string; chars: number } {
  const dot = o.str("dot", ".") ?? ".";
  const dash = o.str("dash", "-") ?? "-";
  const unknown = o.choice("unknown", UNKNOWN, "error");
  const prosigns = o.bool("prosigns", false);
  let chars = 0;
  const lines = text.split(/\r\n|\r|\n/).map((line, li) => {
    let l = line.replace(/[\u00b7\u2022\u2219\u25cf]/g, ".").replace(/[\u2212\u2013\u2014_]/g, "-");
    if (dot !== ".") l = l.split(dot).join(".");
    if (dash !== "-") l = l.split(dash).join("-");
    return l
      .trim()
      .split(/\s*[/|]\s*|\s{3,}/)
      .map((word) =>
        word
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .map((tok) => {
            if (!/^[.-]+$/.test(tok)) {
              if (unknown === "error")
                return fail(
                  "UNKNOWN_CODE",
                  [
                    '"{token}" on line {line} is not a Morse code (use dots and dashes).',
                    '"{token}" នៅបន្ទាត់ {line} មិនមែនជាកូដ Morse ទេ (ប្រើចំណុច និងសញ្ញាដាច់)។',
                  ],
                  { token: clip(tok, 20), line: li + 1 },
                );
              return unknown === "keep" ? tok : "";
            }
            const pros = PROSIGN_REV.get(tok);
            const ch = MORSE_REV.get(tok);
            const hit = prosigns && pros ? `<${pros}>` : (ch ?? (pros && prosigns ? `<${pros}>` : undefined));
            if (hit === undefined) {
              if (unknown === "error")
                return fail(
                  "UNKNOWN_CODE",
                  [
                    'The code "{token}" on line {line} is not in the ITU Morse table.',
                    'កូដ "{token}" នៅបន្ទាត់ {line} មិនមាននៅក្នុងតារាង Morse របស់ ITU ទេ។',
                  ],
                  { token: clip(tok, 20), line: li + 1 },
                );
              return unknown === "keep" ? tok : "";
            }
            chars++;
            return hit;
          })
          .join(""),
      )
      .filter((w) => w !== "")
      .join(" ");
  });
  return { out: lines.join("\n"), chars };
}

const morse = textTool(
  {
    nameKh: "Morse Code អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Converts text to International Morse (ITU-R M.1677-1 letters, digits and punctuation) with / between words, and reads Morse back, tolerating spacing and dot or dash look-alikes.",
      "បំប្លែងអត្ថបទទៅ Morse អន្តរជាតិ (អក្សរ លេខ និងវណ្ណយុត្តិតាម ITU-R M.1677-1) ដោយ / រវាងពាក្យ ហើយអាន Morse ត្រឡប់វិញ ដោយអនុគ្រោះចន្លោះ និងសញ្ញាចំណុច ឬសញ្ញាដាច់ដែលស្រដៀងគ្នា។",
    ],
    use: [
      "Use it for radio, puzzles and accessibility demos. For a letter-by-letter spelling alphabet use NATO; for number-grid signalling use Tap Code.",
      "ប្រើសម្រាប់វិទ្យុល្បែងផ្គុំរូប និងការបង្ហាញភាពងាយស្រួល។ សម្រាប់អក្ខរក្រមប្រកបតួម្តងមួយ ប្រើ NATO; សម្រាប់សញ្ញាតារាងលេខ ប្រើ Tap Code។",
    ],
    options: [
      modeOpt,
      str("dot", ".", [
        "Character written for a dot (any single character; decoding also accepts the middle dot and bullet).",
        "តួសរសេរសម្រាប់ចំណុច (តួតែមួយណាមួយ; ការឌីកូដទទួលយកចំណុចកណ្តាល និងចំណុចពណ៌ខ្មៅផងដែរ)។",
      ]),
      str("dash", "-", [
        "Character written for a dash (decoding also accepts en dash, em dash, minus and underscore).",
        "តួសរសេរសម្រាប់សញ្ញាដាច់ (ការឌីកូដទទួលយក en dash em dash សញ្ញាដក និង underscore ផងដែរ)។",
      ]),
      sel("wordSeparator", ["slash", "spaces"], "slash", [
        'Encode: separate words with " / " or with three spaces (decoding reads both).',
        'អ៊ិនកូដ៖ បំបែកពាក្យដោយ " / " ឬដកឃ្លាបី (ការឌីកូដអានទាំងពីរ)។',
      ]),
      bool("prosigns", false, [
        "Support prosigns such as <AR>, <SK>, <BT>, <SOS>: write them in angle brackets when encoding; decoding then shows them instead of + = & (.",
        "គាំទ្រ prosign ដូចជា <AR> <SK> <BT> <SOS>៖ សរសេរក្នុងតង្កៀបមុំពេលអ៊ិនកូដ; ការឌីកូដបង្ហាញវាជំនួស + = & (។",
      ]),
      unknownOpt(),
    ],
    samples: [{ input: "SOS Help 123!" }, { input: ".-.-. .... .. / -.-. --- -.. . ..--..", options: { mode: "decode", prosigns: true } }],
    limits: [
      "Letters are upper-cased and accents map only to the ITU extensions (Ä Ö Ü Å Ç É Ñ È Ð Þ). Characters such as ! & ; _ $ are common extensions and not part of ITU-R M.1677-1. Decoded text is always upper case.",
      "អក្សរត្រូវបានប្តូរជាអក្សរធំ ហើយសំឡេងសញ្ញាផ្គូផ្គងតែផ្នែកបន្ថែម ITU (Ä Ö Ü Å Ç É Ñ È Ð Þ)។ តួដូចជា ! & ; _ $ ជាផ្នែកបន្ថែមទូទៅ មិនមែនជាផ្នែកនៃ ITU-R M.1677-1 ទេ។ អត្ថបទដែលបានឌីកូដជាអក្សរធំជានិច្ច។",
    ],
  },
  (text, o) => {
    const r = o.choice("mode", MODES, "encode") === "encode" ? morseEncode(text, o) : morseDecode(text, o);
    return textOut(r.out, "morse.txt", stats(text, r.out, { symbols: r.chars }));
  },
);

// ---- ROT13 / ROT47 / Caesar / Atbash ---------------------------------------------------------------------------------------
function shiftLetters(text: string, shift: number, digits = false, digitShift = 5): string {
  const out: string[] = [];
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (ch.length === 1 && c >= 65 && c <= 90) out.push(String.fromCharCode(65 + ((((c - 65 + shift) % 26) + 26) % 26)));
    else if (ch.length === 1 && c >= 97 && c <= 122) out.push(String.fromCharCode(97 + ((((c - 97 + shift) % 26) + 26) % 26)));
    else if (digits && ch.length === 1 && c >= 48 && c <= 57)
      out.push(String.fromCharCode(48 + ((((c - 48 + digitShift) % 10) + 10) % 10)));
    else out.push(ch);
  }
  return out.join("");
}

const countChanged = (a: string, b: string): number => {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
};

const rot13 = textTool(
  {
    nameKh: "ROT13 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Rotates every Latin letter by 13 places, so the same operation encodes and decodes; optionally rotates digits by 5 (ROT13.5).",
      "បង្វិលអក្សរឡាតាំងនីមួយៗ 13 ទីតាំង ដូច្នេះប្រតិបត្តិការដដែលអ៊ិនកូដ និងឌីកូដ; ជាជម្រើសបង្វិលលេខ 5 (ROT13.5)។",
    ],
    use: [
      "Use it to hide spoilers or puzzle answers lightly. For other shifts use Caesar; for all printable ASCII use ROT47.",
      "ប្រើដើម្បីលាក់ចម្លើយល្បែង ឬ spoiler ស្រាលៗ។ សម្រាប់ការផ្លាស់ប្តូរផ្សេង ប្រើ Caesar; សម្រាប់ ASCII ដែលបោះពុម្ពបានទាំងអស់ ប្រើ ROT47។",
    ],
    options: [bool("digits", false, ["Also rotate the digits 0-9 by 5 (ROT13.5 / ROT18).", "បង្វិលលេខ 0-9 ដោយ 5 ផងដែរ (ROT13.5 / ROT18)។"])],
    samples: [{ input: "Hello, World!" }, { input: "Call 555-0199 at 9am", options: { digits: true } }],
    limits: [
      "ROT13 is obfuscation, not encryption. It rotates only A-Z and a-z; accents and other scripts are unchanged.",
      "ROT13 ជាការបិទបាំង មិនមែនការអ៊ិនគ្រីបទេ។ វាបង្វិលតែ A-Z និង a-z; សំឡេងសញ្ញា និងអក្សរផ្សេងមិនប្រែប្រួល។",
    ],
  },
  (text, o) => {
    const out = shiftLetters(text, 13, o.bool("digits", false));
    return textOut(out, "rot13.txt", stats(text, out, { changed: countChanged(text, out) }));
  },
);

const rot47 = textTool(
  {
    nameKh: "ROT47 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Rotates all printable ASCII characters (33 to 126: letters, digits and symbols) by 47 places; other amounts are available and decoding reverses the shift.",
      "បង្វិលតួ ASCII ដែលបោះពុម្ពបានទាំងអស់ (33 ដល់ 126៖ អក្សរ លេខ និងនិមិត្តសញ្ញា) 47 ទីតាំង; មានចំនួនផ្សេងទៀត ហើយការឌីកូដបញ្ច្រាសការផ្លាស់ប្តូរ។",
    ],
    use: [
      "Use it when digits and punctuation must be scrambled too. For letters only use ROT13.",
      "ប្រើពេលត្រូវលាយលេខ និងវណ្ណយុត្តិផងដែរ។ សម្រាប់តែអក្សរ ប្រើ ROT13។",
    ],
    options: [
      modeOpt,
      num("amount", 47, 1, 93, [
        "Rotation amount over the 94 printable characters (47 is its own inverse).",
        "ចំនួនបង្វិលលើតួដែលបោះពុម្ពបាន 94 (47 ជាអ៊ីនវើសរបស់ខ្លួនឯង)។",
      ]),
    ],
    samples: [{ input: "Hello, World! 123" }, { input: "x:Xx:ypb 7D@>", options: { mode: "decode", amount: 12 } }],
    limits: [
      "Obfuscation only. Spaces, control characters and non-ASCII characters are unchanged.",
      "ការបិទបាំងប៉ុណ្ណោះ។ ដកឃ្លា តួបញ្ជា និងតួមិនមែន ASCII មិនប្រែប្រួលទេ។",
    ],
  },
  (text, o) => {
    const amt = o.int("amount", 47, 1, 93) * (o.choice("mode", MODES, "encode") === "encode" ? 1 : -1);
    const out = Array.from(text, (ch) => {
      const c = ch.charCodeAt(0);
      return ch.length === 1 && c >= 33 && c <= 126 ? String.fromCharCode(33 + ((((c - 33 + amt) % 94) + 94) % 94)) : ch;
    }).join("");
    return textOut(out, "rot47.txt", stats(text, out, { changed: countChanged(text, out) }));
  },
);

const EN_FREQ = [
  8.17, 1.49, 2.78, 4.25, 12.7, 2.23, 2.02, 6.09, 6.97, 0.15, 0.77, 4.03, 2.41, 6.75, 7.51, 1.93, 0.1, 5.99, 6.33, 9.06, 2.76, 0.98, 2.36,
  0.15, 1.97, 0.07,
];

/** Chi-squared distance from English letter frequencies (smaller = more English). */
function englishDistance(text: string): number {
  const counts = new Array<number>(26).fill(0);
  let n = 0;
  for (const ch of text.toLowerCase()) {
    const c = ch.charCodeAt(0) - 97;
    if (ch.length === 1 && c >= 0 && c < 26) {
      counts[c]++;
      n++;
    }
  }
  if (!n) return Number.POSITIVE_INFINITY;
  return counts.reduce((s, k, i) => s + (k - (EN_FREQ[i] * n) / 100) ** 2 / ((EN_FREQ[i] * n) / 100), 0);
}

const caesar = textTool(
  {
    nameKh: "Caesar Cipher អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Shifts letters by a chosen amount (0-25) to encode or decode, keeping case and non-letters, and can try all 25 shifts and rank them by how English they look.",
      "ផ្លាស់ប្តូរអក្សរតាមចំនួនដែលបានជ្រើស (0-25) ដើម្បីអ៊ិនកូដ ឬឌីកូដ ដោយរក្សាអក្សរធំតូច និងតួមិនមែនអក្សរ ហើយអាចសាកល្បងទាំង 25 ការផ្លាស់ប្តូរ និងចាត់ថ្នាក់តាមភាពដូចភាសាអង់គ្លេស។",
    ],
    use: [
      "Use it for classic shift ciphers or to crack one without the key via brute force. ROT13 is the fixed shift of 13; Atbash reverses the alphabet.",
      "ប្រើសម្រាប់ cipher ផ្លាស់ប្តូរបុរាណ ឬដើម្បីបំបែកវាដោយគ្មានកូនសោតាមការសាកល្បងទាំងអស់។ ROT13 ជាការផ្លាស់ប្តូរថេរ 13; Atbash បញ្ច្រាសអក្ខរក្រម។",
    ],
    options: [
      sel("mode", ["encode", "decode", "bruteforce"], "encode"),
      num("shift", 3, 0, 25, [
        "Number of places to shift (decode shifts backwards). Ignored in bruteforce mode.",
        "ចំនួនទីតាំងដែលត្រូវផ្លាស់ប្តូរ (ការឌីកូដផ្លាស់ប្តូរថយក្រោយ)។ មិនប្រើក្នុងរបៀប bruteforce។",
      ]),
    ],
    samples: [
      { input: "Hello, World!", options: { shift: 3 } },
      { input: "Wkh txlfn eurzq ira mxpsv ryhu wkh odcb grj", options: { mode: "bruteforce" } },
    ],
    limits: [
      "Only A-Z and a-z are shifted. Brute force ranks candidates with English letter frequencies, which is unreliable for very short texts or other languages. Input is capped at 100,000 characters.",
      "ផ្លាស់ប្តូរតែ A-Z និង a-z ប៉ុណ្ណោះ។ bruteforce ចាត់ថ្នាក់បេក្ខជនតាមប្រេកង់អក្សរអង់គ្លេស ដែលមិនគួរទុកចិត្តសម្រាប់អត្ថបទខ្លីខ្លាំង ឬភាសាផ្សេង។ ទិន្នន័យកំណត់ត្រឹម 100,000 តួអក្សរ។",
    ],
  },
  (text, o) => {
    const mode = o.choice("mode", ["encode", "decode", "bruteforce"], "encode");
    const shift = o.int("shift", 3, 0, 25);
    if (mode !== "bruteforce") {
      const out = shiftLetters(text, mode === "encode" ? shift : -shift);
      return textOut(out, "caesar.txt", stats(text, out, { shift }));
    }
    if (text.length > 100_000) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "100,000 characters" });
    const multi = /\n/.test(text);
    let best = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    const lines: string[] = [];
    for (let k = 0; k < 26; k++) {
      const dec = shiftLetters(text, -k);
      const score = englishDistance(dec);
      if (score < bestScore) {
        bestScore = score;
        best = k;
      }
      lines.push(multi ? `--- shift ${k} ---\n${dec}` : `${String(k).padStart(2, "0")}: ${dec}`);
    }
    const out = lines.join("\n");
    return textOut(out, "caesar-bruteforce.txt", stats(text, out, { mostLikelyShift: best, shiftsTried: 26 }));
  },
);

const atbash = textTool(
  {
    nameKh: "Atbash Cipher អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Mirrors the alphabet (A becomes Z, B becomes Y ...) keeping case; the same operation encodes and decodes, with optional digit mirroring (0 and 9).",
      "ឆ្លុះអក្ខរក្រម (A ក្លាយជា Z, B ក្លាយជា Y ...) ដោយរក្សាអក្សរធំតូច; ប្រតិបត្តិការដដែលអ៊ិនកូដ និងឌីកូដ ជាមួយការឆ្លុះលេខ (0 និង 9) ជាជម្រើស។",
    ],
    use: [
      "Use it for the ancient Hebrew-style mirror cipher. For a numeric shift use Caesar.",
      "ប្រើសម្រាប់ cipher ឆ្លុះបែបហេប្រឺបុរាណ។ សម្រាប់ការផ្លាស់ប្តូរជាលេខ ប្រើ Caesar។",
    ],
    options: [bool("digits", false, ["Also mirror digits (0 becomes 9, 1 becomes 8 ...).", "ឆ្លុះលេខផងដែរ (0 ក្លាយជា 9, 1 ក្លាយជា 8 ...)។"])],
    samples: [{ input: "Hello, World!" }, { input: "Room 101 is open", options: { digits: true } }],
    limits: ["Obfuscation only; only A-Z, a-z (and optionally 0-9) are mirrored.", "ការបិទបាំងប៉ុណ្ណោះ; ឆ្លុះតែ A-Z, a-z (និង 0-9 ជាជម្រើស)។"],
  },
  (text, o) => {
    const digits = o.bool("digits", false);
    const out = Array.from(text, (ch) => {
      const c = ch.charCodeAt(0);
      if (ch.length !== 1) return ch;
      if (c >= 65 && c <= 90) return String.fromCharCode(155 - c);
      if (c >= 97 && c <= 122) return String.fromCharCode(219 - c);
      if (digits && c >= 48 && c <= 57) return String.fromCharCode(105 - c);
      return ch;
    }).join("");
    return textOut(out, "atbash.txt", stats(text, out, { changed: countChanged(text, out) }));
  },
);

// ---- Registry ----------------------------------------------------------------------------------------------------------------
export const TEXT_ALT_TOOLS: Record<string, EncTool> = {
  "morse-code-encoder-decoder": morse,
  "rot13-encoder-decoder": rot13,
  "rot47-encoder-decoder": rot47,
  "caesar-cipher-encoder-decoder": caesar,
  "atbash-cipher-encoder-decoder": atbash,
  ...BRAILLE_TOOLS,
  ...CODE_TOOLS,
  ...UU_TOOLS,
};
