/* Check digit tools: Luhn, Verhoeff, Damm, Modulo 10, Modulo 11 and the custom weighted generator (9 tools). */
import type { Opts } from "../../shared/opts";
import {
  compact,
  dammCheckDigit,
  dammValid,
  isDigits,
  luhnCheckDigit,
  luhnValid,
  parseWeights,
  verhoeffCheckDigit,
  verhoeffValid,
  weightedCheck,
  type WeightedSpec,
} from "../core/check";
import { LIMITS, fail } from "../core/errors";
import { defineTool, type IdOption, type IdTool, type Pair } from "../core/spec";
import { echo, lineList, modeOpt, opt, summary, type Row } from "./barcode-common";

const LIMIT_NOTE: Pair = [
  "A check digit catches typing mistakes. It does not prove that a number was issued, belongs to anyone or is secret.",
  "ខ្ទង់ត្រួតពិនិត្យចាប់បានកំហុសវាយ។ វាមិនបញ្ជាក់ថាលេខត្រូវបានចេញ ជារបស់នរណាម្នាក់ ឬជាសម្ងាត់ទេ។",
];
const outputOpt = opt(
  "output",
  "select",
  "full",
  ["Show the full number or only the check digit in the result text.", "បង្ហាញលេខពេញ ឬតែខ្ទង់ត្រួតពិនិត្យក្នុងអត្ថបទលទ្ធផល។"],
  {
    options: [{ value: "full" }, { value: "check" }],
  },
);
const inputRequired: IdOption = { name: "input", type: "textarea", required: true };

const bad = (input: string, status: string, extra: Row = {}): Row => ({ input: echo(input), status, ...extra });

// ------------------------------------------------------------------------------------------------- fixed algorithms
interface Algo {
  calc(data: string): string;
  valid(full: string): boolean;
}
const ALGOS: Record<"luhn" | "verhoeff" | "damm", Algo> = {
  luhn: { calc: (d) => String(luhnCheckDigit(d)), valid: luhnValid },
  verhoeff: { calc: (d) => String(verhoeffCheckDigit(d)), valid: verhoeffValid },
  damm: { calc: (d) => String(dammCheckDigit(d)), valid: dammValid },
};

const outputOf = (rows: Row[], what: string): string =>
  rows
    .filter((r) => r.status === "ok")
    .map((r) => String(what === "check" ? r.checkDigit : r.full))
    .join("\n");

const calcRows = (text: string, calc: (digits: string) => string): Row[] =>
  lineList(text).map((raw) => {
    const s = compact(raw);
    if (raw.length > LIMITS.maxLine) return bad(raw, "too-long");
    if (!isDigits(s)) return bad(raw, "not-digits");
    const c = calc(s);
    return { input: echo(raw), status: "ok", checkDigit: c, full: s + c };
  });

const validateRows = (text: string, calc: (digits: string) => string, valid: (full: string) => boolean): Row[] =>
  lineList(text).map((raw) => {
    const s = compact(raw);
    if (raw.length > LIMITS.maxLine) return bad(raw, "too-long");
    if (!isDigits(s)) return bad(raw, "not-digits");
    if (s.length < 2) return bad(raw, "wrong-length", { length: s.length });
    const ok = valid(s);
    return {
      input: echo(raw),
      status: ok ? "ok" : "bad-check-digit",
      valid: ok,
      checkDigit: s.at(-1) ?? "",
      expectedCheckDigit: calc(s.slice(0, -1)),
    };
  });

function algoTools(
  key: keyof typeof ALGOS,
  name: string,
  c: {
    kh: string;
    what: Pair;
    use: Pair;
    limit: Pair;
    calcSample: string;
    validSample: string;
    related: [string, string];
    refs: string[];
    slug: [string, string];
  },
): Record<string, IdTool> {
  const algo = ALGOS[key];
  return {
    [c.slug[0]]: defineTool({
      nameKh: `ឧបករណ៍គណនាខ្ទង់ត្រួតពិនិត្យ ${c.kh}`,
      overview: [
        `Calculates the ${name} check digit for each number and appends it. ${c.what[0]}`,
        `គណនាខ្ទង់ត្រួតពិនិត្យ ${name} សម្រាប់លេខនីមួយៗ ហើយបន្ថែមវា។ ${c.what[1]}`,
      ],
      use: c.use,
      limit: [`${c.limit[0]} ${LIMIT_NOTE[0]}`, `${c.limit[1]} ${LIMIT_NOTE[1]}`],
      input: true,
      options: [inputRequired, outputOpt],
      samples: [{ input: c.calcSample }, { input: `${c.calcSample}\n0\n1234567890`, output: "check" }],
      related: [c.slug[1], c.related[0], c.related[1]],
      refs: c.refs,
      run: (o, text) => {
        const rows = calcRows(text, algo.calc);
        return summary(name, "calculate", rows, { output: outputOf(rows, o.choice("output", ["full", "check"] as const, "full")) });
      },
    }),
    [c.slug[1]]: defineTool({
      nameKh: `ឧបករណ៍ផ្ទៀងផ្ទាត់ ${c.kh}`,
      overview: [
        `Validates numbers that end in a ${name} check digit and shows the digit it expects. ${c.what[0]}`,
        `ផ្ទៀងផ្ទាត់លេខដែលបញ្ចប់ដោយខ្ទង់ត្រួតពិនិត្យ ${name} ហើយបង្ហាញខ្ទង់ដែលរំពឹង។ ${c.what[1]}`,
      ],
      use: c.use,
      limit: [`${c.limit[0]} ${LIMIT_NOTE[0]}`, `${c.limit[1]} ${LIMIT_NOTE[1]}`],
      input: true,
      options: [inputRequired],
      samples: [{ input: c.validSample }, { input: `${c.validSample}\n${c.validSample.slice(0, -1)}9\n12 34` }],
      related: [c.slug[0], c.related[0], c.related[1]],
      refs: c.refs,
      run: (_o, text) => summary(name, "validate", validateRows(text, algo.calc, algo.valid)),
    }),
  };
}

// ------------------------------------------------------------------------------------------------- weighted tools (Modulo 10, Modulo 11, custom)
const DEFAULT_SYMBOLS = "0123456789X";
const weightsOpt = (def: string): IdOption =>
  opt("weights", "text", def, [
    "Weights, comma separated, repeated along the digits (0 to 1000 each).",
    "ទម្ងន់ ខណ្ឌដោយក្បៀស ដែលត្រូវធ្វើម្តងទៀតតាមខ្ទង់ (០ ដល់ ១០០០ ក្នុងមួយ)។",
  ]);
const directionOpt = opt(
  "direction",
  "select",
  "right",
  ["Where the first weight is applied: the rightmost or the leftmost data digit.", "កន្លែងអនុវត្តទម្ងន់ដំបូង៖ ខ្ទង់ទិន្នន័យខាងស្តាំបំផុត ឬខាងឆ្វេងបំផុត។"],
  {
    options: [{ value: "right" }, { value: "left" }],
  },
);
const methodOpt = opt(
  "method",
  "select",
  "complement",
  ["complement: modulus minus the remainder; remainder: the remainder itself.", "complement៖ modulus ដកនឹងសំណល់ remainder៖ សំណល់ផ្ទាល់។"],
  {
    options: [{ value: "complement" }, { value: "remainder" }],
  },
);
const digitSumOpt = opt("digitSum", "boolean", false, [
  "Replace every product by the sum of its digits (Luhn style).",
  "ជំនួសផលគុណនីមួយៗដោយផលបូកខ្ទង់របស់វា (បែប Luhn)។",
]);
const tenAsOpt = opt(
  "tenAs",
  "select",
  "X",
  ["How a check value of 10 is written: X, 0 or reject the number.", "របៀបសរសេរតម្លៃត្រួតពិនិត្យ 10៖ X, 0 ឬបដិសេធលេខ។"],
  {
    options: [{ value: "X" }, { value: "0" }, { value: "error" }],
  },
);
const modulusOpt = opt("modulus", "number", 10, ["Modulus of the check calculation (2 to 97).", "Modulus នៃការគណនាត្រួតពិនិត្យ (២ ដល់ ៩៧)។"], {
  min: 2,
  max: 97,
});
const symbolsOpt = opt("symbols", "text", DEFAULT_SYMBOLS, [
  "Characters used to write check values 0, 1, 2 and so on, each at most once.",
  "តួអក្សរដែលប្រើសរសេរតម្លៃត្រួតពិនិត្យ 0, 1, 2 ជាដើម តួនីមួយៗមិនលើសមួយដង។",
]);

interface Weighted {
  spec: WeightedSpec;
  symbols: string[];
  tenAs: "X" | "0" | "error";
}
function weightedOf(o: Opts, fixedModulus: number | null, def: string): Weighted {
  const modulus = fixedModulus ?? o.int("modulus", 10, 2, 97);
  const symbols = [...(o.str("symbols", DEFAULT_SYMBOLS) ?? DEFAULT_SYMBOLS)];
  if (modulus > symbols.length || new Set(symbols).size !== symbols.length) fail("invalidModulus");
  return {
    spec: {
      weights: parseWeights(o.str("weights", def) ?? def),
      modulus,
      fromRight: o.choice("direction", ["right", "left"] as const, "right") === "right",
      digitSum: o.bool("digitSum", false),
      method: o.choice("method", ["complement", "remainder"] as const, "complement"),
    },
    symbols,
    tenAs: o.choice("tenAs", ["X", "0", "error"] as const, "X"),
  };
}

/** The check character for the data digits, or null when the value 10 is rejected. */
function checkChar(data: string, w: Weighted): string | null {
  const v = weightedCheck(Array.from(data, Number), w.spec);
  if (w.spec.modulus === 11 && v === 10) return w.tenAs === "error" ? null : w.tenAs;
  return w.symbols[v];
}

function weightedTool(c: {
  kh: string;
  what: Pair;
  use: Pair;
  limit: Pair;
  fixedModulus: number | null;
  weights: string;
  related: string[];
  refs: string[];
  extra: IdOption[];
  samples: IdTool["samples"];
}): IdTool {
  return defineTool({
    nameKh: c.kh,
    overview: c.what,
    use: c.use,
    limit: [`${c.limit[0]} ${LIMIT_NOTE[0]}`, `${c.limit[1]} ${LIMIT_NOTE[1]}`],
    input: true,
    options: [
      inputRequired,
      modeOpt(["calculate", "validate"], "calculate"),
      weightsOpt(c.weights),
      directionOpt,
      methodOpt,
      ...c.extra,
      outputOpt,
    ],
    samples: c.samples,
    related: c.related,
    refs: c.refs,
    run: (o, text) => {
      const w = weightedOf(o, c.fixedModulus, c.weights);
      const mode = o.choice("mode", ["calculate", "validate"] as const, "calculate");
      const rows = lineList(text).map((raw): Row => {
        const s = compact(raw);
        if (raw.length > LIMITS.maxLine) return bad(raw, "too-long");
        const data = mode === "validate" ? s.slice(0, -1) : s;
        if (!isDigits(data)) return bad(raw, "not-digits");
        const c1 = checkChar(data, w);
        if (c1 === null) return bad(raw, "no-check-digit", { value: 10 });
        if (mode === "calculate") return { input: echo(raw), status: "ok", checkDigit: c1, full: data + c1 };
        const given = s.slice(-1);
        const same = given.toLowerCase() === c1.toLowerCase();
        return { input: echo(raw), status: same ? "ok" : "bad-check-digit", valid: same, checkDigit: given, expectedCheckDigit: c1 };
      });
      const extra = mode === "calculate" ? { output: outputOf(rows, o.choice("output", ["full", "check"] as const, "full")) } : {};
      return summary("weighted modulus", mode, rows, { modulus: w.spec.modulus, ...extra });
    },
  });
}

const mod10Tool = weightedTool({
  kh: "ឧបករណ៍គណនាខ្ទង់ត្រួតពិនិត្យ Modulo 10",
  what: [
    "Calculates or checks a modulo 10 check digit with your own weights, direction and method, which covers GS1 (3,1) and ICAO passport (7,3,1) style schemes.",
    "គណនា ឬពិនិត្យខ្ទង់ត្រួតពិនិត្យ modulo 10 ដោយទម្ងន់ ទិសដៅ និងវិធីសាស្ត្រផ្ទាល់ខ្លួន ដែលគ្របដណ្តប់គម្រោងបែប GS1 (3,1) និងលិខិតឆ្លងដែន ICAO (7,3,1)។",
  ],
  use: [
    "you must reproduce an existing weighted modulus 10 scheme from its specification.",
    "អ្នកត្រូវផលិតគម្រោង modulus 10 ដែលមានទម្ងន់ឡើងវិញពីការបញ្ជាក់របស់វា។",
  ],
  limit: [
    "Only the digits 0-9 are accepted. The result is only as correct as the weights you enter.",
    "ទទួលតែខ្ទង់ 0-9 ប៉ុណ្ណោះ។ លទ្ធផលត្រឹមត្រូវតាមទម្ងន់ដែលអ្នកបញ្ចូល។",
  ],
  fixedModulus: 10,
  weights: "3,1",
  extra: [digitSumOpt],
  related: ["gs1-check-digit-calculator", "luhn-check-digit-calculator", "custom-check-digit-generator"],
  refs: ["gs1", "luhn"],
  samples: [{ input: "400638133393\n03600029145" }, { input: "740812", weights: "7,3,1", direction: "left", method: "remainder" }],
});

const mod11Tool = weightedTool({
  kh: "ឧបករណ៍គណនាខ្ទង់ត្រួតពិនិត្យ Modulo 11",
  what: [
    "Calculates or checks a modulo 11 check digit with your own weights; a check value of 10 can be written as X, as 0 or rejected, as ISBN-10 and ISSN do.",
    "គណនា ឬពិនិត្យខ្ទង់ត្រួតពិនិត្យ modulo 11 ដោយទម្ងន់ផ្ទាល់ខ្លួន តម្លៃត្រួតពិនិត្យ 10 អាចសរសេរជា X ជា 0 ឬបដិសេធ ដូច ISBN-10 និង ISSN។",
  ],
  use: [
    "you reproduce ISBN, ISSN or a bank or tax number scheme that uses weights with modulus 11.",
    "អ្នកផលិតឡើងវិញនូវ ISBN, ISSN ឬគម្រោងលេខធនាគារ ឬពន្ធដែលប្រើទម្ងន់ជាមួយ modulus 11។",
  ],
  limit: [
    "Writing 10 as 0 makes two different values share one check digit, which weakens error detection.",
    "ការសរសេរ 10 ជា 0 ធ្វើឱ្យតម្លៃពីរខុសគ្នាចែករំលែកខ្ទង់ត្រួតពិនិត្យតែមួយ ដែលធ្វើឱ្យការរកឃើញកំហុសខ្សោយ។",
  ],
  fixedModulus: 11,
  weights: "2,3,4,5,6,7",
  extra: [tenAsOpt],
  related: ["isbn-10-generator-validator", "issn-generator-validator", "custom-check-digit-generator"],
  refs: ["isbn", "issn"],
  samples: [
    { input: "030640615", weights: "2,3,4,5,6,7,8,9,10" },
    { input: "0317847\n2049363", weights: "2,3,4,5,6,7,8", tenAs: "X" },
  ],
});

const customTool = weightedTool({
  kh: "ឧបករណ៍បង្កើតខ្ទង់ត្រួតពិនិត្យផ្ទាល់ខ្លួន",
  what: [
    "Builds a check character for your own identifier format: any modulus from 2 to 97, any weights, direction, method and set of check symbols.",
    "បង្កើតតួអក្សរត្រួតពិនិត្យសម្រាប់ទម្រង់លេខសម្គាល់របស់អ្នក៖ modulus ពី ២ ដល់ ៩៧ ទម្ងន់ ទិសដៅ វិធីសាស្ត្រ និងសំណុំនិមិត្តសញ្ញាត្រួតពិនិត្យណាមួយ។",
  ],
  use: [
    "you design an internal order, ticket or member number and want typo detection built in.",
    "អ្នករចនាលេខបញ្ជាទិញ សំបុត្រ ឬសមាជិកផ្ទៃក្នុង ហើយចង់បានការរកឃើញកំហុសវាយ។",
  ],
  limit: [
    "Invented schemes are not standards. Verhoeff or Damm detect more mistakes than most weighted sums; use a published algorithm when you can.",
    "គម្រោងដែលបង្កើតខ្លួនឯងមិនមែនស្តង់ដារទេ។ Verhoeff ឬ Damm រកឃើញកំហុសច្រើនជាងផលបូកមានទម្ងន់ភាគច្រើន សូមប្រើក្បួនដោះស្រាយដែលបានបោះពុម្ពប្រសិនបើអាច។",
  ],
  fixedModulus: null,
  weights: "1,2,3",
  extra: [modulusOpt, symbolsOpt, digitSumOpt],
  related: ["modulo-10-check-digit-calculator", "modulo-11-check-digit-calculator", "verhoeff-check-digit-calculator"],
  refs: ["luhn", "verhoeff", "damm"],
  samples: [
    { input: "123456", weights: "1,2,3", modulus: 7, method: "remainder", direction: "left" },
    { input: "20260101\n55", weights: "5,3,1", modulus: 13, symbols: "0123456789ABC", digitSum: true },
  ],
});

export const checkTools: Record<string, IdTool> = {
  ...algoTools("luhn", "Luhn", {
    kh: "Luhn",
    what: ["The Luhn mod 10 algorithm doubles every second digit from the right.", "ក្បួនដោះស្រាយ Luhn mod 10 ទ្វេដងរាល់ខ្ទង់ទីពីរពីខាងស្តាំ។"],
    use: [
      "you build or test numbers such as IMEI or card-like test data that end in a Luhn digit.",
      "អ្នកបង្កើត ឬសាកល្បងលេខដូចជា IMEI ឬទិន្នន័យសាកល្បងបែបកាតដែលបញ្ចប់ដោយខ្ទង់ Luhn។",
    ],
    limit: [
      "A Luhn-valid number is not a real card or account, and no payment data is checked here.",
      "លេខដែលត្រឹមត្រូវតាម Luhn មិនមែនជាកាត ឬគណនីពិតទេ ហើយគ្មានទិន្នន័យទូទាត់ត្រូវបានត្រួតពិនិត្យនៅទីនេះទេ។",
    ],
    calcSample: "7992739871\n453201511283036",
    validSample: "79927398713",
    related: ["modulo-10-check-digit-calculator", "verhoeff-check-digit-calculator"],
    refs: ["luhn"],
    slug: ["luhn-check-digit-calculator", "luhn-validator"],
  }),
  ...algoTools("verhoeff", "Verhoeff", {
    kh: "Verhoeff",
    what: [
      "Verhoeff uses the dihedral group D5 and detects every single-digit error and every adjacent transposition.",
      "Verhoeff ប្រើក្រុម dihedral D5 ហើយរកឃើញកំហុសខ្ទង់តែមួយ និងការប្តូរខ្ទង់ជាប់គ្នាទាំងអស់។",
    ],
    use: [
      "you need stronger typo detection than Luhn for long numbers such as the Aadhaar style.",
      "អ្នកត្រូវការការរកឃើញកំហុសវាយខ្លាំងជាង Luhn សម្រាប់លេខវែងដូចបែប Aadhaar។",
    ],
    limit: ["It protects against typing errors only, not against forgery.", "វាការពារតែកំហុសវាយ មិនមែនការក្លែងបន្លំទេ។"],
    calcSample: "236\n12345",
    validSample: "2363",
    related: ["damm-check-digit-calculator", "luhn-check-digit-calculator"],
    refs: ["verhoeff"],
    slug: ["verhoeff-check-digit-calculator", "verhoeff-validator"],
  }),
  ...algoTools("damm", "Damm", {
    kh: "Damm",
    what: [
      "Damm uses a weakly totally anti-symmetric quasigroup table and also detects every single-digit error and adjacent transposition.",
      "Damm ប្រើតារាង quasigroup ហើយក៏រកឃើញកំហុសខ្ទង់តែមួយ និងការប្តូរខ្ទង់ជាប់គ្នាទាំងអស់ដែរ។",
    ],
    use: [
      "you want Verhoeff strength with a single 10 by 10 lookup table and no permutations.",
      "អ្នកចង់បានកម្លាំងបែប Verhoeff ដោយតារាងរកមើល ១០ គុណ ១០ តែមួយ ហើយគ្មានការប្តូរទីតាំង។",
    ],
    limit: ["It protects against typing errors only, not against forgery.", "វាការពារតែកំហុសវាយ មិនមែនការក្លែងបន្លំទេ។"],
    calcSample: "572\n43881234567",
    validSample: "5724",
    related: ["verhoeff-check-digit-calculator", "luhn-check-digit-calculator"],
    refs: ["damm"],
    slug: ["damm-check-digit-calculator", "damm-validator"],
  }),
  "modulo-10-check-digit-calculator": mod10Tool,
  "modulo-11-check-digit-calculator": mod11Tool,
  "custom-check-digit-generator": customTool,
};
