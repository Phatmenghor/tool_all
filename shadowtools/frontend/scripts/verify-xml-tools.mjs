/* Runs real engines with a Node DOM and checks complete XML results with xmllint. */
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import xml from "../src/tools/client/xml/index.ts";
import json from "../src/tools/client/json/index.ts";
import fixtures from "../src/tools/docs/xml/samples.ts";
import docs from "../src/tools/docs/coverage.ts";
import output from "../src/tools/client/shared/report.ts";

const { window } = new JSDOM();
for (const name of ["DOMParser", "XMLSerializer", "XPathResult"]) globalThis[name] = window[name];
const { XML_ENGINES } = xml;
const { JSON_ENGINES } = json;
const { xmlSamples } = fixtures;
const { FileOut, TextOut } = output;

let passed = 0;
let linted = 0;
const errors = [];

for (const [slug, fixture] of Object.entries(xmlSamples)) {
  try {
    const engine = XML_ENGINES[slug] ?? JSON_ENGINES[slug];
    assert.ok(engine, "engine registration is missing");
    const value = await engine({ text: fixture.source, options: { input: fixture.source, ...fixture.options } });
    const actual = value instanceof FileOut ? value.filename : value instanceof TextOut ? value.text : JSON.stringify(value, null, 2);
    assert.ok(actual.includes(fixture.expected), `expected ${JSON.stringify(fixture.expected)} in ${actual.slice(0, 300)}`);
    if (fixture.xmlOutput) {
      const result = spawnSync("xmllint", ["--nonet", "--noout", "-"], { input: actual, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr || result.error?.message);
      linted++;
    }
    passed++;
  } catch (error) {
    errors.push(`${slug}: ${error.message}`);
  }
}

const manifest = JSON.parse(readFileSync(new URL("../../../docs/xml-tools-manifest.json", import.meta.url), "utf8"));
const missing = manifest.tools.map(({ slug }) => slug).filter((slug) => !Object.hasOwn(xmlSamples, slug));
const untested = Object.keys(XML_ENGINES).filter((slug) => !Object.hasOwn(xmlSamples, slug));
if (untested.length) errors.push(`Unverified XML engines: ${untested.join(", ")}`);
if (process.argv.includes("--full")) {
  if (missing.length) errors.push(`Manifest tools without verified examples: ${missing.join(", ")}`);
  const coverage = docs.docCoverage(manifest.tools.map(({ slug }) => slug));
  if (!coverage.ok) errors.push(`Incomplete bilingual documentation: ${JSON.stringify(coverage)}`);
}
for (const error of errors) process.stderr.write(error + "\n");
process.stdout.write(
  `${passed}/${Object.keys(xmlSamples).length} engine samples passed; ${linted} outputs passed xmllint; ${missing.length} manifest entries have no sample.\n`,
);
process.exitCode = Number(errors.length > 0);
