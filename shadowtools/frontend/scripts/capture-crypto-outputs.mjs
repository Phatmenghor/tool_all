/* Resolves the basic and advanced sample of every crypto tool, runs the real engine (twice, to detect random output) and writes
 * src/tools/client/crypto/samples/samples.json and src/tools/docs/crypto/expected-outputs.json. Time is frozen so dated results are stable. */
import { writeFileSync } from "node:fs";
import { loadCryptoTsBundle } from "./load-crypto-ts.mjs";

const FIXED = Date.parse("2027-01-01T00:00:00Z");
// The validator fixture must already be valid when opened before the general capture date.
const PGP_VALIDATOR_DATE = Date.parse("2026-12-24T00:00:00Z");
let captureDate = FIXED;
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...a) {
    super(...(a.length ? a : [captureDate]));
  }
  static now() {
    return captureDate;
  }
};

const { c, s, out } = await loadCryptoTsBundle({
  c: "@/tools/client/crypto/index.ts",
  s: "@/tools/client/crypto/samples/build.ts",
  out: "@/tools/docs/crypto/example-output.ts",
});
const only = process.argv[2];
const run = async (slug, sample) => c.CRYPTO_TOOLS[slug].run(out.sampleInput(sample));
const runPlain = async (slug, sample) => {
  const r = await run(slug, sample);
  return r;
};
const samples = {};
const expected = {};
const random = {};
const failures = [];
for (const [slug, tool] of Object.entries(c.CRYPTO_TOOLS)) {
  if (only && slug !== only) continue;
  captureDate = slug === "pgp-signature-validator" ? PGP_VALIDATOR_DATE : FIXED;
  try {
    const basic = await s.chainBasic(slug, tool, s.basicSample(slug, tool), runPlain);
    const outs = [];
    const rnd = [];
    const adv = await s.advancedSample(slug, tool, basic, runPlain);
    for (const smp of [basic, adv]) {
      const a = out.cryptoExampleOutput(await run(slug, smp));
      const b = out.cryptoExampleOutput(await run(slug, smp));
      outs.push(a);
      rnd.push(a !== b);
    }
    samples[slug] = [basic, adv];
    expected[slug] = outs;
    random[slug] = rnd;
  } catch (e) {
    failures.push(`${slug}: ${e?.message?.slice(0, 160)}`);
  }
}
if (failures.length) console.log(`FAILURES (${failures.length}):\n` + failures.join("\n"));
if (failures.length || (only && !Object.hasOwn(samples, only))) process.exitCode = 1;
if (!only && failures.length === 0) {
  writeFileSync(new URL("../src/tools/client/crypto/samples/samples.json", import.meta.url), JSON.stringify(samples, null, 1) + "\n");
  writeFileSync(
    new URL("../src/tools/docs/crypto/expected-outputs.json", import.meta.url),
    JSON.stringify({ outputs: expected, random }, null, 1) + "\n",
  );
}
console.log(
  `Captured ${Object.keys(samples).length} tools; ${Object.values(random).filter((r) => r.some(Boolean)).length} have random output.`,
);
void only;
