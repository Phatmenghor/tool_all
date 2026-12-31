/* Assembles complete bilingual (EN + KH) 14-section ToolDoc entries for all 389 Color Tools,
 * backed by engine-captured example outputs (verified by src/tools/client/color/__tests__/docs.test.ts). */
import { COLOR_TOOLS } from "@/tools/client/color";
import type { ColorOption, ColorTool } from "@/tools/client/color/core/spec";
import { GROUP_OF } from "@/tools/client/color/groups";
import type { DocField, DocText, ToolDoc } from "../types";
import expectedOutputs from "./expected-outputs.json";
import { describeColorOption, type Pair } from "./fields";
import { buildToolCopy } from "./meta";
import { GROUP_TEMPLATES } from "./templates";

const p = (pair: Pair): DocText => ({ en: pair[0], kh: pair[1] });
const captured = expectedOutputs as unknown as Record<string, [string, string]>;

function allowedOf(o: ColorOption): string[] | undefined {
  if (o.options) return o.options.map((x) => x.value);
  if (o.type === "boolean") return ["true", "false"];
  if (o.min !== undefined || o.max !== undefined) return [`${o.min ?? ""}..${o.max ?? ""}`];
  return undefined;
}

export function colorDocFields(options: readonly ColorOption[]): DocField[] {
  return options.map((o) => ({
    name: o.name,
    description: p(describeColorOption(o)),
    ...(o.default !== undefined && o.default !== "" ? { default: String(o.default) } : {}),
    ...(allowedOf(o) ? { allowed: allowedOf(o) } : {}),
  }));
}

function buildDoc(slug: string, tool: ColorTool): ToolDoc {
  const copy = buildToolCopy(slug, tool);
  const group = GROUP_OF[slug] ?? "color-pickers-and-generators";
  const tpl = GROUP_TEMPLATES[group] ?? GROUP_TEMPLATES["color-pickers-and-generators"];
  const optList = tool.options.map((o) => o.name).join(", ") || "options";
  const [basicOut, advOut] = captured[slug] ?? ["", ""];
  const related = tpl.related.filter((r) => r !== slug && r in COLOR_TOOLS);

  return {
    slug,
    overview: p(copy.overview),
    purpose: p(copy.purpose),
    whenToUse: p(copy.whenToUse),
    steps: [
      {
        en: `Open ${copy.name} and configure its inputs (${optList}) or click Sample to load a ready-to-run preset.`,
        kh: `បើក ${copy.nameKh} ហើយបំពេញវាល (${optList}) ឬចុច Sample ដើម្បីផ្ទុកគំរូស្រាប់។`,
      },
      {
        en: `Run ${copy.name} to compute the colour result, inspect the interactive swatches and review any gamut or accuracy notices.`,
        kh: `ដំណើរការ ${copy.nameKh} ដើម្បីគណនាលទ្ធផលពណ៌ និងពិនិត្យបន្ទះពណ៌អន្តរកម្ម។`,
      },
      {
        en: `Copy individual HEX/CSS values directly from the swatches or download the exported output file.`,
        kh: `ចម្លងតម្លៃ HEX/CSS ពីបន្ទះពណ៌ ឬទាញយកឯកសារលទ្ធផល។`,
      },
    ],
    fields: colorDocFields(tool.options),
    examples: {
      basic: [
        {
          title: { en: "Basic example", kh: "ឧទាហរណ៍មូលដ្ឋាន" },
          code: JSON.stringify(tool.examples[0], null, 2),
          language: "json",
          output: basicOut,
        },
      ],
      advanced: [
        {
          title: { en: "Advanced example", kh: "ឧទាហរណ៍កម្រិតខ្ពស់" },
          code: JSON.stringify(tool.examples[1], null, 2),
          language: "json",
          output: advOut,
        },
      ],
    },
    useCases: [p(copy.useCases)],
    bestPractices: [p(tpl.bestPractice)],
    errors: [{ problem: p(tpl.errorProblem), cause: p(tpl.errorCause), fix: p(tpl.errorFix) }],
    security: [p(copy.limitation), p(tpl.security)],
    compatibility: tpl.compat.map(([name, support]) => ({ name, support: p(support) })),
    verify: [{ label: p(tpl.verifyLabel), command: tpl.verifyCommand, language: "bash" }],
    links: tpl.links.map((l) => ({ label: p(l.label), url: l.url })),
    related,
    limitations: [p(copy.limitation)],
  };
}

export const COLOR_DOCS: ToolDoc[] = Object.entries(COLOR_TOOLS).map(([slug, tool]) => buildDoc(slug, tool));
