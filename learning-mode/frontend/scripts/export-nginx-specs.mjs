#!/usr/bin/env node
// Exports the option specs and examples of every Nginx tool (for the backend seed) and the small screen table used by the workspace.
// Usage: node scripts/export-nginx-specs.mjs
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(mkdtempSync(join(tmpdir(), "nginx-specs-")), "engines.mjs");
await build({
  entryPoints: [join(root, "src/tools/client/nginx/index.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: out,
  alias: { "@": join(root, "src") },
  logLevel: "error",
  loader: { ".json": "json" },
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
});
const { TOOLS, SCAN_TOOLS } = await import(out);

// The analyzer, log and diagnostic tools (SCAN_TOOLS) feed the seed too; their screens come from src/workspace/screens/nginx/analyze.
const specs = [...TOOLS, ...SCAN_TOOLS].map((t) => ({
  slug: t.slug,
  name: t.name,
  group: t.group,
  options: t.options,
  examples: t.examples ?? (t.sample ? [t.sample] : []),
}));
writeFileSync(resolve(root, "../../docs/nginx-tool-specs.json"), JSON.stringify(specs, null, 2) + "\n");

const screens = Object.fromEntries(
  TOOLS.map((t) => [
    t.slug,
    {
      basic: t.basic ?? [],
      in: t.inputLanguage ?? "text",
      out: t.outputLanguage ?? "text",
      output: t.options.some((o) => o.name === "output"),
    },
  ]),
);
writeFileSync(join(root, "src/workspace/screens/nginx/screens.json"), JSON.stringify(screens, null, 2) + "\n");
console.log(`${TOOLS.length} tools exported`);
