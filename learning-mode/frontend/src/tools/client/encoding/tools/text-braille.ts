/* Grade 1 English Braille converter and decoder. */
import type { Opts } from "../../shared/opts";
import { type Pair } from "../core/errors";
import { sel, textOut, textTool, type EncTool } from "../core/spec";
import { UNKNOWN, stats, unknownChar, unknownOpt } from "./text-common";

// ---- Braille -----------------------------------------------------------------------------------------------------------------
const cell = (...dots: number[]): string => String.fromCharCode(0x2800 + dots.reduce((s, d) => s | (1 << (d - 1)), 0));
const LETTER_DOTS = [
  [1],
  [1, 2],
  [1, 4],
  [1, 4, 5],
  [1, 5],
  [1, 2, 4],
  [1, 2, 4, 5],
  [1, 2, 5],
  [2, 4],
  [2, 4, 5],
  [1, 3],
  [1, 2, 3],
  [1, 3, 4],
  [1, 3, 4, 5],
  [1, 3, 5],
  [1, 2, 3, 4],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 5],
  [2, 3, 4],
  [2, 3, 4, 5],
  [1, 3, 6],
  [1, 2, 3, 6],
  [2, 4, 5, 6],
  [1, 3, 4, 6],
  [1, 3, 4, 5, 6],
  [1, 3, 5, 6],
];
const BR_LETTER = new Map<string, string>(LETTER_DOTS.map((d, i) => [String.fromCharCode(97 + i), cell(...d)]));
const BR_LETTER_REV = new Map<string, string>([...BR_LETTER].map(([l, c]) => [c, l]));
const DIGIT_LETTER = "jabcdefghi";
const NUMBER_SIGN = cell(3, 4, 5, 6);
const CAPITAL = cell(6);
const GRADE1 = cell(5, 6);
const BR_PUNCT: Record<string, string> = {
  ",": cell(2),
  ";": cell(2, 3),
  ":": cell(2, 5),
  ".": cell(2, 5, 6),
  "!": cell(2, 3, 5),
  "?": cell(2, 3, 6),
  "'": cell(3),
  "-": cell(3, 6),
  "(": cell(5) + cell(1, 2, 6),
  ")": cell(5) + cell(3, 4, 5),
  "/": cell(4, 5, 6) + cell(3, 4),
  "\u201c": cell(4, 5) + cell(2, 3, 6),
  "\u201d": cell(4, 5) + cell(3, 5, 6),
  "\u2018": CAPITAL + cell(2, 3, 6),
  "\u2019": CAPITAL + cell(3, 5, 6),
};
const BR_PUNCT_REV = new Map<string, string>(Object.entries(BR_PUNCT).map(([c, b]) => [b, c]));
const BLANK = "\u2800";

function brailleEncode(text: string, o: Opts): { out: string; cells: number } {
  const unknown = o.choice("unknown", UNKNOWN, "error");
  const blank = o.choice("space", ["space", "braille"], "space") === "braille" ? BLANK : " ";
  const chars = Array.from(text.normalize("NFC"));
  const out: string[] = [];
  let numeric = false;
  let dq = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const lower = ch.toLowerCase();
    if (/[A-Za-z]/.test(ch)) {
      if (numeric && /[a-j]/i.test(ch)) out.push(GRADE1);
      numeric = false;
      if (ch !== lower) {
        let j = i;
        while (j < chars.length && /[A-Z]/.test(chars[j])) j++;
        if (j - i >= 2 && !/[a-z]/.test(chars[j] ?? "")) {
          out.push(CAPITAL + CAPITAL);
          for (; i < j; i++) out.push(BR_LETTER.get(chars[i].toLowerCase())!);
          i--;
          continue;
        }
        out.push(CAPITAL);
      }
      out.push(BR_LETTER.get(lower)!);
    } else if (/[0-9]/.test(ch)) {
      if (!numeric) out.push(NUMBER_SIGN);
      numeric = true;
      out.push(BR_LETTER.get(DIGIT_LETTER[Number(ch)])!);
    } else if (numeric && (ch === "." || ch === ",") && /[0-9]/.test(chars[i + 1] ?? "")) out.push(BR_PUNCT[ch]);
    else if (ch === " " || ch === "\t") {
      numeric = false;
      out.push(blank);
    } else if (ch === "\n" || ch === "\r") {
      numeric = false;
      out.push(ch);
    } else {
      numeric = false;
      if (ch === '"') {
        out.push(dq ? cell(4, 5) + cell(3, 5, 6) : cell(4, 5) + cell(2, 3, 6));
        dq = !dq;
      } else if (BR_PUNCT[ch]) out.push(BR_PUNCT[ch]);
      else if (unknown === "error") unknownChar("Braille", ch, i + 1);
      else if (unknown === "keep") out.push(ch);
    }
  }
  const joined = out.join("");
  return { out: joined, cells: Array.from(joined).filter((c) => c >= BLANK && c <= "\u28ff").length };
}

function brailleDecode(text: string, o: Opts): { out: string; cells: number } {
  const unknown = o.choice("unknown", UNKNOWN, "error");
  const chars = Array.from(text);
  const out: string[] = [];
  let numeric = false;
  let capWord = false;
  let capNext = false;
  let cells = 0;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (c === " " || c === BLANK || c === "\t" || c === "\n" || c === "\r") {
      out.push(c === BLANK || c === "\t" ? " " : c);
      numeric = false;
      capWord = false;
      capNext = false;
      continue;
    }
    cells++;
    const two = c + (chars[i + 1] ?? "");
    const mp = BR_PUNCT_REV.get(two);
    if (mp) {
      out.push(mp);
      i++;
      cells++;
      numeric = false;
      continue;
    }
    if (two === CAPITAL + CAPITAL) {
      capWord = true;
      i++;
      cells++;
      continue;
    }
    if (c === CAPITAL) {
      capNext = true;
      continue;
    }
    if (c === NUMBER_SIGN) {
      numeric = true;
      continue;
    }
    if (c === GRADE1) {
      numeric = false;
      continue;
    }
    const letter = BR_LETTER_REV.get(c);
    if (letter) {
      if (numeric && "abcdefghij".includes(letter)) out.push(String("jabcdefghi".indexOf(letter) < 0 ? "" : "jabcdefghi".indexOf(letter)));
      else {
        numeric = false;
        out.push(capWord || capNext ? letter.toUpperCase() : letter);
        capNext = false;
      }
      continue;
    }
    const p = BR_PUNCT_REV.get(c);
    if (p && (numeric ? p === "." || p === "," : true)) {
      out.push(p);
      if (!(numeric && (p === "." || p === ","))) numeric = false;
      continue;
    }
    numeric = false;
    if (unknown === "error") unknownChar("Braille", c, i + 1);
    else if (unknown === "keep") out.push(c);
  }
  return { out: out.join(""), cells };
}

const brailleNote: Pair = [
  "Grade 1 (uncontracted) English Braille in Unicode patterns U+2800-U+283F: letters, numbers with the number sign, capital and capital-word signs, and common punctuation. Contractions (grade 2), Nemeth math and other languages are not supported.",
  "Braille អង់គ្លេសកម្រិត 1 (គ្មានអក្សរកាត់) ជាលំនាំ Unicode U+2800-U+283F៖ អក្សរ លេខជាមួយសញ្ញាលេខ សញ្ញាអក្សរធំ និងអក្សរធំទាំងពាក្យ និងវណ្ណយុត្តិទូទៅ។ អក្សរកាត់ (កម្រិត 2) គណិតវិទ្យា Nemeth និងភាសាផ្សេងមិនត្រូវបានគាំទ្រទេ។",
];

const brailleEncoder = textTool(
  {
    nameKh: "កម្មវិធីបម្លែងអត្ថបទទៅ Braille",
    desc: [
      "Writes English text as Unicode Braille patterns (grade 1) with number, capital and capital-word indicators.",
      "សរសេរអត្ថបទអង់គ្លេសជាលំនាំ Braille Unicode (កម្រិត 1) ជាមួយសញ្ញាលេខ អក្សរធំ និងអក្សរធំទាំងពាក្យ។",
    ],
    use: [
      "Use it to produce Braille text for display or embossing preparation. To read Braille back use the Braille Text Decoder.",
      "ប្រើដើម្បីបង្កើតអត្ថបទ Braille សម្រាប់បង្ហាញ ឬរៀបចំបោះពុម្ព។ ដើម្បីអាន Braille ត្រឡប់វិញ ប្រើ Braille Text Decoder។",
    ],
    options: [
      sel("space", ["space", "braille"], "space", [
        "Write spaces as a normal space or as the blank Braille cell U+2800.",
        "សរសេរដកឃ្លាជាដកឃ្លាធម្មតា ឬជាក្រឡា Braille ទទេ U+2800។",
      ]),
      unknownOpt(),
    ],
    samples: [{ input: "Hello World 2024" }, { input: "NASA said (yes)!", options: { space: "braille", unknown: "skip" } }],
    limits: brailleNote,
  },
  (text, o) => {
    const r = brailleEncode(text, o);
    return textOut(r.out, "braille.txt", stats(text, r.out, { cells: r.cells }));
  },
);

const brailleDecoder = textTool(
  {
    nameKh: "កម្មវិធីឌីកូដ Braille",
    desc: [
      "Reads Unicode Braille patterns (grade 1 English) back to text, handling number, capital and capital-word indicators.",
      "អានលំនាំ Braille Unicode (អង់គ្លេសកម្រិត 1) ត្រឡប់ទៅអត្ថបទ ដោយដោះស្រាយសញ្ញាលេខ អក្សរធំ និងអក្សរធំទាំងពាក្យ។",
    ],
    use: [
      "Use it to read Braille pasted from a web page or document. To write Braille use the Braille Text Converter.",
      "ប្រើដើម្បីអាន Braille ដែលបិទភ្ជាប់ពីគេហទំព័រ ឬឯកសារ។ ដើម្បីសរសេរ Braille ប្រើ Braille Text Converter។",
    ],
    options: [unknownOpt()],
    samples: [{ input: "⠠⠓⠑⠇⠇⠕ ⠠⠺⠕⠗⠇⠙ ⠼⠃⠚⠃⠙" }, { input: "⠠⠠⠝⠁⠎⠁ ⠎⠁⠊⠙ ⠐⠣⠽⠑⠎⠐⠜⠖", options: { unknown: "keep" } }],
    limits: brailleNote,
  },
  (text, o) => {
    const r = brailleDecode(text, o);
    return textOut(r.out, "braille-decoded.txt", stats(text, r.out, { cells: r.cells }));
  },
);

export const BRAILLE_TOOLS: Record<string, EncTool> = { "braille-text-converter": brailleEncoder, "braille-text-decoder": brailleDecoder };
