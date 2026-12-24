/* UUID & ID tools: barcode family, books, serials and shipping containers (ISBN-10, ISBN-13, ISSN, converter, SSCC, GS1 check digit calculator).
 * Generated numbers are syntactically valid TEST numbers, never registered or assigned ones. */
import type { Opts } from "../../shared/opts";
import { generateChunked } from "../core/chunk";
import { compact, gs1CheckDigit, isDigits, isbn10CheckChar, isbn10To13, isbn13To10, issnCheckChar } from "../core/check";
import { LIMITS, fail } from "../core/errors";
import { defineTool, countOpt, out, type IdTool, type Pair } from "../core/spec";
import {
  MODES,
  NOT_REGISTERED,
  TEST_NOTE,
  bad,
  digitOption,
  echo,
  gs1Row,
  joinNote,
  lineList,
  modeOf,
  modeOpt,
  opt,
  optionalInput,
  prefixOpt,
  randomDigits,
  summary,
  type Row,
} from "./barcode-common";

// ------------------------------------------------------------------------------------------------- ISBN, ISSN
function isbn10Row(raw: string, complete: boolean): Row {
  const s = compact(raw).toUpperCase();
  if (raw.length > LIMITS.maxLine) return bad(raw, "too-long");
  if (!/^[0-9]*X?$/.test(s) || (complete && s.endsWith("X"))) return bad(raw, "not-digits");
  if (s.length !== (complete ? 9 : 10)) return bad(raw, "wrong-length", { length: s.length });
  const expected = isbn10CheckChar(s.slice(0, 9));
  const number = s.slice(0, 9) + expected;
  return {
    input: echo(raw),
    status: complete || number === s ? "ok" : "bad-check-digit",
    number: complete ? number : s,
    checkDigit: complete ? expected : s[9],
    expectedCheckDigit: expected,
    isbn13: isbn10To13(number),
  };
}

function isbn13Row(raw: string, complete: boolean): Row {
  const s = compact(raw);
  if (raw.length > LIMITS.maxLine) return bad(raw, "too-long");
  if (!isDigits(s)) return bad(raw, "not-digits");
  if (s.length !== (complete ? 12 : 13)) return bad(raw, "wrong-length", { length: s.length });
  if (!/^97[89]/.test(s) || s.startsWith("9790")) return bad(raw, "bad-prefix", { prefix: s.slice(0, 4) });
  const data = complete ? s : s.slice(0, 12);
  const expected = gs1CheckDigit(data);
  const number = data + expected;
  return {
    input: echo(raw),
    status: complete || number === s ? "ok" : "bad-check-digit",
    number: complete ? number : s,
    checkDigit: complete ? expected : Number(s[12]),
    expectedCheckDigit: expected,
    isbn10: isbn13To10(number),
  };
}

function convertRow(raw: string, dir: "auto" | "to13" | "to10"): Row {
  const s = compact(raw).toUpperCase();
  if (raw.length > LIMITS.maxLine) return bad(raw, "too-long");
  const is10 = /^[0-9]{9}[0-9X]$/.test(s);
  const is13 = /^[0-9]{13}$/.test(s);
  if (!is10 && !is13) return bad(raw, isDigits(s.replace(/X$/, "")) ? "wrong-length" : "not-digits", { length: s.length });
  if ((is10 && dir === "to10") || (is13 && dir === "to13")) return bad(raw, "wrong-direction");
  if (is10) {
    if (isbn10CheckChar(s.slice(0, 9)) !== s[9]) return bad(raw, "bad-check-digit", { expectedCheckDigit: isbn10CheckChar(s.slice(0, 9)) });
    return { input: echo(raw), status: "ok", from: "ISBN-10", isbn10: s, isbn13: isbn10To13(s) };
  }
  if (gs1CheckDigit(s.slice(0, 12)) !== Number(s[12]))
    return bad(raw, "bad-check-digit", { expectedCheckDigit: gs1CheckDigit(s.slice(0, 12)) });
  const ten = isbn13To10(s);
  return ten === null
    ? bad(raw, "not-convertible", { prefix: s.slice(0, 3) })
    : { input: echo(raw), status: "ok", from: "ISBN-13", isbn13: s, isbn10: ten };
}

function issnRow(raw: string, complete: boolean): Row {
  const s = compact(raw).toUpperCase();
  if (raw.length > LIMITS.maxLine) return bad(raw, "too-long");
  if (!/^[0-9]*X?$/.test(s) || (complete && s.endsWith("X"))) return bad(raw, "not-digits");
  if (s.length !== (complete ? 7 : 8)) return bad(raw, "wrong-length", { length: s.length });
  const expected = issnCheckChar(s.slice(0, 7));
  const number = s.slice(0, 7) + expected;
  const ean = `977${number.slice(0, 7)}00`;
  return {
    input: echo(raw),
    status: complete || number === s ? "ok" : "bad-check-digit",
    issn: `${number.slice(0, 4)}-${number.slice(4)}`,
    checkDigit: complete ? expected : s[7],
    expectedCheckDigit: expected,
    ean13: ean + gs1CheckDigit(ean),
  };
}

// ------------------------------------------------------------------------------------------------- SSCC
function ssccRow(raw: string, complete: boolean): Row {
  const r = gs1Row(raw, [18], complete);
  if (r.status === "too-long" || r.status === "not-digits" || r.status === "wrong-length") return r;
  const n = String(r.number);
  return { ...r, extensionDigit: n[0], companyPrefixAndSerial: n.slice(1, 17) };
}

/** Sequential serial numbers are allocated by the user, never coordinated across sessions. */
async function ssccGenerate(o: Opts) {
  const ext = o.int("extension", 0, 0, 9);
  const prefix = digitOption(o.str("companyPrefix", ""), "2000000", 12);
  if (prefix.length < 4) fail("invalidLength", { expected: "4-12" });
  const serialLen = 16 - prefix.length;
  const start = o.str("startSerial", "") ?? "";
  if (start && (!isDigits(start) || start.length > serialLen)) fail(start.length > serialLen ? "valueTooLarge" : "invalidDigits");
  const n = o.int("count", 1, 1, LIMITS.maxItems);
  if (start && BigInt(start) + BigInt(n) > 10n ** BigInt(serialLen)) fail("valueTooLarge");
  const list = await generateChunked(n, (i) => {
    const serial = start ? (BigInt(start) + BigInt(i)).toString().padStart(serialLen, "0") : randomDigits(serialLen);
    const data = `${ext}${prefix}${serial}`;
    return data + gs1CheckDigit(data);
  });
  return out(list.join("\n"), "sscc.txt", {
    count: list.length,
    kind: "SSCC",
    assigned: false,
    sequential: Boolean(start),
    notice: NOT_REGISTERED,
  });
}

const bookModes = modeOpt(MODES, "validate");
const bookSamples = (valid: string, gen: Record<string, string | number>): IdTool["samples"] => [
  { mode: "validate", input: valid },
  { mode: "generate", count: 3, ...gen },
];
const BOOK_NOTE: Pair = [
  "Registration groups and registrants are assigned by the ISBN agency, so a random number can match a real book: it is only a test number.",
  "ក្រុមចុះបញ្ជី និងអ្នកចុះបញ្ជីត្រូវបានកំណត់ដោយទីភ្នាក់ងារ ISBN ដូច្នេះលេខចៃដន្យអាចត្រូវនឹងសៀវភៅពិត៖ វាគ្រាន់តែជាលេខសាកល្បង។",
];

const bookSpec = (c: {
  kh: string;
  what: Pair;
  use: Pair;
  limit: Pair;
  sample: string;
  gen: Record<string, string | number>;
  run: IdTool["run"];
  extra?: IdTool["options"];
  related: string[];
  refs: string[];
}): IdTool =>
  defineTool({
    nameKh: c.kh,
    overview: c.what,
    use: c.use,
    limit: joinNote(c.limit, BOOK_NOTE),
    input: true,
    options: [bookModes, optionalInput, countOpt(3), ...(c.extra ?? [])],
    samples: bookSamples(c.sample, c.gen),
    related: c.related,
    refs: c.refs,
    volatile: true,
    run: c.run,
  });

const bookGenerate = (kind: string, file: string, make: (o: Opts) => string) => async (o: Opts) => {
  const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () => make(o));
  return out(list.join("\n"), file, { count: list.length, kind, assigned: false, notice: NOT_REGISTERED });
};

const isbn10Gen = (o: Opts): string => {
  const p = digitOption(o.str("prefix", ""), "", 9);
  const data = p + randomDigits(9 - p.length);
  return data + isbn10CheckChar(data);
};
const isbn13Gen = (o: Opts): string => {
  const p = digitOption(o.str("prefix", ""), "978", 12);
  if (!"978".startsWith(p.slice(0, 3)) && !"979".startsWith(p.slice(0, 3))) fail("invalidRange");
  const data = p + randomDigits(12 - p.length);
  return data + gs1CheckDigit(data);
};
const issnGen = (): string => {
  const data = randomDigits(7);
  return `${data.slice(0, 4)}-${data.slice(4)}${issnCheckChar(data)}`;
};

export const bookTools: Record<string, IdTool> = {
  "isbn-10-generator-validator": bookSpec({
    kh: "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ ISBN-10",
    what: [
      "Generates, validates or completes ISBN-10 numbers (modulo 11, check character X for ten) and shows the matching ISBN-13.",
      "បង្កើត ផ្ទៀងផ្ទាត់ ឬបំពេញលេខ ISBN-10 (modulo 11 តួអក្សរត្រួតពិនិត្យ X សម្រាប់ដប់) ហើយបង្ហាញ ISBN-13 ដែលត្រូវគ្នា។",
    ],
    use: [
      "you check legacy book data or need test ISBN-10 values for a catalogue.",
      "អ្នកត្រួតពិនិត្យទិន្នន័យសៀវភៅចាស់ ឬត្រូវការតម្លៃ ISBN-10 សាកល្បងសម្រាប់កាតាឡុក។",
    ],
    limit: [
      "Hyphen placement needs the agency range table and is not applied; numbers are shown without hyphens.",
      "ការដាក់សញ្ញាដកត្រូវការតារាងជួររបស់ទីភ្នាក់ងារ ហើយមិនត្រូវបានអនុវត្តទេ លេខត្រូវបានបង្ហាញដោយគ្មានសញ្ញាដក។",
    ],
    sample: "0306406152\n0306406153",
    gen: { prefix: "0" },
    extra: [
      prefixOpt(
        "Leading digits of the generated ISBN-10 (up to 9, empty for a random start).",
        "ខ្ទង់ចាប់ផ្តើមនៃ ISBN-10 ដែលបង្កើត (រហូតដល់ ៩ ទទេសម្រាប់ចាប់ផ្តើមចៃដន្យ)។",
      ),
    ],
    related: ["isbn-13-generator-validator", "isbn-10-to-isbn-13-converter", "modulo-11-check-digit-calculator"],
    refs: ["isbn"],
    run: (o, text) => {
      const mode = modeOf(o);
      return mode === "generate"
        ? bookGenerate("ISBN-10", "isbn-10.txt", isbn10Gen)(o)
        : summary(
            "ISBN-10",
            mode,
            lineList(text).map((l) => isbn10Row(l, mode === "complete")),
          );
    },
  }),
  "isbn-13-generator-validator": bookSpec({
    kh: "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ ISBN-13",
    what: [
      "Generates, validates or completes ISBN-13 numbers (EAN-13 with prefix 978 or 979) and shows the ISBN-10 when one exists.",
      "បង្កើត ផ្ទៀងផ្ទាត់ ឬបំពេញលេខ ISBN-13 (EAN-13 ដែលមានបុព្វបទ 978 ឬ 979) ហើយបង្ហាញ ISBN-10 ប្រសិនមាន។",
    ],
    use: [
      "you validate book metadata or need ISBN-13 test values for imports and barcodes.",
      "អ្នកផ្ទៀងផ្ទាត់ទិន្នន័យសៀវភៅ ឬត្រូវការតម្លៃ ISBN-13 សាកល្បងសម្រាប់ការនាំចូល និងបាកូដ។",
    ],
    limit: [
      "The prefix 9790 belongs to ISMN and is rejected. Hyphenation is not applied.",
      "បុព្វបទ 9790 ជារបស់ ISMN ហើយត្រូវបានបដិសេធ។ ការដាក់សញ្ញាដកមិនត្រូវបានអនុវត្តទេ។",
    ],
    sample: "9780306406157\n9780306406158",
    gen: { prefix: "978" },
    extra: [
      prefixOpt(
        "Leading digits of the generated ISBN-13, starting with 978 or 979 (default 978).",
        "ខ្ទង់ចាប់ផ្តើមនៃ ISBN-13 ដែលបង្កើត ចាប់ផ្តើមដោយ 978 ឬ 979 (លំនាំដើម 978)។",
        "978",
      ),
    ],
    related: ["isbn-10-generator-validator", "isbn-10-to-isbn-13-converter", "ean-13-generator-validator"],
    refs: ["isbn", "gs1"],
    run: (o, text) => {
      const mode = modeOf(o);
      return mode === "generate"
        ? bookGenerate("ISBN-13", "isbn-13.txt", isbn13Gen)(o)
        : summary(
            "ISBN-13",
            mode,
            lineList(text).map((l) => isbn13Row(l, mode === "complete")),
          );
    },
  }),
  "issn-generator-validator": bookSpec({
    kh: "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ ISSN",
    what: [
      "Generates, validates or completes ISSN numbers (7 digits plus a modulo 11 check character) and shows the EAN-13 serial barcode.",
      "បង្កើត ផ្ទៀងផ្ទាត់ ឬបំពេញលេខ ISSN (៧ ខ្ទង់បូកតួអក្សរត្រួតពិនិត្យ modulo 11) ហើយបង្ហាញបាកូដ EAN-13 សម្រាប់ទស្សនាវដ្តី។",
    ],
    use: [
      "you check journal and magazine metadata or need test ISSN values.",
      "អ្នកត្រួតពិនិត្យទិន្នន័យទិនានុប្បវត្តិ និងទស្សនាវដ្តី ឬត្រូវការតម្លៃ ISSN សាកល្បង។",
    ],
    limit: [
      "ISSN are assigned one by one by the ISSN network; a valid check digit does not mean the serial exists. The EAN-13 uses the price code 00.",
      "ISSN ត្រូវបានកំណត់មួយៗដោយបណ្តាញ ISSN ខ្ទង់ត្រួតពិនិត្យត្រឹមត្រូវមិនមានន័យថាស៊េរីមានទេ។ EAN-13 ប្រើកូដតម្លៃ 00។",
    ],
    sample: "0317-8471\n2049-3630\n2049-3631",
    gen: {},
    related: ["isbn-13-generator-validator", "modulo-11-check-digit-calculator", "ean-13-generator-validator"],
    refs: ["issn"],
    run: (o, text) => {
      const mode = modeOf(o);
      return mode === "generate"
        ? bookGenerate("ISSN", "issn.txt", issnGen)(o)
        : summary(
            "ISSN",
            mode,
            lineList(text).map((l) => issnRow(l, mode === "complete")),
          );
    },
  }),
  "isbn-10-to-isbn-13-converter": defineTool({
    nameKh: "ឧបករណ៍បម្លែង ISBN-10 ទៅ ISBN-13",
    overview: [
      "Converts ISBN-10 to ISBN-13 by adding the 978 prefix and a new check digit, and converts 978 ISBN-13 numbers back to ISBN-10.",
      "បម្លែង ISBN-10 ទៅ ISBN-13 ដោយបន្ថែមបុព្វបទ 978 និងខ្ទង់ត្រួតពិនិត្យថ្មី ហើយបម្លែង ISBN-13 ដែលចាប់ផ្តើមដោយ 978 ត្រឡប់ទៅ ISBN-10 វិញ។",
    ],
    use: [
      "you migrate a catalogue from ISBN-10 to ISBN-13 or need both forms of the same book.",
      "អ្នកបម្លែងកាតាឡុកពី ISBN-10 ទៅ ISBN-13 ឬត្រូវការទម្រង់ទាំងពីរនៃសៀវភៅតែមួយ។",
    ],
    limit: [
      "ISBN-13 numbers starting with 979 have no ISBN-10 and are reported as not convertible. Inputs with a wrong check digit are rejected, not repaired.",
      "ISBN-13 ដែលចាប់ផ្តើមដោយ 979 គ្មាន ISBN-10 ទេ ហើយត្រូវបានរាយការណ៍ថាមិនអាចបម្លែង។ ការបញ្ចូលដែលមានខ្ទង់ត្រួតពិនិត្យខុសត្រូវបានបដិសេធ មិនត្រូវបានជួសជុលទេ។",
    ],
    input: true,
    options: [
      { name: "input", type: "textarea", required: true },
      opt("direction", "select", "auto", ["Which way to convert; auto picks it from the length.", "ទិសដៅបម្លែង auto ជ្រើសតាមប្រវែង។"], {
        options: ["auto", "to13", "to10"].map((value) => ({ value })),
      }),
    ],
    samples: [{ input: "0306406152\n080442957X" }, { input: "9780306406157\n9791234567896", direction: "to10" }],
    related: ["isbn-10-generator-validator", "isbn-13-generator-validator", "gs1-check-digit-calculator"],
    refs: ["isbn"],
    run: (o, text) => {
      const dir = o.choice("direction", ["auto", "to13", "to10"] as const, "auto");
      return summary(
        "ISBN",
        "convert",
        lineList(text).map((l) => convertRow(l, dir)),
        { direction: dir },
      );
    },
  }),
  "sscc-generator-validator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ SSCC",
    overview: [
      "Generates, validates or completes 18-digit SSCC (Serial Shipping Container Code) numbers: extension digit, company prefix, serial reference and GS1 check digit.",
      "បង្កើត ផ្ទៀងផ្ទាត់ ឬបំពេញលេខ SSCC ១៨ ខ្ទង់៖ ខ្ទង់ផ្នែកបន្ថែម បុព្វបទក្រុមហ៊ុន លេខសម្គាល់ស៊េរី និងខ្ទង់ត្រួតពិនិត្យ GS1។",
    ],
    use: [
      "you test logistics labels, EDI messages or warehouse systems that carry pallet identifiers.",
      "អ្នកសាកល្បងស្លាកដឹកជញ្ជូន សារ EDI ឬប្រព័ន្ធឃ្លាំងដែលផ្ទុកលេខសម្គាល់ក្រុមកញ្ចប់។",
    ],
    limit: joinNote(
      [
        "A GS1 company prefix is licensed by GS1; the default 2000000 is only a placeholder. Serials from a start value run in this session only and are not coordinated with other users or sessions.",
        "បុព្វបទក្រុមហ៊ុន GS1 ត្រូវបានផ្តល់អាជ្ញាប័ណ្ណដោយ GS1 លំនាំដើម 2000000 គ្រាន់តែជាតម្លៃជំនួស។ ស៊េរីពីតម្លៃចាប់ផ្តើមដំណើរការតែក្នុងសម័យនេះប៉ុណ្ណោះ ហើយមិនត្រូវបានសម្របសម្រួលជាមួយអ្នកប្រើ ឬសម័យផ្សេងទេ។",
      ],
      TEST_NOTE,
    ),
    input: true,
    options: [
      modeOpt(MODES, "validate"),
      optionalInput,
      countOpt(3),
      opt("extension", "number", 0, ["Extension digit (0-9) that the packer chooses.", "ខ្ទង់ផ្នែកបន្ថែម (0-9) ដែលអ្នកខ្ចប់ជ្រើស។"], {
        min: 0,
        max: 9,
      }),
      opt("companyPrefix", "text", "2000000", ["GS1 company prefix (4 to 12 digits).", "បុព្វបទក្រុមហ៊ុន GS1 (៤ ដល់ ១២ ខ្ទង់)។"]),
      opt("startSerial", "text", "", [
        "First serial reference for a sequential run; empty makes random serials.",
        "លេខសម្គាល់ស៊េរីដំបូងសម្រាប់ការដំណើរការជាលំដាប់ ទទេបង្កើតស៊េរីចៃដន្យ។",
      ]),
    ],
    samples: [
      { mode: "validate", input: "106141412345678908" },
      { mode: "generate", count: 3, extension: 3, companyPrefix: "2012345", startSerial: "1" },
    ],
    related: ["gtin-generator-validator", "gs1-check-digit-calculator", "luhn-check-digit-calculator"],
    refs: ["gs1"],
    volatile: true,
    run: (o, text) => {
      const mode = modeOf(o);
      return mode === "generate"
        ? ssccGenerate(o)
        : summary(
            "SSCC",
            mode,
            lineList(text).map((l) => ssccRow(l, mode === "complete")),
          );
    },
  }),
  "gs1-check-digit-calculator": defineTool({
    nameKh: "ឧបករណ៍គណនាខ្ទង់ត្រួតពិនិត្យ GS1",
    overview: [
      "Calculates or verifies the GS1 modulo 10 check digit (weights 3 and 1 from the right) for any GS1 key: GTIN-8/12/13/14, GLN, SSCC and GSIN.",
      "គណនា ឬផ្ទៀងផ្ទាត់ខ្ទង់ត្រួតពិនិត្យ modulo 10 របស់ GS1 (ទម្ងន់ 3 និង 1 ពីខាងស្តាំ) សម្រាប់កូនសោ GS1 ណាមួយ៖ GTIN-8/12/13/14, GLN, SSCC និង GSIN។",
    ],
    use: [
      "you build or audit a GS1 key and only need its check digit, whatever the length.",
      "អ្នកបង្កើត ឬធ្វើសវនកម្មកូនសោ GS1 ហើយត្រូវការតែខ្ទង់ត្រួតពិនិត្យរបស់វា មិនថាប្រវែងប៉ុនណា។",
    ],
    limit: [
      "The check digit only catches typing errors. It does not prove that the number was issued by GS1 or that a company prefix is licensed.",
      "ខ្ទង់ត្រួតពិនិត្យចាប់បានតែកំហុសវាយ។ វាមិនបញ្ជាក់ថាលេខត្រូវបានចេញដោយ GS1 ឬបុព្វបទក្រុមហ៊ុនមានអាជ្ញាប័ណ្ណទេ។",
    ],
    input: true,
    options: [{ name: "input", type: "textarea", required: true }, modeOpt(["complete", "validate"], "complete")],
    samples: [
      { input: "400638133393\n03600029145\n1061414100041", mode: "complete" },
      { input: "4006381333931\n4006381333932", mode: "validate" },
    ],
    related: ["gtin-generator-validator", "sscc-generator-validator", "luhn-check-digit-calculator"],
    refs: ["gs1"],
    run: (o, text) => {
      const mode = o.choice("mode", ["complete", "validate"] as const, "complete");
      return summary(
        "GS1",
        mode,
        lineList(text).map((l) => gs1Row(l, null, mode === "complete")),
      );
    },
  }),
};
