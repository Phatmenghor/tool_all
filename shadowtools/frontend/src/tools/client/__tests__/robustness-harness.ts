/* Reusable NON-browser robustness harness (task R01). For every engine of the chosen categories it runs the real engine with
 *  (1) large input (about 1 MB) under a time limit, (2) boundary and odd inputs derived from the tool's own option spec,
 *  (3) repeated execution (identical output, except tools that are random by design), (4) invalid input (must give a
 *  controlled error, never TypeError/ReferenceError/RangeError, never a hang).
 * Specs: encoding/docker from their typed tool tables; every other category from the backend category JSON (definition.options,
 * option `example` = sample input). Used by robustness-a.test.ts; R01b/R01c reuse it with another category list. */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ClientToolError, FileOut, TextOut } from "@/tools/client/shared/report";
import { loadCategoryEngines } from "@/tools/client";
import type { ClientCategory } from "@/tools/client/slugs";
import { ENCODING_TOOLS } from "@/tools/client/encoding";
import { DOCKER_TOOLS } from "@/tools/client/docker";

export interface OptSpec {
  name: string;
  type: string;
  default?: unknown;
  min?: number;
  max?: number;
  choices?: string[];
  example?: string;
}
export interface ToolSpec {
  options: OptSpec[];
  sampleText: string;
  sampleOptions: Record<string, unknown>;
  needsFile: boolean;
}

/** Short family names accepted in R01_FAMILIES. */
export const FAMILY_CATEGORY: Record<string, { category: ClientCategory; backend?: string }> = {
  text: { category: "text-tools", backend: "text-tools.json" },
  csv: { category: "data-csv-tools", backend: "data-csv-tools.json" },
  calculator: { category: "calculator-tools", backend: "calculator-tools.json" },
  units: { category: "unit-conversion-tools", backend: "unit-conversion-tools.json" },
  datetime: { category: "date-time-tools", backend: "date-time-tools.json" },
  dev: { category: "developer-tools", backend: "developer-tools.json" },
  json: { category: "json-tools", backend: "json-tools.json" },
  encoding: { category: "encoding-tools" },
  docker: { category: "docker-tools" },
};

const CATEGORY_DIR = join(__dirname, "..", "..", "..", "..", "..", "backend", "seed-history", "category");

export function loadSpecs(family: string): Record<string, ToolSpec> {
  const out: Record<string, ToolSpec> = {};
  const f = FAMILY_CATEGORY[family];
  if (family === "encoding") {
    for (const [slug, t] of Object.entries(ENCODING_TOOLS)) {
      const s = t.samples[0];
      out[slug] = {
        options: t.options.map((o) => ({
          name: o.name,
          type: o.type,
          default: o.default,
          min: o.min,
          max: o.max,
          choices: o.options?.map((c) => c.value),
        })),
        sampleText: s.input ?? "",
        sampleOptions: s.options ?? {},
        needsFile: !!t.files && t.files.min > 0,
      };
    }
  } else if (family === "docker") {
    for (const [slug, t] of Object.entries(DOCKER_TOOLS)) {
      const { input, ...rest } = t.samples[0] as Record<string, string | number | boolean>;
      out[slug] = {
        options: t.options.map((o) => ({
          name: o.name,
          type: o.type,
          default: o.default,
          min: o.min,
          max: o.max,
          choices: o.options?.map((c) => c.value),
        })),
        sampleText: typeof input === "string" ? input : "",
        sampleOptions: rest,
        needsFile: false,
      };
    }
  } else if (f?.backend) {
    const file = join(CATEGORY_DIR, f.backend);
    if (!existsSync(file)) return out;
    const tools = JSON.parse(readFileSync(file, "utf8")) as {
      slug: string;
      definition?: { files?: unknown; options?: Record<string, unknown>[] };
    }[];
    for (const t of tools) {
      const opts = (t.definition?.options ?? []) as {
        name: string;
        type: string;
        default?: unknown;
        min?: number;
        max?: number;
        options?: { value: string }[];
        example?: string;
      }[];
      const main = opts.find((o) => (o.type === "textarea" || o.type === "text") && o.example);
      out[t.slug] = {
        options: opts.map((o) => ({
          name: o.name,
          type: o.type,
          default: o.default,
          min: o.min,
          max: o.max,
          choices: o.options?.map((c) => c.value),
          example: o.example,
        })),
        sampleText: main?.example ?? "",
        sampleOptions: Object.fromEntries(
          opts.filter((o) => o !== main && typeof o.example === "string" && o.type !== "select").map((o) => [o.name, o.example]),
        ),
        needsFile: !!t.definition?.files,
      };
    }
  }
  return out;
}

/** Tools whose output is random or clock based by design: repeat runs are checked for shape, not equality. */
export const NONDETERMINISTIC =
  /generat|random|uuid|guid|password|passphrase|token|dummy|fake|lorem|shuffle|picker|dice|coin|secret|nonce|salt|ulid|nanoid|keypair|key-pair|mock|placeholder|sample-data|now|current|timestamp|clock|countdown/i;

export type Sig = string;
export function signature(r: unknown): Sig {
  if (r instanceof TextOut) return JSON.stringify({ t: r.text, f: r.filename, m: r.meta });
  if (r instanceof FileOut) return JSON.stringify({ b: r.blob.size, ty: r.blob.type, f: r.filename, s: r.summary });
  return JSON.stringify(r) ?? "undefined";
}
function shapeOf(v: unknown): unknown {
  if (Array.isArray(v)) return v.length ? [shapeOf(v[0])] : [];
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, shapeOf((v as Record<string, unknown>)[k])]),
    );
  return v === null ? null : typeof v;
}
export function shapeSig(r: unknown): Sig {
  if (r instanceof TextOut) return JSON.stringify({ t: typeof r.text, f: r.filename, m: shapeOf(r.meta) });
  if (r instanceof FileOut) return JSON.stringify({ ty: r.blob.type, f: r.filename });
  return JSON.stringify(shapeOf(r));
}

export type Outcome =
  | { kind: "ok"; ms: number; sig: Sig; shape: Sig; size: number }
  | { kind: "controlled"; ms: number; message: string }
  | { kind: "uncontrolled"; ms: number; message: string };

const BAD_NAMES = new Set(["TypeError", "ReferenceError", "RangeError"]);

export async function runEngine(
  engine: (i: { text: string; options: Record<string, unknown>; files?: File[] }) => unknown,
  text: string,
  options: Record<string, unknown>,
  files?: File[],
): Promise<Outcome> {
  const t0 = performance.now();
  try {
    const r = await engine({ text, options, files });
    const ms = performance.now() - t0;
    if (r === undefined || r === null) return { kind: "uncontrolled", ms, message: "engine returned nothing" };
    const sig = signature(r); // throws on circular / BigInt: counted as uncontrolled below
    const size = r instanceof TextOut ? r.text.length : r instanceof FileOut ? r.blob.size : sig.length;
    return { kind: "ok", ms, sig, shape: shapeSig(r), size };
  } catch (e) {
    const ms = performance.now() - t0;
    const message = e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 200) : String(e).slice(0, 200);
    if (e instanceof ClientToolError) return { kind: "controlled", ms, message };
    if (e instanceof Error && !BAD_NAMES.has(e.name) && e.name !== "SyntaxError") return { kind: "controlled", ms, message };
    return { kind: "uncontrolled", ms, message };
  }
}

/** Grow a sample to roughly `target` characters while keeping its kind (JSON array/object, CSV with header, lines, plain). */
export function scaleText(sample: string, target: number): string {
  const s = sample.trim() ? sample : "The quick brown fox jumps over the lazy dog. សួស្តី ពិភពលោក 123\n";
  if (s.length >= target) return s;
  try {
    const j = JSON.parse(s) as unknown;
    if (Array.isArray(j) && j.length) {
      const n = Math.ceil(target / Math.max(1, JSON.stringify(j).length / j.length));
      return JSON.stringify(Array.from({ length: n }, (_, i) => j[i % j.length]));
    }
    if (j && typeof j === "object") {
      const one = JSON.stringify(j);
      const n = Math.ceil(target / (one.length + 12));
      return JSON.stringify(Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, j])));
    }
  } catch {
    /* not JSON */
  }
  const lines = s.split("\n");
  if (lines.length > 1) {
    const head = lines[0];
    const rest = lines.slice(1).filter((l) => l.length || lines.length < 3);
    const body = rest.length ? rest : lines;
    const n = Math.ceil(target / (body.join("\n").length + 1));
    return head + "\n" + Array.from({ length: n }, () => body.join("\n")).join("\n");
  }
  return Array.from({ length: Math.ceil(target / (s.length + 1)) }, () => s).join("\n");
}

export interface CaseDef {
  name: string;
  text: string;
  options: Record<string, unknown>;
  file?: boolean;
  /** invalid-input cases: result may be ok or a controlled error, never uncontrolled */
  kindOfCase: "large" | "boundary" | "invalid" | "base";
}

export function defaultOptions(spec: ToolSpec): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const p of spec.options) {
    if (p.default !== undefined && p.default !== null) o[p.name] = p.default;
    else if (p.type === "select" && p.choices?.length) o[p.name] = p.choices[0];
  }
  return { ...o, ...spec.sampleOptions };
}

const LONG_LINE = "a".repeat(200_000);
const KHMER = "សួស្តី ពិភពលោក ១២៣ ក្រុមហ៊ុន\u200b";
const UNICODE = "😀 é ñ 中文 \u202e\u200b\ufeff 𝒳 \u0000";

export function buildCases(spec: ToolSpec, largeChars: number, family: string): CaseDef[] {
  const base = defaultOptions(spec);
  const sample = spec.sampleText;
  const mainName = spec.options.find((p) => p.type === "textarea")?.name ?? (sample ? "input" : "");
  const withText = (t: string, extra: Record<string, unknown> = {}): { text: string; options: Record<string, unknown> } => {
    const options: Record<string, unknown> = { ...base, ...extra };
    for (const p of spec.options) if (p.type === "textarea") options[p.name] = t;
    return { text: t, options };
  };
  const cases: CaseDef[] = [];
  const add = (name: string, kindOfCase: CaseDef["kindOfCase"], text: string, extra: Record<string, unknown> = {}, file = false) =>
    cases.push({ name, kindOfCase, file: file || spec.needsFile || family === "csv", ...withText(text, extra) });
  void mainName;
  add("base-sample", "base", sample);
  add("large", "large", scaleText(sample, largeChars));
  add("empty", "boundary", "");
  add("whitespace", "boundary", "   \n\t  \n ");
  add("khmer", "boundary", KHMER);
  add("unicode-mix", "boundary", UNICODE);
  add("long-single-line", "boundary", LONG_LINE);
  for (const p of spec.options) {
    if (p.type === "number") {
      const vals: [string, unknown][] = [];
      if (p.min !== undefined) vals.push(["min", p.min], ["below-min", p.min - 1]);
      if (p.max !== undefined) vals.push(["max", p.max], ["above-max", p.max + 1]);
      vals.push(["zero", 0], ["negative", -1], ["huge", 1e300], ["nan-string", "abc"], ["empty-string", ""]);
      for (const [n, v] of vals)
        add(
          `${p.name}=${n}`,
          n === "below-min" || n === "above-max" || n === "nan-string" || n === "negative" || n === "huge" || n === "empty-string"
            ? "invalid"
            : "boundary",
          sample,
          { [p.name]: v },
        );
    } else if (p.type === "select" && p.choices) {
      for (const c of p.choices.slice(0, 12)) add(`${p.name}=${c}`, "boundary", sample, { [p.name]: c });
      add(`${p.name}=bogus`, "invalid", sample, { [p.name]: "__bogus__" });
    } else if (p.type === "boolean") {
      add(`${p.name}=${!(base[p.name] ?? false)}`, "boundary", sample, { [p.name]: !(base[p.name] ?? false) });
    } else if (p.type === "text" || p.type === "password") {
      add(`${p.name}=long`, "boundary", sample, { [p.name]: "x".repeat(5000) });
      add(`${p.name}=khmer`, "boundary", sample, { [p.name]: KHMER });
    }
  }
  // invalid: broken JSON-ish, binary-ish, wrong-typed option values
  add("invalid-truncated-json", "invalid", '{"a":[1,2,');
  add("invalid-binary", "invalid", "\u0000\u0001\u0002\ufffd\ud800");
  add("invalid-special", "invalid", "%%%%$$$$<<>>{{}}[[]]\\\\\\''\"\"");
  if (spec.options.length)
    add("invalid-object-options", "invalid", sample, Object.fromEntries(spec.options.map((p) => [p.name, { x: 1 }])));
  if (spec.options.length) add("invalid-null-options", "invalid", sample, Object.fromEntries(spec.options.map((p) => [p.name, null])));
  return cases;
}

export function makeFiles(text: string, family: string): File[] {
  return [new File([text], family === "csv" ? "data.csv" : "input.txt", { type: family === "csv" ? "text/csv" : "text/plain" })];
}

export async function loadFamily(family: string) {
  const f = FAMILY_CATEGORY[family];
  if (!f) throw new Error(`unknown family ${family}`);
  const engines = await loadCategoryEngines(f.category);
  return { engines, specs: loadSpecs(family) };
}
