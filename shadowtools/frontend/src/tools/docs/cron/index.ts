/* Assembles complete bilingual (EN + KH) ToolDoc entries for every Cron tool from the typed specs, the group templates and captured example outputs
 * (scripts/capture-cron-outputs.mjs regenerates expected-outputs.json). */
import { CRON_GROUPS, GROUP_OF } from "@/tools/client/cron/groups";
import { CRON_TOOLS } from "@/tools/client/cron";
import { describeOption } from "@/tools/client/cron/core/fields";
import { LINKS } from "@/tools/client/cron/core/links";
import type { Pair, CronOption, CronTool } from "@/tools/client/cron/core/spec";
import type { DocField, DocText, ToolDoc } from "../types";
import expectedOutputs from "./expected-outputs.json";
import { exampleCode } from "./samples";
import { templateFor } from "./templates";

const p = (pair: Pair): DocText => ({ en: pair[0], kh: pair[1] });
const fill = (pair: Pair, name: string, nameKh: string, opts: string): DocText => ({
  en: pair[0].replaceAll("{name}", name).replaceAll("{opts}", opts),
  kh: pair[1].replaceAll("{name}", nameKh).replaceAll("{opts}", opts),
});

const captured = expectedOutputs as unknown as Record<string, [string, string]>;
const NAMES = new Map(CRON_GROUPS.flatMap((g) => g.tools));

const allowedOf = (o: CronOption): string[] | undefined => {
  if (o.options) return o.options.map((x) => x.value);
  if (o.type === "boolean") return ["true", "false"];
  if (o.min !== undefined || o.max !== undefined) return [`${o.min ?? ""}..${o.max ?? ""}`];
  return undefined;
};

export function cronDocFields(options: readonly CronOption[]): DocField[] {
  return options.map((o) => {
    const desc = describeOption(o);
    return {
      name: o.name,
      description: desc ? p(desc) : { en: "", kh: "" },
      ...(o.default !== undefined && o.default !== "" ? { default: String(o.default) } : {}),
      ...(allowedOf(o) ? { allowed: allowedOf(o) } : {}),
    };
  });
}

function build(slug: string, tool: CronTool): ToolDoc {
  const name = NAMES.get(slug) ?? slug;
  const tpl = templateFor(GROUP_OF[slug]);
  const opts = tool.options.map((o) => o.name).join(", ") || "-";
  const fx = (pair: Pair) => fill(pair, name, tool.nameKh, opts);
  const [basicOut, advOut] = captured[slug] ?? ["", ""];
  const lang = tool.input ? "text" : "json";
  return {
    slug,
    overview: p(tool.overview),
    purpose: p(tool.use),
    whenToUse: {
      en: `Use ${name} when ${tool.use[0].charAt(0).toLowerCase()}${tool.use[0].slice(1)}`,
      kh: `ប្រើ ${tool.nameKh} ពេល${tool.use[1]}`,
    },
    steps: [
      { en: `Open ${name} and fill the fields (${opts}).`, kh: `បើក ${tool.nameKh} ហើយបំពេញវាល (${opts})។` },
      fx(tpl.run),
      {
        en: `Copy or download the result of ${name} and check it with the verify command below.`,
        kh: `ចម្លង ឬទាញយកលទ្ធផលរបស់ ${tool.nameKh} ហើយពិនិត្យដោយពាក្យបញ្ជាផ្ទៀងផ្ទាត់ខាងក្រោម។`,
      },
    ],
    fields: cronDocFields(tool.options),
    examples: {
      basic: [{ title: { en: "Basic example", kh: "ឧទាហរណ៍មូលដ្ឋាន" }, code: exampleCode(tool.samples[0]), language: lang, output: basicOut }],
      advanced: [
        { title: { en: "Advanced example", kh: "ឧទាហរណ៍កម្រិតខ្ពស់" }, code: exampleCode(tool.samples[1]), language: lang, output: advOut },
      ],
    },
    useCases: [p(tool.use)],
    bestPractices: [fx(tpl.bestPractice)],
    errors: [{ problem: fx(tpl.errorProblem), cause: fx(tpl.errorCause), fix: fx(tpl.errorFix) }],
    security: [p(tool.limit), fx(tpl.security)],
    compatibility: tpl.compat.map(([n, s]) => ({ name: n, support: p(s) })),
    verify: [{ label: p(tpl.verifyLabel), command: tool.verify ?? tpl.verifyCommand, language: "bash" }],
    links: tool.refs.map((r) => ({ label: p(LINKS[r].label), url: LINKS[r].url })),
    related: [...tool.related],
    limitations: [p(tool.limit)],
  };
}

/** Complete documentation for every implemented URL tool. */
export const CRON_DOCS: ToolDoc[] = Object.entries(CRON_TOOLS).map(([slug, tool]) => build(slug, tool));
