/* Registry: merges every group's tool bodies, fills the bilingual texts from the group templates, and exposes DG_TOOLS and the engines. */
import type { ReportEngine } from "../../shared/report";
import { khmerName } from "../core/kh-glossary";
import { DG_GROUPS, DG_SLUGS, GROUP_OF, REUSED_EXISTING } from "../groups";
import { toEngine, type DgTool, type Pair } from "../core/spec";
import { GROUP_TEXT } from "../core/texts";
import type { Body } from "./build";
import { appTools } from "./apps";
import { commerceTools } from "./commerce";
import { contactTools } from "./contact";
import { customTools } from "./custom";
import { databaseTools } from "./database";
import { datetimeTools } from "./datetime";
import { entertainmentTools } from "./entertainment";
import { financeTools } from "./finance";
import { geoTools } from "./geo";
import { learningTools } from "./learning";
import { logTools } from "./logs";
import { mediaTools } from "./media";
import { personalTools } from "./personal";
import { programmingTools } from "./programming";
import { randomTools } from "./random";
import { statTools } from "./stats";
import { structuredTools } from "./structured";
import { testingTools } from "./testing";
import { textTools } from "./text";

const BODIES: Record<string, Body> = {
  ...randomTools,
  ...personalTools,
  ...contactTools,
  ...textTools,
  ...datetimeTools,
  ...structuredTools,
  ...databaseTools,
  ...commerceTools,
  ...financeTools,
  ...entertainmentTools,
  ...geoTools,
  ...appTools,
  ...logTools,
  ...statTools,
  ...mediaTools,
  ...testingTools,
  ...customTools,
  ...programmingTools,
  ...learningTools,
};

/** Names overriding the glossary composition where word-by-word order reads badly. */
export const KH_NAME_OVERRIDES: Record<string, string> = {};

const NAMES = new Map(DG_GROUPS.flatMap((g) => g.tools));
const lower = (s: string) => (s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s);

export const khNameOf = (slug: string): string => KH_NAME_OVERRIDES[slug] ?? khmerName(NAMES.get(slug) ?? slug);

const KNOWN = new Set<string>([...DG_SLUGS, ...REUSED_EXISTING]);

const GROUP_TOOLS: Record<string, string[]> = Object.fromEntries(DG_GROUPS.map((g) => [g.slug, g.tools.map(([s]) => s)]));

function complete(slug: string, b: Body): DgTool {
  const name = NAMES.get(slug) ?? slug;
  const nameKh = khNameOf(slug);
  const g = GROUP_TEXT[GROUP_OF[slug]];
  const whatEn = b.what?.[0] ?? lower(name.replace(/ Generator$/, ""));
  const whatKh = b.what?.[1] ?? nameKh.replace(/^ឧបករណ៍បង្កើត/, "");
  const overview: Pair = b.overview ?? [
    `${name} creates ${whatEn} as synthetic test data in your browser. Choose a count and a seed to repeat the exact output, then copy or download it in the format you need.`,
    `${nameKh} បង្កើត ${whatKh} ជាទិន្នន័យសាកល្បងសំយោគក្នុងកម្មវិធីរុករក។ ជ្រើសរើសចំនួន និងគ្រាប់ពូជ ដើម្បីបានលទ្ធផលដដែលម្តងទៀត រួចចម្លង ឬទាញយកក្នុងទម្រង់ដែលអ្នកត្រូវការ។`,
  ];
  const { what: _what, ...rest } = b;
  void _what;
  let related = b.related.filter((r) => r !== slug && KNOWN.has(r));
  if (related.length === 0) {
    const peers = (GROUP_TOOLS[GROUP_OF[slug]] ?? []).filter((r) => r !== slug && KNOWN.has(r));
    related = peers.slice(0, 3);
  }
  return {
    ...rest,
    nameKh,
    overview,
    use: b.use ?? g.use,
    limit: b.limit ?? g.limit,
    synthetic: b.synthetic ?? g.synthetic,
    related,
    refs: b.refs.length ? b.refs : ["faker"],
  };
}

export const DG_TOOLS: Record<string, DgTool> = Object.fromEntries(Object.entries(BODIES).map(([slug, b]) => [slug, complete(slug, b)]));

export const DG_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(DG_TOOLS).map(([slug, t]) => [slug, toEngine(t)]),
);
