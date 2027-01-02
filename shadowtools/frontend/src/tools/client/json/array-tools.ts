import type { Opts } from "../shared/opts";
import type { TextOut } from "../shared/report";
import { dump, E, type J, MAX_JSON_CHARS, out, readJson, walk } from "./core";

function read(o: Opts) {
  const parsed = readJson(o);
  const a = parsed.value;
  if (!Array.isArray(a)) throw E("INVALID_INPUT", "Enter a JSON array.");
  walk(a, (v) => {
    if (typeof v === "number" && Number.isInteger(v) && !Number.isSafeInteger(v))
      throw E("INVALID_INPUT", "Quote large integers as strings to preserve their digits.");
  });
  return { a, warnings: parsed.warnings };
}

function engine(name: string, transform: (a: J[], o: Opts) => J) {
  return (o: Opts) => {
    const { a, warnings } = read(o);
    const result = transform(a, o);
    return out(dump(result, o.bool("compact", false) ? 0 : 2), name + ".json", {}, undefined, warnings);
  };
}

function rows(a: J[]): J[][] {
  if (!a.every(Array.isArray)) throw E("INVALID_INPUT", "Enter an array of arrays.");
  return a;
}

function groups(a: J[], o: Opts) {
  const fold = o.bool("ignoreCase", false);
  const items = new Map<string, { value: J; count: number; first: number; last: number; arrays: number }>();
  a.forEach((row, i) => {
    if (!Array.isArray(row)) throw E("INVALID_INPUT", "Enter an array of arrays.");
    for (const value of row) {
      const key = dump(fold && typeof value === "string" ? value.toLowerCase() : value, 0, true);
      const item = items.get(key);
      if (!item) items.set(key, { value, count: 1, first: i, last: i, arrays: 1 });
      else {
        item.count++;
        if (item.last !== i) item.arrays++;
        item.last = i;
      }
    }
  });
  return Array.from(items.values());
}

function columns(a: J[], mode: string) {
  const matrix = rows(a);
  if (!matrix.length) return [];
  let width = matrix[0].length;
  for (const row of matrix) {
    if (mode === "strict" && width !== row.length) throw E("INVALID_INPUT", "Use rows of equal length or enable padding.");
    width = mode === "shortest" ? Math.min(width, row.length) : Math.max(width, row.length);
  }
  if (width * matrix.length > MAX_JSON_CHARS / 2) throw E("TOO_LARGE", "The resulting matrix has too many cells.");
  return Array.from({ length: width }, (_, i) => matrix.map((row) => row[i] ?? null));
}

export const ARRAY_TOOLS: Record<string, (o: Opts) => TextOut> = {
  "json-array-join": (o) => {
    const { a, warnings } = read(o);
    const separator = o.raw.separator === "" ? "" : (o.str("separator", ", ") ?? "");
    const values = o.bool("skipNull", false) ? a.filter((v) => v !== null) : a;
    if ((values.length - 1) * separator.length > MAX_JSON_CHARS) throw E("TOO_LARGE", "Use a shorter separator.");
    return out(values.map((v) => typeof v === "string" ? v : dump(v, 0)).join(separator), "joined.txt", {}, undefined, warnings);
  },
  "json-array-intersection": engine("intersection", (a, o) =>
    groups(a, o).filter((g) => g.arrays === a.length).map((g) => g.value)),
  "json-array-union": engine("union", (a, o) => groups(a, o).map((g) => g.value)),
  "json-array-difference": engine("difference", (a, o) =>
    groups(a, o).filter((g) => g.first === 0 && g.arrays === 1).map((g) => g.value)),
  "json-array-distinct": engine("distinct", (a, o) => groups([a], o).map((g) => g.value)),
  "json-array-frequency": engine("frequency", (a, o) => {
    const items = groups([a], o);
    if (o.bool("mostFirst", true)) items.sort((x, y) => y.count - x.count);
    return items.map(({ value, count }) => ({ value, count }));
  }),
  "json-array-chunk": engine("chunks", (a, o) => {
    const size = o.int("size", 2, 1, Number.MAX_SAFE_INTEGER);
    const chunks = [];
    for (let i = 0; i < a.length; i += size) chunks.push(a.slice(i, i + size));
    return chunks;
  }),
  "json-array-shuffle": engine("shuffled", (a, o) => {
    let state = o.int("seed", 1, 0, 4294967295);
    for (let i = a.length - 1; i > 0; i--) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      const j = Math.floor((state / 4294967296) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }),
  "json-array-slice": engine("slice", (a, o) => a.slice(o.int("start", 1), o.int("end") ?? undefined)),
  "json-array-reverse": engine("reversed", (a) => a.reverse()),
  "json-array-zip": engine("zipped", (a, o) => columns(a, o.bool("pad", false) ? "pad" : "shortest")),
  "json-array-transpose": engine("transposed", (a, o) => columns(a, o.bool("pad", false) ? "pad" : "strict")),
  "json-array-statistics": engine("statistics", (a, o) => {
    const nums = a.filter((v): v is number => typeof v === "number");
    if (nums.length !== a.length && !o.bool("skipOther", false)) throw E("INVALID_INPUT", "Enter only numbers or skip other values.");
    nums.sort((x, y) => x - y);
    const n = nums.length;
    const sum = nums.reduce((s, x) => s + x, 0);
    if (Math.abs(sum) > Number.MAX_SAFE_INTEGER) throw E("TOO_LARGE", "The sum exceeds the safe numeric range.");
    const mid = Math.floor(n / 2);
    const median = !n ? null : n % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
    return { sum, average: n ? sum / n : null, min: nums[0] ?? null, max: nums[n - 1] ?? null, median };
  }),
};
