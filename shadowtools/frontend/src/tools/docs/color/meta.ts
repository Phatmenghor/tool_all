/* Generates distinct, tool-specific bilingual (EN + KH) names, overviews, purposes, use cases and limitations
 * for all 389 Color Tools based on each tool's actual name, group, options, file-input mode and accuracy status. */
import type { ColorTool } from "@/tools/client/color/core/spec";
import { GROUP_META, GROUP_OF, NAME_OF } from "@/tools/client/color/groups";
import type { Pair } from "./fields";

const KH_WORDS: readonly [RegExp, string][] = [
  [/\bColor\b/gi, "ពណ៌"],
  [/\bPicker\b/gi, "ឧបករណ៍ជ្រើសរើស"],
  [/\bGenerator\b/gi, "ឧបករណ៍បង្កើត"],
  [/\bConverter\b/gi, "ឧបករណ៍បម្លែង"],
  [/\bChecker\b/gi, "ឧបករណ៍ពិនិត្យ"],
  [/\bCalculator\b/gi, "ឧបករណ៍គណនា"],
  [/\bAnalyzer\b/gi, "ឧបករណ៍វិភាគ"],
  [/\bInspector\b/gi, "ឧបករណ៍ត្រួតពិនិត្យ"],
  [/\bExtractor\b/gi, "ឧបករណ៍ទាញយក"],
  [/\bSimulator\b/gi, "ឧបករណ៍ក្លែងធ្វើ"],
  [/\bExporter\b/gi, "ឧបករណ៍នាំចេញ"],
  [/\bImporter\b/gi, "ឧបករណ៍នាំចូល"],
  [/\bReference\b/gi, "ឯកសារយោង"],
  [/\bChart\b/gi, "តារាង"],
  [/\bPalette\b/gi, "ក្ដារលាយ"],
  [/\bGradient\b/gi, "ពណ៌ជម្រាល"],
  [/\bContrast\b/gi, "កម្រិតផ្ទុយ"],
  [/\bAccessibility\b/gi, "លទ្ធភាពប្រើប្រាស់"],
  [/\bTheme\b/gi, "ស្បែក"],
  [/\bImage\b/gi, "រូបភាព"],
  [/\bAdjuster\b/gi, "ឧបករណ៍កែសម្រួល"],
  [/\bMixer\b/gi, "ឧបករណ៍លាយ"],
  [/\bFinder\b/gi, "ឧបករណ៍ស្វែងរក"],
  [/\bVisualizer\b/gi, "ឧបករណ៍មើលរូបភាព"],
  [/\bComparison\b/gi, "ការប្រៀបធៀប"],
  [/\bValidator\b/gi, "ឧបករណ៍ផ្ទៀងផ្ទាត់"],
  [/\bFormatter\b/gi, "ឧបករណ៍រៀបចំទម្រង់"],
  [/\bParser\b/gi, "ឧបករណ៍បំបែក"],
  [/\bEditor\b/gi, "ឧបករណ៍កែសម្រួល"],
  [/\bSorter\b/gi, "ឧបករណ៍តម្រៀប"],
  [/\bReverser\b/gi, "ឧបករណ៍បញ្ច្រាស"],
  [/\bInverter\b/gi, "ឧបករណ៍ត្រឡប់"],
  [/\bFixer\b/gi, "ឧបករណ៍ជួសជុល"],
  [/\bReplacer\b/gi, "ឧបករណ៍ជំនួស"],
  [/\bTool\b/gi, "ឧបករណ៍"],
];

/** Produces a natural Khmer display title for a Color Tool while keeping technical format acronyms readable. */
export function khmerNameOf(name: string): string {
  let out = name;
  for (const [re, kh] of KH_WORDS) out = out.replace(re, kh);
  return out.replace(/\s+/g, " ").trim();
}

export interface ToolCopy {
  name: string;
  nameKh: string;
  overview: Pair;
  purpose: Pair;
  whenToUse: Pair;
  useCases: Pair;
  limitation: Pair;
}

export function buildToolCopy(slug: string, tool: ColorTool): ToolCopy {
  const name = NAME_OF[slug] ?? slug;
  const nameKh = khmerNameOf(name);
  const groupSlug = GROUP_OF[slug] ?? "color-pickers-and-generators";
  const group = GROUP_META[groupSlug];
  const optNames = tool.options.map((o) => o.name).join(", ") || "default parameters";
  const isFile = Boolean(tool.files);

  const statusEn =
    tool.status === "experimental"
      ? ` Experimental standard note: ${tool.statusNote ?? "subject to specification changes"}.`
      : tool.status === "approximate"
        ? ` Approximate note: ${tool.statusNote ?? "uses an sRGB approximation"}.`
        : " Exact client-side computation using CSS Color 4 / WCAG / CIE formulas.";

  const statusKh =
    tool.status === "experimental"
      ? ` កំណត់ចំណាំស្តង់ដារសាកល្បង៖ ${tool.statusNote ?? "អាចមានការផ្លាស់ប្តូរតាមស្តង់ដារ"}។`
      : tool.status === "approximate"
        ? ` កំណត់ចំណាំតម្លៃប្រហាក់ប្រហែល៖ ${tool.statusNote ?? "ប្រើការគណនាប្រហាក់ប្រហែល sRGB"}។`
        : " ការគណនាត្រឹមត្រូវក្នុងកម្មវិធីរុករកតាមស្តង់ដារ CSS Color 4 / WCAG / CIE។";

  const localEn = isFile
    ? " Files are decoded locally in your browser canvas/memory and are never uploaded."
    : " Runs 100% locally in your browser with interactive swatches and instant copy/download.";

  const localKh = isFile
    ? " ឯកសារត្រូវបានដំណើរការក្នុងកម្មវិធីរុករកតែប៉ុណ្ណោះ និងមិនត្រូវបានផ្ទុកឡើងម៉ាស៊ីនមេឡើយ។"
    : " ដំណើរការ 100% ក្នុងកម្មវិធីរុករកជាមួយបន្ទះពណ៌អន្តរកម្ម។";

  return {
    name,
    nameKh,
    overview: [
      `${name} (${group.name}) processes ${optNames} directly in the browser.${statusEn}${localEn}`,
      `${nameKh} (${group.nameKh}) ដំណើរការវាល (${optNames}) ដោយផ្ទាល់ក្នុងកម្មវិធីរុករក។${statusKh}${localKh}`,
    ],
    purpose: [
      `Use ${name} to compute reliable ${group.name.toLowerCase()} output from ${optNames} without external services.`,
      `ប្រើ ${nameKh} ដើម្បីគណនាលទ្ធផល ${group.nameKh} ពី (${optNames}) យ៉ាងរហ័ស និងត្រឹមត្រូវ។`,
    ],
    whenToUse: [
      `Choose ${name} when your workflow needs ${name.toLowerCase()} with configurable ${optNames} and verifiable browser-side results.`,
      `ជ្រើសរើស ${nameKh} នៅពេលការងាររបស់អ្នកត្រូវការ ${name} ជាមួយការកំណត់ (${optNames}) ក្នុងកម្មវិធីរុករក។`,
    ],
    useCases: [
      `Design systems, frontend stylesheets, accessibility audits and QA checks requiring ${name} (${slug}).`,
      `ប្រព័ន្ធរចនា កូដ CSS ការត្រួតពិនិត្យលទ្ធភាពប្រើប្រាស់ និងការផ្ទៀងផ្ទាត់ដែលត្រូវការ ${nameKh} (${slug})។`,
    ],
    limitation: [
      tool.statusNote
        ? `${name}: ${tool.statusNote}. Out-of-sRGB colours are gamut-mapped per CSS Color 4 when rendered as sRGB HEX/PNG.`
        : `${name}: Screen rendering is bounded by your display gamut (typically sRGB or Display P3); CSS Color 4 gamut mapping is applied for sRGB outputs.`,
      tool.statusNote
        ? `${nameKh}៖ ${tool.statusNote}។ ពណ៌ក្រៅដែន sRGB ត្រូវបានបម្លែងតាម CSS Color 4។`
        : `${nameKh}៖ ការបង្ហាញពណ៌អាស្រ័យលើដែនពណ៌អេក្រង់របស់អ្នក (sRGB ឬ Display P3)។`,
    ],
  };
}
