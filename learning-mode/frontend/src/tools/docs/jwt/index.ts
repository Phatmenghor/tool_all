import type { Family, JwtOption, JwtTool, Pair } from "@/tools/client/jwt/core/spec";
import type { DocField, DocText, ToolDoc } from "../types";
import outputs from "./expected-outputs.json";
import guides from "./guides.json";
import { FAMILY_TEMPLATES, LOCAL_ONLY, DECODE_VS_VERIFY } from "./templates";

type Guide = Omit<JwtTool, "run" | "options"> & {
  options: (JwtOption & { label: Pair; help: Pair | null })[];
  missingInput?: { field: string; messages: Pair };
};

const phrase = ([en, kh]: Pair): DocText => ({ en, kh });

const standards: Record<Family, string[]> = {
  decode: ["7519", "7515"],
  validate: ["7519", "8725"],
  algorithm: ["7518", "8037", "8812"],
  claims: ["7519"],
  lifecycle: ["6749", "7009"],
  jws: ["7515", "7797"],
  jwe: ["7516", "7518"],
  jwk: ["7517", "7638"],
  keys: ["7517", "7518", "8037"],
  oauth: ["6749", "7636", "9700"],
  security: ["8725", "7519"],
  codegen: ["8725", "6750"],
  testing: ["7519", "8725"],
  reference: ["7519", "8725"],
};

function fieldsFor(guide: Guide): DocField[] {
  return guide.options.map(({ name, label, help, required, default: initial, options, min, max }) => ({
    name,
    description: phrase([
      [label[0], help?.[0], required ? "Required." : undefined].filter(Boolean).join(". ").replaceAll("..", "."),
      [label[1], help?.[1], required ? "ត្រូវបំពេញ។" : undefined].filter(Boolean).join(" "),
    ]),
    ...(initial === undefined ? {} : { default: String(initial) }),
    ...(options ? { allowed: options.map(({ value }) => value) } : {}),
    ...(!options && min !== undefined && max !== undefined ? { allowed: [`${min}–${max}`] } : {}),
  }));
}

function makeDoc(slug: string, guide: Guide): ToolDoc {
  const exampleOutput = (outputs as Record<string, string[]>)[slug];
  const example = (i: 0 | 1) => ({
    title: i ? phrase(["Advanced example", "ឧទាហរណ៍កម្រិតខ្ពស់"]) : phrase(["Basic example", "ឧទាហរណ៍មូលដ្ឋាន"]),
    ...(guide.random
      ? { description: phrase(["Example from one run. Generated values can change.", "ឧទាហរណ៍ពីការដំណើរការម្តង។ តម្លៃដែលបង្កើតអាចប្រែប្រួល។"]) }
      : {}),
    code: JSON.stringify(guide.samples[i], null, 2),
    language: "json" as const,
    output: exampleOutput[i],
  });
  const required = guide.options.filter((option) => option.required);
  const sampleOptions = Object.keys(guide.samples[0]);
  const inputs = required.length ? required : guide.options.filter((option) => sampleOptions.includes(option.name));
  const labelList = (locale: 0 | 1) => inputs.map(({ label }) => label[locale]).join(", ");
  const steps = [
    inputs.length
      ? phrase([`Load the basic example and review the values for ${labelList(0)}.`, `ផ្ទុកឧទាហរណ៍មូលដ្ឋាន ហើយពិនិត្យតម្លៃសម្រាប់ ${labelList(1)}។`])
      : phrase(["Load the basic example with the default settings.", "ផ្ទុកឧទាហរណ៍មូលដ្ឋានដោយប្រើការកំណត់លំនាំដើម។"]),
    phrase(["Run the tool and compare the result with the example below.", "ដំណើរការឧបករណ៍ ហើយប្រៀបធៀបលទ្ធផលជាមួយឧទាហរណ៍ខាងក្រោម។"]),
  ];
  const family = FAMILY_TEMPLATES[guide.family];
  const rfcNumbers = standards[guide.family];
  const requiredLabel = required[0]?.label;
  const errors = requiredLabel
    ? [
        {
          problem: phrase(guide.missingInput?.messages ?? [`Missing ${requiredLabel[0]}`, `ខ្វះ ${requiredLabel[1]}`]),
          cause: phrase(["A required input is empty.", "ធាតុចូលដែលត្រូវការនៅទទេ។"]),
          fix: phrase([
            `Fill ${requiredLabel[0]} using the same format as the basic example.`,
            `បំពេញ ${requiredLabel[1]} តាមទម្រង់ឧទាហរណ៍មូលដ្ឋាន។`,
          ]),
        },
      ]
    : [
        {
          problem: phrase(["The example result differs from your run.", "លទ្ធផលរបស់អ្នកខុសពីឧទាហរណ៍។"]),
          cause: guide.random
            ? phrase(["This tool can produce new values at runtime.", "ឧបករណ៍នេះអាចបង្កើតតម្លៃថ្មីពេលដំណើរការ។"])
            : phrase(["The selected settings affect which result is shown.", "ការកំណត់ដែលបានជ្រើសប៉ះពាល់ដល់លទ្ធផលដែលបង្ហាញ។"]),
          fix: phrase([
            "Run the example using its listed settings and compare the result structure.",
            "ដំណើរការឧទាហរណ៍តាមការកំណត់របស់វា ហើយប្រៀបធៀបរចនាសម្ព័ន្ធលទ្ធផល។",
          ]),
        },
      ];

  return {
    slug,
    overview: phrase(guide.overview),
    purpose: phrase(guide.purpose),
    whenToUse: phrase(guide.whenToUse),
    steps,
    fields: fieldsFor(guide),
    examples: { basic: [example(0)], advanced: [example(1)] },
    useCases: [phrase(guide.useCase)],
    bestPractices: family.bestPractice,
    errors: [...errors, { problem: family.errorProblem, cause: family.errorCause, fix: family.errorFix }],
    security: [LOCAL_ONLY, DECODE_VS_VERIFY, ...family.security.slice(2)],
    compatibility: [{ name: rfcNumbers.map((n) => `RFC ${n}`).join(" · "), support: phrase(guide.limits ?? guide.purpose) }],
    verify: [
      {
        label: phrase(["Run this tool’s example regression tests from the frontend directory", "ដំណើរការតេស្តឧទាហរណ៍ពីថត frontend"]),
        command: `npx vitest run --maxWorkers=2 src/tools/client/jwt/__tests__/docs.test.ts -t '^JWT docs ${slug}$'`,
        language: "bash",
      },
    ],
    links: rfcNumbers.map((n) => ({ label: { en: `RFC ${n}`, kh: `ស្តង់ដារ RFC ${n}` }, url: `https://www.rfc-editor.org/rfc/rfc${n}` })),
    related: [guide.related && guide.related !== slug ? guide.related : slug === "jwt-validator" ? "jwt-decoder" : "jwt-validator"],
    ...(guide.limits ? { limitations: [phrase(guide.limits)] } : {}),
  };
}

export const JWT_DOCS: ToolDoc[] = Object.entries(guides as unknown as Record<string, Guide>).map(([slug, guide]) => makeDoc(slug, guide));
