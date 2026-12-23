/* Keeps shipped XML option fields, translated copy and documentation in sync. */
import { expect, it } from "vitest";
import { docCoverage } from "@/tools/docs/coverage";
import { getRegisteredDoc } from "@/tools/docs/registry";
import en from "@/i18n/messages/parts/xml-tools.en.json";
import kh from "@/i18n/messages/parts/xml-tools.kh.json";
import { XML_TOOLS } from "..";

it("has bilingual field documentation for every shipped XML engine and both linked converters", () => {
  expect(docCoverage([...Object.keys(XML_TOOLS), "xml-to-json", "json-to-xml"])).toMatchObject({ ok: true });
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
