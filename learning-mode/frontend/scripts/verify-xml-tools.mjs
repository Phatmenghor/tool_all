/* Runs real engines with a Node DOM and checks complete XML results with xmllint. */
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import xml from "../src/tools/client/xml/index.ts";
import json from "../src/tools/client/json/index.ts";
import fixtures from "../src/tools/docs/xml/samples.ts";
import docs from "../src/tools/docs/coverage.ts";
import sample from "../src/tools/client/xml/__tests__/sample-input.ts";
import documented from "../src/tools/client/xml/__tests__/documented-output.ts";
import output from "../src/tools/client/shared/report.ts";
import { verifyXmlDocker } from "./verify-xml-docker.mjs";

const { window } = new JSDOM();
for (const name of ["document", "DOMParser", "XMLSerializer", "XPathResult"]) globalThis[name] = window[name];
const { XML_ENGINES } = xml;
const { JSON_ENGINES } = json;
const { advancedXmlSample, xmlSamples } = fixtures;
const { FileOut, TextOut } = output;
const expectations = JSON.parse(readFileSync(new URL("../src/tools/docs/xml/expected-outputs.json", import.meta.url), "utf8"));
const toolIndex = process.argv.indexOf("--tool");
const requestedTool = toolIndex === -1 ? null : process.argv[toolIndex + 1];
const native = process.argv.includes("--native");
const docker = process.argv.includes("--docker");
if (toolIndex !== -1 && (!requestedTool || !Object.hasOwn(xmlSamples, requestedTool))) {
  throw new Error("--tool requires an XML tool slug from docs/xml-tools-manifest.json");
}
if (requestedTool && (native || docker)) throw new Error("--native and --docker require the full fixture run");
const toolFixtures = Object.entries(xmlSamples).filter(([slug]) => !requestedTool || requestedTool === slug);
let xmlLintAvailable = true;

let passed = 0;
let linted = 0;
let advancedPassed = 0;
const errors = [];
const outputs = new Map();

for (const [slug, basic] of toolFixtures) {
  for (const [exampleIndex, fixture] of [basic, advancedXmlSample(slug, basic)].entries()) {
    try {
      const engine = XML_ENGINES[slug] ?? JSON_ENGINES[slug];
      assert.ok(engine, "engine registration is missing");
      const input = await sample.sampleInput(slug, fixture);
      const value = await engine(input);
      assert.equal(await documented.documentedOutput(slug, value, input), expectations[slug][exampleIndex], "documented output changed");
      const actual = value instanceof FileOut ? value.filename : value instanceof TextOut ? value.text : JSON.stringify(value, null, 2);
      assert.ok(actual.includes(fixture.expected), `expected ${JSON.stringify(fixture.expected)} in ${actual.slice(0, 300)}`);
      if (fixture.xmlOutput && xmlLintAvailable) {
        const result = spawnSync("xmllint", ["--nonet", "--noout", "-"], { input: actual, encoding: "utf8" });
        if (result.error?.code === "ENOENT") {
          xmlLintAvailable = false;
          console.log("SKIP host XML syntax checks: xmllint is unavailable");
        } else {
          assert.equal(result.status, 0, result.stderr || result.error?.message);
          linted++;
        }
      }
      if (exampleIndex === 0) {
        outputs.set(slug, actual);
        passed++;
      } else {
        advancedPassed++;
      }
    } catch (error) {
      errors.push(`${slug} sample ${exampleIndex + 1}: ${error.message}`);
    }
  }
}

if (native) {
  const directory = mkdtempSync(fileURLToPath(new URL("../../../backups/xml-verification-", import.meta.url)));
  const write = (name, text) => {
    const filename = join(directory, name);
    writeFileSync(filename, text);
    return filename;
  };
  const verify = (label, command, args, input) => {
    const result = spawnSync(command, args, { cwd: directory, input, encoding: "utf8" });
    if (result.error?.code === "ENOENT") {
      process.stdout.write(`${label}: executable unavailable\n`);
      return;
    }
    assert.equal(result.status, 0, result.stderr || result.error?.message || result.stdout);
    process.stdout.write(`${label}: passed\n`);
    return result.stdout;
  };
  try {
    const input = write("records.xml", xmlSamples["xml-schema-xsd-generator"].source);
    verify("Generated XSD", "xmllint", [
      "--nonet",
      "--noout",
      "--schema",
      write("records.xsd", outputs.get("xml-schema-xsd-generator")),
      input,
    ]);
    verify("Generated DTD", "xmllint", ["--nonet", "--noout", "--dtdvalid", write("records.dtd", outputs.get("xml-dtd-generator")), input]);
    const fixture = xmlSamples["xslt-transformer"];
    const expected = verify("XSLT fixture", "xsltproc", [
      "--nonet",
      "--novalid",
      "--nowrite",
      write("orders.xsl", fixture.options.stylesheet),
      write("orders.xml", fixture.source),
    ]);
    if (expected !== undefined) assert.equal(expected.replace(/^<\?xml[^>]+\?>\s*/, "").trim(), outputs.get("xslt-transformer"));
    const canon = xmlSamples["xml-canonicalization"];
    const canonical = verify("C14N fixture", "xmllint", ["--nonet", "--c14n", "-"], canon.source);
    if (canonical !== undefined) assert.equal(canonical, outputs.get("xml-canonicalization"));
    verify("TypeScript compilation", fileURLToPath(new URL("../node_modules/.bin/tsc", import.meta.url)), [
      "--noEmit",
      "--strict",
      "--skipLibCheck",
      "--target",
      "es2020",
      write("types.ts", outputs.get("xml-to-typescript")),
    ]);
    verify("Java compilation", "javac", ["-d", directory, write("XmlModel.java", outputs.get("xml-to-java"))]);
    verify(
      "Python compilation",
      process.env.XML_VERIFY_PYTHON || "python3",
      ["-I", "-S", "-c", "import sys; compile(sys.stdin.read(), 'model.py', 'exec')"],
      outputs.get("xml-to-python"),
    );
    verify("Kotlin compilation", "kotlinc", [write("Model.kt", outputs.get("xml-to-kotlin")), "-d", join(directory, "kotlin.jar")]);
    verify("Go compilation", "go", ["tool", "compile", "-o", join(directory, "model.o"), write("model.go", outputs.get("xml-to-go"))]);
    verify("PHP syntax", "php", ["-l", write("Model.php", outputs.get("xml-to-php"))]);
    verify("C# compilation", "csc", [
      "-target:library",
      `-out:${join(directory, "Model.dll")}`,
      write("Model.cs", outputs.get("xml-to-c-sharp")),
    ]);
  } catch (error) {
    errors.push(`Native verification: ${error.message}`);
  } finally {
    rmSync(directory, { recursive: true });
  }
}

if (docker) errors.push(...verifyXmlDocker(outputs, xmlSamples));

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
  `${passed}/${toolFixtures.length} engine samples passed; ${advancedPassed} second samples passed; ${linted} outputs passed xmllint; ${missing.length} manifest entries have no sample.\n`,
);
process.exitCode = Number(errors.length > 0);
