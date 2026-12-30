/* Unicode text tools (2/3): invisible, confusable and replacement-character detectors and the surrogate pair converter. */
import { ERR, fail, pick } from "../core/errors";
import { bool, num, sel, str, textTool, textOut, type EncTool } from "../core/spec";
import { charName } from "../core/char-names";
import { decodeBytes, getCharset } from "../core/legacy-charsets";
import { ASCII_INTERNAL, CONFUSABLES, confusableOf, invisibleInfo, scriptOf, skeleton } from "../core/unicode-props";
import { findLoneSurrogate, scanUtf8, REASON_TEXT } from "../core/utf";
import { MAX_ROWS, badToken, cpsOf, displayChar, hexCp, readBytes, tokens, uplus, BYTE_FORMATS_OUT } from "./unicode-common";

const ctxOf = (cps: number[], i: number, n: number): string =>
  cps
    .slice(Math.max(0, i - n), i + n + 1)
    .map((c) => displayChar(c))
    .join("");

/* ---------- Invisible character detector ---------- */

const invisibleTool = textTool(
  {
    nameKh: "កម្មវិធីរកតួអក្សរមើលមិនឃើញ Unicode",
    desc: [
      "Finds zero-width, bidirectional control, soft hyphen, BOM, variation selector, tag and space-like characters with their positions, and can remove or mark them.",
      "រកតួទទឹងសូន្យ តួបញ្ជាទិសដៅ សញ្ញាចុះបន្ទាត់ទន់ BOM variation selector tag និងតួដូចចន្លោះ ព្រមទាំងទីតាំង ហើយអាចលុប ឬសម្គាល់វា។",
    ],
    use: [
      "Use it to clean pasted text, find hidden characters that break comparisons or logins, or check source code for Trojan Source bidi tricks. For lookalike letters use Unicode Confusable Character Detector.",
      "ប្រើដើម្បីសម្អាតអត្ថបទដែលបានបិទភ្ជាប់ រកតួលាក់ដែលធ្វើឱ្យការប្រៀបធៀប ឬការចូលគណនីខុស ឬពិនិត្យកូដរក bidi Trojan Source។ សម្រាប់អក្សរស្រដៀងគ្នាសូមប្រើ Unicode Confusable Character Detector។",
    ],
    options: [
      sel("mode", ["detect", "remove", "mark"], "detect", [
        "detect lists the findings, remove returns cleaned text, mark shows each hidden character as ‹U+XXXX›.",
        "detect រាយលទ្ធផល remove ត្រឡប់អត្ថបទស្អាត mark បង្ហាញតួលាក់ជា ‹U+XXXX›។",
      ]),
      bool("includeControls", true, [
        "Also treat C0/C1 control characters (except tab and line breaks) as findings.",
        "ចាត់ទុកតួបញ្ជា C0/C1 (លើកលែងតែ tab និងបន្ទាត់ថ្មី) ជាលទ្ធផលផងដែរ។",
      ]),
      bool("includeSpaces", true, [
        "Also report space-like characters (no-break space, thin space, ideographic space ...).",
        "រាយការណ៍តួដូចចន្លោះផងដែរ (no-break space, thin space, ideographic space ...)។",
      ]),
      str("keep", "", [
        "Code points to leave alone, for example 200B 200D (needed for Khmer word breaks or emoji).",
        "កូដប៉ូយដែលត្រូវទុកដដែល ឧ. 200B 200D (ចាំបាច់សម្រាប់ការបំបែកពាក្យខ្មែរ ឬ emoji)។",
      ]),
      num("maxRows", 200, 1, MAX_ROWS, ["Maximum number of findings to list.", "ចំនួនលទ្ធផលអតិបរមាដែលត្រូវរាយ។"]),
    ],
    samples: [
      { input: "pay\u200Bpal\u00A0login\u202Eevil\uFEFF", options: {} },
      { input: "pay\u200Bpal\u00A0login\u202Eevil\uFEFF", options: { mode: "remove", keep: "200B" } },
    ],
    limits: [
      "The list covers the invisible and format characters in common use (about 60 code points plus the variation selector, tag and bidi ranges), not every default-ignorable character. Zero width space and joiners are legitimate in Khmer, Thai and emoji text, so use the keep option.",
      "បញ្ជីគ្របដណ្តប់តួមើលមិនឃើញដែលប្រើញឹកញាប់ (ប្រហែល 60 កូដប៉ូយ និងជួរ variation selector, tag, bidi) មិនមែនគ្រប់តួ default-ignorable ទេ។ Zero width space និង joiner ត្រឹមត្រូវសម្រាប់ខ្មែរ ថៃ និង emoji ដូច្នេះសូមប្រើជម្រើស keep។",
    ],
  },
  (text, o) => {
    const mode = o.choice("mode", ["detect", "remove", "mark"] as const, "detect");
    const keep = new Set(tokens(o.str("keep", "") ?? "").map((t) => parseInt(t.replace(/^u\+|^0x/i, ""), 16)));
    const controls = o.bool("includeControls", true);
    const spaces = o.bool("includeSpaces", true);
    const cps = cpsOf(text);
    const find = (cp: number) => {
      if (keep.has(cp)) return null;
      const info = invisibleInfo(cp, controls);
      if (info && !spaces && (info.kind === "space-like" || info.kind === "line-separator")) return null;
      return info;
    };
    if (mode !== "detect") {
      const out = cps
        .map((cp) => {
          const info = find(cp);
          if (!info) return String.fromCodePoint(cp);
          if (mode === "mark") return `‹${uplus(cp)}›`;
          if (info.kind === "space-like") return " ";
          if (info.kind === "line-separator") return "\n";
          return "";
        })
        .join("");
      return textOut(out, mode === "mark" ? "marked.txt" : "cleaned.txt", {
        inputCodePoints: cps.length,
        outputCodePoints: cpsOf(out).length,
        removedOrMarked: cps.filter((c) => find(c)).length,
      });
    }
    const rows: Record<string, unknown>[] = [];
    const kinds: Record<string, number> = {};
    let total = 0;
    let utf16 = 0;
    const max = o.int("maxRows", 200, 1, MAX_ROWS);
    cps.forEach((cp, index) => {
      const info = find(cp);
      if (info) {
        total++;
        kinds[info.kind] = (kinds[info.kind] ?? 0) + 1;
        if (rows.length < max) {
          rows.push({
            position: index + 1,
            utf16Index: utf16,
            codePoint: uplus(cp),
            name: charName(cp)?.name ?? "(not in the bundled name table)",
            kind: info.kind,
            risk: info.risk,
            note: info.note,
            context: ctxOf(cps, index, 6),
          });
        }
      }
      utf16 += cp > 0xffff ? 2 : 1;
    });
    const bidi = kinds["bidi-control"] ?? 0;
    return {
      found: total > 0,
      total,
      codePoints: cps.length,
      byKind: Object.entries(kinds).map(([kind, count]) => ({ kind, count })),
      bidiWarning: bidi
        ? pick([
            "Bidirectional controls can make source code or file names display differently from what they contain (Trojan Source).",
            "តួបញ្ជាទិសដៅអាចធ្វើឱ្យកូដប្រភព ឬឈ្មោះឯកសារបង្ហាញខុសពីខ្លឹមសារពិត (Trojan Source)។",
          ])
        : "",
      findings: rows,
    };
  },
);

/* ---------- Confusable character detector ---------- */

const confusableTool = textTool(
  {
    nameKh: "កម្មវិធីរកតួអក្សរស្រដៀងគ្នា Unicode",
    desc: [
      "Finds lookalike (homoglyph) characters from Cyrillic, Greek, Armenian, fullwidth and other blocks, flags mixed scripts and computes a skeleton to compare two strings.",
      "រកតួអក្សរស្រដៀងគ្នា (homoglyph) ពី Cyrillic, Greek, Armenian, fullwidth និងប្លុកផ្សេង សម្គាល់ script លាយគ្នា និងគណនា skeleton ដើម្បីប្រៀបធៀបខ្សែពីរ។",
    ],
    use: [
      "Use it to vet domain names, usernames and identifiers against spoofing (pаypal with a Cyrillic а). For invisible characters use Unicode Invisible Character Detector.",
      "ប្រើដើម្បីពិនិត្យឈ្មោះដូមែន ឈ្មោះអ្នកប្រើ និងអត្តសញ្ញាណប្រឆាំងការក្លែងបន្លំ (pаypal ដែលមាន а ជា Cyrillic)។ សម្រាប់តួមើលមិនឃើញសូមប្រើ Unicode Invisible Character Detector។",
    ],
    options: [
      sel("mode", ["detect", "compare"], "detect", [
        "detect analyses the text; compare takes two lines and checks whether their skeletons match.",
        "detect វិភាគអត្ថបទ compare យកពីរបន្ទាត់ ហើយពិនិត្យថា skeleton ដូចគ្នាឬទេ។",
      ]),
      bool("asciiLookalikes", false, [
        "Also treat the ASCII pairs I/l/1/| and 0/O and m/rn as confusable (TR39 does).",
        "ចាត់ទុកគូ ASCII I/l/1/| និង 0/O និង m/rn ថាស្រដៀងគ្នាផង (TR39 ធ្វើដូច្នេះ)។",
      ]),
      num("maxRows", 200, 1, MAX_ROWS, ["Maximum number of findings to list.", "ចំនួនលទ្ធផលអតិបរមាដែលត្រូវរាយ។"]),
    ],
    samples: [
      { input: "p\u0430ypal \u0391pple \uFF21BC", options: {} },
      { input: "paypal\npa\u0443pal", options: { mode: "compare" } },
    ],
    limits: [
      `A curated subset of Unicode TR39 confusables.txt: ${CONFUSABLES.size} hand-picked mappings plus the compatibility mappings of NFKC (math letters, fullwidth ...). It is not the full ~6,000-entry list, so a clean result is not a guarantee. The skeleton is a simplified version of the TR39 algorithm.`,
      `ជាសំណុំរងដែលជ្រើសរើសពី confusables.txt របស់ Unicode TR39៖ ${CONFUSABLES.size} ការផ្គូផ្គង បូកនឹងការផ្គូផ្គង NFKC។ វាមិនមែនបញ្ជីពេញ (~6,000) ទេ ដូច្នេះលទ្ធផលស្អាតមិនមែនជាការធានាទេ។ Skeleton ជាកំណែសាមញ្ញនៃក្បួន TR39។`,
    ],
  },
  (text, o) => {
    const ascii = o.bool("asciiLookalikes", false);
    if (o.choice("mode", ["detect", "compare"] as const, "detect") === "compare") {
      const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
      if (lines.length < 2) fail("NEED_TWO_LINES", ["Compare mode needs two non-empty lines.", "របៀប compare ត្រូវការពីរបន្ទាត់ដែលមិនទទេ។"]);
      const [a, b] = lines;
      const sa = skeleton(a, true);
      const sb = skeleton(b, true);
      return {
        identical: a === b,
        skeletonsMatch: sa === sb,
        verdict: a === b ? "identical strings" : sa === sb ? "different strings that look the same (confusable)" : "different skeletons",
        first: a,
        second: b,
        firstSkeleton: sa,
        secondSkeleton: sb,
        firstScripts: scriptsOf(a).join(", "),
        secondScripts: scriptsOf(b).join(", "),
      };
    }
    const cps = cpsOf(text);
    const rows: Record<string, unknown>[] = [];
    let total = 0;
    let letters = 0;
    let lookalikeLetters = 0;
    const max = o.int("maxRows", 200, 1, MAX_ROWS);
    cps.forEach((cp, index) => {
      const isLetter = /^\p{L}$/u.test(String.fromCodePoint(cp));
      const c =
        cp > 0x7f
          ? confusableOf(cp)
          : ascii && ASCII_INTERNAL[String.fromCharCode(cp)]
            ? { target: ASCII_INTERNAL[String.fromCharCode(cp)], via: "table" as const }
            : null;
      if (isLetter) {
        letters++;
        if (c) lookalikeLetters++;
      }
      if (c) {
        total++;
        if (rows.length < max) {
          rows.push({
            position: index + 1,
            char: displayChar(cp),
            codePoint: uplus(cp),
            name: charName(cp)?.name ?? "(not in the bundled name table)",
            script: scriptOf(cp),
            looksLike: c.target,
            source: c.via === "table" ? "curated table" : "NFKC compatibility",
            context: ctxOf(cps, index, 5),
          });
        }
      }
    });
    const scripts = scriptsOf(text);
    return {
      confusableCount: total,
      mixedScript: scripts.length > 1,
      scripts: scripts.join(", "),
      wholeScriptLookalike: letters > 0 && lookalikeLetters === letters && scripts.some((s) => s !== "Latin"),
      skeleton: skeleton(text, ascii),
      tableEntries: CONFUSABLES.size,
      findings: rows,
    };
  },
);

function scriptsOf(text: string): string[] {
  const set = new Set<string>();
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (!/^\p{L}$/u.test(ch) && !/^\p{M}$/u.test(ch)) continue;
    const s = scriptOf(cp);
    if (s !== "Common" && s !== "Inherited") set.add(s);
  }
  return Array.from(set);
}

/* ---------- Replacement character detector ---------- */

function classifyIssues(issues: ReturnType<typeof scanUtf8>["issues"], total: number): string {
  if (!issues.length) return "";
  const lastTrunc = issues[issues.length - 1].reason === "truncated";
  const single = issues.filter(
    (i) => i.length === 1 && (i.reason === "stray-continuation" || i.reason === "invalid-lead" || i.reason === "bad-continuation"),
  ).length;
  const cesu = issues.filter((i) => i.reason === "surrogate" || i.reason === "overlong").length;
  const parts: string[] = [];
  if (single / total >= 0.5)
    parts.push(
      "mostly isolated high bytes: the data is probably in a legacy 8-bit charset (Latin-1, Windows-1252, Windows-1251 ...) and was read as UTF-8",
    );
  if (cesu) parts.push("overlong or surrogate forms: CESU-8 / Java Modified UTF-8 or a buggy encoder");
  if (lastTrunc) parts.push("the data ends in the middle of a character: a truncated file, network read or buffer split");
  if (!parts.length)
    parts.push("mixed invalid sequences: binary data, a double-byte legacy charset (Shift_JIS, GBK, Big5, EUC) or damaged data");
  return parts.join("; ");
}

const replacementTool = textTool(
  {
    nameKh: "កម្មវិធីរកតួអក្សរជំនួស Unicode",
    desc: [
      "Locates U+FFFD replacement characters in text, or the invalid UTF-8 byte sequences that would produce them, and explains the likely cause.",
      "កំណត់ទីតាំងតួជំនួស U+FFFD ក្នុងអត្ថបទ ឬលំដាប់បៃ UTF-8 មិនត្រឹមត្រូវដែលបង្កើតវា ហើយពន្យល់មូលហេតុដែលអាចកើតមាន។",
    ],
    use: [
      "Use it when text shows � marks. Paste the raw bytes as hex or Base64 to find the exact offsets; for text that already contains � the original bytes are gone. To repair garbled (not lost) text use Mojibake Repair Tool.",
      "ប្រើនៅពេលអត្ថបទបង្ហាញសញ្ញា �។ បិទភ្ជាប់បៃដើមជា hex ឬ Base64 ដើម្បីរកទីតាំងពិតប្រាកដ។ ប្រសិនបើអត្ថបទមាន � រួចហើយ បៃដើមបាត់បង់ហើយ។ ដើម្បីជួសជុលអត្ថបទខូច (មិនមែនបាត់) សូមប្រើ Mojibake Repair Tool។",
    ],
    options: [
      sel("inputFormat", ["text", ...BYTE_FORMATS_OUT.filter((f) => f === "hex" || f === "base64")], "text", [
        "text: the input already is text. hex or base64: the input is raw bytes that are checked as UTF-8.",
        "text៖ ទិន្នន័យជាអត្ថបទរួចហើយ។ hex ឬ base64៖ ទិន្នន័យជាបៃដើមដែលត្រូវពិនិត្យជា UTF-8។",
      ]),
      num("context", 8, 0, 40, ["Characters of context shown around each finding.", "ចំនួនតួបរិបទដែលបង្ហាញជុំវិញលទ្ធផលនីមួយៗ។"]),
      num("maxRows", 100, 1, MAX_ROWS, ["Maximum number of findings to list.", "ចំនួនលទ្ធផលអតិបរមាដែលត្រូវរាយ។"]),
    ],
    samples: [
      { input: "caf\uFFFD and na\uFFFD\uFFFDve", options: {} },
      { input: "63 61 66 e9 20 e2 82", options: { inputFormat: "hex" } },
    ],
    limits: [
      "The cause is a heuristic. A genuine U+FFFD that was typed or stored on purpose cannot be told apart from an error. Candidate charsets are those in which the bytes decode without error; several may fit.",
      "មូលហេតុជាការប៉ាន់ស្មាន។ U+FFFD ដែលបានបញ្ចូលដោយចេតនាមិនអាចញែកពីកំហុសបានទេ។ សំណុំតួអក្សរបេក្ខភាពគឺជាសំណុំដែលបៃឌីកូដបានដោយគ្មានកំហុស ហើយអាចមានច្រើន។",
    ],
  },
  (text, o) => {
    const fmt = o.choice("inputFormat", ["text", "hex", "base64"] as const, "text");
    const ctx = o.int("context", 8, 0, 40);
    const max = o.int("maxRows", 100, 1, MAX_ROWS);
    if (fmt === "text") {
      const cps = cpsOf(text);
      const rows: Record<string, unknown>[] = [];
      let total = 0;
      let utf16 = 0;
      for (let i = 0; i < cps.length; i++) {
        if (cps[i] === 0xfffd) {
          let run = 1;
          while (cps[i + run] === 0xfffd) run++;
          total += run;
          if (rows.length < max) {
            rows.push({
              position: i + 1,
              utf16Index: utf16,
              run,
              likelyCause:
                run === 1
                  ? pick([
                      "one bad byte: a Latin-1 / Windows-1252 letter (é, ü ...) read as UTF-8, or one damaged byte",
                      "បៃមិនត្រឹមត្រូវមួយ៖ តួអក្សរ Latin-1 ឬ Windows-1252 (é, ü ...) ត្រូវបានអានជា UTF-8 ឬមានបៃខូចមួយ។",
                    ])
                  : run === 2
                    ? pick([
                        "a two-byte character of a legacy charset (Shift_JIS, GBK, Big5, EUC-KR ...) read as UTF-8",
                        "តួអក្សរពីរបៃនៃសំណុំតួអក្សរចាស់ (Shift_JIS, GBK, Big5, EUC-KR ...) ត្រូវបានអានជា UTF-8។",
                      ])
                    : pick([
                        "several bad bytes in a row: a file in another encoding, a truncated multi-byte character or binary data",
                        "បៃមិនត្រឹមត្រូវជាប់គ្នាច្រើន៖ ឯកសារប្រើកូដផ្សេង តួអក្សរច្រើនបៃត្រូវបានកាត់ផ្តាច់ ឬទិន្នន័យគោលពីរ។",
                      ]),
              context: `${ctx ? ctxOf(cps, i, ctx) : ""}`,
            });
          }
          utf16 += run;
          i += run - 1;
        } else utf16 += cps[i] > 0xffff ? 2 : 1;
      }
      return {
        found: total > 0,
        replacementCharacters: total,
        codePoints: cps.length,
        explanation: total
          ? pick([
              "The text already contains U+FFFD, so the original bytes were replaced and cannot be recovered from this text. Re-read the source file with the right charset. Paste the raw bytes (hex or Base64) to find the cause.",
              "អត្ថបទនេះមាន U+FFFD រួចហើយ។ បៃដើមត្រូវបានជំនួស ហើយមិនអាចស្ដារពីអត្ថបទនេះបានទេ។ សូមអានឯកសារប្រភពម្ដងទៀតដោយប្រើសំណុំតួអក្សរត្រឹមត្រូវ។ បិទភ្ជាប់បៃដើមជា hex ឬ Base64 ដើម្បីរកមូលហេតុ។",
            ])
          : pick(["No U+FFFD found.", "រកមិនឃើញ U+FFFD ទេ។"]),
        findings: rows,
      };
    }
    const bytes = readBytes(text, fmt);
    const scan = scanUtf8(bytes);
    const rows = scan.issues.slice(0, max).map((i) => ({
      byteOffset: i.offset,
      length: i.length,
      bytes: Array.from(bytes.subarray(i.offset, i.offset + i.length), (b) => hexCp(b, 2)).join(" "),
      reason: REASON_TEXT[i.reason][0],
      context: Array.from(bytes.subarray(Math.max(0, i.offset - ctx), i.offset + i.length + ctx), (b) => hexCp(b, 2)).join(" "),
    }));
    const candidates = ["windows-1252", "iso-8859-1", "windows-1251", "shift_jis", "euc-jp", "euc-kr", "gbk", "big5", "tis-620"].filter(
      (id) => {
        const cs = getCharset(id);
        return decodeBytes(cs, bytes).invalidCount === 0;
      },
    );
    return {
      valid: scan.issueCount === 0,
      bytes: bytes.length,
      invalidSequences: scan.issueCount,
      likelyCause: scan.issueCount
        ? classifyIssues(scan.issues, scan.issueCount)
        : "The bytes are valid UTF-8, so no U+FFFD would be produced.",
      charsetsThatDecodeCleanly: candidates.join(", ") || "none of the tested legacy charsets",
      findings: rows,
    };
  },
);

/* ---------- Surrogate pair converter ---------- */

const hex4 = (n: number) => hexCp(n, 4);

function pairOf(cp: number): [number, number] {
  const v = cp - 0x10000;
  return [0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff)];
}

const surrogateTool = textTool(
  {
    nameKh: "កម្មវិធីបម្លែងគូ Surrogate Unicode",
    desc: [
      "Converts a code point above U+FFFF into its UTF-16 high and low surrogate pair and back, and scans text for pairs and lone surrogates.",
      "បម្លែងកូដប៉ូយលើស U+FFFF ទៅជាគូ surrogate ខ្ពស់ និងទាប របស់ UTF-16 និងត្រឡប់វិញ ព្រមទាំងស្កេនអត្ថបទរក pair និង surrogate តែឯង។",
    ],
    use: [
      "Use it to understand why 😀 has length 2 in JavaScript or to build a \\uD83D\\uDE00 escape by hand. To write whole texts in UTF-16 bytes use UTF-16 Encoder / Decoder.",
      "ប្រើដើម្បីយល់ថាហេតុអ្វី 😀 មាន length 2 ក្នុង JavaScript ឬបង្កើត \\uD83D\\uDE00 ដោយដៃ។ ដើម្បីសរសេរអត្ថបទទាំងមូលជាបៃ UTF-16 សូមប្រើ UTF-16 Encoder / Decoder។",
    ],
    options: [
      sel("mode", ["to-pair", "from-pair", "scan"], "to-pair", [
        "to-pair: characters or code points to surrogate units; from-pair: surrogate units to characters; scan: report on text.",
        "to-pair៖ តួ ឬកូដប៉ូយទៅជាឯកតា surrogate; from-pair៖ ឯកតា surrogate ទៅជាតួ; scan៖ រាយការណ៍អត្ថបទ។",
      ]),
      sel("source", ["text", "code-points"], "text", [
        "to-pair only: the input is text, or a list of hex code points such as 1F600.",
        "ប្រើតែ to-pair៖ ទិន្នន័យជាអត្ថបទ ឬបញ្ជីកូដប៉ូយ hex ដូច 1F600។",
      ]),
      sel("style", ["hex", "js"], "hex", [
        "Output units as plain hex (D83D DE00) or as JavaScript escapes (\\uD83D\\uDE00).",
        "បង្ហាញឯកតាជា hex ធម្មតា (D83D DE00) ឬជាការគេច JavaScript (\\uD83D\\uDE00)។",
      ]),
    ],
    samples: [
      { input: "A😀", options: {} },
      { input: "D83D DE00 0041", options: { mode: "from-pair" } },
    ],
    limits: [
      "A lone surrogate cannot become a character: from-pair rejects unmatched halves, and scan only reports them. Code points up to U+10FFFF are supported.",
      "surrogate តែឯងមិនអាចក្លាយជាតួបានទេ៖ from-pair បដិសេធពាក់កណ្តាលដែលគ្មានគូ ហើយ scan គ្រាន់តែរាយការណ៍។ គាំទ្រកូដប៉ូយរហូតដល់ U+10FFFF។",
    ],
  },
  (text, o) => {
    const mode = o.choice("mode", ["to-pair", "from-pair", "scan"] as const, "to-pair");
    const js = o.choice("style", ["hex", "js"] as const, "hex") === "js";
    const unit = (u: number) => (js ? `\\u${hex4(u)}` : hex4(u));
    if (mode === "to-pair") {
      const cps =
        o.choice("source", ["text", "code-points"] as const, "text") === "text"
          ? cpsOf(text)
          : tokens(text).map((t, i) => {
              const m = /^(?:u\+|0x)?([0-9a-f]{1,6})$/i.exec(t);
              if (!m) return badToken(t, "expected a hexadecimal code point", i);
              const cp = parseInt(m[1], 16);
              if (cp > 0x10ffff) return badToken(t, "above U+10FFFF", i);
              return cp;
            });
      if (!cps.length) fail("EMPTY_INPUT", ERR.empty);
      const units: string[] = [];
      let pairs = 0;
      for (const cp of cps) {
        if (cp >= 0xd800 && cp <= 0xdfff)
          fail("LONE_SURROGATE", ["U+{code} is a surrogate itself, not a character.", "U+{code} ខ្លួនវាជា surrogate មិនមែនជាតួអក្សរទេ។"], {
            code: hex4(cp),
          });
        if (cp > 0xffff) {
          const [h, l] = pairOf(cp);
          units.push(unit(h), unit(l));
          pairs++;
        } else units.push(unit(cp));
      }
      return textOut(units.join(js ? "" : " "), "surrogates.txt", {
        codePoints: cps.length,
        surrogatePairs: pairs,
        utf16Units: units.length,
      });
    }
    if (mode === "from-pair") {
      const clean = text.replace(/\\u/gi, " ").replace(/0x/gi, " ");
      const list = tokens(clean);
      let s = "";
      list.forEach((t, i) => {
        if (!/^[0-9a-f]{1,4}$/i.test(t)) badToken(t, "expected a 1-4 digit hexadecimal UTF-16 unit", i);
        s += String.fromCharCode(parseInt(t, 16));
      });
      if (!s) fail("EMPTY_INPUT", ERR.empty);
      const at = findLoneSurrogate(s);
      if (at >= 0) {
        const u = s.charCodeAt(at);
        fail("LONE_SURROGATE", ["Unit {code} is a {kind} surrogate without its partner.", "ឯកតា {code} ជា surrogate {kind} ដែលគ្មានគូ។"], {
          code: hex4(u),
          kind: u < 0xdc00 ? "high" : "low",
        });
      }
      return textOut(s, "from-pairs.txt", { codePoints: cpsOf(s).length, utf16Units: s.length });
    }
    const rows: Record<string, unknown>[] = [];
    let pairs = 0;
    let lone = 0;
    for (let i = 0; i < text.length && rows.length < MAX_ROWS; i++) {
      const c = text.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff) {
        const d = text.charCodeAt(i + 1);
        if (d >= 0xdc00 && d <= 0xdfff) {
          const cp = text.codePointAt(i)!;
          pairs++;
          rows.push({
            index: i,
            kind: "pair",
            char: text.slice(i, i + 2),
            codePoint: uplus(cp),
            high: hex4(c),
            low: hex4(d),
            formula: `0x10000 + ((${hex4(c)} - D800) << 10) + (${hex4(d)} - DC00)`,
          });
          i++;
        } else {
          lone++;
          rows.push({ index: i, kind: "lone-high", unit: hex4(c) });
        }
      } else if (c >= 0xdc00 && c <= 0xdfff) {
        lone++;
        rows.push({ index: i, kind: "lone-low", unit: hex4(c) });
      }
    }
    return { utf16Units: text.length, surrogatePairs: pairs, loneSurrogates: lone, wellFormed: lone === 0, findings: rows };
  },
);

export const unicodeDetectTools: Record<string, EncTool> = {
  "unicode-invisible-character-detector": invisibleTool,
  "unicode-confusable-character-detector": confusableTool,
  "unicode-replacement-character-detector": replacementTool,
  "unicode-surrogate-pair-converter": surrogateTool,
};
