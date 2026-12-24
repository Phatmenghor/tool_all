/* NATO phonetic alphabet, leetspeak, Bacon cipher and tap code. */
import { ERR, fail } from "../core/errors";
import { bool, sel, str, textOut, textTool, type EncTool } from "../core/spec";
import { clip, modeOpt } from "./enc-common";
import { MODES, UNKNOWN, stats, unknownChar, unknownOpt } from "./text-common";

// ---- NATO phonetic alphabet --------------------------------------------------------------------------------------------------
const NATO_LETTERS = [
  "Alfa",
  "Bravo",
  "Charlie",
  "Delta",
  "Echo",
  "Foxtrot",
  "Golf",
  "Hotel",
  "India",
  "Juliett",
  "Kilo",
  "Lima",
  "Mike",
  "November",
  "Oscar",
  "Papa",
  "Quebec",
  "Romeo",
  "Sierra",
  "Tango",
  "Uniform",
  "Victor",
  "Whiskey",
  "X-ray",
  "Yankee",
  "Zulu",
];
const NATO_DIGITS_ICAO = ["Zero", "Wun", "Too", "Tree", "Fower", "Fife", "Six", "Seven", "Ait", "Niner"];
const NATO_DIGITS_PLAIN = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const NATO_REV = new Map<string, string>();
NATO_LETTERS.forEach((w, i) => NATO_REV.set(w.toLowerCase().replace(/-/g, ""), String.fromCharCode(65 + i)));
[NATO_DIGITS_ICAO, NATO_DIGITS_PLAIN].forEach((list) => list.forEach((w, i) => NATO_REV.set(w.toLowerCase(), String(i))));
NATO_REV.set("alpha", "A");
NATO_REV.set("juliet", "J");
NATO_REV.set("nine", "9");
NATO_REV.set("whisky", "W");

const nato = textTool(
  {
    nameKh: "កម្មវិធីបម្លែងអក្ខរក្រមសូរស័ព្ទ NATO",
    desc: [
      "Spells text with the NATO/ICAO phonetic alphabet (Alfa, Bravo, Charlie ... with ICAO digit words such as Niner) and turns spoken-style words back into letters.",
      "ប្រកបអត្ថបទដោយអក្ខរក្រមសូរស័ព្ទ NATO/ICAO (Alfa, Bravo, Charlie ... ជាមួយពាក្យលេខ ICAO ដូចជា Niner) ហើយបំប្លែងពាក្យបែបនិយាយត្រឡប់ទៅអក្សរវិញ។",
    ],
    use: [
      "Use it to spell codes, names and serial numbers over a phone or radio. For dots and dashes use Morse.",
      "ប្រើដើម្បីប្រកបកូដ ឈ្មោះ និងលេខស៊េរីតាមទូរស័ព្ទ ឬវិទ្យុ។ សម្រាប់ចំណុច និងសញ្ញាដាច់ ប្រើ Morse។",
    ],
    options: [
      modeOpt,
      sel("digits", ["icao", "plain"], "icao", [
        "Digit words when encoding: ICAO pronunciation (Wun Too Tree Fower Fife Ait Niner) or plain English (One Two Three ...). Decoding reads both.",
        "ពាក្យលេខពេលអ៊ិនកូដ៖ សូរ ICAO (Wun Too Tree Fower Fife Ait Niner) ឬអង់គ្លេសធម្មតា (One Two Three ...)។ ការឌីកូដអានទាំងពីរ។",
      ]),
      str("wordSeparator", "/", [
        "Text written between input words when encoding (also read as a word break when decoding).",
        "អត្ថបទដែលសរសេរចន្លោះពាក្យបញ្ចូលពេលអ៊ិនកូដ (ក៏អានជាការបំបែកពាក្យពេលឌីកូដផងដែរ)។",
      ]),
      sel("case", ["upper", "lower"], "upper", ["Decode: letter case of the result.", "ឌីកូដ៖ អក្សរធំតូចនៃលទ្ធផល។"]),
      unknownOpt(),
    ],
    samples: [
      { input: "Flight B747 gate 9" },
      { input: "Alfa Bravo Charlie / Wun Too Tree / Niner", options: { mode: "decode", case: "lower" } },
    ],
    limits: [
      "Only letters A-Z and digits 0-9 have words; accented letters are not decomposed. Decoding is case-insensitive and also accepts Alpha, Juliet, Whisky and Nine.",
      "មានតែអក្សរ A-Z និងលេខ 0-9 ប៉ុណ្ណោះដែលមានពាក្យ; អក្សរមានសំឡេងសញ្ញាមិនត្រូវបានបំបែកទេ។ ការឌីកូដមិនប្រកាន់អក្សរធំតូច ហើយទទួល Alpha, Juliet, Whisky និង Nine ផងដែរ។",
    ],
  },
  (text, o) => {
    const unknown = o.choice("unknown", UNKNOWN, "error");
    const sep = (o.str("wordSeparator", "/") ?? "/").trim();
    if (o.choice("mode", MODES, "encode") === "encode") {
      const digits = o.choice("digits", ["icao", "plain"], "icao") === "icao" ? NATO_DIGITS_ICAO : NATO_DIGITS_PLAIN;
      let n = 0;
      let pos = 0;
      const out = text
        .split(/\r\n|\r|\n/)
        .map((line) =>
          line
            .split(/\s+/)
            .filter(Boolean)
            .map((word) => {
              const parts: string[] = [];
              for (const ch of word) {
                pos += ch.length;
                const up = ch.toUpperCase();
                if (/^[A-Z]$/.test(up)) parts.push(NATO_LETTERS[up.charCodeAt(0) - 65]);
                else if (/^[0-9]$/.test(ch)) parts.push(digits[Number(ch)]);
                else if (unknown === "error") unknownChar("NATO", ch, pos);
                else if (unknown === "keep") parts.push(ch);
                else continue;
                n++;
              }
              pos++;
              return parts.join(" ");
            })
            .filter(Boolean)
            .join(sep ? ` ${sep} ` : "  "),
        )
        .join("\n");
      return textOut(out, "nato.txt", stats(text, out, { words: n }));
    }
    const upper = o.choice("case", ["upper", "lower"], "upper") === "upper";
    let n = 0;
    const out = text
      .split(/\r\n|\r|\n/)
      .map((line) => {
        const res: string[] = [];
        for (const tok of line.split(/\s+/).filter(Boolean)) {
          if (tok === sep || tok === "/" || tok === "|") {
            res.push(" ");
            continue;
          }
          const key = tok.toLowerCase().replace(/[^a-z0-9]/g, "");
          const v = NATO_REV.get(key);
          if (v === undefined) {
            if (unknown === "error")
              fail("UNKNOWN_WORD", ['"{word}" is not a NATO phonetic word.', '"{word}" មិនមែនជាពាក្យអក្ខរក្រមសូរស័ព្ទ NATO ទេ។'], {
                word: clip(tok, 20),
              });
            if (unknown === "keep") res.push(tok);
          } else {
            res.push(upper ? v : v.toLowerCase());
            n++;
          }
        }
        return res.join("").replace(/ +/g, " ");
      })
      .join("\n");
    return textOut(out, "nato-decoded.txt", stats(text, out, { words: n }));
  },
);

// ---- Leetspeak ---------------------------------------------------------------------------------------------------------------
const LEET_BASIC: Record<string, string> = { a: "4", e: "3", i: "1", o: "0", s: "5", t: "7" };
const LEET_ADV: Record<string, string> = {
  a: "4",
  b: "8",
  c: "(",
  d: "|)",
  e: "3",
  f: "|=",
  g: "6",
  h: "#",
  i: "!",
  j: "_|",
  k: "|<",
  l: "1",
  m: "/\\/\\",
  n: "|\\|",
  o: "0",
  p: "|>",
  q: "(,)",
  r: "|2",
  s: "5",
  t: "7",
  u: "|_|",
  v: "\\/",
  w: "\\/\\/",
  x: "><",
  y: "`/",
  z: "2",
};
const LEET_ALT: Record<string, string> = { "@": "a", $: "s", "€": "e", "£": "l" };

function leetDecodeTable(level: string): [string, string][] {
  const table = level === "advanced" ? LEET_ADV : LEET_BASIC;
  const pairs: [string, string][] = Object.entries(table).map(([l, t]) => [t, l]);
  for (const [t, l] of Object.entries(LEET_ALT)) if (!pairs.some(([x]) => x === t)) pairs.push([t, l]);
  return pairs.sort((a, b) => b[0].length - a[0].length);
}

const leet = textTool(
  {
    nameKh: "Leetspeak អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Writes text in leetspeak (4 for a, 3 for e ...) at a basic or advanced level and makes a best-effort reverse conversion.",
      "សរសេរអត្ថបទជា leetspeak (4 ជំនួស a, 3 ជំនួស e ...) កម្រិតមូលដ្ឋាន ឬកម្រិតខ្ពស់ ហើយបំប្លែងត្រឡប់វិញតាមសមត្ថភាព។",
    ],
    use: [
      "Use it for usernames, games and password-variation tests. It is not a cipher: for a real substitution cipher use Caesar or Atbash.",
      "ប្រើសម្រាប់ឈ្មោះអ្នកប្រើ ហ្គេម និងការសាកល្បងបំរែបំរួលពាក្យសម្ងាត់។ វាមិនមែនជា cipher ទេ៖ សម្រាប់ cipher ជំនួសពិតប្រាកដ ប្រើ Caesar ឬ Atbash។",
    ],
    options: [
      modeOpt,
      sel("level", ["basic", "advanced"], "basic", [
        "basic swaps a e i o s t for digits; advanced covers the whole alphabet with symbol sequences such as |) for d.",
        "basic ប្តូរ a e i o s t ទៅលេខ; advanced គ្របដណ្តប់អក្ខរក្រមទាំងមូលដោយលំដាប់និមិត្តសញ្ញា ដូចជា |) សម្រាប់ d។",
      ]),
      sel("case", ["lower", "upper"], "lower", [
        "Decode: letter case of the recovered letters (leetspeak does not store case).",
        "ឌីកូដ៖ អក្សរធំតូចនៃអក្សរដែលបានស្តារ (leetspeak មិនរក្សាអក្សរធំតូចទេ)។",
      ]),
    ],
    samples: [{ input: "Elite hackers write leetspeak" }, { input: "#3110 \\/\\/0|21|)", options: { mode: "decode", level: "advanced" } }],
    limits: [
      "Decoding is only a best guess: digits in the original text are turned into letters, 1 may be i or l, and \\/\\/ read as w could have been vv. The original letter case is lost.",
      "ការឌីកូដគ្រាន់តែជាការទាយល្អបំផុត៖ លេខក្នុងអត្ថបទដើមត្រូវបានប្តូរជាអក្សរ 1 អាចជា i ឬ l ហើយ \\/\\/ អានជា w អាចជា vv។ អក្សរធំតូចដើមបាត់បង់។",
    ],
  },
  (text, o) => {
    const level = o.choice("level", ["basic", "advanced"], "basic");
    if (o.choice("mode", MODES, "encode") === "encode") {
      const table = level === "advanced" ? LEET_ADV : LEET_BASIC;
      let n = 0;
      const out = Array.from(text, (ch) => {
        const t = table[ch.toLowerCase()];
        if (t === undefined) return ch;
        n++;
        return t;
      }).join("");
      return textOut(out, "leet.txt", stats(text, out, { substituted: n }));
    }
    const rev = leetDecodeTable(level);
    const upper = o.choice("case", ["lower", "upper"], "lower") === "upper";
    const parts: string[] = [];
    let n = 0;
    for (let i = 0; i < text.length;) {
      const hit = rev.find(([t]) => text.startsWith(t, i));
      if (hit) {
        parts.push(upper ? hit[1].toUpperCase() : hit[1]);
        i += hit[0].length;
        n++;
      } else {
        const cp = String.fromCodePoint(text.codePointAt(i)!);
        parts.push(cp);
        i += cp.length;
      }
    }
    const out = parts.join("");
    return textOut(out, "leet-decoded.txt", stats(text, out, { substituted: n }));
  },
);

// ---- Bacon -------------------------------------------------------------------------------------------------------------------
const BACON24 = "ABCDEFGHIKLMNOPQRSTUWXYZ";

function baconIndex(ch: string, v24: boolean): number {
  const up = ch.toUpperCase();
  if (!v24) return up.charCodeAt(0) - 65;
  const m = up === "J" ? "I" : up === "V" ? "U" : up;
  return BACON24.indexOf(m);
}

const bacon = textTool(
  {
    nameKh: "Bacon Cipher អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes letters as five-symbol groups of A and B (Bacon's cipher) in the 26-letter distinct or the classic 24-letter variant, and decodes groups back to letters.",
      "អ៊ិនកូដអក្សរជាក្រុមប្រាំនិមិត្តសញ្ញា A និង B (cipher របស់ Bacon) ក្នុងរបៀប 26 អក្សរផ្សេងគ្នា ឬ 24 អក្សរបុរាណ ហើយឌីកូដក្រុមត្រឡប់ជាអក្សរ។",
    ],
    use: [
      "Use it for steganography puzzles and history demos. It is a binary letter code, not Morse and not a shift cipher.",
      "ប្រើសម្រាប់ល្បែងបំបាំងកាយ និងការបង្ហាញប្រវត្តិសាស្ត្រ។ វាជាកូដអក្សរគោលពីរ មិនមែន Morse ឬ cipher ផ្លាស់ប្តូរទេ។",
    ],
    options: [
      modeOpt,
      sel("variant", ["distinct26", "classic24"], "distinct26", [
        "distinct26 gives every letter its own code; classic24 merges I/J and U/V as in Bacon's original table.",
        "distinct26 ផ្តល់កូដផ្ទាល់ខ្លួនដល់អក្សរនីមួយៗ; classic24 បញ្ចូល I/J និង U/V ដូចតារាងដើមរបស់ Bacon។",
      ]),
      str("symbols", "AB", ["Two characters used for the two symbols, for example AB or 01.", "តួពីរដែលប្រើជានិមិត្តសញ្ញាទាំងពីរ ឧទាហរណ៍ AB ឬ 01។"]),
      bool("group", true, ["Encode: put a space between the 5-symbol groups.", "អ៊ិនកូដ៖ ដាក់ដកឃ្លារវាងក្រុម 5 និមិត្តសញ្ញា។"]),
      sel("case", ["upper", "lower"], "upper", ["Decode: letter case of the result.", "ឌីកូដ៖ អក្សរធំតូចនៃលទ្ធផល។"]),
      unknownOpt(),
    ],
    samples: [
      { input: "Bacon cipher" },
      { input: "AAAAB AAAAA AAABA ABBBA ABBAB", options: { mode: "decode", case: "lower", variant: "distinct26" } },
    ],
    limits: [
      "Only letters are encoded (words are separated by /). Decoding the 24-letter table returns I and U for the merged pairs.",
      "អ៊ិនកូដតែអក្សរប៉ុណ្ណោះ (ពាក្យបំបែកដោយ /)។ ការឌីកូដតារាង 24 អក្សរត្រឡប់ I និង U សម្រាប់គូដែលបានបញ្ចូលគ្នា។",
    ],
  },
  (text, o) => {
    const v24 = o.choice("variant", ["distinct26", "classic24"], "distinct26") === "classic24";
    const sym = Array.from(o.str("symbols", "AB") ?? "AB");
    if (sym.length !== 2 || sym[0] === sym[1] || /[\s/]/.test(sym.join("")))
      fail("BAD_SYMBOLS", ERR.badInput, { detail: "symbols must be two different characters, not spaces or /" });
    const unknown = o.choice("unknown", UNKNOWN, "error");
    if (o.choice("mode", MODES, "encode") === "encode") {
      const sep = o.bool("group", true) ? " " : "";
      let n = 0;
      let pos = 0;
      const out = text
        .split(/\r\n|\r|\n/)
        .map((line) =>
          line
            .split(/\s+/)
            .filter(Boolean)
            .map((word) => {
              const codes: string[] = [];
              for (const ch of word) {
                pos += ch.length;
                if (/^[A-Za-z]$/.test(ch)) {
                  const idx = baconIndex(ch, v24);
                  codes.push(idx.toString(2).padStart(5, "0").replace(/0/g, sym[0]).replace(/1/g, sym[1]));
                  n++;
                } else if (unknown === "error") unknownChar("Bacon", ch, pos);
                else if (unknown === "keep") codes.push(ch);
              }
              pos++;
              return codes.join(sep);
            })
            .filter(Boolean)
            .join(sep ? " / " : "/"),
        )
        .join("\n");
      return textOut(out, "bacon.txt", stats(text, out, { letters: n }));
    }
    const upper = o.choice("case", ["upper", "lower"], "upper") === "upper";
    const pat = new RegExp(`[${sym.map((c) => c.replace(/[\\\]^-]/g, "\\$&")).join("")}]`);
    let n = 0;
    const out = text
      .split(/\r\n|\r|\n/)
      .map((line) =>
        line
          .split(/\s*\/\s*/)
          .map((word) => {
            const bits: string[] = [];
            const res: string[] = [];
            for (const ch of word) {
              if (/\s/.test(ch)) continue;
              if (!pat.test(ch) && !/^[AaBb01]$/.test(ch) && ch !== sym[0] && ch !== sym[1]) {
                if (unknown === "error") unknownChar("Bacon", ch, 0);
                if (unknown === "keep") res.push(ch);
                continue;
              }
              bits.push(ch === sym[0] || /^[Aa0]$/.test(ch) ? "0" : "1");
            }
            if (bits.length % 5)
              fail("BAD_LENGTH", ERR.badLength, { detail: `a word has ${bits.length} symbols, which is not a multiple of 5` });
            for (let i = 0; i < bits.length; i += 5) {
              const idx = parseInt(bits.slice(i, i + 5).join(""), 2);
              const letter = v24 ? BACON24[idx] : idx < 26 ? String.fromCharCode(65 + idx) : undefined;
              if (!letter)
                fail("BAD_CODE", ERR.badInput, { detail: `the group ${bits.slice(i, i + 5).join("")} is not a letter in this variant` });
              res.push(upper ? letter : letter.toLowerCase());
              n++;
            }
            return res.join("");
          })
          .join(" "),
      )
      .join("\n");
    return textOut(out, "bacon-decoded.txt", stats(text, out, { letters: n }));
  },
);

// ---- Tap code ----------------------------------------------------------------------------------------------------------------
const TAP_GRID = ["ABCDE", "FGHIJ", "LMNOP", "QRSTU", "VWXYZ"];

const tap = textTool(
  {
    nameKh: "Tap Code អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Writes letters as the row and column taps of the 5x5 tap code grid (K shares C's cell) in dots or numbers, and reads tap groups back.",
      "សរសេរអក្សរជាចំនួនគោះជួរដេក និងជួរឈរនៃតារាង tap code 5x5 (K ប្រើក្រឡាជាមួយ C) ជាចំណុច ឬលេខ ហើយអានក្រុមគោះត្រឡប់វិញ។",
    ],
    use: [
      "Use it for prison-style knock signalling and puzzles. For on/off timing codes use Morse.",
      "ប្រើសម្រាប់ការផ្តល់សញ្ញាគោះបែបគុក និងល្បែងផ្គុំរូប។ សម្រាប់កូនពេលវេលា បើក/បិទ ប្រើ Morse។",
    ],
    options: [
      modeOpt,
      sel("format", ["dots", "numbers"], "dots", [
        "Encode: write taps as dots (.. ...) or as two digits (23).",
        "អ៊ិនកូដ៖ សរសេរការគោះជាចំណុច (.. ...) ឬលេខពីរខ្ទង់ (23)។",
      ]),
      str("symbol", ".", [
        "Character used for one tap in dots format (decoding also accepts . and the bullet).",
        "តួដែលប្រើសម្រាប់ការគោះមួយក្នុងទម្រង់ចំណុច (ការឌីកូដទទួល . និង bullet ផងដែរ)។",
      ]),
      sel("merge", ["k-to-c", "c-to-k"], "k-to-c", [
        "Which letter of the C/K pair is shown in the grid: K is written as C (standard), or C is written as K.",
        "អក្សរណាក្នុងគូ C/K ដែលបង្ហាញក្នុងតារាង៖ K សរសេរជា C (ស្តង់ដារ) ឬ C សរសេរជា K។",
      ]),
      unknownOpt(),
    ],
    samples: [{ input: "Hello world" }, { input: "23 15 31 31 34  /  52 34 42 31 14", options: { mode: "decode", merge: "c-to-k" } }],
    limits: [
      "The 5x5 grid has no J-I or digit codes beyond letters: only A-Z (K merged with C) are supported and decoded text is upper case.",
      "តារាង 5x5 គ្មានកូដសម្រាប់លេខទេ៖ គាំទ្រតែ A-Z (K បញ្ចូលជាមួយ C) ហើយអត្ថបទដែលបានឌីកូដជាអក្សរធំ។",
    ],
  },
  (text, o) => {
    const ckToK = o.choice("merge", ["k-to-c", "c-to-k"], "k-to-c") === "c-to-k";
    const grid = TAP_GRID.map((r) => (ckToK ? r.replace("C", "K") : r));
    const unknown = o.choice("unknown", UNKNOWN, "error");
    const symbol = Array.from(o.str("symbol", ".") ?? ".")[0] ?? ".";
    if (o.choice("mode", MODES, "encode") === "encode") {
      const numbers = o.choice("format", ["dots", "numbers"], "dots") === "numbers";
      let n = 0;
      let pos = 0;
      const out = text
        .split(/\r\n|\r|\n/)
        .map((line) =>
          line
            .split(/\s+/)
            .filter(Boolean)
            .map((word) => {
              const letters: string[] = [];
              for (const ch of word) {
                pos += ch.length;
                let up = ch.toUpperCase();
                if (/^[A-Z]$/.test(up)) {
                  up = ckToK ? up.replace("C", "K") : up.replace("K", "C");
                  const r = grid.findIndex((row) => row.includes(up));
                  const c = grid[r].indexOf(up);
                  letters.push(numbers ? `${r + 1}${c + 1}` : `${symbol.repeat(r + 1)} ${symbol.repeat(c + 1)}`);
                  n++;
                } else if (unknown === "error") unknownChar("tap code", ch, pos);
                else if (unknown === "keep") letters.push(ch);
              }
              pos++;
              return letters.join(numbers ? " " : "  ");
            })
            .filter(Boolean)
            .join(numbers ? "  /  " : "  /  "),
        )
        .join("\n");
      return textOut(out, "tap-code.txt", stats(text, out, { letters: n }));
    }
    const dotChars = [...new Set([symbol, ".", "\u2022", "\u00b7", "*"])];
    const cls = dotChars.map((c) => c.replace(/[\\\]^-]/g, "\\$&")).join("");
    const dotRe = new RegExp(`[${cls}]+`, "g");
    const hasDots = new RegExp(`[${cls}]`).test(text);
    const tokenRe = hasDots ? new RegExp(`[${cls}]+|/|\n`, "g") : /[1-5][1-5]|\/|\n/g;
    if (unknown === "error" && text.replace(tokenRe, "").replace(/\s+/g, "") !== "") {
      fail("BAD_TAP", ERR.badInput, { detail: "only dots (or two digits per letter), spaces and / are allowed" });
    }
    let n = 0;
    const res: string[] = [];
    const pending: number[] = [];
    const push = (r: number, c: number): void => {
      if (r < 1 || r > 5 || c < 1 || c > 5) fail("BAD_TAP", ERR.badInput, { detail: `row and column must be 1-5, got ${r} and ${c}` });
      res.push(grid[r - 1][c - 1]);
      n++;
    };
    const flushCheck = (): void => {
      if (pending.length) fail("BAD_TAP", ERR.badInput, { detail: "a row group has no matching column group" });
    };
    for (const m of text.matchAll(tokenRe)) {
      const t = m[0];
      if (t === "/" || t === "\n") {
        flushCheck();
        res.push(t === "/" ? " " : "\n");
      } else if (hasDots && dotRe.test(t)) {
        dotRe.lastIndex = 0;
        pending.push(t.length);
        if (pending.length === 2) {
          push(pending[0], pending[1]);
          pending.length = 0;
        }
      } else push(Number(t[0]), Number(t[1]));
    }
    flushCheck();
    if (!n && /\S/.test(text))
      fail("BAD_TAP", ERR.badInput, { detail: "no tap groups found (use dots such as .. ... or two digits such as 23)" });
    const out = res.join("").replace(/ +/g, " ");
    return textOut(out, "tap-decoded.txt", stats(text, out, { letters: n }));
  },
);

export const CODE_TOOLS: Record<string, EncTool> = {
  "nato-phonetic-alphabet-converter": nato,
  "leetspeak-encoder-decoder": leet,
  "bacon-cipher-encoder-decoder": bacon,
  "tap-code-encoder-decoder": tap,
};
