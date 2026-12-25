/* Random Data Generators: numbers, strings, bytes, arrays, weighted picks, seeded, unique, pattern and regex values. */
import { patternGenerator, regexGenerator } from "../core/regexgen";
import { Rng } from "../core/rng";
import { countOpt, emit, fail, makeRows, startRun, text, type DgOption, type Run } from "../core/spec";
import { emitValues, list, records, LIST_FORMATS, type Body } from "./build";
import { sel } from "../core/spec";

const num = (name: string, def: number, min?: number, max?: number): DgOption => ({
  name,
  type: "number",
  default: def,
  ...(min !== undefined ? { min } : {}),
  ...(max !== undefined ? { max } : {}),
});
const txt = (name: string, def = ""): DgOption => ({ name, type: "text", default: def });
export const CHARSETS: Record<string, string> = {
  alnum: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
  letters: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  hex: "0123456789abcdef",
  symbols: "!@#$%^&*()-_=+[]{};:,.<>?",
  khmer: "កខគឃងចឆជឈញដឋឌឍណតថទធនបផពភមយរលវសហឡអ",
  base64url: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
  safe: "23456789ABCDEFGHJKLMNPQRSTUVWXYZ",
};
const charsetOpt = (def = "alnum"): DgOption => sel("charset", [...Object.keys(CHARSETS), "custom"], def);
const alphabetOf = (run: Run): string => {
  const cs = run.o.str("charset", "alnum") ?? "alnum";
  if (cs === "custom") {
    const a = run.o.str("custom", "") ?? "";
    if ([...a].length < 1) fail("customEmpty");
    return a;
  }
  return CHARSETS[cs] ?? CHARSETS.alnum;
};

function distinctList(run: Run, make: (r: Rng) => string, label: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  let guard = 0;
  while (out.length < run.count) {
    const v = make(run.rng);
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    } else if (++guard > run.count * 50 + 1000) fail("notEnoughUnique", { what: label });
  }
  return out;
}

const minMax = (def: [number, number]): DgOption[] => [num("min", def[0]), num("max", def[1])];
const rangeOf = (run: Run, def: [number, number]): [number, number] => {
  const lo = run.o.num("min", def[0]);
  const hi = run.o.num("max", def[1]);
  if (lo > hi) fail("rangeOrder", { min: lo, max: hi });
  return [lo, hi];
};
const fmtNum = (n: number, dp: number) => (dp >= 0 ? n.toFixed(dp) : String(n));

const sortOpt = sel("sort", ["none", "asc", "desc"], "none");
const sortList = (v: number[], how: string) => (how === "asc" ? v.sort((a, b) => a - b) : how === "desc" ? v.sort((a, b) => b - a) : v);

function weightedLines(input: string): { value: string; weight: number }[] {
  const out: { value: string; weight: number }[] = [];
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(.*?)[:,\t]\s*(\d+(?:\.\d+)?)$/.exec(line);
    out.push(m ? { value: m[1].trim(), weight: +m[2] } : { value: line, weight: 1 });
  }
  if (!out.length) fail("inputRequired");
  if (out.every((w) => w.weight <= 0)) fail("weightsZero");
  return out.map((w) => ({ ...w, weight: Math.max(0, w.weight) }));
}

export const randomTools: Record<string, Body> = {
  "random-data-generator": records({
    fields: "id,uuid:uuid,name:fullName,email,age:int(18;65),active:boolean,score:decimal(0;100;2),created:date",
    what: ["mixed random records", "កំណត់ត្រាចៃដន្យចម្រុះ"],
    related: ["bulk-random-data-generator", "custom-dataset-builder", "random-object-generator"],
    refs: ["random"],
    name: "random-data",
  }),
  "random-number-generator": list({
    extra: [...minMax([0, 100]), num("decimals", 2, 0, 12), sortOpt],
    what: ["random numbers", "លេខចៃដន្យ"],
    gen: (run) => {
      const [lo, hi] = rangeOf(run, [0, 100]);
      return +run.rng.float(lo, hi).toFixed(run.o.int("decimals", 2, 0, 12));
    },
    finish: (v, run) => sortList(v as number[], run.o.str("sort", "none") ?? "none"),
    related: ["random-integer-generator", "random-decimal-generator", "random-float-generator"],
    samples: [
      { count: 5, seed: "demo", min: 0, max: 100, decimals: 2 },
      { count: 6, seed: "wide", min: -1000, max: 1000, decimals: 0, sort: "asc" },
    ],
    name: "random-numbers",
  }),
  "random-integer-generator": list({
    extra: [...minMax([1, 100]), { name: "unique", type: "boolean", default: false }, sortOpt],
    what: ["random integers", "ចំនួនគត់ចៃដន្យ"],
    gen: (run) => {
      const [lo, hi] = rangeOf(run, [1, 100]);
      return run.rng.int(Math.ceil(lo), Math.floor(hi));
    },
    finish: (v, run) => {
      const [lo, hi] = rangeOf(run, [1, 100]);
      let out = v as number[];
      if (run.o.bool("unique", false)) {
        const space = Math.floor(hi) - Math.ceil(lo) + 1;
        if (run.count > space) fail("notEnoughUnique", { what: `${lo}..${hi}` });
        const set = new Set<number>();
        while (set.size < run.count) set.add(run.rng.int(Math.ceil(lo), Math.floor(hi)));
        out = [...set];
      }
      return sortList(out, run.o.str("sort", "none") ?? "none");
    },
    related: ["random-number-generator", "unique-random-value-generator", "random-range-generator"],
    samples: [
      { count: 5, seed: "demo", min: 1, max: 6 },
      { count: 6, seed: "lotto", min: 1, max: 49, unique: true, sort: "asc" },
    ],
    name: "random-integers",
  }),
  "random-decimal-generator": list({
    extra: [...minMax([0, 1000]), num("decimals", 2, 0, 12)],
    what: ["random decimals", "ទសភាគចៃដន្យ"],
    gen: (run) => {
      const [lo, hi] = rangeOf(run, [0, 1000]);
      return fmtNum(run.rng.float(lo, hi), run.o.int("decimals", 2, 0, 12));
    },
    related: ["random-number-generator", "random-float-generator", "random-percentage-generator"],
    samples: [
      { count: 5, seed: "demo", min: 0, max: 1000, decimals: 2 },
      { count: 5, seed: "price", min: 9.99, max: 99.99, decimals: 2, format: "csv" },
    ],
    name: "random-decimals",
  }),
  "random-float-generator": list({
    extra: [
      ...minMax([0, 1]),
      { name: "notation", type: "select", default: "plain", options: [{ value: "plain" }, { value: "scientific" }] },
      num("digits", 8, 1, 17),
    ],
    what: ["random floating-point values", "ចំនួនអណ្តែតចៃដន្យ"],
    gen: (run) => {
      const [lo, hi] = rangeOf(run, [0, 1]);
      const v = run.rng.float(lo, hi);
      const d = run.o.int("digits", 8, 1, 17);
      return run.o.str("notation", "plain") === "scientific" ? v.toExponential(d - 1) : +v.toPrecision(d);
    },
    related: ["random-decimal-generator", "floating-point-precision-test-data-generator", "uniform-distribution-generator"],
    samples: [
      { count: 4, seed: "demo", min: 0, max: 1, digits: 8 },
      { count: 4, seed: "sci", min: 0, max: 100000, notation: "scientific", digits: 5 },
    ],
    name: "random-floats",
  }),
  "random-boolean-generator": list({
    extra: [num("probability", 0.5, 0, 1), sel("style", ["true-false", "yes-no", "1-0", "on-off"], "true-false")],
    what: ["random booleans", "តម្លៃប៊ូលីនចៃដន្យ"],
    gen: (run) => {
      const b = run.rng.bool(run.o.num("probability", 0.5, 0, 1));
      const s = run.o.str("style", "true-false") ?? "true-false";
      return s === "yes-no" ? (b ? "yes" : "no") : s === "1-0" ? (b ? 1 : 0) : s === "on-off" ? (b ? "on" : "off") : b;
    },
    related: ["random-number-generator", "random-weighted-value-generator", "random-percentage-generator"],
    samples: [
      { count: 6, seed: "demo" },
      { count: 6, seed: "skew", probability: 0.9, style: "yes-no" },
    ],
    name: "random-booleans",
  }),
  "random-string-generator": list({
    extra: [num("length", 16, 1, 4096), charsetOpt("alnum"), txt("custom"), txt("prefix"), txt("suffix")],
    what: ["random strings", "ខ្សែអក្សរចៃដន្យ"],
    gen: (run) => `${run.o.str("prefix", "")}${run.rng.chars(run.o.int("length", 16, 1, 4096), alphabetOf(run))}${run.o.str("suffix", "")}`,
    related: ["random-alphanumeric-generator", "random-character-generator", "pattern-based-data-generator"],
    samples: [
      { count: 4, seed: "demo", length: 12, charset: "alnum" },
      { count: 4, seed: "code", length: 8, charset: "safe", prefix: "ID-" },
    ],
    name: "random-strings",
  }),
  "random-character-generator": list({
    extra: [charsetOpt("letters"), txt("custom")],
    what: ["random characters", "តួអក្សរចៃដន្យ"],
    gen: (run) => run.rng.chars(1, alphabetOf(run)),
    related: ["random-string-generator", "random-alphabet-generator", "unicode-test-data-generator"],
    samples: [
      { count: 10, seed: "demo", charset: "letters" },
      { count: 10, seed: "khmer", charset: "khmer" },
    ],
    name: "random-characters",
  }),
  "random-alphabet-generator": list({
    extra: [
      sel("letterCase", ["lower", "upper", "mixed"], "lower"),
      sel("charset", ["letters", "khmer"], "letters"),
      num("length", 26, 1, 52),
      { name: "permutation", type: "boolean", default: true },
    ],
    what: ["random alphabet sequences", "លំដាប់អក្ខរក្រមចៃដន្យ"],
    gen: () => "",
    finish: (_v, run) => {
      const khm = run.o.str("charset", "letters") === "khmer";
      const base = khm ? CHARSETS.khmer : CHARSETS.lower;
      const cs = run.o.str("letterCase", "lower") ?? "lower";
      const alphabet = cs === "upper" ? base.toUpperCase() : cs === "mixed" ? base + base.toUpperCase() : base;
      const len = run.o.int("length", 26, 1, 52);
      return Array.from({ length: run.count }, () => {
        const pool = run.o.bool("permutation", true) ? run.rng.shuffle([...alphabet]) : [...alphabet];
        return (run.o.bool("permutation", true) ? pool : Array.from({ length: len }, () => run.rng.pick(pool))).slice(0, len).join("");
      });
    },
    related: ["random-character-generator", "random-string-generator", "khmer-character-test-data-generator"],
    samples: [
      { count: 3, seed: "demo", length: 10 },
      { count: 3, seed: "khmer", charset: "khmer", length: 8 },
    ],
    name: "random-alphabets",
  }),
  "random-alphanumeric-generator": list({
    extra: [
      num("length", 12, 1, 4096),
      sel("letterCase", ["mixed", "lower", "upper"], "mixed"),
      { name: "excludeAmbiguous", type: "boolean", default: false },
    ],
    what: ["random alphanumeric strings", "ខ្សែអក្សរនិងលេខចៃដន្យ"],
    gen: (run) => {
      const cs = run.o.str("letterCase", "mixed");
      let a = cs === "lower" ? CHARSETS.lower + CHARSETS.digits : cs === "upper" ? CHARSETS.upper + CHARSETS.digits : CHARSETS.alnum;
      if (run.o.bool("excludeAmbiguous", false)) a = [...a].filter((c) => !"0O1lI".includes(c)).join("");
      return run.rng.chars(run.o.int("length", 12, 1, 4096), a);
    },
    related: ["random-string-generator", "random-hexadecimal-generator", "pattern-based-data-generator"],
    samples: [
      { count: 4, seed: "demo", length: 12 },
      { count: 4, seed: "ticket", length: 6, letterCase: "upper", excludeAmbiguous: true },
    ],
    name: "random-alphanumerics",
  }),
  "random-hexadecimal-generator": list({
    extra: [num("length", 16, 1, 4096), { name: "uppercase", type: "boolean", default: false }, sel("prefix", ["none", "0x", "#"], "none")],
    what: ["random hexadecimal values", "តម្លៃគោលដប់ប្រាំមួយចៃដន្យ"],
    gen: (run) => {
      let h = run.rng.chars(run.o.int("length", 16, 1, 4096), CHARSETS.hex);
      if (run.o.bool("uppercase", false)) h = h.toUpperCase();
      const p = run.o.str("prefix", "none");
      return p === "0x" ? `0x${h}` : p === "#" ? `#${h}` : h;
    },
    related: ["random-binary-generator", "random-byte-generator", "random-string-generator"],
    samples: [
      { count: 4, seed: "demo", length: 16 },
      { count: 4, seed: "color", length: 6, prefix: "#", uppercase: true },
    ],
    name: "random-hex",
  }),
  "random-binary-generator": list({
    extra: [num("bits", 8, 1, 4096), num("group", 0, 0, 64), { name: "prefix", type: "boolean", default: false }],
    what: ["random binary strings", "ខ្សែគោលពីរចៃដន្យ"],
    gen: (run) => {
      const bits = run.rng.chars(run.o.int("bits", 8, 1, 4096), "01");
      const g = run.o.int("group", 0, 0, 64);
      const s = g > 0 ? (bits.match(new RegExp(`.{1,${g}}`, "g")) ?? [bits]).join(" ") : bits;
      return run.o.bool("prefix", false) ? `0b${s}` : s;
    },
    related: ["random-byte-generator", "random-hexadecimal-generator", "random-boolean-generator"],
    samples: [
      { count: 4, seed: "demo", bits: 8 },
      { count: 3, seed: "wide", bits: 32, group: 8, prefix: true },
    ],
    name: "random-binary",
  }),
  "random-byte-generator": list({
    extra: [num("bytes", 16, 1, 65536), sel("encoding", ["hex", "decimal", "binary", "base64", "array"], "hex")],
    what: ["random bytes", "បៃចៃដន្យ"],
    gen: (run) => {
      const n = run.o.int("bytes", 16, 1, 65536);
      const b = Array.from({ length: n }, () => run.rng.int(0, 255));
      switch (run.o.str("encoding", "hex")) {
        case "decimal":
          return b.join(" ");
        case "binary":
          return b.map((x) => x.toString(2).padStart(8, "0")).join(" ");
        case "base64":
          return btoa(String.fromCharCode(...b));
        case "array":
          return `[${b.join(", ")}]`;
        default:
          return b.map((x) => x.toString(16).padStart(2, "0")).join("");
      }
    },
    related: ["random-hexadecimal-generator", "random-binary-generator", "test-binary-file-generator"],
    samples: [
      { count: 3, seed: "demo", bytes: 8, encoding: "hex" },
      { count: 2, seed: "b64", bytes: 12, encoding: "base64" },
    ],
    name: "random-bytes",
  }),
  "random-array-generator": list({
    extra: [
      num("length", 5, 0, 1000),
      sel("type", ["integer", "decimal", "string", "boolean", "uuid", "name", "mixed"], "integer"),
      num("min", 0),
      num("max", 100),
    ],
    what: ["random arrays", "អារេចៃដន្យ"],
    gen: () => 0,
    finish: (_v, run) => {
      const len = run.o.int("length", 5, 0, 1000);
      const t = run.o.str("type", "integer") ?? "integer";
      const [lo, hi] = [run.o.num("min", 0), run.o.num("max", 100)];
      const spec: Record<string, string> = {
        integer: `v:int(${lo};${hi})`,
        decimal: `v:decimal(${lo};${hi};2)`,
        string: "v:string(8)",
        boolean: "v:boolean",
        uuid: "v:uuid",
        name: "v:fullName",
        mixed: "v:int(0;100)",
      };
      return Array.from({ length: run.count }, (_, k) => {
        const sub: Run = { ...run, rng: run.rng.fork(`arr${k}`), count: len };
        if (t === "mixed") {
          const kinds = ["int(0;100)", "string(6)", "boolean", "decimal(0;10;2)"];
          return Array.from(
            { length: len },
            (_, j) => makeRows({ ...sub, count: 1, rng: sub.rng.fork(`m${j}`) }, `v:${sub.rng.pick(kinds)}`)[0].v,
          );
        }
        return len ? makeRows(sub, spec[t]).map((r) => r.v) : [];
      });
    },
    related: ["random-list-generator", "random-object-generator", "json-array-generator"],
    samples: [
      { count: 2, seed: "demo", length: 5, type: "integer" },
      { count: 2, seed: "names", length: 3, type: "name", format: "json" },
    ],
    name: "random-arrays",
    format: "json",
  }),
  "random-object-generator": records({
    fields: "id:uuid,name:fullName,contact:email,address:city,active:boolean,tags:keyword",
    count: 1,
    what: ["random objects", "វត្ថុចៃដន្យ"],
    related: ["random-array-generator", "json-nested-object-generator", "random-data-generator"],
    refs: ["random"],
    name: "random-object",
    post: (rows) => rows.map((r) => ({ ...r, tags: [r.tags, r.tags] })),
  }),
  "random-list-generator": {
    options: [
      countOpt(5),
      { name: "seed", type: "text", default: "" },
      { name: "input", type: "textarea" },
      { name: "unique", type: "boolean", default: true },
      sel("format", LIST_FORMATS, "lines"),
    ],
    input: true,
    samples: [
      { input: "Alice\nBob\nCarol\nDavid\nEve", count: 3, seed: "demo", unique: true },
      { input: "red\ngreen\nblue", count: 6, seed: "colors", unique: false, format: "json" },
    ],
    related: ["random-weighted-value-generator", "random-sequence-generator", "dataset-shuffler"],
    refs: ["random"],
    what: ["random picks from your list", "ការជ្រើសរើសចៃដន្យពីបញ្ជីរបស់អ្នក"],
    run: (o, input) => {
      const items = input
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean);
      if (!items.length) fail("inputRequired");
      const run = startRun(o, { count: 5, format: "lines" });
      let out: string[];
      if (o.bool("unique", true)) {
        if (run.count > items.length) fail("notEnoughUnique", { what: `${items.length}` });
        out = run.rng.shuffle(items).slice(0, run.count);
      } else out = Array.from({ length: run.count }, () => run.rng.pick(items));
      return emitValues(out, run, "random-list");
    },
  },
  "random-sequence-generator": list({
    extra: [num("start", 1), num("end", 10), num("step", 1, 1)],
    what: ["random sequences", "លំដាប់ចៃដន្យ"],
    count: 1,
    gen: () => 0,
    finish: (_v, run) => {
      const [s, e, st] = [run.o.int("start", 1), run.o.int("end", 10), run.o.int("step", 1, 1)];
      if (e < s) fail("rangeOrder", { min: s, max: e });
      const all: number[] = [];
      for (let x = s; x <= e; x += st) {
        all.push(x);
        if (all.length > 100000) fail("tooLarge", { limit: 100000 });
      }
      const flat = run.rng.shuffle(all);
      return run.count > 1 ? Array.from({ length: run.count }, () => run.rng.shuffle(all).join(" ")) : flat;
    },
    related: ["random-integer-generator", "date-sequence-generator", "sequential-data-generator"],
    samples: [
      { seed: "demo", start: 1, end: 10, step: 1 },
      { seed: "even", start: 0, end: 20, step: 2, format: "json" },
    ],
    name: "random-sequence",
  }),
  "random-range-generator": {
    options: [
      countOpt(5),
      { name: "seed", type: "text", default: "" },
      num("min", 0),
      num("max", 1000),
      num("minLength", 1, 0),
      num("maxLength", 100, 0),
      sel("format", ["json", "csv", "tsv", "sql", "xml", "yaml", "markdown", "html"], "json"),
    ],
    samples: [
      { count: 3, seed: "demo", min: 0, max: 100 },
      { count: 4, seed: "ids", min: 1000, max: 9999, minLength: 10, maxLength: 200, format: "csv" },
    ],
    related: ["random-integer-generator", "date-range-generator", "boundary-value-generator"],
    refs: ["random"],
    what: ["random ranges", "ជួរចៃដន្យ"],
    run: async (o) => {
      const run = startRun(o, { count: 5, format: "json" });
      const [lo, hi] = [o.num("min", 0), o.num("max", 1000)];
      if (lo > hi) fail("rangeOrder", { min: lo, max: hi });
      const [minL, maxL] = [o.num("minLength", 1, 0), o.num("maxLength", 100, 0)];
      const rows = Array.from({ length: run.count }, () => {
        const len = Math.min(run.rng.int(minL, Math.max(minL, maxL)), hi - lo);
        const start = run.rng.int(lo, hi - len);
        return { start, end: start + len, length: len };
      });
      return emit(rows, run, "random-ranges");
    },
  },
  "random-percentage-generator": list({
    extra: [num("decimals", 1, 0, 6), sel("mode", ["independent", "sum-to-100"], "independent"), num("parts", 4, 2, 50)],
    what: ["random percentages", "ភាគរយចៃដន្យ"],
    gen: () => 0,
    finish: (_v, run) => {
      const dp = run.o.int("decimals", 1, 0, 6);
      if (run.o.str("mode", "independent") === "independent")
        return Array.from({ length: run.count }, () => `${run.rng.float(0, 100).toFixed(dp)}%`);
      const parts = run.o.int("parts", 4, 2, 50);
      return Array.from({ length: run.count }, () => {
        const w = Array.from({ length: parts }, () => run.rng.next() + 0.01);
        const total = w.reduce((a, b) => a + b, 0);
        const scale = 10 ** dp;
        const cut = w.map((x) => Math.floor((x / total) * 100 * scale));
        cut[0] += Math.round(100 * scale) - cut.reduce((a, b) => a + b, 0);
        return cut.map((x) => (x / scale).toFixed(dp)).join(" + ") + " = 100";
      });
    },
    related: ["random-decimal-generator", "random-weighted-value-generator", "product-discount-generator"],
    samples: [
      { count: 5, seed: "demo", decimals: 1 },
      { count: 3, seed: "split", mode: "sum-to-100", parts: 4 },
    ],
    name: "random-percentages",
  }),
  "random-weighted-value-generator": {
    options: [
      countOpt(10),
      { name: "seed", type: "text", default: "" },
      { name: "input", type: "textarea" },
      { name: "summary", type: "boolean", default: false },
      sel("format", LIST_FORMATS, "lines"),
    ],
    input: true,
    samples: [
      { input: "common:70\nuncommon:25\nrare:5", count: 10, seed: "demo" },
      { input: "red:1\nblue:3\ngreen:6", count: 1000, seed: "big", summary: true, format: "json" },
    ],
    related: ["weighted-data-generator", "weighted-sample-generator", "random-list-generator"],
    refs: ["random"],
    what: ["weighted random picks", "ការជ្រើសរើសចៃដន្យតាមទម្ងន់"],
    run: (o, input) => {
      const items = weightedLines(input);
      const run = startRun(o, { count: 10, format: "lines" });
      const w = items.map((x) => x.weight);
      const out = Array.from({ length: run.count }, () => items[run.rng.weighted(w)].value);
      if (o.bool("summary", false)) {
        const counts: Record<string, number> = {};
        for (const v of out) counts[v] = (counts[v] ?? 0) + 1;
        return text(JSON.stringify(counts, null, 2), "weighted-summary.json", { seed: run.seed, count: out.length }, "application/json");
      }
      return emitValues(out, run, "weighted-values");
    },
  },
  "seed-based-random-generator": list({
    extra: [sel("kind", ["float", "integer", "hex"], "float"), num("max", 1000)],
    what: ["repeatable random values", "តម្លៃចៃដន្យដែលអាចធ្វើឡើងវិញ"],
    gen: (run, i) => {
      void i;
      const k = run.o.str("kind", "float");
      return k === "integer"
        ? run.rng.int(0, run.o.int("max", 1000))
        : k === "hex"
          ? run.rng.chars(8, CHARSETS.hex)
          : +run.rng.next().toFixed(8);
    },
    finish: (v, run) => {
      const again = new Rng(run.seed);
      const k = run.o.str("kind", "float");
      const second = v.map(() =>
        k === "integer" ? again.int(0, run.o.int("max", 1000)) : k === "hex" ? again.chars(8, CHARSETS.hex) : +again.next().toFixed(8),
      );
      if (JSON.stringify(second) !== JSON.stringify(v)) fail("notRepeatable");
      return v;
    },
    related: ["reproducible-dataset-generator", "seed-based-random-generation-reference", "random-number-generator"],
    samples: [
      { count: 5, seed: "khmer-2026", kind: "float" },
      { count: 5, seed: "khmer-2026", kind: "integer", max: 10 },
    ],
    name: "seeded-values",
  }),
  "unique-random-value-generator": list({
    extra: [sel("kind", ["integer", "string", "hex"], "integer"), num("min", 1), num("max", 1000), num("length", 8, 1, 64)],
    what: ["unique random values", "តម្លៃចៃដន្យមិនស្ទួន"],
    gen: () => 0,
    finish: (_v, run) => {
      const k = run.o.str("kind", "integer");
      if (k === "integer") {
        const [lo, hi] = rangeOf(run, [1, 1000]);
        const a = Math.ceil(lo);
        const b = Math.floor(hi);
        if (run.count > b - a + 1) fail("notEnoughUnique", { what: `${a}..${b}` });
        return distinctList(run, (r) => String(r.int(a, b)), "integers").map(Number);
      }
      const len = run.o.int("length", 8, 1, 64);
      return distinctList(run, (r) => r.chars(len, k === "hex" ? CHARSETS.hex : CHARSETS.alnum), "strings");
    },
    related: ["unique-value-generator", "database-unique-value-generator", "random-integer-generator"],
    samples: [
      { count: 5, seed: "demo", kind: "integer", min: 1, max: 20 },
      { count: 4, seed: "tokens", kind: "string", length: 10 },
    ],
    name: "unique-values",
  }),
  "pattern-based-data-generator": list({
    extra: [{ name: "pattern", type: "text", default: "AAA-9999-xx" }],
    what: ["values from a pattern", "តម្លៃតាមលំនាំ"],
    gen: (run) => patternGenerator(run.o.str("pattern", "AAA-9999-xx") ?? "")(run.rng),
    related: ["regex-based-data-generator", "text-pattern-generator", "random-string-generator"],
    samples: [
      { count: 4, seed: "demo", pattern: "AAA-9999-xx" },
      { count: 4, seed: "plate", pattern: "9A-9999", format: "json" },
    ],
    name: "pattern-values",
  }),
  "regex-based-data-generator": list({
    extra: [{ name: "pattern", type: "text", default: "[A-Z]{3}-\\d{4}" }],
    what: ["strings that match a regular expression", "ខ្សែអក្សរដែលត្រូវនឹងកន្សោមទៀងទាត់"],
    gen: () => "",
    finish: (_v, run) => {
      const g = regexGenerator(run.o.str("pattern", "[A-Z]{3}-\\d{4}") ?? "");
      return Array.from({ length: run.count }, () => g(run.rng));
    },
    related: ["pattern-based-data-generator", "regular-expression-data-generation-reference", "random-string-generator"],
    samples: [
      { count: 4, seed: "demo", pattern: "[A-Z]{3}-\\d{4}" },
      { count: 4, seed: "phone", pattern: "\\+855 (12|15|16) \\d{3} \\d{3}" },
    ],
    refs: ["regex"],
    name: "regex-values",
  }),
  "bulk-random-data-generator": records({
    fields: "id,uuid:uuid,name:fullName,email,phone,city,amount:decimal(1;1000;2),active:boolean,created:date",
    count: 1000,
    format: "csv",
    what: ["bulk random records", "កំណត់ត្រាចៃដន្យជាបណ្តុំ"],
    related: ["random-data-generator", "bulk-record-generator", "bulk-csv-generator"],
    samples: [
      { count: 5, seed: "demo", format: "csv" },
      { count: 3, seed: "khmer", locale: "kh", format: "json" },
    ],
    name: "bulk-random-data",
  }),
};
