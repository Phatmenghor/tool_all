/* UUID & ID tools: barcode family, GS1 numbers (EAN-8, EAN-13, UPC-A, UPC-E, GTIN). Books and SSCC live in barcode-books.ts, check digits in barcode-checks.ts.
 * Generated numbers are syntactically valid TEST numbers, never registered or assigned ones. */
import type { Opts } from "../../shared/opts";
import { generateChunked } from "../core/chunk";
import { gs1CheckDigit, isDigits, compact, upcAToE, upcEToA } from "../core/check";
import { LIMITS } from "../core/errors";
import { defineTool, countOpt, out, type IdTool, type Pair } from "../core/spec";
import { bookTools } from "./barcode-books";
import { checkTools } from "./barcode-checks";
import {
  MODES,
  NOT_REGISTERED,
  TEST_NOTE,
  bad,
  digitOption,
  gs1Row,
  echo,
  joinNote,
  lineList,
  modeOf,
  modeOpt,
  opt,
  optionalInput,
  prefixOpt,
  randomDigits,
  summary,
  type Mode,
  type Row,
} from "./barcode-common";

const RESTRICTED: Record<number, string> = { 8: "2", 12: "4", 13: "200", 14: "1200" };

interface Gs1Cfg {
  kind: string;
  lengths: readonly number[];
  /** Reads the generated length (GTIN offers a choice). */
  length?: (o: Opts) => number;
}
const gs1Run = (cfg: Gs1Cfg) => async (o: Opts, text: string) => {
  const mode = modeOf(o);
  if (mode === "generate") {
    const len = cfg.length ? cfg.length(o) : cfg.lengths[0];
    const prefix = digitOption(o.str("prefix", ""), RESTRICTED[len], len - 1);
    const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () => {
      const data = prefix + randomDigits(len - 1 - prefix.length);
      return data + gs1CheckDigit(data);
    });
    return out(list.join("\n"), `${cfg.kind.toLowerCase()}.txt`, {
      count: list.length,
      kind: cfg.kind,
      assigned: false,
      notice: NOT_REGISTERED,
    });
  }
  return summary(
    cfg.kind,
    mode,
    lineList(text).map((l) => gs1Row(l, cfg.lengths, mode === "complete")),
  );
};

const gs1Samples = (valid: string, data: string, count = 3): IdTool["samples"] => [
  { mode: "validate", input: `${valid}\n${valid.slice(0, -1)}${(Number(valid.at(-1)) + 1) % 10}` },
  { mode: "generate", count, ...(data ? { prefix: data } : {}) },
];

const gs1Spec = (c: {
  kh: string;
  cfg: Gs1Cfg;
  what: Pair;
  use: Pair;
  limit: Pair;
  sample: [string, string];
  related: string[];
  refs?: string[];
  extra?: IdTool["options"];
  prefix: Pair;
}): IdTool =>
  defineTool({
    nameKh: c.kh,
    overview: c.what,
    use: c.use,
    limit: joinNote(c.limit, TEST_NOTE),
    input: true,
    options: [modeOpt(MODES, "validate"), optionalInput, countOpt(3), prefixOpt(c.prefix[0], c.prefix[1]), ...(c.extra ?? [])],
    samples: gs1Samples(c.sample[0], c.sample[1]),
    related: c.related,
    refs: c.refs ?? ["gs1"],
    volatile: true,
    run: gs1Run(c.cfg),
  });

const lengthOpt = opt("length", "select", "13", ["Digits in the GTIN: 8, 12, 13 or 14.", "ចំនួនខ្ទង់នៃ GTIN៖ ៨ ១២ ១៣ ឬ ១៤។"], {
  options: ["8", "12", "13", "14"].map((value) => ({ value })),
});

// ------------------------------------------------------------------------------------------------- UPC-E
function upcERow(raw: string, mode: Mode): Row {
  const s = compact(raw);
  if (raw.length > LIMITS.maxLine) return bad(raw, "too-long");
  if (!isDigits(s)) return bad(raw, "not-digits");
  if (s.length === 12 && mode === "validate") return bad(raw, "wrong-length", { length: 12, hint: "UPC-A: use convert mode" });
  if (s.length === 12) {
    const e = upcAToE(s);
    return e === null
      ? bad(raw, "not-compressible", { upcA: s })
      : {
          input: echo(raw),
          status: "ok",
          upcA: s,
          upcE: e,
          checkDigit: Number(s[11]),
          checkDigitValid: gs1CheckDigit(s.slice(0, 11)) === Number(s[11]),
        };
  }
  if (s.length !== 8) return bad(raw, "wrong-length", { length: s.length });
  if (s[0] !== "0" && s[0] !== "1") return bad(raw, "bad-number-system", { numberSystem: s[0] });
  const a = upcEToA(s);
  const expected = gs1CheckDigit(a.slice(0, 11));
  return {
    input: echo(raw),
    status: expected === Number(s[7]) ? "ok" : "bad-check-digit",
    upcE: s,
    upcA: a,
    checkDigit: Number(s[7]),
    expectedCheckDigit: expected,
    numberSystem: s[0],
  };
}

const gs1Tools: Record<string, IdTool> = {
  "ean-8-generator-validator": gs1Spec({
    kh: "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ EAN-8",
    cfg: { kind: "EAN-8", lengths: [8] },
    what: [
      "Generates, validates or completes 8-digit EAN-8 (GTIN-8) numbers using the GS1 modulo 10 check digit with weights 3 and 1.",
      "បង្កើត ផ្ទៀងផ្ទាត់ ឬបំពេញលេខ EAN-8 (GTIN-8) ៨ ខ្ទង់ ដោយប្រើខ្ទង់ត្រួតពិនិត្យ modulo 10 របស់ GS1 ជាមួយទម្ងន់ 3 និង 1។",
    ],
    use: [
      "you label small packages or test a scanner and need an EAN-8 that passes the check digit.",
      "អ្នកបិទស្លាកកញ្ចប់តូច ឬសាកល្បងម៉ាស៊ីនស្កេន ហើយត្រូវការ EAN-8 ដែលឆ្លងខ្ទង់ត្រួតពិនិត្យ។",
    ],
    limit: [
      "The default prefix 2 stays in the restricted-distribution range; check the exact range with your GS1 member organisation.",
      "បុព្វបទលំនាំដើម 2 នៅក្នុងជួរចែកចាយកំណត់ សូមពិនិត្យជួរពិតប្រាកដជាមួយអង្គការសមាជិក GS1 របស់អ្នក។",
    ],
    sample: ["73513537", "2"],
    prefix: ["Leading digits of the generated number (default 2).", "ខ្ទង់ចាប់ផ្តើមនៃលេខដែលបង្កើត (លំនាំដើម 2)។"],
    related: ["ean-13-generator-validator", "gtin-generator-validator", "gs1-check-digit-calculator"],
  }),
  "ean-13-generator-validator": gs1Spec({
    kh: "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ EAN-13",
    cfg: { kind: "EAN-13", lengths: [13] },
    what: [
      "Generates, validates or completes 13-digit EAN-13 (GTIN-13) numbers and reports the prefix use, such as Bookland or restricted distribution.",
      "បង្កើត ផ្ទៀងផ្ទាត់ ឬបំពេញលេខ EAN-13 (GTIN-13) ១៣ ខ្ទង់ ហើយរាយការណ៍ការប្រើប្រាស់បុព្វបទ ដូចជា Bookland ឬការចែកចាយកំណត់។",
    ],
    use: [
      "you need retail barcodes for a demo, a point of sale test or a data import check.",
      "អ្នកត្រូវការបាកូដលក់រាយសម្រាប់ការបង្ហាញ ការសាកល្បងប្រព័ន្ធលក់ ឬការត្រួតពិនិត្យការនាំចូលទិន្នន័យ។",
    ],
    limit: [
      "The default prefix 200 is in the 200-299 restricted-distribution range, which GS1 does not assign to companies.",
      "បុព្វបទលំនាំដើម 200 នៅក្នុងជួរចែកចាយកំណត់ 200-299 ដែល GS1 មិនកំណត់ឱ្យក្រុមហ៊ុនទេ។",
    ],
    sample: ["4006381333931", "200"],
    prefix: ["Leading digits of the generated number (default 200).", "ខ្ទង់ចាប់ផ្តើមនៃលេខដែលបង្កើត (លំនាំដើម 200)។"],
    related: ["upc-a-generator-validator", "gtin-generator-validator", "isbn-13-generator-validator"],
  }),
  "upc-a-generator-validator": gs1Spec({
    kh: "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ UPC-A",
    cfg: { kind: "UPC-A", lengths: [12] },
    what: [
      "Generates, validates or completes 12-digit UPC-A (GTIN-12) numbers and names the number system digit.",
      "បង្កើត ផ្ទៀងផ្ទាត់ ឬបំពេញលេខ UPC-A (GTIN-12) ១២ ខ្ទង់ ហើយបង្ហាញឈ្មោះខ្ទង់ប្រព័ន្ធលេខ។",
    ],
    use: [
      "you test North American retail scanning or convert between UPC-A and EAN-13 (add a leading 0).",
      "អ្នកសាកល្បងការស្កេនលក់រាយអាមេរិកខាងជើង ឬបម្លែងរវាង UPC-A និង EAN-13 (បន្ថែម 0 នៅខាងមុខ)។",
    ],
    limit: [
      "The default number system 4 is meant for in-store use; real manufacturer numbers come from GS1 US.",
      "ប្រព័ន្ធលេខលំនាំដើម 4 ត្រូវបានរចនាសម្រាប់ប្រើក្នុងហាង ហើយលេខអ្នកផលិតពិតមកពី GS1 US។",
    ],
    sample: ["036000291452", "4"],
    prefix: [
      "Leading digits of the generated number (default 4, the in-store number system).",
      "ខ្ទង់ចាប់ផ្តើមនៃលេខដែលបង្កើត (លំនាំដើម 4 ប្រព័ន្ធលេខក្នុងហាង)។",
    ],
    related: ["upc-e-generator-validator", "ean-13-generator-validator", "gtin-generator-validator"],
  }),
  "gtin-generator-validator": gs1Spec({
    kh: "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ GTIN",
    cfg: { kind: "GTIN", lengths: [8, 12, 13, 14], length: (o) => o.int("length", 13, 8, 14) },
    what: [
      "Generates, validates or completes GTIN-8, GTIN-12, GTIN-13 and GTIN-14 numbers and shows the GTIN-14 form of each.",
      "បង្កើត ផ្ទៀងផ្ទាត់ ឬបំពេញលេខ GTIN-8, GTIN-12, GTIN-13 និង GTIN-14 ហើយបង្ហាញទម្រង់ GTIN-14 នៃលេខនីមួយៗ។",
    ],
    use: [
      "you handle product feeds that mix GTIN lengths and want one check and normalisation step.",
      "អ្នកគ្រប់គ្រងបញ្ជីផលិតផលដែលលាយប្រវែង GTIN ហើយចង់បានជំហានត្រួតពិនិត្យ និងធ្វើឱ្យមានទម្រង់តែមួយ។",
    ],
    limit: [
      "The default prefix depends on the length (2, 4, 200 or indicator 1 plus 200) and stays in restricted ranges.",
      "បុព្វបទលំនាំដើមអាស្រ័យលើប្រវែង (2, 4, 200 ឬសូចនាករ 1 បូក 200) ហើយនៅក្នុងជួរកំណត់។",
    ],
    sample: ["10614141000415", ""],
    prefix: [
      "Leading digits of the generated number; empty uses the restricted default for the length.",
      "ខ្ទង់ចាប់ផ្តើមនៃលេខដែលបង្កើត ទទេប្រើលំនាំដើមកំណត់តាមប្រវែង។",
    ],
    extra: [lengthOpt],
    related: ["gs1-check-digit-calculator", "ean-13-generator-validator", "sscc-generator-validator"],
  }),
  "upc-e-generator-validator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ UPC-E",
    overview: [
      "Generates and validates 8-digit UPC-E numbers and converts them to and from the 12-digit UPC-A by GS1 zero suppression.",
      "បង្កើត និងផ្ទៀងផ្ទាត់លេខ UPC-E ៨ ខ្ទង់ ហើយបម្លែងទៅមកជា UPC-A ១២ ខ្ទង់ តាមការលុបសូន្យរបស់ GS1។",
    ],
    use: [
      "you need the compact barcode for small packages, or want to know which UPC-A a UPC-E stands for.",
      "អ្នកត្រូវការបាកូដតូចសម្រាប់កញ្ចប់តូច ឬចង់ដឹងថា UPC-E តំណាងឱ្យ UPC-A មួយណា។",
    ],
    limit: joinNote(
      [
        "Only number systems 0 and 1 exist for UPC-E and both are assigned to real manufacturers, so a generated value may match a real product. Not every UPC-A can be compressed.",
        "UPC-E មានតែប្រព័ន្ធលេខ 0 និង 1 ហើយទាំងពីរត្រូវបានកំណត់ឱ្យអ្នកផលិតពិត ដូច្នេះតម្លៃដែលបង្កើតអាចត្រូវនឹងផលិតផលពិត។ UPC-A ទាំងអស់មិនអាចបង្ហាប់បានទេ។",
      ],
      TEST_NOTE,
    ),
    input: true,
    options: [
      modeOpt(["generate", "validate", "convert"], "validate"),
      optionalInput,
      countOpt(3),
      opt(
        "numberSystem",
        "select",
        "0",
        ["Number system digit of generated UPC-E numbers (0 or 1).", "ខ្ទង់ប្រព័ន្ធលេខនៃ UPC-E ដែលបង្កើត (0 ឬ 1)។"],
        { options: [{ value: "0" }, { value: "1" }] },
      ),
    ],
    samples: [
      { mode: "validate", input: "01234565\n04252614" },
      { mode: "convert", input: "012345000065\n042100005264\n123456789012" },
    ],
    related: ["upc-a-generator-validator", "ean-13-generator-validator", "gs1-check-digit-calculator"],
    refs: ["gs1"],
    volatile: true,
    run: async (o, text) => {
      const mode = o.choice("mode", ["generate", "validate", "convert"] as const, "validate");
      if (mode === "generate") {
        const ns = o.choice("numberSystem", ["0", "1"] as const, "0");
        const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () => {
          const body = randomDigits(6);
          return ns + body + gs1CheckDigit(upcEToA(`${ns}${body}0`).slice(0, 11));
        });
        return out(list.join("\n"), "upc-e.txt", { count: list.length, kind: "UPC-E", assigned: false, notice: NOT_REGISTERED });
      }
      return summary(
        "UPC-E",
        mode,
        lineList(text).map((l) => upcERow(l, mode === "validate" ? "validate" : "complete")),
      );
    },
  }),
};

export const barcodeTools: Record<string, IdTool> = { ...gs1Tools, ...bookTools, ...checkTools };
