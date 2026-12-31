/* Dumps the real engine output of the two documented samples of every UUID, API, JWT and Crypto tool into a directory outside the repo,
 * so the generated code can be compiled or syntax-checked in docker (see docs/GENERATED_CODE_VERIFICATION.md).
 * Usage: node scripts/verify-generated-code.mjs <outDir>   -> <outDir>/<family>/<slug>.<0|1>.txt
 * Time and randomness are frozen like the capture scripts so the dumps are reproducible. */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { loadSqlTsBundle } from "./load-sql-ts.mjs";

const outDir = process.argv[2];
if (!outDir) throw new Error("usage: node scripts/verify-generated-code.mjs <outDir>");
const dom = new JSDOM();
for (const k of ["document", "DOMParser", "XMLSerializer", "XPathResult", "Node"]) globalThis[k] = dom.window[k];
const FIXED = Date.parse("2027-01-01T00:00:00Z");
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...a) {
    super(...(a.length ? a : [FIXED]));
  }
  static now() {
    return FIXED;
  }
};

const m = await loadSqlTsBundle({
  uuid: "@/tools/client/uuid/index.ts",
  uuidSamples: "@/tools/docs/uuid/samples.ts",
  api: "@/tools/client/api/index.ts",
  apiOut: "@/tools/docs/api/example-output.ts",
  apiManifest: "@/tools/client/api/manifest.ts",
  jwt: "@/tools/client/jwt/index.ts",
  jwtOut: "@/tools/docs/jwt/example-output.ts",
  crypto: "@/tools/client/crypto/index.ts",
  cryptoBuild: "@/tools/client/crypto/samples/build.ts",
  cryptoOut: "@/tools/docs/crypto/example-output.ts",
});

const text = (v) => (typeof v === "string" ? v : JSON.stringify(v, null, 2));
let n = 0;
function put(family, slug, i, value) {
  const dir = join(outDir, family);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${slug}.${i}.txt`), text(value));
  n++;
}
async function each(family, tools, fn) {
  for (const [slug, tool] of Object.entries(tools)) {
    for (const i of [0, 1]) {
      try {
        put(family, slug, i, await fn(slug, tool, i));
      } catch (e) {
        put(family, slug, i, `!!ENGINE-ERROR ${e && e.message}`);
      }
    }
  }
}
await each("uuid", m.uuid.UUID_TOOLS, (_s, t, i) => m.uuidSamples.runSample(t, t.samples[i]));
const apiTools = {};
for (const row of m.apiManifest.API_MANIFEST) if (!row[4] && m.api.API_TOOLS[row[0]]) apiTools[row[0]] = m.api.API_TOOLS[row[0]];
await each("api", apiTools, (_s, t, i) => m.apiOut.apiExampleOutput(t, t.samples[i]));
await each("jwt", m.jwt.JWT_TOOLS, (_s, t, i) => m.jwtOut.runSample(t, t.samples[i]));
// Crypto: samples are resolved the same way capture-crypto-outputs.mjs does (basic, then advanced built from basic).
const runPlain = async (slug, sample) => m.crypto.CRYPTO_TOOLS[slug].run(m.cryptoOut.sampleInput(sample));
for (const [slug, tool] of Object.entries(m.crypto.CRYPTO_TOOLS)) {
  try {
    const basic = await m.cryptoBuild.chainBasic(slug, tool, m.cryptoBuild.basicSample(slug, tool), runPlain);
    const adv = await m.cryptoBuild.advancedSample(slug, tool, basic, runPlain);
    put("crypto", slug, 0, m.cryptoOut.cryptoExampleOutput(await runPlain(slug, basic)));
    put("crypto", slug, 1, m.cryptoOut.cryptoExampleOutput(await runPlain(slug, adv)));
  } catch (e) {
    put("crypto", slug, 0, `!!ENGINE-ERROR ${e && e.message}`);
  }
}
dom.window.close();
console.log(`Wrote ${n} sample outputs to ${outDir}`);
