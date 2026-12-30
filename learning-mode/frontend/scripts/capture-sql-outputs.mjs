/* Captures real SQL engine outputs for every basic and advanced fixture into src/tools/docs/sql/expected-outputs.json. */
import { readFileSync, writeFileSync } from "node:fs";
import { loadSqlTsBundle } from "./load-sql-ts.mjs";

const manifest = JSON.parse(readFileSync(new URL("../../../docs/sql-tools-manifest.json", import.meta.url), "utf8"));
const { sqlMod, devMod, jsonMod, csvMod, samplesMod, outMod } = await loadSqlTsBundle({
  sqlMod: "@/tools/client/sql/index.ts",
  devMod: "@/tools/client/dev/index.ts",
  jsonMod: "@/tools/client/json/index.ts",
  csvMod: "@/tools/client/csv/index.ts",
  samplesMod: "@/tools/docs/sql/samples.ts",
  outMod: "@/tools/docs/sql/example-output.ts",
});

const { SQL_TOOLS } = sqlMod;
const { getSqlSamples } = samplesMod;
const { sqlExampleOutput, buildSampleExcelFile } = outMod;

const reusedRunners = {
  "sql-formatter": devMod.DEV_ENGINES["sql-formatter"],
  "json-to-sql": jsonMod.JSON_ENGINES["json-to-sql"],
  "csv-to-sql-inserts": csvMod.CSV_ENGINES["csv-to-sql-inserts"],
};

const captured = {};
let count = 0;

for (const item of manifest.tools) {
  if (item.reuse === "xml-tools-batch" || item.reuse === "yaml-tools-batch") continue;
  const slug = item.existingSlug || item.slug;
  const run = SQL_TOOLS[slug]?.run ?? reusedRunners[slug];
  if (!run) throw new Error(`Missing engine for ${slug}`);
  const [basic, advanced] = getSqlSamples(slug);
  const outputs = [];
  for (const [idx, fixture] of [basic, advanced].entries()) {
    let input;
    if (slug === "excel-to-sql") {
      const file = await buildSampleExcelFile(idx === 1);
      input = { files: [file], options: fixture.options ?? {} };
    } else if (slug === "csv-to-sql-inserts") {
      const file = new File([fixture.source ?? ""], idx === 1 ? "products.csv" : "users.csv", { type: "text/csv" });
      input = { files: [file], options: fixture.options ?? {} };
    } else if (slug === "sql-formatter" || slug === "json-to-sql") {
      input = { text: fixture.source ?? "", options: { input: fixture.source ?? "", ...(fixture.options ?? {}) } };
    } else {
      input = {
        text: fixture.source ?? "",
        options: { ...(fixture.source !== undefined ? { source: fixture.source } : {}), ...(fixture.options ?? {}) },
      };
    }
    const res = await run(input);
    outputs.push(await sqlExampleOutput(res));
    count += 1;
  }
  captured[slug] = outputs;
}

const outPath = new URL("../src/tools/docs/sql/expected-outputs.json", import.meta.url);
writeFileSync(outPath, JSON.stringify(captured, null, 2) + "\n", "utf8");
console.log(`Captured ${count} SQL example outputs across ${Object.keys(captured).length} tools.`);
