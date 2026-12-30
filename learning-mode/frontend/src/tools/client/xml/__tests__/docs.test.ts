/* Keeps shipped XML option fields, translated copy and documentation in sync. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { docCoverage } from "@/tools/docs/coverage";
import { getRegisteredDoc } from "@/tools/docs/registry";
import en from "@/i18n/messages/parts/xml-tools.en.json";
import kh from "@/i18n/messages/parts/xml-tools.kh.json";
import { XML_ENGINES, XML_TOOLS } from "..";
import { XML_DOCS, xmlGuides } from "@/tools/docs/xml";
import { advancedXmlSample, xmlSamples } from "@/tools/docs/xml/samples";
import { JSON_ENGINES } from "../../json";
import { sampleInput } from "./sample-input";
import { documentedOutput } from "./documented-output";

it("has bilingual field documentation for every shipped XML engine and both linked converters", () => {
  const manifest = JSON.parse(readFileSync("../../docs/xml-tools-manifest.json", "utf8")) as {
    tools: { slug: string }[];
    reusedExisting: string[];
  };
  const slugs = manifest.tools.map(({ slug }) => slug);
  expect(slugs).toHaveLength(106);
  expect(Object.keys(XML_TOOLS).sort()).toEqual(slugs.filter((slug) => !manifest.reusedExisting.includes(slug)).sort());
  expect(docCoverage(slugs)).toMatchObject({ ok: true });
  for (const [slug, spec] of Object.entries(XML_TOOLS)) {
    expect(
      getRegisteredDoc(slug)?.fields.map((field) => field.name),
      slug,
    ).toEqual(spec.options.map((option) => option.name));
  }
});

it("has Khmer translations for every XML diagnostic", () => {
  expect(Object.keys(kh.xmlTools.errors)).toEqual(Object.keys(en.xmlTools.errors));
  for (const translation of Object.values(kh.xmlTools.errors)) expect(translation).toMatch(/[\u1780-\u17ff]/);
});

describe("authored XML guides", () => {
  it("covers every entry with distinct substantive core sections", () => {
    expect(Object.keys(xmlGuides).sort()).toEqual(XML_DOCS.map((doc) => doc.slug).sort());
    for (const locale of ["en", "kh"] as const) {
      for (const section of ["overview", "purpose", "whenToUse", "steps", "useCases", "bestPractices", "security"] as const) {
        const values = XML_DOCS.map((doc) => {
          const entries = doc[section];
          return (Array.isArray(entries) ? entries.map((entry) => entry[locale]).join(" ") : entries[locale]).trim();
        });
        expect(new Set(values).size, `${section} ${locale}`).toBe(XML_DOCS.length);
        for (const value of values) expect(value.length, value).toBeGreaterThanOrEqual(24);
        if (locale !== "en" || !["overview", "whenToUse", "steps"].includes(section)) continue;
        const words = values.map((value) => new Set(value.toLowerCase().match(/[a-z]{3,}/g)));
        for (const [i, a] of words.entries()) {
          for (let j = 0; j < i; j++) {
            const b = words[j];
            const common = [...a].filter((term) => b.has(term)).length;
            expect(common / new Set([...a, ...b]).size, `${section}: ${XML_DOCS[i].slug} and ${XML_DOCS[j].slug}`).toBeLessThan(0.9);
          }
        }
      }
    }
    const pairs = XML_DOCS.map(({ examples }) =>
      JSON.stringify([examples.basic, examples.advanced].map((set) => set.map((item) => [item.code, item.output]))),
    );
    expect(new Set(pairs).size).toBe(XML_DOCS.length);
  });

  it("matches linked converter fields to their original option definitions", () => {
    const migration = readFileSync("../backend/src/main/resources/db/migration/V51__catalog_data.sql", "utf8");
    for (const slug of ["xml-to-json", "json-to-xml"]) {
      const row = migration.split("\n").find((line) => line.includes(`'${slug}'`) && line.includes('{"files"'));
      const data = JSON.parse(row!.match(/'({"files"[^']*})', NULL/)![1]) as {
        options: { name: string; default?: string | boolean; options?: { value: string }[] }[];
      };
      expect(getRegisteredDoc(slug)?.fields.map(({ name, default: value, allowed }) => ({ name, value, allowed }))).toEqual(
        data.options.map((option) => ({
          name: option.name,
          value: option.default === undefined ? undefined : String(option.default),
          allowed: option.options?.map(({ value }) => value) ?? (typeof option.default === "boolean" ? ["true", "false"] : undefined),
        })),
      );
    }
  });

  it.each(XML_DOCS)("$slug reproduces the documented outputs of both examples", async (doc) => {
    const slug = doc.slug;
    const run = XML_ENGINES[slug] ?? JSON_ENGINES[slug];
    const basic = xmlSamples[slug];
    for (const [fixture, examples] of [
      [basic, doc.examples.basic],
      [advancedXmlSample(slug), doc.examples.advanced],
    ] as const) {
      const input = await sampleInput(slug, fixture);
      expect(await documentedOutput(slug, await run(input), input)).toBe(examples[0].output);
      if (slug !== "excel-to-xml") expect(examples[0].code).toBe(fixture.source);
      if (fixture.options) expect(JSON.parse(examples[1].code)).toEqual(fixture.options);
    }
  });
});
