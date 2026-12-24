/* Verifies individually authored bilingual guides, i18n parity, option specs and all 292 engine outputs. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import enCore from "@/i18n/messages/parts/yaml-core.en.json";
import khCore from "@/i18n/messages/parts/yaml-core.kh.json";
import enConv from "@/i18n/messages/parts/yaml-conversion.en.json";
import khConv from "@/i18n/messages/parts/yaml-conversion.kh.json";
import enPlatform from "@/i18n/messages/parts/yaml-platform.en.json";
import khPlatform from "@/i18n/messages/parts/yaml-platform.kh.json";
import enTools from "@/i18n/messages/parts/yaml-tools.en.json";
import khTools from "@/i18n/messages/parts/yaml-tools.kh.json";
import { docCoverage } from "@/tools/docs/coverage";
import { getRegisteredDoc } from "@/tools/docs/registry";
import { YAML_DOCS, yamlGuides } from "@/tools/docs/yaml";
import { yamlCopy, yamlField } from "@/tools/docs/yaml/content";
import { yamlExampleOutput } from "@/tools/docs/yaml/example-output";
import snapshot from "@/tools/docs/yaml/examples.json";
import { yamlSampleInput } from "@/tools/docs/yaml/sample-input";
import { advancedYamlSamples, yamlSamples } from "@/tools/docs/yaml/samples";
import { YAML_TOOLS } from "..";
import { referenceEntries, referenceTools } from "../reference";

const manifest = JSON.parse(readFileSync("../../docs/yaml-tools-manifest.json", "utf8")) as {
  tools: { slug: string; name: string; groupSlug: string }[];
};

it("ships complete bilingual guides and matching engine metadata for all 146 entries", () => {
  const slugs = manifest.tools.map(({ slug }) => slug);
  const slugSet = new Set(slugs);
  expect(slugs).toHaveLength(146);
  expect(docCoverage(slugs)).toEqual({ missing: [], incomplete: {}, ok: true });
  expect(Object.keys(YAML_TOOLS).sort()).toEqual([...slugs].sort());
  expect(Object.keys(yamlGuides).sort()).toEqual([...slugs].sort());
  expect(Object.keys(yamlSamples).sort()).toEqual([...slugs].sort());
  expect(Object.keys(advancedYamlSamples).sort()).toEqual([...slugs].sort());
  expect(YAML_DOCS.map(({ slug }) => slug)).toEqual(slugs);
  for (const { slug, name, groupSlug } of manifest.tools) {
    const doc = getRegisteredDoc(slug)!;
    const spec = YAML_TOOLS[slug];
    expect(yamlCopy[slug]).toMatchObject({ name: { en: name }, group: groupSlug });
    expect(yamlCopy[slug].name.kh).toMatch(/[\u1780-\u17ff]/);
    expect(doc.overview.kh).toMatch(/[\u1780-\u17ff]/);
    expect(doc.errors.length, slug).toBeGreaterThanOrEqual(1);
    expect(doc.errors[0].problem.en.length, slug).toBeGreaterThanOrEqual(10);
    expect(doc.errors[0].problem.kh, slug).toMatch(/[\u1780-\u17ff]/);
    for (const rel of doc.related) {
      expect(slugSet.has(rel), `${slug} -> ${rel}`).toBe(true);
      expect(rel).not.toBe(slug);
    }
    expect(
      doc.fields.map(({ name }) => name),
      slug,
    ).toEqual([...spec.options.map(({ name }) => name), ...(spec.files ? ["workbook"] : [])]);
    expect(snapshot[slug as keyof typeof snapshot].options, slug).toEqual(spec.options);
    for (const option of spec.options) expect(yamlField(option).kh, option.name).toMatch(/[\u1780-\u17ff]/);
  }
});

it("authors distinct, substantive per-tool EN and KH core sections across all 146 tools", () => {
  for (const locale of ["en", "kh"] as const) {
    for (const section of ["overview", "purpose", "whenToUse", "steps", "useCases", "bestPractices", "security"] as const) {
      const values = YAML_DOCS.map((doc) => {
        const entries = doc[section];
        return (Array.isArray(entries) ? entries.map((entry) => entry[locale]).join(" ") : entries[locale]).trim();
      });
      expect(new Set(values).size, `${section} ${locale}`).toBe(YAML_DOCS.length);
      for (const [idx, value] of values.entries()) {
        expect(value.length, `${YAML_DOCS[idx].slug} ${section} ${locale}`).toBeGreaterThanOrEqual(24);
        if (locale === "kh") expect(value, `${YAML_DOCS[idx].slug} ${section}`).toMatch(/[\u1780-\u17ff]/);
      }
      if (locale !== "en" || !["overview", "whenToUse", "steps"].includes(section)) continue;
      const words = values.map((value) => new Set(value.toLowerCase().match(/[a-z]{3,}/g)));
      for (const [i, a] of words.entries()) {
        for (let j = 0; j < i; j++) {
          const b = words[j];
          const common = [...a].filter((term) => b.has(term)).length;
          expect(common / new Set([...a, ...b]).size, `${section}: ${YAML_DOCS[i].slug} vs ${YAML_DOCS[j].slug}`).toBeLessThan(0.9);
        }
      }
    }
  }
  const pairs = YAML_DOCS.map(({ examples }) =>
    JSON.stringify([examples.basic, examples.advanced].map((set) => set.map((item) => [item.code, item.output]))),
  );
  expect(new Set(pairs).size).toBe(YAML_DOCS.length);
});

it("translates every YAML workspace, conversion, platform and diagnostic key with matching variables", () => {
  const bundles: [string, Record<string, string>, Record<string, string>][] = [
    ["yaml-tools.fields", enTools.yamlTools.fields, khTools.yamlTools.fields],
    ["yaml-tools.core", enTools.yamlTools.core, khTools.yamlTools.core],
    ["yaml-tools.ui", enTools.yamlTools.ui, khTools.yamlTools.ui],
    ["yaml-core.core", enCore.yamlTools.core, khCore.yamlTools.core],
    ["yaml-core.workspace", enCore.yamlTools.workspace, khCore.yamlTools.workspace],
    ["yaml-core.profile", enCore.yamlTools.profile, khCore.yamlTools.profile],
    ["yaml-conversion", enConv.yamlTools.conversion, khConv.yamlTools.conversion],
    ["yaml-platform", enPlatform.yamlTools.platform, khPlatform.yamlTools.platform],
  ];
  for (const [label, base, translated] of bundles) {
    expect(Object.keys(translated), label).toEqual(Object.keys(base));
    for (const [key, value] of Object.entries(base)) {
      const localized = translated[key];
      expect(localized, `${label}.${key}`).toMatch(/[\u1780-\u17ff]/);
      expect(value, `${label}.${key} single brace`).not.toMatch(/(?<!\{)\{[a-zA-Z]\w*\}(?!\})/);
      expect(localized, `${label}.${key} single brace`).not.toMatch(/(?<!\{)\{[a-zA-Z]\w*\}(?!\})/);
      expect(localized.match(/\{\{\w+\}\}/g)?.sort(), `${label}.${key}`).toEqual(value.match(/\{\{\w+\}\}/g)?.sort());
    }
  }
});

it.each(YAML_DOCS)("$slug reproduces both documented outputs", async (doc) => {
  for (const [fixture, examples] of [
    [yamlSamples[doc.slug], doc.examples.basic],
    [advancedYamlSamples[doc.slug], doc.examples.advanced],
  ] as const) {
    const actual = await YAML_TOOLS[doc.slug].run(await yamlSampleInput(fixture));
    expect(await yamlExampleOutput(actual)).toBe(examples[0].output);
  }
});

describe("offline YAML references", () => {
  it.each(Object.entries(referenceEntries))("searches English and Khmer text in %s", async (slug, entries) => {
    const [term, english, khmer, example] = entries[0];
    const search = async (query: string) => referenceTools[slug].run({ text: "", options: { search: query } });
    const before = document.documentElement.lang;
    try {
      document.documentElement.lang = "en";
      expect(await search(term)).toMatchObject({ matches: expect.arrayContaining([{ term, description: english, example }]) });
      document.documentElement.lang = "km";
      expect(await search(khmer)).toMatchObject({ matches: [{ term, description: khmer, example }] });
      expect(await search("unmatchable_fixture_0175")).toEqual({ matches: [] });
    } finally {
      document.documentElement.lang = before;
    }
  });
});
