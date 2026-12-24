/* Assembles individually authored English and Khmer YAML guides with engine-verified examples. */
import type { YamlOption } from "@/tools/client/yaml/tools/spec";
import enCore from "@/i18n/messages/parts/yaml-core.en.json";
import khCore from "@/i18n/messages/parts/yaml-core.kh.json";
import enConv from "@/i18n/messages/parts/yaml-conversion.en.json";
import khConv from "@/i18n/messages/parts/yaml-conversion.kh.json";
import enPlatform from "@/i18n/messages/parts/yaml-platform.en.json";
import khPlatform from "@/i18n/messages/parts/yaml-platform.kh.json";
import enTools from "@/i18n/messages/parts/yaml-tools.en.json";
import khTools from "@/i18n/messages/parts/yaml-tools.kh.json";
import type { DocCodeLanguage, DocExample, DocField, DocText, ToolDoc } from "../types";
import { both, yamlCopy, yamlField } from "./content";
import snapshot from "./examples.json";
import type { YamlGuide } from "./guide";
import { analysis } from "./guides/analyze";
import { application } from "./guides/application";
import { ci } from "./guides/ci";
import { containers } from "./guides/containers";
import { conversions } from "./guides/convert";
import { editing } from "./guides/edit";
import { generation } from "./guides/generate";
import { models } from "./guides/models";
import { processing } from "./guides/process";
import { queries } from "./guides/query";
import { reference } from "./guides/reference";
import { security } from "./guides/security";
import { toolNote } from "./notes";
import { YAML_PROFILE_DOCS } from "./profiles";
import { advancedYamlSamples, yamlSamples, type YamlSample } from "./samples";
import { legacyYaml, yamlStandard, yamlStandardFor } from "./standards";

type SnapshotOption = Omit<YamlOption, "type"> & { type: string };
type ExampleRecord = { options: readonly SnapshotOption[]; files?: { accept: string[] }; examples: string[] };
const recorded: Record<string, ExampleRecord> = snapshot;

export const yamlGuides: Record<string, YamlGuide> = {
  ...editing,
  ...analysis,
  ...conversions,
  ...models,
  ...queries,
  ...generation,
  ...processing,
  ...security,
  ...containers,
  ...ci,
  ...application,
  ...reference,
};

const coreEn: Record<string, string> = { ...enTools.yamlTools.core, ...enCore.yamlTools.core };
const coreKh: Record<string, string> = { ...khTools.yamlTools.core, ...khCore.yamlTools.core };
const convEn: Record<string, string> = enConv.yamlTools.conversion;
const convKh: Record<string, string> = khConv.yamlTools.conversion;
const platformEn: Record<string, string> = enPlatform.yamlTools.platform;
const platformKh: Record<string, string> = khPlatform.yamlTools.platform;

const errorMessages: Record<string, DocText> = {
  ...Object.fromEntries(Object.keys(coreEn).map((key) => [`core:${key}`, both(coreEn[key], coreKh[key])])),
  ...Object.fromEntries(Object.keys(convEn).map((key) => [`conversion:${key}`, both(convEn[key], convKh[key])])),
  ...Object.fromEntries(Object.keys(platformEn).map((key) => [`platform:${key}`, both(platformEn[key], platformKh[key])])),
  noResults: both("The search returned an empty matches list.", "ការស្វែងរកផ្ដល់បញ្ជី matches ទទេ។"),
};

function fieldDoc(option: SnapshotOption): DocField {
  const allowed = option.values
    ? [...option.values]
    : option.type === "boolean"
      ? ["true", "false"]
      : option.min !== undefined && option.max !== undefined
        ? [`${option.min}–${option.max}`]
        : undefined;
  return {
    name: option.name,
    description: yamlField(option),
    default: option.default === undefined ? undefined : String(option.default),
    allowed,
  };
}

function exampleLanguage(slug: string): DocCodeLanguage {
  if (slug === "json-to-yaml" || slug === "yaml-sample-data-generator") return "json";
  if (slug === "xml-to-yaml") return "html";
  if (slug === "csv-to-yaml") return "csv";
  if (/^(env|properties|ini|toml)-to-yaml$|^yaml-escape$/.test(slug)) return "text";
  return "yaml";
}

function example(slug: string, fixture: YamlSample, index: number): DocExample[] {
  const title = index === 0 ? both("Basic example", "ឧទាហរណ៍មូលដ្ឋាន") : both("Advanced example", "ឧទាហរណ៍កម្រិតខ្ពស់");
  const source = fixture.workbook ? JSON.stringify(fixture.workbook, null, 2) : fixture.source;
  const settings = JSON.stringify(fixture.options ?? {}, null, 2);
  const description = fixture.workbook
    ? both(
        "Create a workbook with these worksheet names and cells, or click Try sample in the workspace to load it directly.",
        "បង្កើតសៀវភៅបញ្ជីដោយប្រើឈ្មោះសន្លឹក និងតម្លៃក្រឡាទាំងនេះ ឬចុចសាកល្បងគំរូក្នុងផ្ទៃការងារដើម្បីផ្ទុកផ្ទាល់។",
      )
    : !source
      ? both("Use these settings and leave other fields at their defaults.", "ប្រើការកំណត់ទាំងនេះ ហើយទុកវាលផ្សេងទៀតតាមលំនាំដើម។")
      : undefined;
  const primary: DocExample = {
    title,
    description,
    code: source || settings,
    language: !source || fixture.workbook ? "json" : exampleLanguage(slug),
    output: recorded[slug].examples[index],
  };
  return source && fixture.options ? [primary, { title: both("Options", "ជម្រើស"), code: settings, language: "json" }] : [primary];
}

const versionSupport = both(
  "YAML 1.2 uses core resolution by default where the version is selectable. Use YAML 1.1 when interoperating with a legacy consumer and review boolean, octal and timestamp values.",
  "YAML 1.2 ប្រើការបកស្រាយ core តាមលំនាំដើមនៅកន្លែងដែលអាចជ្រើសកំណែបាន។ ប្រើ YAML 1.1 សម្រាប់កម្មវិធីទទួលជំនាន់ចាស់ ហើយពិនិត្យតម្លៃ boolean គោល ៨ និង timestamp។",
);
const entries = Object.entries(yamlCopy);

function relatedTools(slug: string, group: string, primary: string) {
  const peers = entries.filter(([peer, data]) => peer !== slug && data.group === group).map(([peer]) => peer);
  const equivalents = ["yaml-to-xml", "xml-to-yaml", "json-to-yaml", "yaml-to-json"];
  return [...new Set([primary, ...(equivalents.includes(slug) ? equivalents.filter((peer) => peer !== slug) : []), ...peers])]
    .filter((peer) => peer !== slug)
    .slice(0, 3);
}

export const YAML_DOCS: ToolDoc[] = entries.map(([slug, { group }]) => {
  const authored = yamlGuides[slug];
  if (!authored) throw new Error(`Missing authored YAML guide: ${slug}`);
  const [overview, purpose, when, step, useCase, practice, securityNote, related, errorKey, cause, fix] = authored;
  const problem = errorMessages[errorKey];
  if (!problem) throw new Error(`Unknown YAML error key "${errorKey}" in guide for ${slug}`);
  const profile = YAML_PROFILE_DOCS[slug];
  const specific = toolNote(slug, group);
  const spec = recorded[slug];
  const options = spec.options.map(fieldDoc);
  const standard = yamlStandardFor(slug);
  const files = spec.files
    ? [
        {
          name: "workbook",
          description: both(
            "An Excel workbook (.xlsx) containing the cells for the selected worksheet.",
            "សៀវភៅបញ្ជី Excel (.xlsx) ដែលមានក្រឡាសម្រាប់សន្លឹកការងារដែលបានជ្រើស។",
          ),
          allowed: spec.files.accept,
        },
      ]
    : [];
  const resolution = spec.options.find(({ name }) => name === "version");
  const limitation = profile?.unsupported ?? specific;
  return {
    slug,
    overview: both(...overview),
    purpose: both(...purpose),
    whenToUse: both(...when),
    steps: [both(...step)],
    fields: [...options, ...files],
    examples: {
      basic: example(slug, yamlSamples[slug], 0),
      advanced: example(slug, advancedYamlSamples[slug], 1),
    },
    useCases: [both(...useCase)],
    bestPractices: [both(...practice)],
    errors: [
      {
        problem,
        cause: both(...cause),
        fix: both(...fix),
      },
    ],
    security: [both(...securityNote)],
    compatibility: [
      {
        name: "YAML 1.1 / 1.2",
        support:
          resolution?.default === "1.1"
            ? both(
                "Defaults to legacy YAML 1.1 for compatibility with the existing converter. Select 1.2 for core resolution.",
                "ប្រើ YAML 1.1 តាមលំនាំដើមដើម្បីរក្សាភាពត្រូវគ្នាជាមួយកម្មវិធីបម្លែងដែលមានស្រាប់។ ជ្រើស 1.2 សម្រាប់ការបកស្រាយ core។",
              )
            : versionSupport,
      },
      ...(standard || profile
        ? [
            {
              name: standard ? standard[1].label.en : "Browser profile",
              support: profile?.supported ?? both(...purpose),
              ...(profile ? { note: profile.unsupported } : {}),
            },
          ]
        : []),
    ],
    verify: [
      {
        label: both("Replay both documented examples", "ដំណើរការឧទាហរណ៍ដែលបានកត់ត្រាទាំងពីរម្ដងទៀត"),
        command: `scripts/verify-yaml-tools.sh --tool ${slug}`,
        language: "bash",
      },
      ...(standard?.[2]
        ? [
            {
              label: both("Check a saved file with its platform CLI", "ពិនិត្យឯកសារដែលបានរក្សាទុកដោយប្រើ CLI របស់វេទិកា"),
              command: standard[2],
              language: "bash" as const,
            },
          ]
        : []),
    ],
    links: [yamlStandard, legacyYaml, ...(standard ? [standard[1]] : [])],
    related: relatedTools(slug, group, related),
    ...(limitation ? { limitations: [limitation] } : {}),
  };
});
