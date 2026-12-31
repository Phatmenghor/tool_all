/* eslint-disable @typescript-eslint/no-explicit-any */
/* Shared helpers of the OpenAPI tool definitions (option specs, loading, emitting). */
import type { Opts } from "../../shared/opts";
import { loadSpec, serialize, type Obj, type OasVersion, type OutFormat, type Spec } from "../core/openapi";
import { isKhmer, inputOpt, out, selectOpt, numOpt, type ApiOption, type Pair } from "../core/spec";
import type { TextOut } from "../core/spec";

export const SPEC_DESC: Pair = [
  "The OpenAPI 3.0 / 3.1 or Swagger 2.0 document, as JSON or YAML. Nothing is uploaded and no $ref is ever fetched.",
  "ឯកសារ OpenAPI 3.0 / 3.1 ឬ Swagger 2.0 ជា JSON ឬ YAML។ គ្មានអ្វីត្រូវបានបញ្ជូនទៅខាងក្រៅ ហើយ $ref មិនត្រូវបានទាញយកទេ។",
];
export const specInput = (desc: Pair = SPEC_DESC): ApiOption => ({ ...inputOpt, desc });

export const OUT_FMT: ApiOption = selectOpt("outputFormat", ["same", "yaml", "json"], "same", [
  "Format of the resulting document: keep the input format, or force YAML or JSON.",
  "ទម្រង់នៃឯកសារលទ្ធផល៖ រក្សាទម្រង់ដើម ឬបង្ខំជា YAML ឬ JSON។",
]);
export const INDENT: ApiOption = numOpt("indent", 2, 1, 8, ["Spaces per indentation level (1-8).", "ចំនួនចន្លោះក្នុងមួយកម្រិតចូលបន្ទាត់ (1-8)។"]);
export const OTHER_SPEC = (desc: Pair): ApiOption => ({ name: "other", type: "textarea", required: true, desc });

export const load = (text: string): Spec => loadSpec(text);

export function pickFormat(opts: Opts, src: OutFormat): OutFormat {
  const f = opts.choice("outputFormat", ["same", "yaml", "json"] as const, "same");
  return f === "same" ? src : f;
}

/** Serializes a document as the tool result. */
export function emitDoc(doc: unknown, opts: Opts, src: OutFormat, base: string, meta: Record<string, unknown> = {}): TextOut {
  const f = pickFormat(opts, src);
  return out(serialize(doc, f, opts.int("indent", 2, 1, 8)), `${base}.${f}`, f === "json" ? "application/json" : "application/yaml", meta);
}

export const countOps = (doc: Obj): number => {
  let n = 0;
  for (const it of Object.values<any>(doc.paths && typeof doc.paths === "object" ? doc.paths : {}))
    if (it && typeof it === "object") for (const m of ["get", "put", "post", "delete", "options", "head", "patch", "trace"]) if (it[m]) n++;
  return n;
};

export const versionLabel = (v: OasVersion): string => (v === "2.0" ? "Swagger 2.0" : `OpenAPI ${v}`);

/** Comment block placed on top of YAML output (JSON cannot carry comments). */
export function noteBlock(lines: string[], fmt: OutFormat): string {
  return fmt === "yaml" && lines.length ? lines.map((l) => `# ${l}`).join("\n") + "\n" : "";
}

const columnNames = new Map(
  Object.entries({
    METHOD: "វិធីសាស្ត្រ",
    PATH: "ផ្លូវ",
    "OPERATION ID": "លេខសម្គាល់ប្រតិបត្តិការ",
    SUMMARY: "សេចក្ដីសង្ខេប",
    TAGS: "ស្លាក",
    AUTH: "ការផ្ទៀងផ្ទាត់អត្តសញ្ញាណ",
    RESPONSES: "ការឆ្លើយតប",
    DEP: "លែងណែនាំឱ្យប្រើ",
    FIELD: "វាល",
    TYPE: "ប្រភេទ",
    REQUIRED: "ចាំបាច់",
    DESCRIPTION: "ការពិពណ៌នា",
    SCHEMA: "គ្រោងទិន្នន័យ",
    PROPS: "លក្ខណៈសម្បត្តិ",
    REQ: "ចាំបាច់",
    "USED BY SCHEMAS": "គ្រោងដែលប្រើ",
    "USED BY OPS": "ប្រតិបត្តិការដែលប្រើ",
    FLAG: "សញ្ញាសម្គាល់",
  }),
);

export const table = (head: string[], rows: string[][]): string => {
  if (isKhmer()) head = head.map((h) => columnNames.get(h) ?? h);
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)));
  const line = (r: string[]) =>
    r
      .map((c, i) => (c ?? "").padEnd(w[i]))
      .join("  ")
      .trimEnd();
  return [line(head), line(w.map((x) => "-".repeat(x))), ...rows.map(line)].join("\n");
};
