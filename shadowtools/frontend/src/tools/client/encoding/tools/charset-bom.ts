/* Byte order mark detector and remover, mojibake detector and repair tool. */
import { ERR, fail, isKhmer, pick } from "../core/errors";
import { repairMulti, suspicion, repairWith } from "../core/mojibake";
import { bool, num, sel, textOut, textTool, type EncTool } from "../core/spec";
import { BOM_SIGNATURES, findBom, scanUtf8 } from "../core/utf";
import { formatBytes, parseBytes, type ByteFormat } from "../core/io";
import { checkBytes } from "../core/bytes";
import { cpsOf, hexCp } from "./unicode-common";

const BOM_FORMATS = ["hex", "base64", "binary", "decimal", "text"] as const;
const hexOf = (b: ArrayLike<number>) => Array.from(b as ArrayLike<number>, (x) => hexCp(x, 2)).join(" ");

/* ---------- Byte Order Mark Detector ---------- */

const bomDetector = textTool(
  {
    nameKh: "កម្មវិធីរក Byte Order Mark",
    desc: [
      "Detects a byte order mark at the start of bytes (UTF-8, UTF-16LE/BE, UTF-32LE/BE, UTF-7, UTF-1, UTF-EBCDIC, GB18030, SCSU, BOCU-1) or a U+FEFF in text, and explains what it means.",
      "រក byte order mark នៅដើមបៃ (UTF-8, UTF-16LE/BE, UTF-32LE/BE, UTF-7, UTF-1, UTF-EBCDIC, GB18030, SCSU, BOCU-1) ឬ U+FEFF ក្នុងអត្ថបទ ហើយពន្យល់អត្ថន័យរបស់វា។",
    ],
    use: [
      "Use it to find out whether a file starts with a BOM and which Unicode encoding it announces. To strip the BOM use Byte Order Mark Remover.",
      "ប្រើដើម្បីដឹងថាឯកសារចាប់ផ្តើមដោយ BOM ឬអត់ និងវាប្រកាសការអ៊ិនកូដ Unicode អ្វី។ ដើម្បីលុប BOM សូមប្រើ Byte Order Mark Remover។",
    ],
    options: [
      sel("inputFormat", BOM_FORMATS, "hex", [
        "How the input is read: hex, base64, binary or decimal bytes, or text (checks for U+FEFF and BOMs shown as garbled characters).",
        "របៀបអានទិន្នន័យ៖ បៃ hex, base64, binary ឬ decimal ឬអត្ថបទ (ពិនិត្យរក U+FEFF និង BOM ដែលបង្ហាញជាតួខូច)។",
      ]),
    ],
    samples: [
      { input: "EF BB BF 68 69", options: {} },
      { input: "\uFEFFhello", options: { inputFormat: "text" } },
    ],
    limits: [
      "Only the signatures listed in the results are recognised. FF FE 00 00 can be a UTF-32LE BOM or a UTF-16LE BOM followed by U+0000, so both are reported. A BOM is a hint, not proof of the encoding.",
      "មានតែស៊ីហ្គីណេឆ័រក្នុងលទ្ធផលទេដែលត្រូវបានស្គាល់។ FF FE 00 00 អាចជា BOM របស់ UTF-32LE ឬ BOM របស់ UTF-16LE តាមដោយ U+0000 ដូច្នេះរាយការណ៍ទាំងពីរ។ BOM ជាតម្រុយ មិនមែនភស្តុតាងនៃការអ៊ិនកូដទេ។",
    ],
  },
  (text, o) => {
    const fmt = o.choice("inputFormat", BOM_FORMATS, "hex");
    if (fmt === "text") {
      const cps = cpsOf(text);
      const first = cps[0];
      const middle = cps.slice(1).filter((c) => c === 0xfeff).length;
      const mojibake = /^\u00EF\u00BB\u00BF/.test(text)
        ? "UTF-8 BOM (EF BB BF) shown as ï»¿ (read as Latin-1/Windows-1252)"
        : /^\u00FE\u00FF/.test(text)
          ? "UTF-16BE BOM (FE FF) shown as þÿ"
          : /^\u00FF\u00FE/.test(text)
            ? "UTF-16LE BOM (FF FE) shown as ÿþ"
            : "";
      return {
        found: first === 0xfeff || first === 0xfffe || mojibake !== "",
        leadingFeff: first === 0xfeff,
        reversedBom: first === 0xfffe,
        garbledBom: mojibake || "none",
        feffElsewhere: middle,
        meaning:
          first === 0xfeff
            ? "The text starts with U+FEFF. It is the byte order mark as a character: saved as UTF-8 it becomes EF BB BF, as UTF-16LE FF FE, as UTF-16BE FE FF."
            : first === 0xfffe
              ? "U+FFFE is a reversed byte order mark: UTF-16 data was read with the wrong byte order."
              : mojibake
                ? "The BOM bytes were decoded with the wrong charset."
                : "No byte order mark at the start of the text.",
        note: middle
          ? "U+FEFF inside text acts as a zero width no-break space (deprecated); use Unicode Invisible Character Detector to see it."
          : "",
      };
    }
    const bytes = parseBytes(text.trim(), fmt as ByteFormat);
    checkBytes(bytes.length);
    if (!bytes.length) fail("EMPTY_INPUT", ERR.empty);
    const sig = findBom(bytes);
    const alsoMatches = BOM_SIGNATURES.filter((s) => s !== sig && s.bytes.every((x, i) => bytes[i] === x)).map((s) => s.name);
    const ambiguous =
      sig?.name === "UTF-32LE"
        ? "FF FE 00 00 is also a UTF-16LE BOM followed by U+0000. If the text is UTF-16LE with a leading NUL character, this is UTF-16LE."
        : "";
    return {
      found: sig !== null,
      encoding: sig?.name ?? "none",
      bomBytes: sig ? hexOf(sig.bytes) : "",
      bomLength: sig?.bytes.length ?? 0,
      endianness: sig ? (/LE$/.test(sig.name) ? "little-endian" : /BE$/.test(sig.name) ? "big-endian" : "not applicable") : "",
      meaning: sig
        ? sig.note
        : "No known byte order mark at the start. UTF-8 without BOM is the usual case; it is not a sign of a problem.",
      commonlyUsed: sig?.common ?? false,
      alsoMatches: alsoMatches.join(", "),
      ambiguity: ambiguous,
      firstBytes: hexOf(bytes.subarray(0, 8)),
      signaturesTested: BOM_SIGNATURES.length,
    };
  },
);

/* ---------- Byte Order Mark Remover ---------- */

const bomRemover = textTool(
  {
    nameKh: "កម្មវិធីលុប Byte Order Mark",
    desc: [
      "Removes the byte order mark from text (a leading U+FEFF, optionally every U+FEFF and a garbled ï»¿) or from bytes (UTF-8, UTF-16, UTF-32 and the rarer signatures).",
      "លុប byte order mark ពីអត្ថបទ (U+FEFF នៅដើម ឬគ្រប់ U+FEFF និង ï»¿ ដែលខូច) ឬពីបៃ (UTF-8, UTF-16, UTF-32 និងស៊ីហ្គីណេឆ័រកម្រផ្សេងទៀត)។",
    ],
    use: [
      "Use it when a stray BOM breaks JSON parsing, shell scripts, CSV headers or string comparison. To only check for one, use Byte Order Mark Detector.",
      "ប្រើនៅពេល BOM ដែលជាប់ធ្វើឱ្យ JSON script shell ក្បាល CSV ឬការប្រៀបធៀបខ្សែអក្សរខូច។ ដើម្បីគ្រាន់តែពិនិត្យ សូមប្រើ Byte Order Mark Detector។",
    ],
    options: [
      sel("inputFormat", BOM_FORMATS, "text", [
        "text removes U+FEFF from text; hex, base64, binary or decimal remove the BOM bytes from byte data.",
        "text លុប U+FEFF ពីអត្ថបទ; hex, base64, binary ឬ decimal លុបបៃ BOM ពីទិន្នន័យបៃ។",
      ]),
      sel("scope", ["leading", "all"], "leading", [
        "Remove only the BOM at the start, or every U+FEFF in the text (or every UTF-8 BOM in valid UTF-8 bytes).",
        "លុបតែ BOM នៅដើម ឬគ្រប់ U+FEFF ក្នុងអត្ថបទ (ឬគ្រប់ BOM UTF-8 ក្នុងបៃ UTF-8 ត្រឹមត្រូវ)។",
      ]),
      bool("includeGarbled", true, [
        "Text only: also remove a BOM that was shown as the characters ï»¿, þÿ or ÿþ.",
        "សម្រាប់អត្ថបទតែប៉ុណ្ណោះ៖ លុប BOM ដែលបង្ហាញជាតួ ï»¿, þÿ ឬ ÿþ ផងដែរ។",
      ]),
      sel("outputFormat", ["hex", "base64", "binary", "decimal"], "hex", [
        "Byte input only: how the cleaned bytes are written.",
        "សម្រាប់បៃតែប៉ុណ្ណោះ៖ របៀបសរសេរបៃដែលសម្អាតរួច។",
      ]),
    ],
    samples: [
      { input: "\uFEFFid,name", options: {} },
      { input: "EF BB BF 68 69", options: { inputFormat: "hex", outputFormat: "base64" } },
    ],
    limits: [
      "Removing a UTF-16 or UTF-32 BOM leaves data whose byte order is no longer recorded: you must remember it. Text mode cannot tell a BOM from a deliberate zero width no-break space when scope is all.",
      "ការលុប BOM របស់ UTF-16 ឬ UTF-32 ទុកទិន្នន័យដែលលំដាប់បៃមិនត្រូវបានកត់ត្រាទៀតទេ អ្នកត្រូវចាំវា។ របៀបអត្ថបទមិនអាចញែក BOM ពី zero width no-break space ដោយចេតនាបានទេពេល scope ជា all។",
    ],
  },
  (text, o) => {
    const fmt = o.choice("inputFormat", BOM_FORMATS, "text");
    const all = o.choice("scope", ["leading", "all"] as const, "leading") === "all";
    if (fmt === "text") {
      let out = text;
      let removed = 0;
      if (o.bool("includeGarbled", true)) {
        const m = /^(?:\u00EF\u00BB\u00BF|\u00FE\u00FF|\u00FF\u00FE)/.exec(out);
        if (m) {
          out = out.slice(m[0].length);
          removed += m[0].length;
        }
      }
      if (all) {
        const n = (out.match(/\uFEFF/g) ?? []).length;
        out = out.replace(/\uFEFF/g, "");
        removed += n;
      } else if (out.startsWith("\uFEFF")) {
        out = out.slice(1);
        removed++;
      }
      return textOut(out, "no-bom.txt", { removedCharacters: removed, inputCharacters: text.length, outputCharacters: out.length });
    }
    let bytes = parseBytes(text.trim(), fmt as ByteFormat);
    checkBytes(bytes.length);
    if (!bytes.length) fail("EMPTY_INPUT", ERR.empty);
    const sig = findBom(bytes);
    let removed = 0;
    let warning = "";
    if (sig) {
      bytes = bytes.subarray(sig.bytes.length);
      removed = sig.bytes.length;
      if (/UTF-(16|32)/.test(sig.name)) warning = `The ${sig.name} byte order is no longer recorded in the data.`;
      if (all && sig.name === "UTF-8" && !scanUtf8(bytes).issueCount) {
        const keep: number[] = [];
        for (let i = 0; i < bytes.length; i++) {
          if (bytes[i] === 0xef && bytes[i + 1] === 0xbb && bytes[i + 2] === 0xbf) {
            i += 2;
            removed += 3;
          } else keep.push(bytes[i]);
        }
        bytes = Uint8Array.from(keep);
      }
    }
    const out = formatBytes(bytes, o.choice("outputFormat", ["hex", "base64", "binary", "decimal"] as const, "hex") as ByteFormat, {
      sep: " ",
      upper: false,
    });
    return textOut(out, "no-bom.txt", { removedBytes: removed, bomFound: sig?.name ?? "none", bytes: bytes.length, warning });
  },
);

/* ---------- Mojibake Detector ---------- */

const mojibakeDetector = textTool(
  {
    nameKh: "កម្មវិធីរក Mojibake",
    desc: [
      "Detects garbled text caused by a wrong charset (é shown as Ã©, ' as â€™, Cyrillic or Khmer as odd symbols), scores how likely it is and suggests the fix.",
      "រកអត្ថបទខូចដែលបណ្តាលមកពីសំណុំតួអក្សរខុស (é បង្ហាញជា Ã©, ' ជា â€™, Cyrillic ឬខ្មែរជានិមិត្តសញ្ញាចម្លែក) ផ្តល់ពិន្ទុនៃភាពអាចជា និងស្នើវិធីជួសជុល។",
    ],
    use: [
      "Use it to confirm that odd characters are mojibake and to see which charset mix-up caused them. To actually repair the text use Mojibake Repair Tool.",
      "ប្រើដើម្បីបញ្ជាក់ថាតួចម្លែកជា mojibake និងមើលថាការច្រឡំសំណុំតួអក្សរអ្វីជាមូលហេតុ។ ដើម្បីជួសជុលអត្ថបទពិតៗ សូមប្រើ Mojibake Repair Tool។",
    ],
    options: [
      bool("tryRepair", true, [
        "Also test the repairs and show the preview of the first safe one.",
        "សាកល្បងការជួសជុលផងដែរ ហើយបង្ហាញការមើលជាមុននៃការជួសជុលសុវត្ថិភាពដំបូង។",
      ]),
    ],
    samples: [
      { input: "CafÃ© â€œquotedâ€\u009d", options: {} },
      { input: "РџСЂРёРІРµС‚", options: { tryRepair: false } },
    ],
    limits: [
      "Pattern based: it recognises UTF-8 read as Latin-1, Windows-1252 or Windows-1251, Windows-1251 read as Latin-1, replacement characters and double encoding. Other mix-ups (for example Shift_JIS read as Latin-1) are not detected. Latin-1 text read as UTF-8 loses the bytes, so it can only be flagged, not repaired.",
      "ផ្អែកលើលំនាំ៖ ស្គាល់ UTF-8 ដែលអានជា Latin-1, Windows-1252 ឬ Windows-1251, Windows-1251 ដែលអានជា Latin-1 តួជំនួស និងការអ៊ិនកូដទ្វេ។ ការច្រឡំផ្សេងទៀត (ឧ. Shift_JIS អានជា Latin-1) មិនត្រូវបានរកឃើញទេ។ អត្ថបទ Latin-1 ដែលអានជា UTF-8 បាត់បៃ ដូច្នេះអាចសម្គាល់បានតែមិនអាចជួសជុលបានទេ។",
    ],
  },
  (text, o) => {
    const s = suspicion(text);
    const report: Record<string, unknown> = {
      suspected: s.score >= 15 || s.hits.length > 0,
      score: s.score,
      verdict:
        s.score >= 60
          ? pick(["very likely mojibake", "ទំនងខ្លាំងថាជាអត្ថបទខូចដោយសារការឌីកូដខុស"])
          : s.score >= 15
            ? pick(["probably mojibake", "ទំនងជាអត្ថបទខូចដោយសារការឌីកូដខុស"])
            : s.hits.length
              ? pick(["a few suspicious sequences", "មានលំដាប់តួអក្សរគួរឱ្យសង្ស័យមួយចំនួន"])
              : pick(["no mojibake patterns found", "រកមិនឃើញលំនាំអត្ថបទខូចដោយសារការឌីកូដខុស"]),
      nonAsciiCharacters: s.nonAscii,
    };
    if (o.bool("tryRepair", true) && s.hits.length) {
      const r = repairMulti(text, "auto", "utf-8", 3, true);
      if (r.steps.length) {
        report.suggestedFix = r.steps
          .map((st) =>
            pick([
              `encode as ${st.assumed}, decode as ${st.actual.toUpperCase()}${st.partial ? " (suspect runs only)" : ""}`,
              `អ៊ិនកូដជា ${st.assumed} រួចឌីកូដជា ${st.actual.toUpperCase()}${st.partial ? " (តែលំដាប់តួអក្សរគួរឱ្យសង្ស័យ)" : ""}`,
            ]),
          )
          .join(pick([" then ", " បន្ទាប់មក "]));
        report.passesNeeded = r.steps.length;
        report.doubleEncoded = r.steps.length > 1;
        report.repairedPreview = r.text.slice(0, 300);
      } else {
        const cyr = repairWith(text, "windows-1252", "windows-1251");
        if (cyr.ok) {
          report.suggestedFix = pick([
            "encode as windows-1252, decode as Windows-1251",
            "អ៊ិនកូដជា windows-1252 រួចឌីកូដជា Windows-1251",
          ]);
          report.repairedPreview = cyr.text.slice(0, 300);
        } else {
          report.suggestedFix = isKhmer()
            ? "រកមិនឃើញវិធីជួសជុលដោយស្វ័យប្រវត្តិដែលមានសុវត្ថិភាពទេ។"
            : `no safe automatic repair: ${r.stopReason}`;
        }
      }
    }
    report.patterns = s.hits;
    return report;
  },
);

/* ---------- Mojibake Repair Tool ---------- */

const ACTUAL = ["utf-8", "windows-1251", "koi8-r", "windows-1252", "shift_jis", "euc-jp", "euc-kr", "gbk", "big5", "tis-620"] as const;

const mojibakeRepair = textTool(
  {
    nameKh: "ឧបករណ៍ជួសជុល Mojibake",
    desc: [
      "Repairs garbled text by re-encoding it with the charset it was wrongly decoded with and decoding the bytes correctly, in up to three passes, and refuses repairs that look unsafe.",
      "ជួសជុលអត្ថបទខូចដោយអ៊ិនកូដវាឡើងវិញជាមួយសំណុំតួអក្សរដែលបានឌីកូដខុស ហើយឌីកូដបៃឱ្យត្រឹមត្រូវ រហូតដល់បីជុំ និងបដិសេធការជួសជុលដែលមើលទៅមិនសុវត្ថិភាព។",
    ],
    use: [
      "Use it when text such as CafÃ© or â€™ should be Café or ’. To only diagnose use Mojibake Detector; for bytes you still have use Character Encoding Converter instead.",
      "ប្រើនៅពេលអត្ថបទដូច CafÃ© ឬ â€™ គួរតែជា Café ឬ ’។ ដើម្បីគ្រាន់តែវិនិច្ឆ័យសូមប្រើ Mojibake Detector ហើយបើនៅមានបៃដើម សូមប្រើ Character Encoding Converter ជំនួស។",
    ],
    options: [
      sel("assumed", ["auto", "windows-1252", "iso-8859-1", "windows-1251"], "auto", [
        "The charset the text was wrongly decoded with (auto tries Windows-1252, ISO-8859-1 and Windows-1251).",
        "សំណុំតួអក្សរដែលអត្ថបទត្រូវបានឌីកូដខុស (auto សាកល្បង Windows-1252, ISO-8859-1 និង Windows-1251)។",
      ]),
      sel("actual", ACTUAL, "utf-8", [
        "The charset the original bytes really were in (almost always UTF-8).",
        "សំណុំតួអក្សរពិតប្រាកដនៃបៃដើម (ស្ទើរតែជា UTF-8 ជានិច្ច)។",
      ]),
      num("maxPasses", 3, 1, 3, [
        "Maximum repair passes (more than one fixes double encoding).",
        "ចំនួនជុំជួសជុលអតិបរមា (ច្រើនជាងមួយជួសជុលការអ៊ិនកូដទ្វេ)។",
      ]),
      bool("partial", true, [
        "If the whole text cannot be repaired, repair only the runs that look like mojibake and keep the rest.",
        "ប្រសិនបើមិនអាចជួសជុលអត្ថបទទាំងមូលបាន ជួសជុលតែផ្នែកដែលដូច mojibake ហើយទុកផ្នែកដែលនៅសល់។",
      ]),
    ],
    samples: [
      { input: "CafÃ© â€“ crÃ¨me", options: {} },
      { input: "Ã¢â‚¬â„¢ and Ð¿Ñ€Ð¸Ð²ÐµÑ‚", options: { maxPasses: 2, partial: true } },
    ],
    limits: [
      "A repair is only applied when every character can be traced back to bytes and those bytes are valid in the real charset, so ordinary text and Latin-1 text misread as UTF-8 (whose bytes are lost) are refused rather than guessed. Check the result by eye. Texts above 500,000 characters are not processed.",
      "ការជួសជុលត្រូវបានអនុវត្តតែពេលគ្រប់តួអាចតាមដានទៅបៃវិញ ហើយបៃទាំងនោះត្រឹមត្រូវក្នុងសំណុំតួអក្សរពិត ដូច្នេះអត្ថបទធម្មតា និងអត្ថបទ Latin-1 ដែលអានជា UTF-8 (បៃបាត់) ត្រូវបានបដិសេធជំនួសឱ្យការទាយ។ សូមពិនិត្យលទ្ធផលដោយភ្នែក។ អត្ថបទលើស 500,000 តួមិនត្រូវបានដំណើរការទេ។",
    ],
  },
  (text, o) => {
    const assumed = o.choice("assumed", ["auto", "windows-1252", "iso-8859-1", "windows-1251"] as const, "auto");
    const actual = o.choice("actual", ACTUAL, "utf-8");
    const r = repairMulti(text, assumed, actual, o.int("maxPasses", 3, 1, 3), o.bool("partial", true));
    if (!r.steps.length) {
      fail("NO_SAFE_REPAIR", ["No safe repair found: {why}", "រកមិនឃើញការជួសជុលសុវត្ថិភាពទេ៖ {why}"], { why: r.stopReason });
    }
    const steps = r.steps.map((s) => `pass ${s.pass}: ${s.assumed} -> ${s.actual}${s.partial ? " (runs only)" : ""}`).join("; ");
    return textOut(r.text, "repaired.txt", {
      passes: r.steps.length,
      steps,
      stopped: r.stopReason,
      charactersBefore: cpsOf(text).length,
      charactersAfter: cpsOf(r.text).length,
    });
  },
);

export const bomMojibakeTools: Record<string, EncTool> = {
  "byte-order-mark-detector": bomDetector,
  "byte-order-mark-remover": bomRemover,
  "mojibake-detector": mojibakeDetector,
  "mojibake-repair-tool": mojibakeRepair,
};
