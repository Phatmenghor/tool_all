/* Consumes docs/report/control/test-queue.jsonl ({slug} per line, appended by the admin "Run automated test" action):
     node scripts/report/run-tool-tests.mjs
   Runs the non-browser vitest files for the queued slugs under the shared lock, records the outcome in test-runs.json and
   rewrites test-evidence.json. PASSED needs a passing assertion that covers the slug: either a test whose name contains the
   slug, or a test file that mentions the slug, is recorded as its PASS oracle in a verdict report, and passes completely.
   A slug without such a test keeps its previous evidence. */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectInputs } from "./engineering-metrics.mjs";
import { headCommit, listFiles, readJson, RUNS, verdictRows, writeAtomic, writeEvidence } from "./export-test-evidence.mjs";

export const QUEUE = "docs/report/control/test-queue.jsonl";
const FRONTEND = "learning-mode/frontend";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const names = (slug) => new RegExp(`(^|[^a-z0-9-])${escape(slug)}($|[^a-z0-9-])`);
const literal = (slug) => new RegExp(`["'\`]${escape(slug)}["'\`]`);

export const parseQueue = (text) => [...new Set(text.split("\n").flatMap((l) => {
  try { const { slug } = JSON.parse(l); return typeof slug === "string" && /^[a-z0-9-]+$/.test(slug) ? [slug] : []; } catch { return []; }
}))];

/** Test files that may cover each slug: they spell it out, and which of them a PASS report names as the oracle. */
export function plan(slugs, testFiles, rowsBySlug) {
  return new Map(slugs.map((slug) => {
    const mentioning = testFiles.filter((f) => literal(slug).test(f.text) && /\bexpect\s*\(/.test(f.text)).map((f) => f.file);
    const cited = new Set((rowsBySlug.get(slug) ?? []).filter((r) => r.verdict === "PASS")
      .flatMap((r) => `${r.oracle} ${r.note}`.match(/[\w.-]+\.test\.tsx?/g) ?? []));
    return [slug, { files: mentioning, cited: mentioning.filter((f) => cited.has(path.basename(f))) }];
  }));
}

/** report: vitest JSON reporter output. Returns null when nothing in it covers the slug. */
export function verdict(slug, { cited }, report) {
  const results = report.testResults ?? [];
  const named = results.flatMap((r) => (r.assertionResults ?? []).filter((a) => names(slug).test(a.fullName)).map((a) => ({ ...a, file: r.name })));
  const base = (files) => [...new Set(files.map((f) => path.basename(f)))].join(", ");
  const failed = named.filter((a) => a.status === "failed");
  if (failed.length) return { status: "FAILED", files: base(failed.map((a) => a.file)), note: `failed: ${failed[0].fullName}` };
  const passed = named.filter((a) => a.status === "passed");
  if (passed.length) return { status: "PASSED", files: base(passed.map((a) => a.file)), note: `${passed.length} passing assertion(s) naming the slug` };
  const own = results.filter((r) => cited.some((f) => r.name.endsWith(f)));
  if (!own.length) return null;
  const clean = own.every((r) => r.status === "passed" && (r.assertionResults ?? []).some((a) => a.status === "passed"));
  return clean
    ? { status: "PASSED", files: base(own.map((r) => r.name)), note: "recorded oracle test file passed completely" }
    : { status: "BLOCKED", files: base(own.map((r) => r.name)), note: "recorded oracle test file did not pass; failure not attributable to this tool by name" };
}

function runVitest(root, files) {
  const dir = mkdtempSync(path.join(tmpdir(), "tool-tests-"));
  const out = path.join(dir, "vitest.json");
  const cwd = path.join(root, FRONTEND);
  spawnSync("bash", [path.join(root, "scripts/with-lock.sh"), "tool-tests", "--", path.join(cwd, "node_modules/.bin/vitest"),
    "run", "--reporter=json", `--outputFile=${out}`, ...files], { cwd, stdio: "inherit" });
  const report = readJson(out, null);
  rmSync(dir, { recursive: true, force: true });
  if (!report) throw new Error("vitest produced no report");
  return report;
}

export function consume(root, { run = runVitest, now = Date.now() } = {}) {
  const queue = path.join(root, QUEUE), claimed = `${queue}.processing`;
  // Claim the queue by renaming it, so lines appended during the run are kept; a crashed claim is picked up again.
  if (existsSync(queue)) {
    if (existsSync(claimed)) { appendFileSync(claimed, readFileSync(queue)); rmSync(queue); }
    else renameSync(queue, claimed);
  }
  if (!existsSync(claimed)) return { queued: 0, tested: {}, uncovered: [] };
  const slugs = parseQueue(readFileSync(claimed, "utf8"));
  const testFiles = listFiles(path.join(root, FRONTEND, "src")).filter((f) => /\.test\.tsx?$/.test(f)).map((f) => ({ file: f, text: readFileSync(f, "utf8") }));
  const planned = plan(slugs, testFiles, verdictRows(collectInputs(root).tools));
  const files = [...new Set([...planned.values()].flatMap((p) => p.files))].sort();
  const report = files.length ? run(root, files) : { testResults: [] };

  const runs = readJson(path.join(root, RUNS), {});
  const tested = {}, uncovered = [];
  const at = new Date(now).toISOString(), commit = headCommit(root);
  for (const [slug, p] of planned) {
    const v = verdict(slug, p, report);
    if (!v) { uncovered.push(slug); continue; }
    runs[slug] = { status: v.status, source: `run-tool-tests: ${v.files}`.slice(0, 500), note: v.note.slice(0, 500), testedAt: at, gitCommit: commit };
    tested[slug] = v.status;
  }
  writeAtomic(path.join(root, RUNS), `${JSON.stringify(runs, null, 1)}\n`);
  writeEvidence(root);
  rmSync(claimed);
  return { queued: slugs.length, tested, uncovered };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = consume(fileURLToPath(new URL("../../", import.meta.url)));
  const counts = Object.values(r.tested).reduce((c, s) => ({ ...c, [s]: (c[s] ?? 0) + 1 }), {});
  console.log(`queued ${r.queued}, results ${JSON.stringify(counts)}, no covering test ${r.uncovered.length}`);
}
