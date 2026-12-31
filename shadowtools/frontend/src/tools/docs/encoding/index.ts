/* Assembles the bilingual (EN + KH) ToolDoc of every Encoding & Decoding tool from engine data, group templates and captured outputs. */
import { ENCODING_TOOLS } from "@/tools/client/encoding";
import type { EncOption, EncSample, EncTool } from "@/tools/client/encoding/core/spec";
import type { DocField, DocText, ToolDoc } from "../types";
import expectedOutputs from "./expected-outputs.json";
import meta from "./meta.json";
import { BROWSER_COMPAT, GROUP_TEMPLATES } from "./templates";

const p = (en: string, kh: string): DocText => ({ en, kh });

export interface EncodingMeta {
  slug: string;
  name: string;
  groupSlug: string;
  group: string;
  order: number;
}
export const ENCODING_META: readonly EncodingMeta[] = meta;

const COMMON_FIELDS: Record<string, DocText> = {
  input: p("The text, encoded value or bytes to process.", "អត្ថបទ តម្លៃអ៊ិនកូដ ឬបៃដែលត្រូវដំណើរការ។"),
  mode: p("Direction of the conversion (encode or decode).", "ទិសដៅនៃការបម្លែង (អ៊ិនកូដ ឬឌីកូដ)។"),
};

/** Documented description of one option; throws for an option without a description so gaps surface in tests. */
export function optionDescription(opt: EncOption): DocText {
  if (opt.desc) return p(opt.desc[0], opt.desc[1]);
  const common = COMMON_FIELDS[opt.name];
  if (!common) throw new Error(`Option "${opt.name}" has no description`);
  return common;
}

function docFields(tool: EncTool): DocField[] {
  const fields: DocField[] = tool.options.map((opt) => ({
    name: opt.name,
    description: optionDescription(opt),
    ...(opt.default !== undefined ? { default: String(opt.default) } : {}),
    ...(opt.options
      ? { allowed: opt.options.map((o) => o.value) }
      : opt.type === "boolean"
        ? { allowed: ["true", "false"] }
        : opt.min !== undefined || opt.max !== undefined
          ? { allowed: [`${opt.min ?? 0}..${opt.max ?? ""}`] }
          : {}),
  }));
  if (tool.files) {
    fields.push({
      name: "file",
      description: p(
        "Choose a file up to 16 MiB. The browser processes it locally.",
        "ជ្រើសឯកសារទំហំរហូតដល់ 16 MiB។ កម្មវិធីរុករកដំណើរការឯកសារនៅលើឧបករណ៍របស់អ្នក។",
      ),
      allowed: tool.files.accept,
    });
  }
  return fields;
}

/** Copyable example code of a sample: the raw input, or JSON when options or a file take part. */
export function exampleCode(sample: EncSample): string {
  const hasOptions = sample.options && Object.keys(sample.options).length > 0;
  if (sample.file) return JSON.stringify({ file: sample.file.name, ...(hasOptions ? { options: sample.options } : {}) }, null, 2);
  if (!hasOptions) return sample.input || "{}";
  return JSON.stringify({ ...(sample.input !== undefined ? { input: sample.input } : {}), options: sample.options }, null, 2);
}

const captured = expectedOutputs as unknown as Record<string, [string, string]>;

function buildDoc(m: EncodingMeta, tool: EncTool): ToolDoc {
  const t = GROUP_TEMPLATES[m.groupSlug];
  const [basic, advanced] = tool.samples;
  const out = captured[m.slug] ?? ["", ""];
  const related = t.related === m.slug ? "encoding-and-decoding-reference" : t.related;
  const lang = (s: EncSample) => ((s.options && Object.keys(s.options).length > 0) || s.file ? ("json" as const) : ("text" as const));
  const step = tool.files
    ? tool.files.min === 0
      ? p(
          "Choose a file or paste hex, Base64 or a data URI. Select a format if the pasted data is ambiguous, then press Run.",
          "ជ្រើសឯកសារ ឬបិទភ្ជាប់ hex, Base64 ឬ data URI។ បើទម្រង់ទិន្នន័យមិនច្បាស់ សូមជ្រើសទម្រង់ រួចចុចដំណើរការ។",
        )
      : p(
          "Choose a file or load an example from the Files pane. Set any conversion options, then press Run.",
          "ជ្រើសឯកសារ ឬផ្ទុកឧទាហរណ៍ពីផ្ទាំងឯកសារ។ កំណត់ជម្រើសបម្លែង រួចចុចដំណើរការ។",
        )
    : t.step;
  return {
    slug: m.slug,
    overview: p(tool.desc[0], tool.desc[1]),
    purpose: t.purpose,
    whenToUse: p(tool.use[0], tool.use[1]),
    steps: [step],
    fields: docFields(tool),
    examples: {
      basic: [{ title: p("Basic example", "ឧទាហរណ៍មូលដ្ឋាន"), code: exampleCode(basic), language: lang(basic), output: out[0] }],
      advanced: [{ title: p("Advanced example", "ឧទាហរណ៍កម្រិតខ្ពស់"), code: exampleCode(advanced), language: lang(advanced), output: out[1] }],
    },
    useCases: [p(tool.use[0], tool.use[1])],
    bestPractices: [t.bestPractice],
    errors: [{ problem: t.errorProblem, cause: t.errorCause, fix: t.errorFix }],
    security: [t.security],
    compatibility: [{ name: "Chrome, Edge, Firefox, Safari (current)", support: BROWSER_COMPAT }],
    verify: [{ label: t.verifyLabel, command: t.verifyCommand, language: "bash" }],
    links: t.links,
    related: [related],
    ...(tool.limits ? { limitations: [p(tool.limits[0], tool.limits[1])] } : {}),
  };
}

/** One complete doc per Encoding & Decoding tool. */
export const ENCODING_DOCS: ToolDoc[] = ENCODING_META.map((m) => {
  const tool = ENCODING_TOOLS[m.slug];
  if (!tool) throw new Error(`Missing engine for ${m.slug}`);
  return buildDoc(m, tool);
});
