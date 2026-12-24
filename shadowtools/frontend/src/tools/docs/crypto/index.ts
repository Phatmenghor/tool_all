import type { DocExample, ToolDoc } from "../types";
import { pair, guidance } from "./guidance";
import catalog from "./catalog.json";
import captured from "./examples.json";

interface Option {
  name: string;
  type: string;
  required?: boolean;
  default?: unknown;
  min?: number;
  max?: number;
  options?: { value: string }[];
}

interface Entry {
  slug: string;
  name: string;
  nameKh: string;
  descEn: string;
  descKh: string;
  group: string;
  options: Option[];
  files?: { min: number; max: number };
  strength?: string;
}

interface Capture {
  input: unknown;
  output: string;
  variable: boolean;
}

const examples: Record<string, Capture[]> = captured;
const entries: Entry[] = catalog;
const privacy = pair(
  "Use public test values in examples. Keep passwords, private keys and recovery codes out of screenshots and copied reports.",
  "ប្រើតម្លៃសាកល្បងសាធារណៈក្នុងឧទាហរណ៍។ កុំដាក់ពាក្យសម្ងាត់ សោឯកជន និងកូដសង្គ្រោះក្នុងរូបថតអេក្រង់ ឬរបាយការណ៍ដែលបានចម្លង។",
);
const legacy = pair(
  "Use this construction only for education or compatibility with an existing system.",
  "ប្រើវិធីនេះតែសម្រាប់ការសិក្សា ឬភាពឆបគ្នាជាមួយប្រព័ន្ធដែលមានស្រាប់។",
);
const reference = {
  label: pair("NIST Computer Security Resource Center", "មជ្ឈមណ្ឌលធនធានសុវត្ថិភាពកុំព្យូទ័រ NIST"),
  url: "https://csrc.nist.gov/projects/cryptographic-standards-and-guidelines",
};

function guide(entry: Entry): ToolDoc {
  const { name, slug, options } = entry;
  const note = guidance[entry.group];
  const first = options
    .map((o) => o.name)
    .slice(0, 4)
    .join(", ");
  const usage = !first
    ? pair(`Run ${name} without configuring options.`, `ដំណើរការ ${entry.nameKh} ដោយមិនចាំបាច់កំណត់ជម្រើស។`)
    : pair(`Configure ${name} with ${first}.`, `កំណត់ ${entry.nameKh} ដោយប្រើ ${first}។`);
  const warnings = entry.strength && entry.strength !== "modern" ? [legacy] : [];
  if (slug === "certificate-chain-validator")
    warnings.push(
      pair(
        "Checks signatures and validity dates. Supply trusted roots separately. Revocation, hostname and policy checks require a PKI validator.",
        "ពិនិត្យហត្ថលេខា និងកាលបរិច្ឆេទសុពលភាព។ បញ្ចូលវិញ្ញាបនបត្រឫសដែលទុកចិត្តដោយឡែក។ ការពិនិត្យការដកហូត ឈ្មោះម៉ាស៊ីន និងគោលការណ៍ត្រូវការឧបករណ៍ PKI។",
      ),
    );
  if (entry.group === "file-and-message-encryption" && !slug.startsWith("pgp-"))
    warnings.push(
      pair(
        "The SHT1 envelope uses its own binary format. Save the envelope and password for a later decryption.",
        "កញ្ចប់ SHT1 ប្រើទម្រង់ប៊ីណារីផ្ទាល់ខ្លួន។ រក្សាកញ្ចប់ និងពាក្យសម្ងាត់សម្រាប់ឌិគ្រីបពេលក្រោយ។",
      ),
    );
  if (slug === "json-encryption-decryption")
    warnings.push(
      pair(
        "String-values-only mode preserves keys, numbers, booleans and structure.",
        "របៀបអ៊ិនគ្រីបតែតម្លៃអក្សររក្សាឈ្មោះវាល លេខ តម្លៃតក្ក និងរចនាសម្ព័ន្ធដើម។",
      ),
    );
  if (slug === "cryptographic-randomness-analyzer")
    warnings.push(pair("The sample statistics cannot certify a random generator.", "ស្ថិតិគំរូមិនអាចបញ្ជាក់គុណភាពឧបករណ៍បង្កើតតម្លៃចៃដន្យទេ។"));
  const sample = (index: number): DocExample[] => {
    const item = examples[slug]?.[index];
    if (!item) return [];
    return [
      {
        title: index ? pair("Second configuration", "ការកំណត់ទីពីរ") : pair("Test configuration", "ការកំណត់សាកល្បង"),
        language: "json",
        code: JSON.stringify(item.input, null, 2),
        output: item.output,
        description: item.variable
          ? pair("One recorded run. Generated values or timing can vary.", "លទ្ធផលមួយដែលបានកត់ត្រា។ តម្លៃដែលបង្កើត ឬពេលវេលាអាចប្រែប្រួល។")
          : pair("Use the sample bytes and options together.", "ប្រើបៃ និងជម្រើសក្នុងគំរូជាមួយគ្នា។"),
      },
    ];
  };
  let resultFields = "";
  const output = examples[slug]?.[0]?.output;
  if (output?.trimStart().startsWith("{")) {
    try {
      resultFields = Object.keys(JSON.parse(output)).slice(0, 6).join(", ");
    } catch {
      // Text output may begin with a brace without containing a JSON object.
    }
  }
  const purpose = resultFields
    ? pair(`Inspect the ${name} result, including ${resultFields}.`, `ពិនិត្យលទ្ធផលនៃ ${entry.nameKh} រួមទាំង ${resultFields}។`)
    : note;
  return {
    slug,
    overview: pair(entry.descEn, entry.descKh),
    purpose,
    whenToUse: pair(`Use ${name} when checking the configuration shown below.`, `ប្រើ ${entry.nameKh} នៅពេលពិនិត្យការកំណត់ដែលបង្ហាញខាងក្រោម។`),
    steps: [
      usage,
      ...(entry.files
        ? [pair(`Select ${entry.files.min}–${entry.files.max} file(s).`, `ជ្រើសឯកសារចំនួន ${entry.files.min}–${entry.files.max}។`)]
        : []),
      pair("Run the tool and inspect the result alongside your selected parameters.", "ដំណើរការឧបករណ៍ ហើយពិនិត្យលទ្ធផលជាមួយប៉ារ៉ាម៉ែត្រដែលបានជ្រើស។"),
    ],
    fields: !options.length
      ? [
          {
            name: "none",
            description: pair("This tool has no options. Run it to see the full table.", "ឧបករណ៍នេះគ្មានជម្រើសទេ។ ដំណើរការវា ដើម្បីមើលតារាងពេញ។"),
          },
        ]
      : options.map((o) => ({
          name: o.name,
          description: pair(
            `${o.required ? "Required" : "Configurable"} ${o.type} field for ${o.name}.`,
            `វាល ${o.type} សម្រាប់ ${o.name}${o.required ? " ដែលត្រូវបំពេញ" : " ដែលអាចកំណត់បាន"}។`,
          ),
          ...(o.default !== undefined ? { default: String(o.default) } : {}),
          allowed: o.options?.map((v) => v.value) ?? (o.min !== undefined && o.max !== undefined ? [`${o.min}–${o.max}`] : undefined),
        })),
    examples: { basic: sample(0), advanced: sample(1) },
    useCases: [purpose],
    bestPractices: [note],
    security: [privacy, ...warnings],
    errors: [
      {
        problem: pair("Input rejected", "ទិន្នន័យត្រូវបានបដិសេធ"),
        cause: pair("A required value, encoding or size is invalid.", "តម្លៃចាំបាច់ ទម្រង់កូដ ឬទំហំមិនត្រឹមត្រូវ។"),
        fix: pair(`Check ${first} against the field definitions.`, `ពិនិត្យ ${first} តាមសេចក្ដីពន្យល់របស់វាល។`),
      },
    ],
    compatibility: [{ name: "Browser", support: pair("Runs locally in the tool workspace.", "ដំណើរការក្នុងកម្មវិធីរុករកនៅកន្លែងធ្វើការរបស់ឧបករណ៍។") }],
    limitations: [...warnings, note],
    verify: [
      {
        label: pair("Run the example capture from the frontend directory", "ដំណើរការការផ្ទៀងផ្ទាត់គំរូក្នុងថត frontend"),
        command: `node scripts/capture-crypto-outputs.mjs ${slug}`,
        language: "bash",
      },
    ],
    links: [reference],
    related: entries
      .filter((x) => x.group === entry.group && x.slug !== slug)
      .slice(0, 3)
      .map((x) => x.slug),
  };
}

export const CRYPTO_DOCS = entries.map(guide);
