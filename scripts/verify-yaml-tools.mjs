/* Replays every YAML example through the real browser engines, native toolchains and optional Docker validators. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadTsBundle } from "../learning-mode/frontend/scripts/load-yaml-ts.mjs";
import { runYamlDocker } from "../learning-mode/frontend/scripts/verify-yaml-docker.mjs";

const { values } = parseArgs({
  options: {
    docker: { type: "boolean" },
    native: { type: "boolean" },
    tool: { type: "string" },
  },
});
const frontendPkg = new URL(
  "../learning-mode/frontend/package.json",
  import.meta.url,
);
const localRequire = createRequire(frontendPkg);
const { JSDOM } = localRequire("jsdom");

const { yaml, samples, inputs, results } = await loadTsBundle({
  yaml: "@/tools/client/yaml/index.ts",
  samples: "@/tools/docs/yaml/samples.ts",
  inputs: "@/tools/docs/yaml/sample-input.ts",
  results: "@/tools/docs/yaml/example-output.ts",
});

const read = (name) =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const manifest = read("../docs/yaml-tools-manifest.json");
const expected = read(
  "../learning-mode/frontend/src/tools/docs/yaml/examples.json",
);
const { YAML_TOOLS } = yaml;
const examples = [samples.yamlSamples, samples.advancedYamlSamples];
assert.equal(Object.keys(YAML_TOOLS).length, manifest.tools.length);
if (values.tool) {
  assert.ok(
    manifest.tools.some(({ slug }) => slug === values.tool),
    "Unknown YAML tool slug",
  );
  assert.ok(
    !values.docker && !values.native,
    "Run the full set to verify native or Docker fixtures",
  );
}

const dom = new JSDOM();
for (const name of ["document", "DOMParser", "XMLSerializer", "XPathResult"])
  globalThis[name] = dom.window[name];
const outputs = new Map();
let passed = 0;
let failed = 0;
for (const { slug } of manifest.tools) {
  if (values.tool && slug !== values.tool) continue;
  const data = [];
  for (const [index, collection] of examples.entries()) {
    try {
      const engine = YAML_TOOLS[slug]?.run;
      assert.equal(typeof engine, "function", "Engine is missing");
      const input = await inputs.yamlSampleInput(collection[slug]);
      const output = await results.yamlExampleOutput(await engine(input));
      assert.ok(
        typeof output === "string" && output.length > 0,
        "Example output is empty",
      );
      assert.equal(
        output,
        expected[slug].examples[index],
        "Example output differs from its documented result",
      );
      data[index] = output;
      passed++;
    } catch (error) {
      console.error(
        `FAIL ${slug} example ${index + 1}: ${String(error.message).split("\n")[0]}`,
      );
      failed++;
    }
  }
  outputs.set(slug, data);
}
dom.window.close();
console.log(`YAML engine examples: ${passed} passed, ${failed} failed`);

function runNativeChecks(allOutputs) {
  const backupsDir = fileURLToPath(new URL("../backups", import.meta.url));
  mkdirSync(backupsDir, { recursive: true });
  const root = mkdtempSync(join(backupsDir, "yaml-native-"));
  let nativePassed = 0;
  let nativeFailed = 0;
  let nativeSkipped = 0;
  const tscBin = fileURLToPath(
    new URL(
      "../learning-mode/frontend/node_modules/typescript/bin/tsc",
      import.meta.url,
    ),
  );
  const javaBin =
    process.env.JAVA_HOME &&
    existsSync(join(process.env.JAVA_HOME, "bin/javac"))
      ? join(process.env.JAVA_HOME, "bin/javac")
      : "javac";
  const checks = [
    {
      label: "TypeScript (tsc --strict)",
      slug: "yaml-to-typescript",
      file: () => "model.ts",
      cmd: (dir, file) => [
        process.execPath,
        [
          tscBin,
          "--strict",
          "--noEmit",
          "--skipLibCheck",
          "--typeRoots",
          dir,
          join(dir, file),
        ],
      ],
      available: () => existsSync(tscBin),
    },
    {
      label: "Python (py_compile)",
      slug: "yaml-to-python",
      file: () => "model.py",
      cmd: (dir, file) => [
        "python3",
        [
          "-X",
          `pycache_prefix=${join(dir, "pycache")}`,
          "-m",
          "py_compile",
          join(dir, file),
        ],
      ],
      available: () =>
        spawnSync("python3", ["--version"], { encoding: "utf8" }).status === 0,
    },
    {
      label: "Java (javac)",
      slug: "yaml-to-java",
      file: (src) =>
        `${src.match(/^public class (\w+)/m)?.[1] ?? "YamlModel"}.java`,
      cmd: (dir, file) => [javaBin, ["-d", dir, join(dir, file)]],
      available: () =>
        spawnSync(javaBin, ["-version"], { encoding: "utf8" }).status === 0,
    },
  ];
  try {
    for (const check of checks) {
      if (!check.available()) {
        console.log(`SKIP native ${check.label}: toolchain unavailable`);
        nativeSkipped++;
        continue;
      }
      for (const index of [0, 1]) {
        const dir = join(root, `${check.slug}-${index}`);
        mkdirSync(dir, { recursive: true });
        const source = allOutputs.get(check.slug)[index];
        const file = check.file(source);
        writeFileSync(join(dir, file), source);
        const [bin, args] = check.cmd(dir, file);
        const res = spawnSync(bin, args, { encoding: "utf8", timeout: 60_000 });
        if (res.status === 0) {
          nativePassed++;
          console.log(`PASS native ${check.label} example ${index + 1}`);
        } else {
          nativeFailed++;
          console.error(
            `FAIL native ${check.label} example ${index + 1}: ${(res.stderr || res.stdout || "").trim()}`,
          );
        }
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  console.log(
    `Native toolchain checks: ${nativePassed} passed, ${nativeFailed} failed, ${nativeSkipped} skipped`,
  );
  return nativeFailed;
}

if (values.native && !failed) failed += runNativeChecks(outputs);
if (values.docker && !failed) failed += runYamlDocker(outputs);
process.exitCode = Number(failed > 0);
