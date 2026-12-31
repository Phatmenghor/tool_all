import { afterEach, expect, it, vi } from "vitest";
import { XML_ENGINES } from "..";

const KH = /[\u1780-\u17ff]/;
const message = async (slug: string, text: string, options: Record<string, unknown> = {}): Promise<string> => {
  try {
    await XML_ENGINES[slug]({ text, options: { source: text, ...options } } as never);
  } catch (error) {
    return (error as Error).message;
  }
  return "";
};
const km = () => vi.stubGlobal("document", { documentElement: { lang: "km" } });

afterEach(() => vi.unstubAllGlobals());

it("names unsupported constructs in Khmer and keeps tags and tokens as written", async () => {
  km();
  const dtd = await message("xml-sample-generator-from-dtd", "<a/>");
  expect(dtd).toContain("ការប្រកាស DTD");
  expect(dtd).not.toContain("DTD declaration");
  const xsd = await message(
    "xml-sample-generator-from-xsd",
    '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="a" type="xs:foo"/></xs:schema>',
  );
  expect(xsd).toMatch(KH);
  expect(xsd).not.toContain("type xs");
  expect(xsd).toContain("ប្រភេទ xs:foo");
  const xslt = await message(
    "xslt-validator",
    '<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="2.0"><xsl:template match="/"/></xsl:stylesheet>',
  );
  expect(xslt).toContain("កំណែ XSLT 2.0");
  expect(xslt).not.toContain("XSLT version");
});

it("translates required-field labels and the TOML parser message in Khmer", async () => {
  km();
  expect(await message("xml-encryption", "<a/>")).not.toMatch(/Encryption key/);
  expect(await message("xml-dtd-validator", "<a/>")).not.toMatch(/Dtd/);
  expect(await message("xslt-transformer", "<a/>")).not.toMatch(/Stylesheet'/);
  const toml = await message("toml-to-xml", "a b = ");
  expect(toml).toContain("ឯកសារ TOML មិនត្រឹមត្រូវ");
  expect(toml).not.toContain("Invalid TOML document");
});

it("leaves English messages unchanged", async () => {
  expect(await message("xml-sample-generator-from-dtd", "<a/>")).toContain("DTD declaration");
  expect(await message("xml-encryption", "<a/>")).toContain("Encryption key");
  expect(await message("toml-to-xml", "a b = ")).toContain("Invalid TOML document");
});
